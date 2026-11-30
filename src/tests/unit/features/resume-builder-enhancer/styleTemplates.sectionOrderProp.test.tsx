/**
 * PR #536: the preview prints the editor's main list. The five style templates (TemplateOne-Five) used to read
 * the saved order from the context directly, so a style template printed sections the editor and the export
 * leave out. They now print the order PreviewPanel hands them, and fall back to the context order without it.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import React from "react";
import type { ResumeData, ResumeStyle } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

const ctx = vi.hoisted(() => ({ sectionOrder: [] as string[] }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: { fontFamily: "Arial", bodyFontSize: "12px", lineSpacing: 1.4, bold: false, italic: false },
    sectionOrder: ctx.sectionOrder,
  }),
}));

import TemplateOne from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne";
import TemplateTwo from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo";
import TemplateThree from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree";
import TemplateFour from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour";
import TemplateFive from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive";

function resume(): ResumeData {
  return {
    personalInfo: { fullname: "A B", email: "a@b.c", countryCode: "+91", phone: "", location: "", linkedinUrl: "", githubUrl: "", portfolioUrl: "" },
    professionalSummary: { summary: "Summary line.", targetRole: "" },
    education: [], workExperience: [], certifications: [], achievements: [],
    projects: [{ id: "p1", title: "Zebra Project", description: "Left over from another template", technologies: [] }],
    volunteering: [], references: [], internships: [], awards: [], hobbies: [], interests: [],
    languages: [], publications: [], patents: [], skills: [],
    categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
    customSections: [],
  } as unknown as ResumeData;
}

const TEMPLATES = [
  ["TemplateOne", TemplateOne],
  ["TemplateTwo", TemplateTwo],
  ["TemplateThree", TemplateThree],
  ["TemplateFour", TemplateFour],
  ["TemplateFive", TemplateFive],
] as const;

describe("style templates print the section order PreviewPanel gives them", () => {
  afterEach(() => cleanup());

  it.each(TEMPLATES)("%s leaves out a section the given order does not list, even if the saved order does", (_n, Tpl) => {
    ctx.sectionOrder = ["Personal Info", "Professional Summary", "Projects"];
    const { container } = render(
      <Tpl data={resume()} style={{} as ResumeStyle} sectionOrder={["Personal Info", "Professional Summary"]} />,
    );
    expect(container.textContent).toMatch(/Summary line\./);
    expect(container.textContent).not.toMatch(/Zebra Project/);
  });

  it.each(TEMPLATES)("%s prints a section the given order lists, even if the saved order does not", (_n, Tpl) => {
    ctx.sectionOrder = ["Personal Info", "Professional Summary"];
    const { container } = render(
      <Tpl data={resume()} style={{} as ResumeStyle} sectionOrder={["Personal Info", "Professional Summary", "Projects"]} />,
    );
    expect(container.textContent).toMatch(/Zebra Project/);
  });

  it.each(TEMPLATES)("%s prints the sections in the given order", (_n, Tpl) => {
    ctx.sectionOrder = ["Personal Info", "Professional Summary", "Projects"];
    const { container } = render(
      <Tpl data={resume()} style={{} as ResumeStyle} sectionOrder={["Personal Info", "Projects", "Professional Summary"]} />,
    );
    const text = container.textContent || "";
    expect(text.indexOf("Zebra Project")).toBeGreaterThan(-1);
    expect(text.indexOf("Zebra Project")).toBeLessThan(text.indexOf("Summary line."));
  });

  it.each(TEMPLATES)("%s falls back to the saved order when no order is given", (_n, Tpl) => {
    ctx.sectionOrder = ["Personal Info", "Professional Summary", "Projects"];
    const { container } = render(<Tpl data={resume()} style={{} as ResumeStyle} />);
    expect(container.textContent).toMatch(/Zebra Project/);
  });
});
