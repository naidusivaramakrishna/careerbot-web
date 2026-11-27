/**
 * One compact test per resume field: what the parser sends is what the builder
 * gets (positive), odd or missing input never crashes or invents data
 * (negative), and hostile text stays inert text (security).
 */
import { describe, it, expect } from "vitest";
import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/resumeMappers";

const FULL = {
  contact: { name: "Asha Rao", email: "asha@x.com", phone: "9876543210", location: "Hyderabad" },
  social_links: { linkedin: "linkedin.com/in/asha", github: "github.com/asha", portfolio: "asha.dev" },
  summary: "Cloud engineer.",
  experience: [
    { title: "Engineer", company: "Acme", start_date: "2022-01", end_date: "2024-03", description: ["Built X", "Ran Y"] },
  ],
  education: [{ degree: "B.Tech", institution: "RVR", start_date: "2022", end_date: "2026", cgpa: "8.7" }],
  projects: [{ title: "Netflix Clone", description: "React app", technologies: ["React"] }],
  certifications: [{ name: "AWS SAA", issuer: "Amazon", year: "2024" }],
  languages: [{ name: "English", proficiency: "Fluent" }],
  awards: [{ title: "Best Intern", issuer: "AICTE" }],
  soft_skills: ["Teamwork"],
  achievements: ["Won hackathon"],
  hobbies: ["Chess"],
};

describe("every resume field is carried over (positive)", () => {
  const out = mapParserOutputToBuilderData(FULL);

  it("personal info", () => {
    expect(out.personalInfo).toMatchObject({
      fullname: "Asha Rao",
      email: "asha@x.com",
      phone: "9876543210",
      location: "Hyderabad",
      linkedinUrl: "linkedin.com/in/asha",
      githubUrl: "github.com/asha",
      portfolioUrl: "asha.dev",
    });
  });

  it("professional summary", () => {
    expect(out.professionalSummary?.summary).toBe("Cloud engineer.");
  });

  it("work experience: company, role, dates and bullets", () => {
    expect(out.workExperience?.[0]).toMatchObject({
      company: "Acme",
      role: "Engineer",
      startDate: "2022-01",
      endDate: "2024-03",
      currentlyWorking: false,
    });
    expect(out.workExperience?.[0].description).toContain("Built X");
    expect(out.workExperience?.[0].description).toContain("Ran Y");
  });

  it("education: school, degree and score", () => {
    expect(out.education?.[0]).toMatchObject({ school: "RVR", degree: "B.Tech", scoreType: "CGPA", scoreValue: "8.7" });
  });

  it("projects: title, description and technologies", () => {
    expect(out.projects?.[0]).toMatchObject({ title: "Netflix Clone", description: "React app", technologies: ["React"] });
  });

  it("certifications: name, issuer and year", () => {
    expect(out.certifications?.[0]).toMatchObject({ name: "AWS SAA", issuer: "Amazon", year: "2024" });
  });

  it("languages, awards, achievements and hobbies", () => {
    expect(out.languages?.[0]).toMatchObject({ name: "English", proficiency: "Fluent" });
    expect(out.awards?.[0]).toMatchObject({ title: "Best Intern", issuedBy: "AICTE" });
    expect(out.achievements?.[0]).toMatchObject({ title: "Won hackathon" });
    expect(out.hobbies?.[0]).toMatchObject({ name: "Chess" });
  });

  it("soft skills", () => {
    expect(out.skills).toContain("Teamwork");
  });

  it("camelCase fields from an enhanced resume map the same way", () => {
    const enhanced = mapParserOutputToBuilderData({
      personalInfo: { fullname: "Asha Rao", email: "asha@x.com", countryCode: "+44" },
      professionalSummary: { summary: "Cloud engineer." },
    });
    expect(enhanced.personalInfo).toMatchObject({ fullname: "Asha Rao", email: "asha@x.com", countryCode: "+44" });
  });
});

