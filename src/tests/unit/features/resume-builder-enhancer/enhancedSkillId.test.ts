/**
 * The id of a skill just added to an enhanced resume: without it the skill cannot be changed or removed.
 * Also the other API clients and loads of part 1: renaming a skill, the save answers that a later save supersedes, the
 * unchecked content sent with a download, the custom-field ids of an older custom section, and what a load puts in
 * the editor's state (a declaration sent as `{ text }`, the skill category order).
 */
import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: { baseURL: "" } }));
vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));

import {
  addSkillToEnhancedResume, deleteSectionItemFromEnhancedResume, downloadEnhancedResume, updateEnhancedResume, updateSkillInEnhancedResume,
} from "@/modules/candidate-features/enhancer/enhancerApi";
import { createResumeFromParsed, downloadResume, getResumeById, transformCustomSectionsForBackend, updateSkillById } from "@/modules/candidate-features/resume-core/resumeApi";
import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("addSkillToEnhancedResume", () => {
  it.each([
    ["the server's answer, { skill: { id } }", { success: true, skill: { id: "s9", name: "Go" } }],
    ["an answer with the id at the top", { id: "s9" }],
  ])("returns the new skill's id from %s", async (_case, data) => {
    mockHttp.post.mockResolvedValue({ data, status: 200, headers: {} });
    mockHttp.get.mockResolvedValue({ data: {}, status: 200, headers: {} });

    await expect(addSkillToEnhancedResume("E1", "Cloud & DevOps", "Go")).resolves.toEqual({ id: "s9" });
    expect(mockHttp.post).toHaveBeenCalledWith(expect.stringContaining("/resume/enhance/E1/skills/"), { name: "Go" });
  });
});

describe("renaming one skill", () => {
  it("puts the new name to the skill's own path, its category and id encoded", async () => {
    mockHttp.put.mockResolvedValue({ data: {}, status: 200, headers: {} });
    await updateSkillInEnhancedResume("E1", "Cloud", "s/1", "Go");
    await updateSkillById("R1", "Cloud", "s/1", "Go");
    expect(mockHttp.put.mock.calls.map(([path, body]) => [path, body])).toEqual([
      ["/resume/enhance/E1/skills/Cloud/s%2F1", { name: "Go" }],
      ["/resumes/R1/skills/Cloud/s%2F1", { name: "Go" }],
    ]);
  });

  it("lets the caller see a failed rename", async () => {
    mockHttp.put.mockRejectedValue(new Error("offline"));
    await expect(updateSkillInEnhancedResume("E1", "Cloud", "s1", "Go")).rejects.toThrow("offline");
    await expect(updateSkillById("R1", "Cloud", "s1", "Go")).rejects.toThrow("offline");
  });
});

describe("the answer of a save that a later save supersedes", () => {
  const origins: unknown[] = [];
  const listen = (event: Event) => origins.push((event as CustomEvent).detail?.origin);
  beforeEach(() => {
    origins.length = 0;
    window.addEventListener("enhanced-resume-score-sync", listen);
  });
  afterEach(() => window.removeEventListener("enhanced-resume-score-sync", listen));

  it("is marked, so the editor does not show it; the latest answer is not", async () => {
    mockHttp.patch.mockResolvedValue({ data: { enhanced_data: {} }, status: 200, headers: {} });
    mockHttp.delete.mockResolvedValue({ data: {}, status: 200, headers: {} });
    await updateEnhancedResume("E1", { enhanced_sections: { skills: [] } }, { superseded: () => true });
    await updateEnhancedResume("E1", { enhanced_sections: { skills: [] } }, { superseded: () => false });
    await updateEnhancedResume("E1", { enhanced_sections: { skills: [] } });
    await deleteSectionItemFromEnhancedResume("E1", "projects", "p1", { superseded: () => true });
    await deleteSectionItemFromEnhancedResume("E1", "projects", "p1");
    expect(origins).toEqual(["superseded", undefined, undefined, "superseded", undefined]);
  });
});

