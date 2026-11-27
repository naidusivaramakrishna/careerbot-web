/**
 * Every skill the user entered is visible in every preview template.
 *
 * Reported on the generated resume: Programming Languages printed an object instead of names and the
 * Testing / Methodologies / Tools / Cloud / Database / Frontend categories were missing. The generated file
 * was fixed in the backend; this checks the on-screen preview templates against the same resume, so the two
 * cannot disagree about what is listed.
 *
 * The resume has the Builder's fixed Programming Languages and Soft Skills categories plus six custom ones. The six custom
 * categories are asserted for every domain: a domain filter must never hide a category the user created. (A fixed category such
 * as Programming Languages is deliberately printed only by the domains whose Skills editor offers it, so it is not asserted.)
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import React from "react";
import type { ResumeData, ResumeStyle } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: {
      fontFamily: "Arial", nameFontSize: "14pt", headingFontSize: "12pt", bodyFontSize: "11pt", lineSpacing: 1.4,
      headingColor: "#111111", bodyColor: "#333333", bold: false, italic: false,
    },
    sectionOrder: ["Skills"],
    categorizedSkills: undefined,
  }),
}));

import Template1 from "@/modules/candidate-features/resume-builder/templates/Template1";
import Template2 from "@/modules/candidate-features/resume-builder/templates/Template2";
import Template3 from "@/modules/candidate-features/resume-builder/templates/Template3";
import Template4 from "@/modules/candidate-features/resume-builder/templates/Template4";
import TemplateOne from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne";
import TemplateTwo from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo";
import TemplateThree from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree";
import TemplateFour from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour";
import TemplateFive from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive";
import { DOMAIN_SKILLS } from "@/modules/candidate-features/resume-core/domainSkills";

afterEach(cleanup);

const CUSTOM: Record<string, string[]> = {
  Testing: ["Selenium", "Playwright", "PyTest"],
  Methodologies: ["Agile", "Scrum"],
  Tools: ["Git", "Postman", "Jira"],
  Cloud: ["Azure DevOps", "AWS"],
  Database: ["MongoDB", "PostgreSQL"],
  Frontend: ["React", "HTML5"],
};
const PROGRAMMING = ["JavaScript", "Python", "Java", "C", "web scraping"];
const SOFT = ["Documentation", "Collaboration"];
const CUSTOM_NAMES = Object.values(CUSTOM).flat();
const ALL = [...PROGRAMMING, ...SOFT, ...CUSTOM_NAMES];

const resume = (): ResumeData => ({
  personalInfo: { fullname: "Harshith Tata", email: "h@example.com", countryCode: "+91", phone: "", location: "", linkedinUrl: "", githubUrl: "", portfolioUrl: "" },
  professionalSummary: { summary: "Software Developer.", targetRole: "" },
  education: [], workExperience: [], projects: [], certifications: [], achievements: [], volunteering: [], references: [],
  internships: [], awards: [], hobbies: [], interests: [], languages: [], publications: [], patents: [],
  skills: ALL,
  categorizedSkills: {
    programming_languages: PROGRAMMING, frameworks: [], soft_skills: SOFT, project_management: [], marketing_sales: [],
    custom_categories: Object.entries(CUSTOM).map(([name, skills], i) => ({ id: `c${i}`, name, skills })),
    hidden_predefined_categories: [], skill_id_map: {},
  },
  customSections: [],
}) as unknown as ResumeData;

const STYLE = {
  fontFamily: "Arial", nameFontSize: "14pt", headingFontSize: "12pt", bodyFontSize: "11pt", lineSpacing: 1.4,
  headingColor: "#111111", bodyColor: "#333333", bold: false, italic: false,
} as unknown as ResumeStyle;

const VARIANTS = ["centered", "left-right", "left-stacked", "classic-formal", "classic", "executive", "slate", "aether", "pillar", "ember"] as const;
const DOMAINS = Object.keys(DOMAIN_SKILLS);
const LEVELS = ["Mid-Level", "Senior-Level"] as const;

const missingFrom = (container: HTMLElement) => {
  const text = (container.textContent ?? "").toLowerCase();
  return ALL.filter((skill) => !text.includes(skill.toLowerCase()));
};

describe("the custom categories are listed by every template, in every domain", () => {
  const DOMAIN_TEMPLATES = [["Template1", Template1], ["Template2", Template2], ["Template3", Template3], ["Template4", Template4]] as const;

  for (const [name, Tpl] of DOMAIN_TEMPLATES) {
    it(`${name}: all six custom categories (every layout, domain and career level)`, () => {
      const failures: string[] = [];
      for (const layoutVariant of VARIANTS) {
        for (const domainFamily of DOMAINS) {
          for (const careerLevel of LEVELS) {
            const { container } = render(
              <Tpl data={resume()} style={STYLE} careerLevel={careerLevel} domainFamily={domainFamily} sectionOrder={["Skills"]} layoutVariant={layoutVariant} />,
            );
            const hidden = missingFrom(container).filter((s) => CUSTOM_NAMES.includes(s));
            if (hidden.length) failures.push(`${layoutVariant}/${domainFamily}/${careerLevel}: ${hidden.join(", ")}`);
            cleanup();
          }
        }
      }
      expect(failures).toEqual([]);
    });
  }

  const LEGACY = [["TemplateOne", TemplateOne], ["TemplateTwo", TemplateTwo], ["TemplateThree", TemplateThree], ["TemplateFour", TemplateFour], ["TemplateFive", TemplateFive]] as const;
  it.each(LEGACY)("%s: every skill", (_name, Tpl) => {
    const { container } = render(<Tpl data={resume()} style={STYLE} />);
    expect(missingFrom(container)).toEqual([]);
  });
});
