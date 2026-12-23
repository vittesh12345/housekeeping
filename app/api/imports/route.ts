import { respond } from "@/lib/http";
import { createImport, UserError } from "@/lib/store";

// Vercel refuses request bodies over 4.5 MB, so stop a little earlier with a clear message.
const MAX_BYTES = 4_000_000;

export function POST(request: Request) {
  return respond(async () => {
    const file = (await request.formData().catch(() => null))?.get("file");
    if (!(file instanceof File)) throw new UserError("Choose a CSV file first.");
    if (file.size > MAX_BYTES) throw new UserError("This file is over 4 MB. Split it and import each part.", 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new UserError("This is an Excel file. Save it as CSV and import that.");
    return { id: await createImport(file.name, decode(bytes)) };
  });
}

/** Excel on Windows still saves CSVs in windows-1252. */
function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
