/** AB#2928: the details the "Tailor your summary" popup collects and the AI Writer prompt built from them. */
import { describe, it, expect } from "vitest";
import {
  addSkills,
  buildSummaryPrompt,
  cleanSkill,
  MAX_SKILLS,
  MAX_SKILL_LENGTH,
  summaryDetailsError,
  YEARS_REQUIRED_MESSAGE,
  yearChipText,
  yearsLabel,
  type SummaryDetails,
} from "@/modules/candidate-features/resume-builder/creation/_lib/summaryDetails";

const base: SummaryDetails = { role: "QA Automation Engineer", level: "experienced", years: 4, skills: [] };

describe("yearsLabel / yearChipText", () => {
  it.each([
    [1, "1 year", "1"],
    [4, "4 years", "4"],
    [9, "9 years", "9"],
    [10, "10+ years", "10+"],
    [15, "10+ years", "10+"],
  ])("%d", (n, label, chip) => {
    expect(yearsLabel(n)).toBe(label);
    expect(yearChipText(n)).toBe(chip);
  });
});

describe("summaryDetailsError (what is required)", () => {
  it("needs an experience level", () => {
    expect(summaryDetailsError({ level: null, years: null })).toMatch(/experience/i);
  });
  it("needs the years for Experienced, with the message from the design", () => {
    expect(summaryDetailsError({ level: "experienced", years: null })).toBe(YEARS_REQUIRED_MESSAGE);
    expect(summaryDetailsError({ level: "experienced", years: 0 })).toBe(YEARS_REQUIRED_MESSAGE);
  });
  it("accepts Experienced with years", () => {
    expect(summaryDetailsError({ level: "experienced", years: 3 })).toBeNull();
  });
  it.each(["fresher", "intern"] as const)("does not need years for %s", (level) => {
    expect(summaryDetailsError({ level, years: null })).toBeNull();
  });
});

describe("cleanSkill / addSkills", () => {
  it("collapses whitespace, trims and caps the length", () => {
    expect(cleanSkill("  Rest   Assured ")).toBe("Rest Assured");
    expect(cleanSkill("x".repeat(100))).toHaveLength(MAX_SKILL_LENGTH);
    expect(cleanSkill("   ")).toBe("");
  });

  it("adds one skill, or several split on commas, semicolons and new lines", () => {
    expect(addSkills([], "SQL")).toEqual(["SQL"]);
    expect(addSkills(["SQL"], "Python, Selenium;Java\nCypress")).toEqual(["SQL", "Python", "Selenium", "Java", "Cypress"]);
  });

  it("ignores blanks and duplicates whatever their case", () => {
    expect(addSkills(["SQL"], " , sql, SQL ,Python,,")).toEqual(["SQL", "Python"]);
  });

  it("stops at the maximum", () => {
    const many = Array.from({ length: 20 }, (_, i) => `Skill${i}`).join(",");
    const result = addSkills([], many);
    expect(result).toHaveLength(MAX_SKILLS);
    expect(addSkills(result, "One more")).toHaveLength(MAX_SKILLS);
  });

  it("does not change the list it is given", () => {
    const existing = ["SQL"];
    addSkills(existing, "Python");
    expect(existing).toEqual(["SQL"]);
  });
});

describe("buildSummaryPrompt", () => {
  it("refuses incomplete details", () => {
    expect(() => buildSummaryPrompt({ ...base, years: null })).toThrow(YEARS_REQUIRED_MESSAGE);
    expect(() => buildSummaryPrompt({ ...base, level: null })).toThrow();
  });

  describe("Experienced", () => {
    it("carries the role and the years the user picked, and no other number of years", () => {
      const prompt = buildSummaryPrompt({ ...base, years: 7 });
      expect(prompt).toContain("EXPERIENCED professional");
      expect(prompt).toContain("Target Role: QA Automation Engineer");
      expect(prompt).toContain("Years of Experience: 7 years");
      const numbers = Array.from(prompt.matchAll(/(\d+\+?) years?\b/g)).map((m) => m[1]);
      expect(numbers.length).toBeGreaterThan(0);
      expect(new Set(numbers)).toEqual(new Set(["7"]));
    });

    it("leaves no example figure the model could copy as the user's experience", () => {
      const prompt = buildSummaryPrompt({ ...base, years: 2 });
      expect(prompt).not.toMatch(/\b5\+ years\b/);
      expect(prompt).not.toMatch(/\b(40|35|50|30)%/);
      expect(prompt).not.toMatch(/100K/);
    });

    it("words 1 year and 10+", () => {
      expect(buildSummaryPrompt({ ...base, years: 1 })).toContain("Years of Experience: 1 year\n");
      expect(buildSummaryPrompt({ ...base, years: 10 })).toContain("Years of Experience: 10+ years");
    });
  });

  describe("Fresher and Intern", () => {
    it("Fresher keeps its prompt and never mentions the years", () => {
      const prompt = buildSummaryPrompt({ ...base, level: "fresher", years: 9 });
      expect(prompt).toContain("FRESHER or RECENT GRADUATE");
      expect(prompt).not.toContain("Years of Experience");
      expect(prompt).not.toMatch(/\b9 years\b/);
    });

    it("Intern is written from internships, with no years", () => {
      const prompt = buildSummaryPrompt({ ...base, level: "intern", years: 9 });
      expect(prompt).toContain("INTERN");
      expect(prompt).toContain("Target Role: QA Automation Engineer");
      expect(prompt).not.toContain("Years of Experience");
      expect(prompt).not.toMatch(/\b9 years\b/);
    });
  });

  describe("Skills (optional)", () => {
    it.each(["fresher", "intern", "experienced"] as const)("%s: the given skills are featured and no others named", (level) => {
      const prompt = buildSummaryPrompt({ ...base, level, skills: ["SQL", "Selenium"] });
      expect(prompt).toContain("Skills to feature: SQL, Selenium");
      expect(prompt).toMatch(/do NOT name any other tool/);
    });

    it.each(["fresher", "intern", "experienced"] as const)("%s: without skills the summaries stay general", (level) => {
      const prompt = buildSummaryPrompt({ ...base, level, skills: [] });
      expect(prompt).toContain("Skills: none given");
      expect(prompt).toMatch(/general to the role/);
      expect(prompt).not.toContain("Skills to feature");
    });

    // The example a prompt gives is copied by the model: with no skills given, no example may name a tool.
    const TOOL_NAMES = /\b(React|Node\.js|Angular|Vue|Java|JavaScript|TypeScript|Python|SQL|Selenium|AWS|Azure|Docker|Kubernetes|Figma|Jira|Excel|Salesforce)\b/;
    it.each(["fresher", "intern", "experienced"] as const)("%s: without skills no example names a tool or technology", (level) => {
      const prompt = buildSummaryPrompt({ ...base, role: "Software Engineer", level, skills: [] });
      expect(prompt).not.toMatch(TOOL_NAMES);
    });

    it("Experienced: with skills given, the only tools named are those skills", () => {
      const prompt = buildSummaryPrompt({ ...base, role: "Software Engineer", skills: ["Python"] });
      const named = Array.from(prompt.matchAll(new RegExp(TOOL_NAMES.source, "g"))).map((m) => m[1]);
      expect(new Set(named)).toEqual(new Set(["Python"]));
    });
  });
});
