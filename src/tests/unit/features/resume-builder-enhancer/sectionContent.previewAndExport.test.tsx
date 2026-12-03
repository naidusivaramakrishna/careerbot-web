/**
 * Unchecked section content is printed by no preview template, and every download (builder and enhanced, from the
 * editor or the resume list) names it.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import axios, { type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import httpClient from "@/modules/foundation/http/http";
import type { ResumeData, ResumeStyle } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

const ORDER = vi.hoisted(() => [
  "Personal Info", "Professional Summary", "Skills", "Work Experience", "Education", "Projects", "Certifications",
  "Achievements", "Languages", "Strengths",
]);
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: { fontFamily: "Arial", bodyFontSize: "12px", lineSpacing: 1.4, bold: false, italic: false },
    sectionOrder: ORDER,
  }),
}));

import TemplateOne from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne";
import TemplateTwo from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo";
import TemplateThree from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree";
import TemplateFour from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour";
import TemplateFive from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive";
import Template2 from "@/modules/candidate-features/resume-builder/templates/Template2";
import Template3 from "@/modules/candidate-features/resume-builder/templates/Template3";
import Template4 from "@/modules/candidate-features/resume-builder/templates/Template4";
import { withoutHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionContent";
import { setContentHidden } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage";
import { listExportOptions } from "@/modules/candidate-features/resume-builder/_lib/exportOptions";
import { downloadResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { downloadEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";

const style = {
  fontFamily: "arial", nameFontSize: "20px", headingFontSize: "14px", bodyFontSize: "10px", bold: false, italic: false,
  lineSpacing: "1.2", headingColor: "#111", bodyColor: "#333",
} as unknown as ResumeStyle;

const entries = (words: string[]) => words.map((word) => ({
  id: word, title: word, name: word, language: word, company: word, role: word, position: word, school: word,
  institution: word, degree: word, issuer: word, organization: word, description: `${word} work`, startDate: "2020-01",
  endDate: "2021-01", issueDate: "2021-01", date: "2021-01", proficiency: "Native", technologies: [],
}));
const data = {
  personalInfo: { fullname: "Ada Lovelace", email: "ada@example.com", countryCode: "+91", phone: "9876543210", location: "Pune", linkedinUrl: "", githubUrl: "", portfolioUrl: "" },
  professionalSummary: { summary: "Summarytext of an engineer.", targetRole: "Dev" },
  workExperience: entries(["Keepwork", "Dropwork"]), education: entries(["Keepschool", "Dropschool"]),
  projects: entries(["Keepproject", "Dropproject"]), certifications: entries(["Keepcert", "Dropcert"]),
  achievements: entries(["Keepachievement", "Dropachievement"]), languages: entries(["Keeplang", "Droplang"]),
  skills: ["Keepskill", "Dropskill"],
  categorizedSkills: { programming_languages: ["Keepskill", "Dropskill"], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [], custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  customSections: [{ id: "c1", sectionName: "Strengths", fields: [
    { id: "f1", fieldName: "Focus", fieldType: "text", value: "Keepfield" },
    { id: "f2", fieldName: "Extra", fieldType: "text", value: "Dropfield" },
  ] }],
  volunteering: [], references: [], internships: [], awards: [], hobbies: [], interests: [], publications: [],
} as unknown as ResumeData;

const HIDDEN = [
  "summary", "entry:workExperience:Dropwork", "entry:education:Dropschool", "entry:projects:Dropproject",
  "entry:certifications:Dropcert", "entry:achievements:Dropachievement", "entry:languages:Droplang", "skill:dropskill",
  "custom:Strengths:f2",
];
const WORDS = ["work", "school", "project", "cert", "achievement", "lang", "skill", "field"];

const templates = [
  ["TemplateOne", TemplateOne], ["TemplateTwo", TemplateTwo], ["TemplateThree", TemplateThree], ["TemplateFour", TemplateFour],
  ["TemplateFive", TemplateFive], ["Template2", Template2], ["Template3", Template3], ["Template4", Template4],
] as const;

afterEach(cleanup);

describe.each(templates)("%s", (_name, Template) => {
  const Tpl = Template as unknown as React.ComponentType<Record<string, unknown>>;
  const printed = (hidden: string[]) => {
    const { container } = render(
      <Tpl data={withoutHiddenContent(data, hidden)} style={style} careerLevel="Mid-Level" domainFamily="software_engineering" sectionOrder={ORDER} />,
    );
    const copy = container.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("style").forEach((node) => node.remove());
    const text = (copy.textContent ?? "").toLowerCase();
    cleanup();
    return text;
  };

  it("leaves out every unchecked item and prints everything else", () => {
    const before = printed([]);
    const sections = WORDS.filter((word) => before.includes(`keep${word}`)); // what this template draws at all
    expect(sections).toEqual(expect.arrayContaining(["work", "school", "skill", "field"]));
    for (const word of sections) expect(before).toContain(`drop${word}`);
    expect(before).toContain("summarytext");
    const after = printed(HIDDEN);
    for (const word of sections) {
      expect(after, word).toContain(`keep${word}`);
      expect(after, word).not.toContain(`drop${word}`);
    }
    expect(after).not.toContain("summarytext");
  });

  it("draws no heading for a section whose entries are all unchecked", () => {
    const headings = () => printed(["entry:workExperience:Keepwork", "entry:workExperience:Dropwork"]);
    expect(printed([])).toMatch(/experience/);
    expect(headings()).not.toContain("keepwork");
    expect(headings()).not.toMatch(/work experience|professional experience/);
  });
});

describe("downloads name the unchecked content", () => {
  // The real axios instance runs; only the transport is stubbed.
  const calls: InternalAxiosRequestConfig[] = [];
  const originalAdapter = httpClient.defaults.adapter;
  const fakeAdapter: AxiosAdapter = async (config) => {
    calls.push(config);
    return { data: new Blob(["%PDF"]), status: 200, statusText: "OK", headers: {}, config };
  };
  beforeEach(() => {
    calls.length = 0;
    httpClient.defaults.adapter = fakeAdapter;
    localStorage.clear();
  });
  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
  });
  const sent = () => new URL(axios.getUri(calls.at(-1)!), "http://localhost").searchParams.get("hidden_content");
  const none = [undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined] as const;

  it("builder resume", async () => {
    await downloadResume("R1", "pdf", ...none, undefined, HIDDEN);
    expect(JSON.parse(sent()!)).toEqual(HIDDEN);
  });

  it("enhanced resume", async () => {
    await downloadEnhancedResume("E1", "docx", ...none, false, undefined, HIDDEN);
    expect(JSON.parse(sent()!)).toEqual(HIDDEN);
  });

  it("sends nothing when everything is checked", async () => {
    await downloadResume("R1", "pdf", ...none, undefined, []);
    expect(sent()).toBeNull();
    await downloadEnhancedResume("E1", "pdf");
    expect(sent()).toBeNull();
  });

  it.each(["builder", "enhanced"] as const)("the resume list reads what was unchecked in the %s editor", (source) => {
    localStorage.setItem("userEmail", "ada@example.com");
    setContentHidden("ada@example.com", "R1", "summary", true);
    expect(listExportOptions({ resumeId: "R1", source, accountEmail: "ada@example.com" }).hiddenContent).toEqual(["summary"]);
    expect(listExportOptions({ resumeId: "R2", source, accountEmail: "ada@example.com" }).hiddenContent).toEqual([]);
  });
});
