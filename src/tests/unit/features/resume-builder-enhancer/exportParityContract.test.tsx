/**
 * The builder preview and careerbot-api's PDF/DOCX download must print the same job date and Technologies.
 *
 * The download is built by careerbot-api, so this repo cannot call it. Instead, `export_parity_contract.json` holds what
 * the backend's real generate_pdf and generate_docx printed for a set of saved-resume entries (captured by
 * scripts/capture_export_parity_contract.py, with the backend branch and commit it came from), and this test holds every
 * template to those values. If the preview rule changes here, or the backend export changes and the fixture is captured
 * again, a mismatch fails this test instead of reaching users as a preview that disagrees with the download.
 *
 * Dates are checked on all nine templates. Technologies are checked on the four preview templates (Template1 to
 * Template4): the builder's editing templates (TemplateOne to TemplateFive) never print a job's technologies.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import React from "react";
import contract from "@/tests/mocks/resume/fixtures/export_parity_contract.json";
import type { ResumeData, ResumeStyle } from "@/app/(resume)/builder/creation/_context/ResumeContext";

vi.mock("@/app/(resume)/builder/creation/_context/ResumeContext", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: { fontFamily: "Arial", bodyFontSize: "12px", lineSpacing: 1.4, bold: false, italic: false },
    sectionOrder: ["Work Experience", "Internships"],
  }),
}));

import TemplateOne from "@/app/(resume)/builder/creation/_components/templates/TemplateOne";
import TemplateTwo from "@/app/(resume)/builder/creation/_components/templates/TemplateTwo";
import TemplateThree from "@/app/(resume)/builder/creation/_components/templates/TemplateThree";
import TemplateFour from "@/app/(resume)/builder/creation/_components/templates/TemplateFour";
import TemplateFive from "@/app/(resume)/builder/creation/_components/templates/TemplateFive";
import Template1 from "@/app/(resume)/templates/Template1";
import Template2 from "@/app/(resume)/templates/Template2";
import Template3 from "@/app/(resume)/templates/Template3";
import Template4 from "@/app/(resume)/templates/Template4";
import { mapParserOutputToBuilderData } from "@/utils/resumeMappers";

type Case = {
  id: string;
  section: "workExperience" | "internships";
  entry: Record<string, unknown>;
  download: { dates: string[]; technologies: string[] };
};
const cases = contract.cases as unknown as Case[];

const STACK_NAMES = ["ParserStackAlpha", "UserStackBeta"];
// Same matcher as the capture script: "Oct 2023", a bare year, or Present/Current, alone or as "a - b".
const DATE_PART = "(?:[A-Z][a-z]{2} \\d{4}|\\d{4}|Present|Current)";
const DATE_RE = new RegExp(`${DATE_PART}(?:\\s*[-–—]\\s*${DATE_PART})?`, "g");
// The preview says "Current" where the download says "Present"; both mean the same, so compare them as one word.
const normaliseDate = (text: string) => text.replace(/\s*[-–—]\s*/g, " - ").replace(/Current$/, "Present");

const baseData = {
  personalInfo: { fullname: "", email: "", countryCode: "", phone: "", location: "", linkedinUrl: "", githubUrl: "", portfolioUrl: "" },
  professionalSummary: { summary: "", targetRole: "" },
  education: [], workExperience: [], projects: [], certifications: [], achievements: [],
  volunteering: [], references: [], internships: [], awards: [], hobbies: [], interests: [],
  languages: [], publications: [], patents: [], skills: [],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  customSections: [],
};
const style = {
  fontFamily: "arial", nameFontSize: "20px", headingFontSize: "14px", bodyFontSize: "10px", bold: false, italic: false,
  lineSpacing: "1.2", headingColor: "#111", bodyColor: "#333",
} as unknown as ResumeStyle;

const dataFor = (c: Case) => {
  // The mapper is what turns a saved entry into the builder's data, on every load of a saved resume.
  const mapped = mapParserOutputToBuilderData({ [c.section === "workExperience" ? "experience" : "internships"]: [c.entry] });
  return { ...baseData, ...mapped } as unknown as ResumeData;
};

const textOf = (element: React.ReactElement) => {
  const { container } = render(element);
  const copy = container.cloneNode(true) as HTMLElement;   // a copy: React owns the nodes in `container`
  copy.querySelectorAll("style").forEach((node) => node.remove());
  return copy.textContent ?? "";
};

