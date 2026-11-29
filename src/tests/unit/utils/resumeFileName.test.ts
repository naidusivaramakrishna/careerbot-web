import { describe, expect, it } from "vitest";
import { resumeFileName } from "@/modules/candidate-features/resume-core/resumeFileName";

describe("resumeFileName: a downloaded resume is named after the person, never the resume id", () => {
  it("joins the words of the name with underscores", () => {
    expect(resumeFileName("pdf", "Ada Lovelace")).toBe("Ada_Lovelace.pdf");
    expect(resumeFileName("docx", "  Ada   King  Lovelace ")).toBe("Ada_King_Lovelace.docx");
  });

  it("keeps only characters that are safe in a file name (no path, no quotes)", () => {
    expect(resumeFileName("pdf", 'Ada/..\\"Lovelace"?*<>|:')).toBe("AdaLovelace.pdf");
    expect(resumeFileName("pdf", "../../etc/passwd")).toBe("etcpasswd.pdf");
    expect(resumeFileName("pdf", "Mary-Jane O'Neil")).toBe("Mary-Jane_ONeil.pdf");
  });

  it("keeps accented letters as plain letters", () => {
    expect(resumeFileName("pdf", "José Núñez")).toBe("Jose_Nunez.pdf");
  });

  it("drops the extension of an uploaded file's name", () => {
    expect(resumeFileName("docx", "Ada Resume.pdf")).toBe("Ada_Resume.docx");
    expect(resumeFileName("pdf", "cv.final.DOCX")).toBe("cvfinal.pdf");
  });

  it("is at most 50 characters before the extension", () => {
    expect(resumeFileName("pdf", "a".repeat(200))).toBe(`${"a".repeat(50)}.pdf`);
  });

  it("takes the first name that gives a usable file name", () => {
    expect(resumeFileName("pdf", undefined, "", "   ", "Ada")).toBe("Ada.pdf");
    expect(resumeFileName("pdf", "విజయ", "Uploaded Resume")).toBe("Uploaded_Resume.pdf"); // no letters survive from the first
    expect(resumeFileName("pdf", "---", "___", "Ada")).toBe("Ada.pdf");
  });

  it.each([[], [undefined], [null], [""], ["***"]])("is plain 'resume' when no name is usable (%j)", (...names) => {
    expect(resumeFileName("pdf", ...(names as Array<string | null | undefined>))).toBe("resume.pdf");
  });
});
