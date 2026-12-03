import type { Asset } from "./model";
export const MAX_FILE = 50 * 1024 * 1024;
export const MAX_TOTAL = 150 * 1024 * 1024;
export const MAX_TEXT = 200 * 1024;
export const TEXT_EXTENSIONS = ["txt", "md", "json", "csv"];
export const MIME_BY_EXT: Record<string, string> = {
  txt: "text/plain",
  md: "text/markdown",
  json: "application/json",
  csv: "text/csv",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
};
export const ACCEPT_MEDIA = Object.keys(MIME_BY_EXT)
  .map((e) => `.${e}`)
  .join(",");
export const ACCEPT_TEXT = TEXT_EXTENSIONS.map((e) => `.${e}`).join(",");
export function credentialLooking(text: string) {
  return /-----BEGIN (?:[A-Z ]*PRIVATE KEY|CERTIFICATE)-----|\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[A-Z0-9]{16})\b|(?:["']?\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|client[_-]?secret|secret[_-]?key|authorization)\b["']?\s*[:=]\s*["']?)(?!\s*(?:null|false|""|''|\n|$))[^\s"',}]{4,}|\bBearer\s+[A-Za-z0-9._-]{12,}/i.test(
    text,
  );
}
export function validateUpload(
  file: Pick<File, "name" | "size" | "type">,
  total: number,
  textOnly = false,
): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (/(?:^|[./\\])\.env(?:\.|$)|\.(?:env|pem|key)(?:\.|$)/i.test(file.name))
    return "Secret files (.env, .pem, .key) are not accepted.";
  if (!MIME_BY_EXT[ext] || (textOnly && !TEXT_EXTENSIONS.includes(ext)))
    return "Unsupported type. Choose only the listed file types; no HTML, scripts, SVG, or archives.";
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_FILE) return "Each file must be 50 MB or smaller.";
  if (TEXT_EXTENSIONS.includes(ext) && file.size > MAX_TEXT)
    return "Text files must be 200 KB or smaller.";
  if (total + file.size > MAX_TOTAL)
    return "Total uploaded materials must be 150 MB or smaller. Remove a file first.";
  if (file.type && /html|javascript|x-executable|x-sh|svg/i.test(file.type))
    return "Executable or active document types are not accepted.";
  return null;
}
export function safeArchiveName(original: string, occupied: string[]) {
  const base = original.split(/[\\/]/).pop() || "material";
  const cleaned =
    base
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^\.+/, "")
      .slice(0, 110) || "material";
  const dot = cleaned.lastIndexOf(".");
  const stem = dot > 0 ? cleaned.slice(0, dot) : cleaned;
  const ext = dot > 0 ? cleaned.slice(dot) : "";
  let result = cleaned;
  let n = 2;
  const used = new Set(occupied.map((v) => v.toLowerCase()));
  while (used.has(result.toLowerCase())) result = `${stem}-${n++}${ext}`;
  return result;
}
async function checkSignature(file: File, ext: string) {
  const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const ascii = new TextDecoder().decode(bytes);
  if (TEXT_EXTENSIONS.includes(ext)) return;
  const ok =
    ext === "png"
      ? bytes[0] === 137 && ascii.slice(1, 4) === "PNG"
      : ["jpg", "jpeg"].includes(ext)
        ? bytes[0] === 255 && bytes[1] === 216
        : ext === "gif"
          ? ascii.startsWith("GIF8")
          : ext === "webp"
            ? ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP"
            : ext === "wav"
              ? ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WAVE"
              : ext === "ogg"
                ? ascii.startsWith("OggS")
                : ["mp4", "m4a", "mov"].includes(ext)
                  ? ascii.slice(4, 8) === "ftyp" ||
                    (ext === "mov" && ["moov", "mdat", "wide"].includes(ascii.slice(4, 8)))
                  : ext === "webm"
                    ? bytes[0] === 26 && bytes[1] === 69 && bytes[2] === 223 && bytes[3] === 163
                    : ext === "mp3"
                      ? ascii.startsWith("ID3") || (bytes[0] === 255 && (bytes[1] ?? 0) >= 224)
                      : false;
  if (!ok)
    throw new Error("The file contents do not match its extension. Use an original media file.");
}
async function durationOf(file: File, mime: string): Promise<number | null> {
  if (!/^(audio|video)\//.test(mime)) return null;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const media = document.createElement(mime.startsWith("video/") ? "video" : "audio");
    const done = (value: number | null) => {
      clearTimeout(timer);
      media.removeAttribute("src");
      media.load();
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => done(null), 3000);
    media.preload = "metadata";
    media.onloadedmetadata = () => done(Number.isFinite(media.duration) ? media.duration : null);
    media.onerror = () => done(null);
    media.src = url;
  });
}
export async function prepareAsset(
  file: File,
  role: Asset["role"],
  occupied: string[],
): Promise<Asset> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const mime = MIME_BY_EXT[ext] || "application/octet-stream";
  await checkSignature(file, ext);
  const text = TEXT_EXTENSIONS.includes(ext) ? await file.text() : "";
  if (credentialLooking(file.name) || credentialLooking(text))
    throw new Error(
      "This upload looks like it contains credentials. Remove secrets and choose a sanitized file.",
    );
  if (text.includes("\u0000"))
    throw new Error("Use a UTF-8 text file, not binary data with a text extension.");
  return {
    id: `asset-${crypto.randomUUID()}`,
    original_filename: file.name,
    archive_filename: safeArchiveName(file.name, occupied),
    role,
    mime,
    bytes: file.size,
    text,
    context: "",
    rights: "unknown",
    duration: await durationOf(file, mime),
    inspection_status: TEXT_EXTENSIONS.includes(ext)
      ? "text_supplied_not_verified"
      : "metadata_only_not_inspected",
  };
}
export function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${(bytes / 1024).toFixed(1)} KB`;
}
