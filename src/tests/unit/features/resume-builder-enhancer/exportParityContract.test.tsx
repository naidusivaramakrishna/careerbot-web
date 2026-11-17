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
import { createHash } from "node:crypto";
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
// Same matcher as the capture script: "Oct 2023", a bare year, or Present/Current, alone or as "a - b". A year is bounded
// by digits ("12345" holds none), a word by the lower-case letters that would continue it ("Presentation" holds no
// "Present"). Not by \b: a template's text runs words together ("DeveloperOct 2023"), and \b would miss those dates.
const DATE_PART =
  "(?:[A-Z][a-z]{2} [0-9]{4}(?![0-9])|(?<![0-9])[0-9]{4}(?![0-9])|Present(?![a-z])|Current(?![a-z]))";
const GAP = "[ \\t\\r\\n\\u00a0]*"; // spaces spelled out, as in the script: Python and JS disagree on \s
const DATE_RE = new RegExp(`${DATE_PART}(?:${GAP}[-–—]${GAP}${DATE_PART})?`, "g");
// The preview says "Current" where the download says "Present"; both mean the same, so compare them as one word.
const normaliseDate = (text: string) => text.replace(new RegExp(`${GAP}[-–—]${GAP}`, "g"), " - ").replace(/Current$/, "Present");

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
    const PARSER_SPELLING: Record<string, string> = { startDate: "start_date", endDate: "end_date", currentlyWorking: "is_current" };
    const inParserSpelling = (entry: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(entry).map(([key, value]) => [PARSER_SPELLING[key] ?? key, value]));
    const byId = new Map(cases.map((c) => [c.id, c]));
    for (const [ai, builder] of twins) {
      expect(byId.get(ai), ai).toBeDefined();
      // The same entry, key for key, only spelled the parser's way: so any difference in print comes from the spelling.
      expect(byId.get(ai)?.entry, `${ai} is ${builder} in the parser's spelling`).toEqual(inParserSpelling(byId.get(builder)?.entry ?? {}));
      // Production normalises both spellings before rendering, so the two must print the same.
      expect(byId.get(ai)?.download, ai).toEqual(byId.get(builder)?.download);
    }
  });

  // Both spellings carry the same value in these cases. When they differ, the preview takes the parser's key
  // (resumeMappers.ts) and the download the key that comes later in the entry (careerbot-api _normalize_experience); that
  // rule predates this PR and is not covered here.
  it("covers a saved entry that holds both spellings at once (the parser's keys kept next to the builder's)", () => {
    const pairs = [["startDate", "start_date"], ["endDate", "end_date"], ["currentlyWorking", "is_current"], ["technologies", "tech_stack"]];
    for (const id of ["mixed_spellings_job", "mixed_spellings_current_internship"]) {
      const entry = cases.find((c) => c.id === id)?.entry;
      expect(entry, id).toBeDefined();
      for (const [builderKey, parserKey] of pairs) {
        expect(Object.keys(entry ?? {}), `${id} has ${builderKey} and ${parserKey}`).toEqual(expect.arrayContaining([builderKey, parserKey]));
      }
    }
  });

  it("finds a date only where it stands on its own (no year inside a longer number, no Present inside a word)", () => {
    expect(datesIn("12345 Presentation Currently")).toEqual([]);
    expect(datesIn("DeveloperOct 2023 | Jan 2019 – Present")).toEqual(["Oct 2023", "Jan 2019 - Present"]);
    expect(datesIn("Oct 2023remote 2019 – 2020")).toEqual(["Oct 2023", "2019 - 2020"]);
  });

  it("also covers year-only dates, a current job with no start date, and a lone start or end date", () => {
    const ids = cases.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining([
      "year_only_range", "same_year_only", "current_without_start", "end_date_only", "start_date_only_internship",
    ]));
  });
});

// The checksum the capture script writes (scripts/capture_export_parity_contract.py, `contents_hash`): sha256 of the
// canonical JSON (sorted keys, no spaces) of the backend provenance and every case's id, section, entry and download.
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((k) => `${JSON.stringify(k)}:${canonical(record[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
};
const contentsHash = () => createHash("sha256").update(canonical({
  backend: contract.backend,
  cases: cases.map(({ id, section, entry, download }) => ({ id, section, entry, download })),
}), "utf8").digest("hex");

describe("the fixture was captured, not edited by hand", () => {
  // What this protects, and what it cannot. The values in the fixture are what the preview is held to, so the risk is a
  // value changed by hand (a download edited so a preview test passes, or the provenance flags flipped). The capture
  // script stamps a checksum of the contents, so an accidental or partial hand edit fails here, in CI, on every PR.
  // It is not a signature: someone who edits on purpose can recompute it. Nor can it prove the backend still prints
  // these values (this repo cannot run careerbot-api). Both are checked by
  //   python scripts/capture_export_parity_contract.py <careerbot-api checkout> --check
  // which renders every case with the backend again, checks this checksum, and checks that the recorded commit exists and
  // is merged into develop2; it exits non-zero otherwise. Nothing in CI runs it. Whenever the backend export changes,
  // merge the backend PR into develop2 first and then capture again.
  it("its checksum matches its contents (capture again with the script instead of editing it)", () => {
    expect(contract.integrity?.sha256).toBe(contentsHash());
  });

  it("was captured from a clean checkout of the backend's develop2", () => {
    // A capture from a feature branch fails here, which is how "backend merged into develop2 first" applies to every
    // later capture too. Merged is all it shows: whether that backend is deployed is not visible from a checkout.
    expect(contract.backend?.dirty).toBe(false);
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
