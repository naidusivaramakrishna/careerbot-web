/**
 * A section the user renamed ("Rename" in a section's menu) shows its new name as the heading in the preview, in every
 * template the builder previews with. Sending the names with the download (section_titles) is part 2's change
 * (feature/resume-builder-section-menu) and careerbot-api #898's; this file covers the preview templates only.
 *
 * Each template is rendered with data in every section; the headings it draws are read from a default render (no names),
 * and the same render with a name for every section must have a new heading in place of each of them.
 */
import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { ResumeData, ResumeStyle } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: { fontFamily: "Arial", bodyFontSize: "12px", lineSpacing: 1.4, bold: false, italic: false },
    sectionOrder: ALL_SECTIONS,
  }),
}));

const ALL_SECTIONS = vi.hoisted(() => [
  "Professional Summary", "Skills", "Work Experience", "Education", "Projects", "Internships", "Certifications",
  "Achievements", "Awards", "Volunteering", "Hobbies", "Interests", "Languages", "Publications", "References", "Hobby Club",
]);

import { customHeading, headingFor, sectionTitleOf } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionTitles";
import TemplateOne from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne";
import TemplateTwo from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo";
import TemplateThree from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree";
import TemplateFour from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour";
import TemplateFive from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive";
import Template2 from "@/modules/candidate-features/resume-builder/templates/Template2";
import Template3 from "@/modules/candidate-features/resume-builder/templates/Template3";
import Template4 from "@/modules/candidate-features/resume-builder/templates/Template4";

const style = {
  fontFamily: "arial", nameFontSize: "20px", headingFontSize: "14px", bodyFontSize: "10px", bold: false, italic: false,
  lineSpacing: "1.2", headingColor: "#111", bodyColor: "#333",
} as unknown as ResumeStyle;

