import yauzl from "yauzl";
import { getResumeParser } from "../src/lib/resume-parser.ts";

const maxFile = 10 * 1024 * 1024;
const maxExpanded = 24 * 1024 * 1024;
const maxEntries = 256;
const maxText = 256 * 1024;

async function checkDocx(bytes) {
  const zip = await yauzl.fromBufferPromise(bytes, { validateEntrySizes: true, strictFileNames: true });
  let entries = 0;
  let expanded = 0;
  let hasDocument = false;
  try {
    for await (const entry of zip.eachEntry()) {
      if (++entries > maxEntries || expanded + entry.uncompressedSize > maxExpanded) {
        throw new Error("Document archive exceeds parsing limits");
      }
      if (entry.fileName === "word/document.xml") hasDocument = true;
      if (entry.fileName.endsWith("/")) continue;
      const stream = await zip.openReadStreamPromise(entry);
      for await (const chunk of stream) {
        expanded += chunk.length;
        if (expanded > maxExpanded) throw new Error("Document archive exceeds parsing limits");
      }
    }
    if (!hasDocument) throw new Error("Document contents are missing");
  } finally {
    zip.close();
  }
}

try {
  const filename = process.argv[2];
  if (!filename || !/\.(pdf|docx|doc)$/i.test(filename)) throw new Error("Unsupported document");
  let size = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxFile) throw new Error("Document exceeds the upload limit");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  if (/\.docx$/i.test(filename)) await checkDocx(bytes);
  const parser = getResumeParser();
  const extracted = await parser.extractText(bytes, filename);
  if (extracted.length > maxText) throw new Error("Document text exceeds parsing limits");
  const text = extracted.replace(/--\s*\d+\s*of\s*\d+\s*--/gi, "").trim();
  process.stdout.write(JSON.stringify(text ? parser.parse(text) : null));
} catch {
  process.exitCode = 1;
}
