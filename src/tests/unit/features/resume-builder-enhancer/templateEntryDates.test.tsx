/**
 * Job and internship dates on every template (the nine, in every layout variant).
 *
 * The AI parser (careerbot-ai PRs #625 and #633) now gives a job with one month-year date the same start and end
 * date, and an internship with no printed dates gets none of its own. The templates always printed
 * "{start} - {end}", so an undated internship showed a lone dash (or ", " / " | " in front of nothing) and a
 * single-date job showed "Oct 2023 - Oct 2023". Education already prints only the dates that exist.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import React from "react";
import type { ResumeData, ResumeStyle } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: { fontFamily: "Arial", bodyFontSize: "12px", lineSpacing: 1.4, bold: false, italic: false },
    sectionOrder: ["Work Experience", "Internships"],
  }),
}));

import TemplateOne from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne";
import TemplateTwo from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo";
import TemplateThree from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree";
import TemplateFour from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour";
import TemplateFive from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive";
import Template1 from "@/modules/candidate-features/resume-builder/templates/Template1";
import Template2 from "@/modules/candidate-features/resume-builder/templates/Template2";
import Template3 from "@/modules/candidate-features/resume-builder/templates/Template3";
import Template4 from "@/modules/candidate-features/resume-builder/templates/Template4";
import { joinDateRange } from "@/modules/candidate-features/resume-builder/templates/_utils/dateRange";

const baseData = {
  personalInfo: { fullname: "", email: "", countryCode: "", phone: "", location: "", linkedinUrl: "", githubUrl: "", portfolioUrl: "" },
  professionalSummary: { summary: "", targetRole: "" },
  education: [], workExperience: [], projects: [], certifications: [], achievements: [],
  volunteering: [], references: [], internships: [], awards: [], hobbies: [], interests: [],
  languages: [], publications: [], patents: [], skills: [],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  customSections: [],
};

const job = (extra: Record<string, unknown>) => ({
  id: "j", company: "Acme", role: "Engineer", location: "", description: "", technologies: [], currentlyWorking: false, ...extra,
});
const intern = (extra: Record<string, unknown>) => ({
  id: "i", company: "Dateless Co", role: "Dev Intern", location: "", description: "", technologies: [], currentlyWorking: false, ...extra,
});

/** Normal dates: must still print "start - end" in every template. */
const dated = {
  ...baseData,
  workExperience: [
    job({ id: "j1", startDate: "Jan 2022", endDate: "Mar 2023" }),
    job({ id: "j2", company: "Beta", role: "Lead", startDate: "Apr 2023", endDate: "", currentlyWorking: true }),
  ],
  internships: [intern({ id: "i1", startDate: "Jun 2022", endDate: "Aug 2022" })],
} as unknown as ResumeData;

/** What the parser now gives: a job with one date (start and end the same)... */
const oneDateJob = {
  ...baseData,
  workExperience: [job({ startDate: "Oct 2023", endDate: "Oct 2023" })],
} as unknown as ResumeData;

/** ...and an internship with no dates at all. */
const undatedInternship = {
  ...baseData,
  internships: [intern({ startDate: "", endDate: "" })],
} as unknown as ResumeData;

const style = {
  fontFamily: "arial", nameFontSize: "20px", headingFontSize: "14px", bodyFontSize: "10px", bold: false, italic: false,
  lineSpacing: "1.2", headingColor: "#111", bodyColor: "#333",
} as unknown as ResumeStyle;

const VARIANTS = ["centered", "left-right", "left-stacked", "classic-formal", "classic", "executive", "slate", "aether", "pillar", "ember"] as const;

const builderTemplates = [
  ["TemplateOne", TemplateOne], ["TemplateTwo", TemplateTwo], ["TemplateThree", TemplateThree],
  ["TemplateFour", TemplateFour], ["TemplateFive", TemplateFive],
] as const;
const previewTemplates = [["Template1", Template1], ["Template2", Template2], ["Template3", Template3], ["Template4", Template4]] as const;

type Make = (data: ResumeData) => React.ReactElement;

const cases: Array<[string, Make]> = [
  ...builderTemplates.map(([name, Tpl]) => [name, (data: ResumeData) => React.createElement(Tpl as never, { data, style })] as [string, Make]),
  ...previewTemplates.flatMap(([name, Tpl]) =>
    VARIANTS.map((variant) => [
      `${name} (${variant})`,
      (data: ResumeData) =>
        React.createElement(Tpl as never, { data, style, sectionOrder: ["Work Experience", "Internships"], layoutVariant: variant }),
    ] as [string, Make]),
  ),
];

/** The text the page shows. The templates inline a <style> block whose CSS text has hyphens of its own. */
const textOf = (element: React.ReactElement) => {
  const { container } = render(element);
  const copy = container.cloneNode(true) as HTMLElement;   // a copy: React owns the nodes in `container`
  copy.querySelectorAll("style").forEach((node) => node.remove());
  return copy.textContent ?? "";
};

afterEach(cleanup);

describe("joinDateRange", () => {
  it("joins two dates with the separator", () => {
    expect(joinDateRange("Jan 2022", "Mar 2023", "–")).toBe("Jan 2022 – Mar 2023");
    expect(joinDateRange("Jan 2022", "Present", "—")).toBe("Jan 2022 — Present");
  });

  it("prints only the date that exists", () => {
    expect(joinDateRange("Jan 2022", "", "–")).toBe("Jan 2022");
    expect(joinDateRange("", "Mar 2023", "–")).toBe("Mar 2023");
  });

  it("prints one date when start and end are the same", () => {
    expect(joinDateRange("Oct 2023", "Oct 2023", "–")).toBe("Oct 2023");
  });

  it("prints nothing when there are no dates, even with a leading separator", () => {
    expect(joinDateRange("", "", "–")).toBe("");
    expect(joinDateRange("  ", "", "–", ", ")).toBe("");
  });

  it("puts the leading separator in front of a range that exists", () => {
    expect(joinDateRange("Jan 2022", "Mar 2023", "-", ", ")).toBe(", Jan 2022 - Mar 2023");
    expect(joinDateRange("Jan 2022", "Mar 2023", "–", "| ")).toBe("| Jan 2022 – Mar 2023");
  });
});

describe.each(cases)("%s", (_name, make) => {
  it("still prints normal dates as a range, and a current job as 'start - Present'", () => {
    const text = textOf(make(dated));

    expect(text).toMatch(/Jan 2022\s*[–—-]\s*Mar 2023/);
    expect(text).toMatch(/Apr 2023\s*[–—-]\s*(Present|Current)/);
    expect(text).toMatch(/Jun 2022\s*[–—-]\s*Aug 2022/);
  });

  it("prints a one-date job's date once, not as 'Oct 2023 - Oct 2023'", () => {
    const text = textOf(make(oneDateJob));

    expect(text.match(/Oct 2023/g)).toHaveLength(1);
    expect(text).not.toMatch(/Oct 2023\s*[–—-]\s*Oct 2023/);
  });

  it("leaves no dash, bar or comma behind for an internship with no dates", () => {
    const text = textOf(make(undatedInternship));

    expect(text).toContain("Dev Intern");
    expect(text).not.toMatch(/[–—-]/);
    expect(text).not.toMatch(/\|/);
    expect(text).not.toMatch(/Dev Intern\s*,/);
  });
});
