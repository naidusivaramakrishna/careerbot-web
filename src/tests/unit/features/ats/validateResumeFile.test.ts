/**
 * The ATS file-picker check (validateResumeFile) and the size label next to it.
 * ATSLoginPage.test.tsx re-implements this rule inside the test, so it never
 * ran the real function; these tests do.
 */
import { describe, it, expect } from "vitest";
import { validateResumeFile, formatFileSize } from "@/modules/candidate-features/ats/utils/helpers";

const MB = 1024 * 1024;

function fileOf(name: string, size = 10): File {
  const file = new File(["x"], name, { type: "application/octet-stream" });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

describe("validateResumeFile: accepted files (positive)", () => {
  it.each(["resume.pdf", "resume.docx", "RESUME.PDF", "My.Resume.Final.DocX"])("accepts %s", (name) => {
    expect(validateResumeFile(fileOf(name))).toBeNull();
  });

  it("accepts .doc only when the caller allows it", () => {
    expect(validateResumeFile(fileOf("old.doc"), { allowDoc: true })).toBeNull();
    expect(validateResumeFile(fileOf("old.doc"))).toBe("Invalid file type. Only PDF, DOCX are allowed.");
  });

  it("accepts a file of exactly 5 MB and refuses one byte more", () => {
    expect(validateResumeFile(fileOf("a.pdf", 5 * MB), { checkSize: true })).toBeNull();
    expect(validateResumeFile(fileOf("a.pdf", 5 * MB + 1), { checkSize: true })).toBe(
      "File size exceeds 5MB. Please upload a smaller file.",
    );
  });

  it("does not look at the size unless the caller asks for it", () => {
    expect(validateResumeFile(fileOf("big.pdf", 50 * MB))).toBeNull();
  });
});

describe("validateResumeFile: refused files (negative)", () => {
  it.each(["photo.png", "notes.txt", "sheet.xlsx", "archive.zip", "resume"])("refuses %s", (name) => {
    expect(validateResumeFile(fileOf(name))).toMatch(/^Invalid file type/);
  });

  it("refuses an empty name", () => {
    expect(validateResumeFile(fileOf(""))).toMatch(/^Invalid file type/);
  });

  it("names the allowed types, with .DOC only when allowed", () => {
    expect(validateResumeFile(fileOf("a.txt"))).toBe("Invalid file type. Only PDF, DOCX are allowed.");
    expect(validateResumeFile(fileOf("a.txt"), { allowDoc: true })).toBe(
      "Invalid file type. Only PDF, DOCX, DOC are allowed.",
    );
  });

  it("checks the type before the size", () => {
    expect(validateResumeFile(fileOf("big.exe", 50 * MB), { checkSize: true })).toMatch(/^Invalid file type/);
  });
});

describe("validateResumeFile: disguised files (security)", () => {
  it.each(["resume.pdf.exe", "resume.docx.js", "resume.pdf.", "resume.pdf ", "resume.pdf%00.exe"])(
    "refuses %s: only the last extension counts",
    (name) => {
      expect(validateResumeFile(fileOf(name))).toMatch(/^Invalid file type/);
    },
  );

  it("refuses a script extension hidden behind a path", () => {
    expect(validateResumeFile(fileOf("../../etc/passwd.sh"))).toMatch(/^Invalid file type/);
    expect(validateResumeFile(fileOf("C:\\temp\\run.bat"))).toMatch(/^Invalid file type/);
  });

  it("decides on the name, so a PDF-looking type with a wrong extension is still refused", () => {
    const file = new File(["x"], "resume.exe", { type: "application/pdf" });
    expect(validateResumeFile(file)).toMatch(/^Invalid file type/);
  });
});

describe("formatFileSize", () => {
  it.each([
    [0, "0 Bytes"],
    [512, "512 Bytes"],
    [1024, "1 KB"],
    [1536, "1.5 KB"],
    [5 * MB, "5 MB"],
  ])("formats %d bytes as %s", (bytes, label) => {
    expect(formatFileSize(bytes)).toBe(label);
  });
});