describe("the unchecked content of a download", () => {
  const url = () => new URL(String(mockHttp.get.mock.calls.at(-1)?.[0]), "http://x");
  beforeEach(() => mockHttp.get.mockResolvedValue({ data: new Blob(["%PDF"]), status: 200, headers: {} }));

  it("is sent with both downloads", async () => {
    await downloadResume("R1", "pdf", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, ["phone"], ["summary"]);
    expect(JSON.parse(url().searchParams.get("hidden_personal_fields") ?? "")).toEqual(["phone"]);
    expect(JSON.parse(url().searchParams.get("hidden_content") ?? "")).toEqual(["summary"]);
    await downloadEnhancedResume("E1", "pdf", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, ["email"], ["skill:go"]);
    expect(JSON.parse(url().searchParams.get("hidden_personal_fields") ?? "")).toEqual(["email"]);
    expect(JSON.parse(url().searchParams.get("hidden_content") ?? "")).toEqual(["skill:go"]);
  });

  it("adds nothing when everything is checked, so an older server is asked as before", async () => {
    await downloadResume("R1", "pdf", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, [], []);
    expect(url().searchParams.has("hidden_content") || url().searchParams.has("hidden_personal_fields")).toBe(false);
    await downloadEnhancedResume("E1", "pdf");
    expect(url().searchParams.has("hidden_content") || url().searchParams.has("hidden_personal_fields")).toBe(false);
  });
});

describe("an older custom section (items only)", () => {
  // careerbot-api #964 content_visibility.py: the download finds such a field by this pattern and drops that property
  // of the section's first item, wherever the section stands in the list
  const API_LEGACY_FIELD = /^field_([A-Za-z]+)_\d+$/;

  it("gets field ids the download finds by the item's property (content_visibility.py _LEGACY_FIELD)", async () => {
    const item = { title: "T", subtitle: "S", description: "D", startDate: "2020", endDate: "2021", url: "u", location: "L", tags: ["a"] };
    mockHttp.get.mockResolvedValue({ data: { id: "R1", customSections: [{ sectionName: "A" }, { sectionName: "Old", items: [item] }] }, status: 200, headers: {} });
    const resume = await getResumeById("R1");
    const fields = resume.customSections?.[1].fields ?? [];
    expect(fields).toHaveLength(Object.keys(item).length);
    for (const field of fields) {
      const property = API_LEGACY_FIELD.exec(field.id)?.[1];
      expect(property && item[property as keyof typeof item]).toEqual(field.value);
      expect(field.fromItems).toBe(true);
    }
  });

  it("marks only fields made from items, and a save writes them as plain fields", async () => {
    const own = { id: "f1", fieldName: "Strength", fieldType: "text" as const, value: "Calm" };
    mockHttp.get.mockResolvedValue({ data: { id: "R1", customSections: [{ sectionName: "New", fields: [own] }, { sectionName: "Old", items: [{ description: "D" }] }] }, status: 200, headers: {} });
    const sections = (await getResumeById("R1")).customSections ?? [];
    expect(sections[0].fields).toEqual([own]);
    const [saved, old] = transformCustomSectionsForBackend(sections);
    expect(saved.fields?.[0]).toBe(own);
    expect(old.fields).toEqual([{ id: "field_description_1", fieldName: "Description", fieldType: "textarea", value: "D" }]);
    expect(sections[1].fields[0].fromItems).toBe(true); // the editor's state is not changed by a save
  });

  it("stores the fields an import made as plain fields", async () => {
    mockHttp.post.mockResolvedValue({ data: { id: "R9" }, status: 200, headers: {} });
    mockHttp.patch.mockResolvedValue({ data: {}, status: 200, headers: {} });
    const made = { id: "u1", fieldName: "Strengths", fieldType: "list" as const, value: ["Calm"], fromItems: true as const };
    await createResumeFromParsed({ personalInfo: { fullname: "Avery" }, customSections: [{ id: "s1", sectionName: "Strengths", fields: [made] }] } as never);
    const sent = mockHttp.patch.mock.calls[0][1] as { customSections: Array<{ fields: object[] }> };
    expect(sent.customSections[0].fields).toEqual([{ id: "u1", fieldName: "Strengths", fieldType: "list", value: ["Calm"] }]);
  });
});

// The children are passed as createElement's third argument
type ProviderProps = React.ComponentProps<typeof ResumeProvider>;
let latest: ReturnType<typeof useResume> | undefined;
function Probe() {
  latest = useResume();
  return React.createElement("p", null, `Name: ${latest.resumeData.personalInfo.fullname || "none"}`);
}