describe("missing or wrong input (negative)", () => {
  it.each([null, undefined, "text", 42, [], {}])("maps %j to empty sections without throwing", (input) => {
    const out = mapParserOutputToBuilderData(input);
    expect(out.personalInfo?.fullname).toBe("");
    expect(out.workExperience).toEqual([]);
    expect(out.education).toEqual([]);
    expect(out.projects).toEqual([]);
    expect(out.certifications).toEqual([]);
    expect(out.customSections).toEqual([]);
  });

  it("falls back to +91 when no country code is given", () => {
    expect(mapParserOutputToBuilderData({ contact: { phone: "9876543210" } }).personalInfo?.countryCode).toBe("+91");
  });

  it("drops entries that carry no content instead of showing blank cards", () => {
    const out = mapParserOutputToBuilderData({
      experience: [{ title: "", company: "" }],
      projects: [{}],
      certifications: [{ name: "  " }],
      languages: [""],
    });
    expect(out.workExperience).toEqual([]);
    expect(out.projects).toEqual([]);
    expect(out.certifications).toEqual([]);
    expect(out.languages).toEqual([]);
  });

  it("ignores a section that is the wrong type", () => {
    const out = mapParserOutputToBuilderData({ experience: "not a list", education: 7, projects: { a: 1 }, languages: null });
    expect(out.workExperience).toEqual([]);
    expect(out.education).toEqual([]);
    expect(out.projects).toEqual([]);
    expect(out.languages).toEqual([]);
  });

  it("does not turn an unknown end date into Present", () => {
    const out = mapParserOutputToBuilderData({ experience: [{ title: "Dev", company: "Acme", start_date: "2022-01" }] });
    expect(out.workExperience?.[0].endDate).toBe("");
    expect(out.workExperience?.[0].currentlyWorking).toBe(false);
  });

  it("trims padding and turns numbers into text", () => {
    const out = mapParserOutputToBuilderData({ contact: { name: "  Asha Rao  ", phone: 9876543210 } });
    expect(out.personalInfo?.fullname).toBe("Asha Rao");
    expect(out.personalInfo?.phone).toBe("9876543210");
  });
});

describe("hostile or extreme input (security)", () => {
  it("keeps markup as plain text and does not run or strip it", () => {
    const out = mapParserOutputToBuilderData({
      contact: { name: "<script>alert(1)</script>Asha" },
      summary: "<img src=x onerror=alert(1)>",
    });
    expect(out.personalInfo?.fullname).toBe("<script>alert(1)</script>Asha");
    expect(out.professionalSummary?.summary).toBe("<img src=x onerror=alert(1)>");
  });

  it("does not pollute Object.prototype through a __proto__ key", () => {
    const hostile = JSON.parse('{"__proto__":{"polluted":"yes"},"contact":{"__proto__":{"polluted":"yes"},"name":"A"}}');
    mapParserOutputToBuilderData(hostile);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("does not print function source when a field arrives as a function", () => {
    const out = mapParserOutputToBuilderData({ contact: { name: () => "x", email: function leak() {} } });
    expect(out.personalInfo?.fullname).toBe("");
    expect(out.personalInfo?.email).toBe("");
  });

  it("copes with a very long value and a large list", () => {
    const long = "A".repeat(200_000);
    const many = Array.from({ length: 2000 }, (_, i) => ({ name: `Cert ${i}`, issuer: "X" }));
    const out = mapParserOutputToBuilderData({ summary: long, certifications: many });
    expect(out.professionalSummary?.summary).toHaveLength(200_000);
    expect(out.certifications).toHaveLength(2000);
  });

  it("a circular reference in an unused field does not break the mapping", () => {
    const loop: Record<string, unknown> = { name: "Asha" };
    loop.self = loop;
    expect(() => mapParserOutputToBuilderData({ contact: loop })).not.toThrow();
  });
});