const datesIn = (text: string) => (text.match(DATE_RE) ?? []).map(normaliseDate);
const stacksIn = (text: string) => STACK_NAMES.filter((name) => text.includes(name));

const builderTemplates = [
  ["TemplateOne", TemplateOne], ["TemplateTwo", TemplateTwo], ["TemplateThree", TemplateThree],
  ["TemplateFour", TemplateFour], ["TemplateFive", TemplateFive],
] as const;
const previewTemplates = [["Template1", Template1], ["Template2", Template2], ["Template3", Template3], ["Template4", Template4]] as const;

type Make = (data: ResumeData) => React.ReactElement;
const builder: Array<[string, Make]> = builderTemplates.map(([name, Tpl]) => [
  name, (data: ResumeData) => React.createElement(Tpl as never, { data, style }),
]);
const preview: Array<[string, Make]> = previewTemplates.map(([name, Tpl]) => [
  name,
  (data: ResumeData) => React.createElement(Tpl as never, { data, style, sectionOrder: ["Work Experience", "Internships"], layoutVariant: "centered" }),
]);

afterEach(cleanup);

describe("the fixture itself", () => {
  it("was captured from the backend's real export, and says from which branch and commit", () => {
    expect(contract.backend).toMatchObject({ repo: "careerbot-api" });
    expect(contract.backend?.commit).toMatch(/^[0-9a-f]{7,40}$/);
    expect(cases.every((c) => c.download && Array.isArray(c.download.dates))).toBe(true);
  });

  it("covers the cases that used to differ: one date, cleared Technologies and edited Technologies", () => {
    const ids = cases.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining([
      "one_date_job", "one_date_internship", "undated_internship", "cleared_technologies_job", "edited_technologies",
    ]));
  });

  it("covers the AI parser's own spelling (start_date, end_date, is_current, tech_stack) as well as the builder's", () => {
    const twins: Array<[string, string]> = [
      ["ai_one_date_job", "one_date_job"], ["ai_one_date_internship", "one_date_internship"],
      ["ai_normal_range_job", "normal_range_job"], ["ai_current_job", "current_job"],
      ["ai_undated_internship", "undated_internship"], ["ai_fresh_tech_stack", "fresh_parse_tech_stack"],
    ];
    const byId = new Map(cases.map((c) => [c.id, c]));
    for (const [ai, builder] of twins) {
      expect(byId.get(ai), ai).toBeDefined();
      // Production normalises both spellings before rendering, so the two must print the same.
      expect(byId.get(ai)?.download, ai).toEqual(byId.get(builder)?.download);
      expect(Object.keys(byId.get(ai)?.entry ?? {}).some((k) => k.includes("_")), `${ai} uses snake_case keys`).toBe(true);
    }
  });

  it("also covers year-only dates, a current job with no start date, and a lone start or end date", () => {
    const ids = cases.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining([
      "year_only_range", "same_year_only", "current_without_start", "end_date_only", "start_date_only_internship",
    ]));
  });
});

describe("release order", () => {
  // The preview in this PR only matches the download once careerbot-api's export fix is on develop2, so this fixture must
  // come from a clean checkout of the backend's develop2. These two tests fail until the backend PR is merged and the
  // fixture is captured again (python scripts/capture_export_parity_contract.py <careerbot-api checkout on develop2>).
  //
  // This is a reminder, NOT a merge lock: the Frontend CI unit-test job is advisory, and a value in a JSON file can be
  // edited by hand. Keep the PR in Draft until the backend PR is merged, capture again, and merge only with these green.
  // Merging while they are red would leave them red on the base branch, where the new-failure gate ignores them.
  it("the fixture was captured from a clean checkout", () => {
    expect(contract.backend?.dirty).toBe(false);
  });

  it("the backend export fix is on develop2 (merge the careerbot-api PR first, then capture again)", () => {
    expect(contract.backend?.on_develop2).toBe(true);
  });
});

describe.each(cases)("$id", (c) => {
  describe.each([...builder, ...preview])("%s prints the same date as the download", (_name, make) => {
    it("matches", () => {
      expect(datesIn(textOf(make(dataFor(c))))).toEqual(c.download.dates);
    });
  });

  describe.each(preview)("%s prints the same Technologies as the download", (_name, make) => {
    it("matches", () => {
      expect(stacksIn(textOf(make(dataFor(c))))).toEqual(c.download.technologies);
    });
  });
});
