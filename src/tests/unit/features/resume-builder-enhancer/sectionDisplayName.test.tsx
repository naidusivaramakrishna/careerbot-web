import { describe, it, expect, afterEach } from "vitest";
import { render } from "@testing-library/react";
import React from "react";
import { getSectionDisplayName, previewSectionOrder, resolveSectionTitleContext } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionLevelRules";
import Template2 from "@/modules/candidate-features/resume-builder/templates/Template2";

const applied = (name: string, domain_family?: string) => ({ id: "t1", name, domain_family });
const titleFor = (section: string, name: string | null, domain?: string, opts: { region?: "us" | "uk" | "india"; listed?: string[] } = {}) =>
  getSectionDisplayName(
    section,
    resolveSectionTitleContext(name === null ? null : applied(name, domain), opts.region),
    opts.listed,
  );

describe("editor section titles follow the rendered template", () => {
  it("shows Objective for a Fresher template", () => {
    expect(titleFor("Professional Summary", "Software Engineering - Fresher", "software_engineering")).toBe("Objective");
    expect(titleFor("Professional Summary", "Software Engineering - Junior", "software_engineering")).toBe("Objective");
  });

  it("shows Executive Summary for Architect, Manager, Director and Vice President", () => {
    for (const level of ["Architect", "Manager", "Director", "Vice President"]) {
      expect(titleFor("Professional Summary", `Software Engineering - ${level}`, "software_engineering")).toBe("Executive Summary");
    }
  });

  it("uses the same level as the preview for VP and Senior Vice President names", () => {
    // "VP" is Vice President in the preview, so it gets Executive Summary.
    expect(titleFor("Professional Summary", "VP Engineering", "software_engineering")).toBe("Executive Summary");
    // "Senior Vice President" is detected as Senior-Level by the preview, so the summary keeps its name.
    expect(titleFor("Professional Summary", "Senior Vice President", "software_engineering")).toBe("Professional Summary");
  });

  it("shows Core Competencies for senior levels in corporate domains only", () => {
    expect(titleFor("Skills", "Software Engineering - Senior-Level", "software_engineering")).toBe("Core Competencies");
    expect(titleFor("Skills", "Software Engineering - Lead", "software_engineering")).toBe("Core Competencies");
    expect(titleFor("Skills", "Healthcare - Senior-Level", "healthcare")).toBe("Skills");
    expect(titleFor("Skills", "Software Engineering - Mid-Level", "software_engineering")).toBe("Skills");
  });

  it("keeps Skills when the resume already has its own Core Competencies section", () => {
    expect(titleFor("Skills", "Software Engineering - Architect", "software_engineering", { listed: ["Skills", "Core Competencies"] })).toBe("Skills");
  });

  it("does not read 'Leadership' in a domain name as the Lead level", () => {
    expect(titleFor("Skills", "Product Engineering Leadership - Mid-Level", "product_engineering_leadership")).toBe("Skills");
  });

  it("shows Personal Statement for UK resumes", () => {
    expect(titleFor("Professional Summary", "Software Engineering - Fresher", "software_engineering", { region: "uk" })).toBe("Personal Statement");
  });

  it("uses the legal template's titles for legal domains", () => {
    expect(titleFor("Skills", "Legal - Mid-Level", "legal")).toBe("Skills and Tools");
    expect(titleFor("Publications", "Legal - Mid-Level", "legal")).toBe("Publications / Speaking");
  });

  it("uses the domain titles only for their own domain", () => {
    expect(titleFor("Work Experience", "Education - Mid-Level", "education")).toBe("Teaching Experience");
    expect(titleFor("Work Experience", "Software Engineering - Mid-Level", "software_engineering")).toBe("Work Experience");
    expect(titleFor("Projects", "Core Engineering - Fresher", "core_engineering")).toBe("Key Projects");
    expect(titleFor("Certifications", "Healthcare - Mid-Level", "healthcare")).toBe("Certifications");
    expect(titleFor("Certifications", "Government - Mid-Level", "government_standard")).toBe("Certifications and Training");
  });

  it("keeps a section's own name when the new title is already listed", () => {
    expect(titleFor("Projects", "Core Engineering - Fresher", "core_engineering", { listed: ["Projects", "Key Projects"] })).toBe("Projects");
  });

  it("with no applied template the preview renders software_engineering at Mid-Level", () => {
    expect(titleFor("Professional Summary", null)).toBe("Professional Summary");
    expect(titleFor("Skills", null)).toBe("Skills");
    expect(titleFor("Projects", null)).toBe("Projects");
  });
});

describe("the preview prints a section only when it is in the editor's order", () => {
  const style = { fontFamily: "arial", nameFontSize: "20px", headingFontSize: "14px", bodyFontSize: "10px", bold: false, italic: false, lineSpacing: "1.2", headingColor: "#111", bodyColor: "#333" } as never;
  const data = {
    personalInfo: { fullname: "Test User", email: "t@e.co", phone: "1" },
    professionalSummary: { summary: "Strategic Full Stack Developer." },
    workExperience: [],
    education: [],
    projects: [{ title: "Zebra Project", description: "Left over from another template", technologies: [] }],
    skills: {},
    certifications: [],
  };
  const textFor = (order: string[]) =>
    render(<Template2 data={data as never} style={style} careerLevel="Mid-Level" domainFamily="software_engineering" sectionOrder={order} />).container.textContent || "";

  it("does not print projects that are missing from the order", () => {
    expect(textFor(["Personal Info", "Professional Summary"])).not.toMatch(/Zebra Project/);
  });

  it("prints projects once they are in the order", () => {
    expect(textFor(["Personal Info", "Professional Summary", "Projects"])).toMatch(/Zebra Project/);
  });
});

describe("the section order the preview prints", () => {
  it("uses the editor's main list when it is published, even when it differs from the saved order", () => {
    expect(previewSectionOrder(["Personal Info", "Work Experience"], ["Personal Info", "Projects"])).toEqual(["Personal Info", "Work Experience"]);
  });

  it("falls back to the saved order when the editor is not mounted", () => {
    expect(previewSectionOrder(null, ["Personal Info", "Projects"])).toEqual(["Personal Info", "Projects"]);
    expect(previewSectionOrder(undefined, undefined)).toEqual([]);
  });

  it("drops Internships for non-fresher roles", () => {
    expect(previewSectionOrder(["Personal Info", "Internships"], null)).toEqual(["Personal Info"]);
  });
});

describe("previewSectionOrder keeps Internships for a Fresher template", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("keeps Internships when a Fresher template is applied", () => {
    localStorage.setItem("careerLevelTemplates", JSON.stringify([{ id: "1", name: "Software Engineering - Fresher" }]));
    localStorage.setItem("selectedTemplateId", "1");
    expect(previewSectionOrder(["Personal Info", "Internships"], null)).toEqual(["Personal Info", "Internships"]);
  });
});
