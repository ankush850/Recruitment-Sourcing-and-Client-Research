import { getStorage } from "@/lib/storage";
import { db } from "@/lib/db";
import { ApiError, handle, requireAuth } from "@/lib/api";

/**
 * GET /api/resumes?key=resumes/<id>-<name>.pdf
 * Authenticated resume download. Key must stay inside the storage scope.
 */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAuth(req);
    const url = new URL(req.url);
    const key = url.searchParams.get("key") || "";
    if (!key || !key.startsWith("resumes/") || key.includes("..") || key.includes("\\") || key.includes("\0")) {
      throw new ApiError(400, "Invalid storage key");
    }

    const candidate = await db.candidate.findFirst({ where: { resume: key }, select: { id: true } });
    if (!candidate) throw new ApiError(404, "Resume file not found");
    const data = await getStorage().read(key);
    if (!data) throw new ApiError(404, "Resume file not found");

    const rawFilename = key.split("/").pop() || "resume";
    const safeFilename = rawFilename.replace(/["\\\r\n]/g, "_");
    const ext = safeFilename.toLowerCase().split(".").pop();
    const types: Record<string, string> = {
      pdf: "application/pdf",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": types[ext || ""] || "application/octet-stream",
        "Content-Disposition": `inline; filename="${safeFilename}"`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
        "Cache-Control": "private, no-store",
      },
    });
  });
}
