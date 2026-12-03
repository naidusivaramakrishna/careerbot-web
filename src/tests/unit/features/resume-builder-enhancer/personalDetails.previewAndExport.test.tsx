/**
 * An unchecked personal detail is not printed by any preview template, and is named in the download request of the
 * builder and of the resume list.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import axios, { type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import httpClient from "@/modules/foundation/http/http";
import type { ResumeData, ResumeStyle } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: { fontFamily: "Arial", bodyFontSize: "12px", lineSpacing: 1.4, bold: false, italic: false },
    sectionOrder: ["Personal Info", "Professional Summary", "Languages"],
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
import { personalDetails, withoutHiddenPersonal } from "@/modules/candidate-features/resume-builder/creation/_utils/personalFields";
import { setPersonalHidden } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenPersonalStorage";
import { listExportOptions } from "@/modules/candidate-features/resume-builder/_lib/exportOptions";
import { downloadResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { downloadEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";

const style = {
  fontFamily: "arial", nameFontSize: "20px", headingFontSize: "14px", bodyFontSize: "10px", bold: false, italic: false,
  lineSpacing: "1.2", headingColor: "#111", bodyColor: "#333",
} as unknown as ResumeStyle;

const data = {
  personalInfo: {
    fullname: "Ada Lovelace", email: "ada@example.com", countryCode: "+91", phone: "9876543210", location: "Pune",
    linkedinUrl: "https://linkedin.com/in/ada", githubUrl: "", portfolioUrl: "https://ada.dev", languages: "Marathi",
  },
  professionalSummary: { summary: "Engineer with a love of analytical engines.", targetRole: "Dev" },
  languages: [{ id: "l1", language: "Frenchlang", name: "Frenchlang", proficiency: "Native" }],
  education: [], workExperience: [], projects: [], skills: [], certifications: [], achievements: [], volunteering: [],
  references: [], internships: [], awards: [], hobbies: [], interests: [], publications: [], customSections: [],
} as unknown as ResumeData;

const templates = [
  ["TemplateOne", TemplateOne], ["TemplateTwo", TemplateTwo], ["TemplateThree", TemplateThree], ["TemplateFour", TemplateFour],
  ["TemplateFive", TemplateFive], ["Template2", Template2], ["Template3", Template3], ["Template4", Template4],
] as const;

afterEach(cleanup);

describe.each(templates)("%s", (_name, Template) => {
  const Tpl = Template as unknown as React.ComponentType<Record<string, unknown>>;
  const printed = (hidden: string[], domainFamily = "software_engineering") => {
    const { container } = render(
      <Tpl data={withoutHiddenPersonal(data, hidden)} style={style} careerLevel="Mid-Level" domainFamily={domainFamily}
        sectionOrder={["Personal Info", "Professional Summary", "Languages"]} />,
    );
    const copy = container.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("style").forEach((node) => node.remove());
    const links = Array.from(copy.querySelectorAll("a")).map((a) => a.getAttribute("href")).join(" ");
    const text = `${copy.textContent} ${links}`;
    cleanup();
    return text;
  };

  it("prints every detail when all are checked", () => {
    const text = printed([]);
    for (const value of ["Ada Lovelace", "ada@example.com", "9876543210", "Pune"]) {
      expect(text.toLowerCase()).toContain(value.toLowerCase());
    }
  });

  it("leaves out an unchecked phone (with its country code), location and link, and keeps the rest", () => {
    const text = printed(["phone", "location", "linkedinUrl"]);
    for (const gone of ["9876543210", "+91", "Pune", "linkedin.com/in/ada"]) expect(text).not.toContain(gone);
    expect(text).toContain("ada@example.com");
    expect(text.toLowerCase()).toContain("ada lovelace");
  });

  it("leaves out an unchecked name, without printing a placeholder in its place", () => {
    const text = printed(["fullname", "email"]).toLowerCase();
    for (const gone of ["ada lovelace", "full name", "ada@example.com"]) expect(text).not.toContain(gone);
    expect(text).toContain("9876543210");
  });
});

describe("the government template's Languages Known", () => {
  const printed = (hidden: string[]) => {
    const Tpl = Template3 as unknown as React.ComponentType<Record<string, unknown>>;
    const { container } = render(
      <Tpl data={withoutHiddenPersonal(data, hidden)} style={style} careerLevel="Mid-Level" domainFamily="government_standard"
        sectionOrder={["Personal Info", "Professional Summary"]} />,
    );
    const text = container.textContent ?? "";
    cleanup();
    return text;
  };

  it("is not filled again from the Languages section when it is unchecked", () => {
    expect(printed([])).toContain("Languages Known:");
    expect(printed(["languages"])).not.toContain("Languages Known:");
  });
});

describe("personalDetails", () => {
  it("lists only filled fields, in the form's order, with a template's own fields for that template", () => {
    const info = { fullname: "Ada", email: "", phone: "+4412345", notice_period_days: 30, work_mode: "hybrid", rank: "Chief" };
    expect(personalDetails(info).map((d) => [d.key, d.value])).toEqual([
      ["fullname", "Ada"], ["phone", "+4412345"], ["notice_period_days", "Notice: 30 days"], ["work_mode", "Hybrid"],
    ]);
    expect(personalDetails(info, "marine_merchant_navy").at(-1)).toMatchObject({ key: "rank", label: "Rank", value: "Chief" });
    expect(personalDetails(undefined)).toEqual([]);
  });

  it("does not change the resume", () => {
    const before = structuredClone(data);
    withoutHiddenPersonal(data, ["fullname", "phone", "languages"]);
    expect(data).toEqual(before);
    expect(withoutHiddenPersonal(data, [])).toBe(data);
  });
});

describe("downloads name the unchecked details", () => {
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
  const sent = () => new URL(axios.getUri(calls.at(-1)!), "http://localhost").searchParams.get("hidden_personal_fields");

  it("builder resume", async () => {
    await downloadResume("R1", "pdf", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, ["phone", "location"]);
    expect(JSON.parse(sent()!)).toEqual(["phone", "location"]);
  });

  it("enhanced resume", async () => {
    await downloadEnhancedResume("E1", "docx", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, false, ["email"]);
    expect(JSON.parse(sent()!)).toEqual(["email"]);
  });

  it("sends nothing when every detail is checked", async () => {
    await downloadResume("R1", "pdf", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, []);
    expect(sent()).toBeNull();
    await downloadEnhancedResume("E1", "pdf");
    expect(sent()).toBeNull();
  });

  it.each(["builder", "enhanced"] as const)("the resume list reads what was unchecked in the %s editor", (source) => {
    localStorage.setItem("userEmail", "ada@example.com");
    setPersonalHidden("ada@example.com", "R1", "phone", true);
    expect(listExportOptions({ resumeId: "R1", source, accountEmail: "ada@example.com" }).hiddenPersonalFields).toEqual(["phone"]);
    expect(listExportOptions({ resumeId: "R2", source, accountEmail: "ada@example.com" }).hiddenPersonalFields).toEqual([]);
  });
});
