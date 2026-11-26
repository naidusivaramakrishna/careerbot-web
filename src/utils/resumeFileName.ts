const MAX_BASE_LENGTH = 50;
const DOCUMENT_EXTENSION = /\.(pdf|docx?|rtf|txt)$/i;

/** `name` made safe for a file name: words joined by "_", only letters, digits, "_" and "-". */
const safeBase = (name: string): string =>
  name
    .trim()
    .replace(DOCUMENT_EXTENSION, "") // an uploaded resume is often named after its file ("Ada Resume.pdf")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // "José" is saved as "Jose", not "Jos"
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .substring(0, MAX_BASE_LENGTH);

/**
 * The file name a downloaded resume is saved under: the person's name (the first of `names` that gives a usable one),
 * else "resume". Never the resume's id: a file name travels with the file (to employers, shared folders, chat), and an
 * internal record id has no place there.
 */
export function resumeFileName(format: string, ...names: Array<string | null | undefined>): string {
  for (const name of names) {
    const base = typeof name === "string" ? safeBase(name) : "";
    if (/[a-zA-Z0-9]/.test(base)) return `${base}.${format}`;
  }
  return `resume.${format}`;
}
