import { describe, it, expect } from "vitest";
import { normalizeForEditor, toSectionItems } from "@/app/(jobs)/jobmatch/_components/analysis/sectionItems";

describe("normalizeForEditor", () => {
  it("moves the parser's certification keys into the editor's fields", () => {
    const out = normalizeForEditor("certifications", [
      { full_name: "Advanced NLP", issuing_organization: "NPTEL", year: "2024", id: "c1" },
    ]);
    expect(out).toEqual([{ id: "c1", name: "Advanced NLP", issuedBy: "NPTEL", year: "2024" }]);
  });

  it("puts a plain string into the main field", () => {
    expect(normalizeForEditor("certifications", ["Paramount Auto Bay Services"]))
      .toEqual([{ name: "Paramount Auto Bay Services", issuedBy: "", year: "" }]);
    expect(normalizeForEditor("languages", ["Tamil"])).toEqual([{ language: "Tamil", proficiency: "" }]);
  });

  it("is idempotent and leaves sections without a spec untouched", () => {
    const once = normalizeForEditor("certifications", [{ full_name: "X", issuer: "Y" }]);
    expect(normalizeForEditor("certifications", once)).toEqual(once);
    const edu = [{ degree: "B.Tech" }];
    expect(normalizeForEditor("education", edu)).toBe(edu);
    expect(normalizeForEditor("summary", "text")).toBe("text");
  });

  it("sends the same text to the backend before and after normalizing", () => {
    const raw = [{ full_name: "Advanced NLP", issuing_organization: "NPTEL", year: "2024" }];
    expect(toSectionItems("certifications", normalizeForEditor("certifications", raw)))
      .toEqual(toSectionItems("certifications", raw));
  });
});

describe("toSectionItems", () => {
  it("keeps string items (hobbies, skills) unchanged", () => {
    expect(toSectionItems("hobbies", ["Cricket", "Photography"])).toEqual(["Cricket", "Photography"]);
  });

  it("folds education fields into readable text instead of blanks", () => {
    const out = toSectionItems("education", [
      { degree: "B.Tech", branch: "Computer Science", school: "IIT Delhi", startDate: "2019", endDate: "2023", grade: "8.5 CGPA" },
    ]);
    expect(out).toEqual([
      { title: "B.Tech – Computer Science", description: "IIT Delhi · 2019 – 2023 · 8.5 CGPA" },
    ]);
  });

  it("accepts the alternate education keys the parser produces", () => {
    const out = toSectionItems("education", [{ qualification: "MBA", institution: "XLRI", year: "2021" }]);
    expect(out).toEqual([{ title: "MBA", description: "XLRI · 2021" }]);
  });

  it("builds experience from role, company, dates, location and description", () => {
    const out = toSectionItems("experience", [
      { role: "Data Analyst", company: "Acme", startDate: "2022", endDate: "2024", location: "Pune", description: "Built dashboards" },
    ]);
    expect(out).toEqual([
      { title: "Data Analyst – Acme", description: "2022 – 2024 · Pune\nBuilt dashboards" },
    ]);
  });

  it("joins array descriptions (parsed bullets) with newlines", () => {
    const out = toSectionItems("experience", [{ role: "Dev", company: "X", description: ["one", "two"] }]);
    expect(out[0]).toEqual({ title: "Dev – X", description: "one\ntwo" });
  });

  it("includes technologies and link for projects", () => {
    const out = toSectionItems("projects", [
      { title: "Fault Detection", description: "CV model", technologies: "Python, OpenCV", link: "https://x.dev" },
    ]);
    expect(out).toEqual([
      { title: "Fault Detection", description: "CV model\nTechnologies: Python, OpenCV\nhttps://x.dev" },
    ]);
  });

  it("maps certifications and languages", () => {
    expect(toSectionItems("certifications", [{ name: "AWS SAA", issuedBy: "Amazon", year: "2023" }]))
      .toEqual([{ title: "AWS SAA", description: "Issued by Amazon · 2023" }]);
    expect(toSectionItems("languages", [{ language: "English", proficiency: "Fluent" }]))
      .toEqual([{ title: "English", description: "Fluent" }]);
  });

  it("reads the alternate certification keys the preview template reads", () => {
    const out = toSectionItems("certifications", [
      { course_name: "Full Stack Python Development", institution: "Live Tech Institute", completion_date: "2025" },
      { program: "Crash Course on Java", provider: "Coursera", issued_date: "2023" },
      "Plain string certification",
    ]);
    expect(out).toEqual([
      { title: "Full Stack Python Development", description: "Issued by Live Tech Institute · 2025" },
      { title: "Crash Course on Java", description: "Issued by Coursera · 2023" },
      "Plain string certification",
    ]);
  });

  it("reads the parser's own certification keys (full_name, issuing_organization)", () => {
    expect(toSectionItems("certifications", [
      { full_name: "NPTEL-Introduction To Internet Of Things", issuing_organization: "NPTEL", year: "2023" },
    ])).toEqual([{ title: "NPTEL-Introduction To Internet Of Things", description: "Issued by NPTEL · 2023" }]);
  });

  it("includes project dates and joins a technologies array", () => {
    const out = toSectionItems("projects", [
      { projectName: "Analytics", summary: "KNN model", technologies: ["Python", "Pandas"], startDate: "Apr 2025", endDate: "Present" },
    ]);
    expect(out).toEqual([
      { title: "Analytics", description: "Apr 2025 – Present\nKNN model\nTechnologies: Python, Pandas" },
    ]);
  });

  it("treats a reference's `title` as a job title, not the entry title", () => {
    const out = toSectionItems("references", [{ name: "John Smith", title: "Manager", company: "Google", email: "j@x.com" }]);
    expect(out).toEqual([{ title: "John Smith", description: "Manager · Google · j@x.com" }]);
  });

  it("keeps title/description items (achievements, custom sections) as they are", () => {
    expect(toSectionItems("achievements", [{ title: "Hackathon winner", description: "1st place" }]))
      .toEqual([{ title: "Hackathon winner", description: "1st place" }]);
    expect(toSectionItems("custom_1", [{ value: "Anything" }])).toEqual([{ title: "Anything", description: "" }]);
  });

  it("sends a text section such as the summary as one string", () => {
    expect(toSectionItems("summary", "  Motivated engineer. ")).toEqual(["Motivated engineer."]);
  });

  it("drops completely empty entries and handles non-array input", () => {
    expect(toSectionItems("education", [{ degree: "", school: "" }, {}])).toEqual([]);
    expect(toSectionItems("projects", null)).toEqual([]);
    expect(toSectionItems("summary", "   ")).toEqual([]);
  });
});