const entry = (extra: Record<string, unknown>) => ({ id: `id-${Math.random().toString(36).slice(2)}`, ...extra });
const data = {
  personalInfo: { fullname: "Ada Lovelace", email: "ada@example.com", countryCode: "+91", phone: "9876543210", location: "Pune", linkedinUrl: "", githubUrl: "", portfolioUrl: "" },
  professionalSummary: { summary: "Engineer with a love of analytical engines.", targetRole: "Software Engineer" },
  education: [entry({ institution: "Pune University", degree: "BSc", fieldOfStudy: "Mathematics", startDate: "2015", endDate: "2019", gpa: "8.5", cgpa: "8.5" })],
  workExperience: [entry({ company: "Analytical Engines Ltd", position: "Programmer", jobTitle: "Programmer", location: "London", startDate: "2020-01", endDate: "2022-01", description: "Wrote the first program.", bullets: ["Wrote the first program."] })],
  projects: [entry({ name: "Difference Engine", title: "Difference Engine", description: "A mechanical calculator.", technologies: ["Brass"], startDate: "2021", endDate: "2022" })],
  internships: [entry({ company: "Royal Society", position: "Intern", role: "Intern", startDate: "2019-06", endDate: "2019-08", description: "Assisted research." })],
  certifications: [entry({ name: "Analytical Certified", issuer: "Royal Society", issueDate: "2021-05", date: "2021-05" })],
  achievements: [entry({ title: "First programmer", description: "Wrote the first algorithm." })],
  awards: [entry({ title: "Royal Medal", issuer: "Royal Society", date: "2020", description: "For services to mathematics." })],
  volunteering: [entry({ organization: "Math Club", role: "Mentor", startDate: "2018", endDate: "2019", description: "Taught maths." })],
  hobbies: [entry({ name: "Chess" })],
  interests: [entry({ name: "Astronomy" })],
  languages: [entry({ language: "English", name: "English", proficiency: "Native" })],
  publications: [entry({ title: "Notes on the Engine", publisher: "Taylor", date: "1843", description: "Translation and notes." })],
  references: [entry({ name: "Charles Babbage", relationship: "Mentor", email: "cb@example.com", phone: "123" })],
  skills: ["Python", "Mathematics"],
  categorizedSkills: { programming_languages: ["Python"], custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  customSections: [{ id: "cs1", sectionName: "Hobby Club", fields: [{ id: "f1", fieldName: "Club", fieldType: "text", value: "Chess club" }] }],
} as unknown as ResumeData;

const builderTemplates = [
  ["TemplateOne", TemplateOne], ["TemplateTwo", TemplateTwo], ["TemplateThree", TemplateThree],
  ["TemplateFour", TemplateFour], ["TemplateFive", TemplateFive],
] as const;
const domainTemplates = [["Template2", Template2], ["Template3", Template3], ["Template4", Template4]] as const;

const textOf = (element: React.ReactElement) => {
  const { container } = render(element);
  const copy = container.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("style").forEach((node) => node.remove());
  const headings = Array.from(copy.querySelectorAll("h1, h2, h3, h4")).map((h) => (h.textContent ?? "").trim());
  cleanup();
  return { headings, text: copy.textContent ?? "" };
};

const RENAMES: Record<string, string> = Object.fromEntries(ALL_SECTIONS.map((name) => [name, `Renamed ${name}`]));

afterEach(cleanup);

describe.each(builderTemplates)("%s (builder preview)", (_name, Template) => {
  const Tpl = Template as unknown as React.ComponentType<Record<string, unknown>>;
  const render_ = (titles?: Record<string, string>) =>
    textOf(<Tpl data={data} style={style} sectionOrder={ALL_SECTIONS} sectionTitles={titles} />);

  it("draws a section's new name as its heading, in capitals, in place of the default one", () => {
    const plain = render_();
    const drawn = plain.headings.filter((h) => /^[A-Z][A-Z &/]+$/.test(h) && h !== "ADA LOVELACE");
    expect(drawn.length).toBeGreaterThanOrEqual(8);                     // the data really fills the template
    const renamed = render_(RENAMES);
    for (const heading of drawn) {
      expect(renamed.headings, `${heading} was not renamed`).not.toContain(heading);
    }
    expect(renamed.headings.filter((h) => h.startsWith("RENAMED ")).length).toBeGreaterThanOrEqual(drawn.length);
    // the content is untouched
    expect(renamed.text).toContain("Wrote the first program");
  });

  it("renames one section and leaves the others as they were", () => {
    const plain = render_();
    const renamed = render_({ "Work Experience": "Career History" });
    // each template names the section its own way: "EXPERIENCE", "WORK EXPERIENCE", "PROFESSIONAL EXPERIENCE"
    const workHeading = plain.headings.find((h) => ["EXPERIENCE", "WORK EXPERIENCE", "PROFESSIONAL EXPERIENCE"].includes(h));
    expect(workHeading).toBeTruthy();
    expect(renamed.headings).toContain("CAREER HISTORY");
    expect(renamed.headings).not.toContain(workHeading);
    for (const heading of plain.headings.filter((h) => h !== workHeading)) expect(renamed.headings).toContain(heading);
  });

  it("draws a section the user created under the name the user gave it", () => {
    const renamed = render_({ "Hobby Club": "Clubs" });
    expect(renamed.headings).toContain("CLUBS");
    expect(renamed.headings).not.toContain("HOBBY CLUB");
    expect(render_().headings).toContain("HOBBY CLUB");
  });

  it("is unchanged without names, and ignores a name for a section it does not draw", () => {
    expect(render_({}).headings).toEqual(render_().headings);
    expect(render_({ "No Such Section": "Whatever" }).headings).toEqual(render_().headings);
  });
});

describe.each(domainTemplates)("%s (domain preview)", (_name, Template) => {
  const Tpl = Template as unknown as React.ComponentType<Record<string, unknown>>;
  const render_ = (titles?: Record<string, string>) =>
    textOf(<Tpl data={data} style={style} careerLevel="Mid-Level" domainFamily="healthcare" sectionOrder={ALL_SECTIONS} sectionTitles={titles} />);

  it("draws the new names as headings", () => {
    expect(render_().headings.filter((h) => h.startsWith("RENAMED "))).toHaveLength(0);
    const renamed = render_(RENAMES);
    const named = renamed.headings.filter((h) => h.startsWith("RENAMED "));
    expect(named.length).toBeGreaterThanOrEqual(8);
    for (const section of ["Professional Summary", "Work Experience", "Education"]) {
      expect(renamed.headings, section).toContain(`RENAMED ${section}`.toUpperCase());
    }
    expect(renamed.text).toContain("Wrote the first program");
  });

  it("is unchanged without names", () => {
    expect(render_({}).headings).toEqual(render_().headings);
  });
});

describe.each(domainTemplates)("%s: the Core Competencies section is its own section", (_name, Template) => {
  const Tpl = Template as unknown as React.ComponentType<Record<string, unknown>>;
  const withCore = {
    ...(data as unknown as Record<string, unknown>),
    customSections: [{ id: "cc", sectionName: "Core Competencies", fields: [{ id: "f", fieldName: "Area", fieldType: "text", value: "Delivery leadership" }] }],
  };
  const headings = (titles?: Record<string, string>) =>
    textOf(<Tpl data={withCore} style={style} careerLevel="Senior-Level" domainFamily="software_engineering"
      sectionOrder={[...ALL_SECTIONS, "Core Competencies"]} sectionTitles={titles} />).headings;

  it("renaming Skills does not rename it", () => {
    const renamed = headings({ Skills: "Toolbox" });
    expect(renamed.filter((h) => h === "TOOLBOX")).toHaveLength(1);
    expect(renamed.filter((h) => h === "CORE COMPETENCIES")).toHaveLength(1);
  });

  it("renaming it changes its heading only", () => {
    const renamed = headings({ "Core Competencies": "Strong Points" });
    expect(renamed.filter((h) => h === "STRONG POINTS")).toHaveLength(1);
    expect(renamed).not.toContain("CORE COMPETENCIES");
    expect(headings()).toContain("CORE COMPETENCIES");
  });
});

describe("sectionTitles: whose name a section takes", () => {
  it("takes only the map's own, non-blank names", () => {
    expect(sectionTitleOf({ Skills: "Tools" }, "Skills")).toBe("Tools");
    expect(sectionTitleOf({ Skills: "   " }, "Skills")).toBeUndefined();
    expect(sectionTitleOf(undefined, "Skills")).toBeUndefined();
    for (const name of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      expect(sectionTitleOf({}, name), name).toBeUndefined();
      expect(customHeading(name, {}), name).toBe(name.toUpperCase());
    }
    expect(headingFor("SKILLS", { Skills: " " })).toBe("SKILLS");
    // a name the map only inherits is not the user's
    const inherited = Object.create({ Skills: "Inherited", "Hobby Club": "Inherited" }) as Record<string, string>;
    expect(sectionTitleOf(inherited, "Skills")).toBeUndefined();
    expect(headingFor("SKILLS", inherited)).toBe("SKILLS");
    expect(customHeading("Hobby Club", inherited)).toBe("HOBBY CLUB");
  });

  it("gives a section the user created under a standard section's name its own name: the standard one owns the rename", () => {
    expect(customHeading("Projects", { Projects: "Portfolio" })).toBe("PROJECTS");
    expect(customHeading("Licenses and Credentials", { "Licenses and Credentials": "Licences" })).toBe("LICENSES AND CREDENTIALS");
    expect(customHeading("Hobby Club", { "Hobby Club": "Clubs" })).toBe("CLUBS");
    expect(customHeading("Core Competencies", { "Core Competencies": "Strong Points" })).toBe("STRONG POINTS");
    expect(headingFor("PROJECTS", { Projects: "Portfolio" })).toBe("PORTFOLIO");
  });

  it("knows every standard section of the editor (EditorTab's SECTION_KEY_MAP) as standard", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab.tsx"), "utf8");
    const block = source.match(/const SECTION_KEY_MAP[^=]*=\s*\{([\s\S]*?)\}\s*as const;/)?.[1] ?? "";
    const names = [...block.matchAll(/"([^"]+)"\s*:/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThanOrEqual(29);
    for (const name of names) expect(customHeading(name, { [name]: "Renamed" }), name).toBe(name.toUpperCase());
  });
});

