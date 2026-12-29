import path from "path";
import { getStorage } from "@/lib/storage";
import { getResumeParser } from "@/lib/resume-parser";
import { ApiError, handle, json, readBoundedBody, requireAuth } from "@/lib/api";

const MAX_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED = [".pdf", ".doc", ".docx"];

function matchesSignature(ext: string, buf: Buffer): boolean {
  if (ext === ".pdf") {
    return buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  if (ext === ".docx") {
    return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  }
  if (ext === ".doc") {
    const ole = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
    return buf.length >= 8 && ole.every((b, i) => buf[i] === b);
  }
  return false;
}

/**
 * POST /api/candidates/parse-resume
 * multipart/form-data with a `file` field.
 * Stores the file via the storage abstraction and returns extracted fields
 * so the recruiter can review/edit before saving the candidate.
 */
export async function POST(req: Request) {
  return handle(async () => {
    await requireAuth(req);

    const contentType = req.headers.get("content-type");
    if (!contentType || !/^multipart\/form-data\s*;/i.test(contentType)) {
      throw new ApiError(400, "Expected multipart/form-data");
    }
    const body = await readBoundedBody(req, MAX_SIZE + 64 * 1024);
    const form = await new Response(body, { headers: { "content-type": contentType } }).formData().catch(() => null);
    if (!form) throw new ApiError(400, "Expected multipart/form-data");
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "Resume file is required");
    if (file.size === 0) throw new ApiError(400, "File is empty");
    if (file.size > MAX_SIZE) throw new ApiError(400, "File is too large (max 10 MB)");

    const filename = file.name || "resume";
    const ext = path.extname(filename).toLowerCase();
    if (!ALLOWED.includes(ext)) {
      throw new ApiError(400, "Unsupported format. Allowed: PDF, DOC, DOCX");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesSignature(ext, buffer)) {
      throw new ApiError(400, "File contents do not match the declared format");
    }

    // 1) Store the file (local driver in Community Edition — pluggable for S3 later)
    const key = await getStorage().save("resumes", filename, buffer);

    // 2) Basic parsing (no AI) — modular behind the ResumeParser interface
    let parsed = { name: "", email: "", phone: "", skills: "", experience: "", education: "" };
    let parseError: string | null = null;
    try {
      const parser = getResumeParser();
      const text = await parser.extractText(buffer, filename);
      if (text.trim().replace(/--\s*\d+\s*of\s*\d+\s*--/gi, "").trim()) {
        parsed = parser.parse(text);
      } else {
        parseError = "No readable text found. Enter details manually or upload a text-based copy.";
      }
    } catch (err) {
      console.error("[parse-resume] extraction failed:", err);
      parseError = "Could not extract text from this file. You can still fill the details manually.";
    }

    return json({ resume: key, resumeName: filename, parsed, parseError }, 201);
  });
}
