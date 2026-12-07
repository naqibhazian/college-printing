export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB
export const STORAGE_BUCKET = "files";

const ALLOWED_EXTENSIONS = {
  ".pdf": ["application/pdf"],
  ".doc": ["application/msword"],
  ".docx": [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
} as const;

export type AllowedExtension = keyof typeof ALLOWED_EXTENSIONS;

/** Returns the supported lowercase extension for a file name, or null if unsupported. */
export function getFileExtension(fileName: string): AllowedExtension | null {
  const lower = fileName.trim().toLowerCase();
  for (const ext of Object.keys(ALLOWED_EXTENSIONS) as AllowedExtension[]) {
    if (lower.endsWith(ext)) return ext;
  }
  return null;
}

/** Validates file extension and optional MIME type against PDF, DOC, and DOCX. */
export function isValidFileType(
  fileName: string,
  mimeType?: string | null,
  options?: { allowOctetStream?: boolean },
): boolean {
  const ext = getFileExtension(fileName);
  if (!ext) return false;
  if (!mimeType) return true;
  const cleanMime = mimeType.split(";")[0].trim().toLowerCase();
  if (!cleanMime) return true;
  if (options?.allowOctetStream && cleanMime === "application/octet-stream") {
    return true;
  }
  return (ALLOWED_EXTENSIONS[ext] as readonly string[]).includes(cleanMime);
}

/** Strips directory parts and unsafe characters so storage object keys stay predictable. */
export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop()?.trim() ?? "";
  const ext = getFileExtension(base) ?? "";
  const rawStem = ext ? base.slice(0, -ext.length) : base;
  const safeStem = rawStem
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${safeStem || "dokumen"}${ext}`;
}

/** Checks that a storage key matches `<uuid>/<safe-filename>` with an allowed extension. */
export function isValidStoragePath(filePath: string): boolean {
  const parts = filePath.split("/");
  if (parts.length !== 2) return false;
  const [folder, file] = parts;
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(folder)) return false;
  if (!file || file === "." || file === ".." || file.includes("\\") || file.includes("..")) {
    return false;
  }
  return getFileExtension(file) !== null;
}