describe("a resume loaded into the editor", () => {
  const route = (resume: object) => mockHttp.get.mockImplementation(async (path: string) => ({
    data: /^\/resumes\/R1$|^\/resume\/enhance\/E1$/.test(path) ? resume : {}, status: 200, headers: {},
  }));

  it.each([
    ["as text", { declaration: "I declare.", declaration_date: "1 May", declarationPlace: "Pune" }, ["I declare.", "1 May", "Pune"]],
    ["as { text }", { declaration: { text: "I declare." }, declarationDate: { text: "1 May" }, declaration_place: 7 }, ["I declare.", "1 May", "7"]],
    ["as something else", { declaration: { other: 1 }, declarationDate: ["1 May"], declarationPlace: null }, ["", "", ""]],
  ])("has its declaration %s as text the templates can print", async (_case, declaration, expected) => {
    route({ id: "R1", personalInfo: { fullname: "Avery" }, ...declaration });
    render(React.createElement(ResumeProvider, { resumeId: "R1" } as ProviderProps, React.createElement(Probe)));
    await screen.findByText("Name: Avery");
    const { declaration: text, declarationDate, declarationPlace } = latest!.resumeData;
    expect([text, declarationDate, declarationPlace]).toEqual(expected);
  });

  it.each<[object, string[] | undefined]>([
    [{ skill_category_order: ["Cloud", 3, "Data"] }, ["Cloud", "Data"]],
    [{ skill_category_order: "Cloud" }, undefined],
    [{}, undefined],
    [{ skillCategoryOrder: "bad", skill_category_order: ["Cloud"] }, ["Cloud"]],
    [{ skillCategoryOrder: ["Data"], skill_category_order: ["Cloud"] }, ["Data"]],
  ])("keeps only the names of a skill category order %j", async (order, expected) => {
    route({ id: "R1", personalInfo: { fullname: "Avery" }, ...order });
    render(React.createElement(ResumeProvider, { resumeId: "R1" } as ProviderProps, React.createElement(Probe)));
    await screen.findByText("Name: Avery");
    expect(latest!.resumeData.skillCategoryOrder).toEqual(expected);
  });

  it("is not replaced by the answer of a save that a later save supersedes", async () => {
    const enhanced = (summary: string) => ({ id: "E1", display_name: "Avery", enhanced_data: { personalInfo: { fullname: "Avery" }, professionalSummary: { summary } } });
    route(enhanced("First"));
    render(React.createElement(ResumeProvider, { resumeId: "E1", source: "enhanced" } as ProviderProps, React.createElement(Probe)));
    await screen.findByText("Name: Avery");
    await waitFor(() => expect(latest!.resumeData.professionalSummary.summary).toBe("First"));
    const answer = (summary: string, origin?: string) => new CustomEvent("enhanced-resume-score-sync", {
      detail: { enhancedId: "E1", ...(origin ? { origin } : {}), payload: { ...enhanced(summary), ats_score: { final_score: 70, section_breakdown: {} } } },
    });
    await act(async () => { window.dispatchEvent(answer("Old answer", "superseded")); });
    expect(latest!.resumeData.professionalSummary.summary).toBe("First");
    // Control: the latest answer does replace it
    await act(async () => { window.dispatchEvent(answer("Latest answer")); });
    await waitFor(() => expect(latest!.resumeData.professionalSummary.summary).toBe("Latest answer"));
  });

  it("keeps the ids a load gave custom fields without one when a save's answer replaces the resume", async () => {
    const enhanced = (summary: string) => ({ id: "E1", display_name: "Avery", enhanced_data: {
      personalInfo: { fullname: "Avery" }, professionalSummary: { summary },
      customSections: [{ sectionName: "Strengths", fields: [{ fieldName: "Calm", fieldType: "text", value: "a" }] }],
    } });
    const ids = () => latest!.resumeData.customSections?.flatMap((section) => section.fields.map((field) => field.id));
    route(enhanced("First"));
    render(React.createElement(ResumeProvider, { resumeId: "E1", source: "enhanced" } as ProviderProps, React.createElement(Probe)));
    await screen.findByText("Name: Avery");
    await waitFor(() => expect(ids()).toEqual(["name:Calm"]));
    await act(async () => {
      window.dispatchEvent(new CustomEvent("enhanced-resume-score-sync", { detail: { enhancedId: "E1", payload: { ...enhanced("Next"), ats_score: { final_score: 70, section_breakdown: {} } } } }));
    });
    await waitFor(() => expect(latest!.resumeData.professionalSummary.summary).toBe("Next"));
    expect(ids()).toEqual(["name:Calm"]);
  });
});