// A resume from before the backend reserved the standard names can hold a section the user created called "Projects"
// next to the standard Projects (EditorTab: the standard section always wins). Renaming Projects renames that one only.
const withLegacyProjects = {
  ...(data as unknown as Record<string, unknown>),
  customSections: [
    { id: "cs-projects", sectionName: "Projects", fields: [{ id: "f", fieldName: "Note", fieldType: "text", value: "Old projects note" }] },
    { id: "cs-ctor", sectionName: "constructor", fields: [{ id: "g", fieldName: "Note", fieldType: "text", value: "Builders guild" }] },
  ],
};

describe.each(domainTemplates)("%s: a section the user created", (_name, Template) => {
  const Tpl = Template as unknown as React.ComponentType<Record<string, unknown>>;
  const headings = (titles?: Record<string, string>) =>
    textOf(<Tpl data={withLegacyProjects} style={style} careerLevel="Mid-Level" domainFamily="healthcare"
      sectionOrder={ALL_SECTIONS} sectionTitles={titles} />).headings;

  it("named like a standard section keeps its name when the standard one is renamed", () => {
    const renamed = headings({ Projects: "Portfolio" });
    expect(renamed.filter((h) => h === "PORTFOLIO")).toHaveLength(1);
    expect(renamed).toContain("PROJECTS");
  });

  it("named like an Object member (constructor) draws its own name", () => {
    expect(headings({})).toContain("CONSTRUCTOR");
  });

  it("keeps a standard heading for a blank name or one the map only inherits", () => {
    const plain = headings();
    expect(plain).toContain("PROFESSIONAL EXPERIENCE");
    expect(headings({ "Work Experience": "   " })).toEqual(plain);
    expect(headings(Object.create({ "Work Experience": "Inherited" }) as Record<string, string>)).toEqual(plain);
  });
});

describe.each(builderTemplates)("%s: a section the user created", (_name, Template) => {
  const Tpl = Template as unknown as React.ComponentType<Record<string, unknown>>;
  const headings = (titles?: Record<string, string>) =>
    textOf(<Tpl data={withLegacyProjects} style={style} sectionOrder={[...ALL_SECTIONS, "cs-projects", "constructor"]}
      sectionTitles={titles} />).headings;

  it("named like a standard section keeps its name when the standard one is renamed", () => {
    const renamed = headings({ Projects: "Portfolio" });
    expect(renamed.filter((h) => h === "PORTFOLIO")).toHaveLength(1);
    expect(renamed).toContain("PROJECTS");
  });

  it("named like an Object member (constructor) draws its own name", () => {
    expect(headings({})).toContain("CONSTRUCTOR");
  });
});
