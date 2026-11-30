/**
 * Applying an AI improvement (reloadResumeFromServer) while an entry form holds unsaved text must keep both the text and
 * the fix, in every section that keeps its own list of entries.
 *
 * Reported by the PR review (P2, useModalMountVersion.ts): a server reload remounted the open editor, which threw away the
 * text in its form without a word. Now an editor whose form has unsaved input reports it, stays mounted, and takes the
 * reload over itself; an editor without unsaved input still remounts from the fixed data.
 *
 * Mounted in the real ResumeProvider (builder resume); only HTTP is mocked. Host keys the editor the way EditorTab does.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useState, type ComponentType } from "react";

const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));

vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } },
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  deleteResumeSectionItem: vi.fn(),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/MonthYearPicker", () => ({ default: () => null, toYearMonth: () => null }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { useModalMountVersion } from "@/modules/candidate-features/resume-builder/creation/_hooks/useModalMountVersion";
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";
import Certifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Certifications";
import Education from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Education";
import Internships from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Internships";
import Projects from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Projects";
import WorkExperience from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/WorkExperience";

type Editor = ComponentType<{ onDraftChange?: (hasDraft: boolean) => void }>;
/** [file name, component, key of its list in the resume, its Add button, a field an AI fix rewrites, its first input's field]. */
const SECTIONS: Array<[string, Editor, string, string, string, string]> = [
  ["Certifications", Certifications, "certifications", "Add certification", "credentialId", "name"],
  ["Education", Education, "education", "Add education", "degree", "school"],
  ["Internships", Internships, "internships", "Add internship", "role", "company"],
  ["Projects", Projects, "projects", "Add project", "company", "title"],
  ["WorkExperience", WorkExperience, "workExperience", "Add work experience", "role", "company"],
];

const entry = (i: number) => ({
  id: `e${i}`,
  name: `Name ${i}`, title: `Title ${i}`, description: `Description ${i}`, issuedBy: `Issuer ${i}`, year: "2024",
  expiryDate: "", credentialId: `ID${i}`, school: `School ${i}`, degree: `Degree ${i}`, startDate: "Jan 20", endDate: "Jan 22",
  company: `Company ${i}`, role: `Role ${i}`, location: `Place ${i}`, technologies: [`Tech ${i}`], link: "",
});
const serverResume = (key: string, list: unknown[]) => ({
  id: "R1",
  personalInfo: { fullname: "Avery", email: "avery@example.com", phone: "+14155550101", location: "Remote" },
  professionalSummary: { summary: "Summary", targetRole: "Engineer" },
  [key]: list,
});

let latest: ReturnType<typeof useResume>;
type Listed = Record<string, unknown>;
const listOf = (key: string): Listed[] => ((latest.resumeData as unknown as Record<string, Listed[] | undefined>)[key] ?? []);

/** EditorTab's wiring: the open editor is keyed on useModalMountVersion and reports unsaved input through onDraftChange. */
function Host({ Section }: { Section: Editor }) {
  latest = useResume();
  const [hasDraft, setHasDraft] = useState(false);
  const version = useModalMountVersion("Section", latest.enhancedDataVersion, latest.serverReloadVersion, hasDraft);
  if (latest.isLoadingResume) return null;
  return <Section key={`Section-${version}`} onDraftChange={setHasDraft} />;
}

async function openSection(Section: Editor, key: string, saved: unknown[] = [entry(1), entry(2)]) {
  vi.mocked(getResumeById).mockResolvedValue(serverResume(key, saved) as never);
  const view = render(<ResumeProvider resumeId="R1"><Host Section={Section} /></ResumeProvider>);
  await waitFor(() => expect(latest.isLoadingResume).toBe(false));
  await waitFor(() => expect(listOf(key).map((e) => e.id)).toEqual(saved.map((e) => (e as { id: string }).id)));
  return view;
}
async function reloadWith(key: string, list: unknown[], summary = "Summary") {
  vi.mocked(getResumeById).mockResolvedValue({ ...serverResume(key, list), professionalSummary: { summary, targetRole: "Engineer" } } as never);
  await act(async () => { expect(await latest.reloadResumeFromServer()).toBe(true); });
  await settle();
}

/** The AI fix: the server rewrites one field of entry `id`; nothing this editor has not saved is in its copy. */
async function reloadWithFix(key: string, field: string, id: string) {
  const fixed = [entry(1), entry(2)].map((e) => (e.id === id ? { ...e, [field]: "Fixed by AI" } : e));
  vi.mocked(getResumeById).mockResolvedValue(serverResume(key, fixed) as never);
  await act(async () => { expect(await latest.reloadResumeFromServer()).toBe(true); });
  await settle();
}

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
async function pressBack(container: HTMLElement) {
  const back = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Back"));
  expect(back, "the form has a Back button").toBeTruthy();
  await act(async () => { fireEvent.click(back!); });
  await settle();
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});
afterEach(() => cleanup());

describe.each(SECTIONS)("%s: a server reload (AI fix) while the form is open", (_file, Section, key, addLabel, field, first) => {
  it("keeps the text typed into a NEW entry's form, and the fix", async () => {
    const { container } = await openSection(Section, key);
    fireEvent.click(screen.getByText(addLabel));
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: "Typed new" } });
    await settle();

    await reloadWithFix(key, field, "e1");

    expect(input()?.value, "the typed text is still in the form").toBe("Typed new");
    expect(listOf(key).find((e) => e.id === "e1")?.[field]).toBe("Fixed by AI");
    expect(JSON.stringify(listOf(key)), "the form's entry is back in the resume, so Save sends it").toContain("Typed new");
    // the next keystroke must not write the list from before the fix back
    fireEvent.change(input(), { target: { value: "Typed new again" } });
    await settle();
    expect(listOf(key).find((e) => e.id === "e1")?.[field]).toBe("Fixed by AI");
    expect(JSON.stringify(listOf(key))).toContain("Typed new again");
  }, 60000);

  it("puts a NEW entry's form back into the resume when the fix was in another section", async () => {
    const { container } = await openSection(Section, key);
    fireEvent.click(screen.getByText(addLabel));
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: "Typed new" } });
    await settle();

    // the server's copy of this section is what was saved: only the summary was fixed
    vi.mocked(getResumeById).mockResolvedValue({ ...serverResume(key, [entry(1), entry(2)]), professionalSummary: { summary: "Fixed by AI", targetRole: "Engineer" } } as never);
    await act(async () => { await latest.reloadResumeFromServer(); });
    await settle();

    expect(latest.resumeData.professionalSummary.summary).toBe("Fixed by AI");
    expect(input()?.value).toBe("Typed new");
    expect(JSON.stringify(listOf(key)), "Save sends the resume's list: the form's entry must be in it").toContain("Typed new");
  }, 60000);

  it("keeps the text typed into an OPENED entry, and a fix to another entry", async () => {
    const { container } = await openSection(Section, key);
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: `${input().value} edited` } });
    await settle();

    await reloadWithFix(key, field, "e1");

    expect(input()?.value).toMatch(/ edited$/);
    fireEvent.change(input(), { target: { value: `${input().value} again` } });
    await settle();
    expect(listOf(key).map((e) => e.id)).toEqual(["e1", "e2"]);
    expect(listOf(key).find((e) => e.id === "e1")?.[field]).toBe("Fixed by AI");
    expect(JSON.stringify(listOf(key).find((e) => e.id === "e2"))).toContain("edited again");
  }, 60000);

  it("merges the typing in an OPENED entry with a fix to that same entry, and Back keeps the fix", async () => {
    const { container } = await openSection(Section, key);
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: `${input().value} edited` } });
    await settle();

    // the server's e2 has the fix in another field (the typing was not saved yet)
    await reloadWithFix(key, field, "e2");

    expect(input()?.value).toMatch(/ edited$/);
    await settle();
    const e2 = () => listOf(key).find((e) => e.id === "e2");
    expect(e2()?.[field], "the fix to the open entry").toBe("Fixed by AI");
    expect(String(e2()?.[first])).toMatch(/ edited$/);

    // Back drops the typing: the entry goes back to the server's copy, with the fix
    const back = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes("Back"));
    expect(back, "the form has a Back button").toBeTruthy();
    await act(async () => { fireEvent.click(back!); });
    await settle();
    expect(e2()?.[field]).toBe("Fixed by AI");
    expect(e2()?.[first]).toBe(entry(2)[first as keyof ReturnType<typeof entry>]);
  }, 60000);

  it("takes over entries the fix removed (one, then all) and keeps the new entry's form", async () => {
    const { container } = await openSection(Section, key);
    fireEvent.click(screen.getByText(addLabel));
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: "Typed new" } });
    await settle();

    await reloadWith(key, [entry(2)]);
    expect(listOf(key).map((e) => e.id ?? "(new)")).toEqual(["e2", "(new)"]);
    await reloadWith(key, []);
    expect(listOf(key).map((e) => e.id ?? "(new)")).toEqual(["(new)"]);
    expect(input()?.value).toBe("Typed new");
  }, 60000);

  it("takes over the removal of the only other entry while an opened entry has typing", async () => {
    const { container } = await openSection(Section, key);
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: `${input().value} edited` } });
    await settle();

    await reloadWith(key, [entry(2)]);
    expect(listOf(key).map((e) => e.id)).toEqual(["e2"]);
    expect(input()?.value).toMatch(/ edited$/);
  }, 60000);

  it("keeps an OPENED entry's typing as a new entry when the fix removed that entry", async () => {
    const { container } = await openSection(Section, key);
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: `${input().value} edited` } });
    await settle();

    // the server's copy: e2 (open in the form) removed, e1 fixed
    await reloadWith(key, [{ ...entry(1), [field]: "Fixed by AI" }]);
    expect(input()?.value).toMatch(/ edited$/);
    expect(listOf(key).map((e) => e.id ?? "(new)")).toEqual(["e1", "(new)"]);
    expect(listOf(key)[0]?.[field]).toBe("Fixed by AI");
  }, 60000);

  it("keeps a listed entry the server never had (no id) through a reload, with no form open", async () => {
    const local = { ...entry(3), id: undefined };
    await openSection(Section, key, [entry(1), local]);
    await waitFor(() => expect(listOf(key).length).toBe(2));

    await reloadWith(key, [{ ...entry(1), [field]: "Fixed by AI" }]);

    expect(listOf(key).map((e) => e.id ?? "(new)")).toEqual(["e1", "(new)"]);
    expect(listOf(key)[0]?.[field]).toBe("Fixed by AI");
  }, 60000);

  it("keeps an OPENED id-less entry's typing as one new entry", async () => {
    const local = { ...entry(2), id: undefined };
    const { container } = await openSection(Section, key, [entry(1), local]);
    await waitFor(() => expect(listOf(key).length).toBe(2));
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: `${input().value} edited` } });
    await settle();

    await reloadWith(key, [{ ...entry(1), [field]: "Fixed by AI" }]);

    expect(input()?.value).toMatch(/ edited$/);
    expect(listOf(key).map((e) => e.id ?? "(new)")).toEqual(["e1", "(new)"]);
    expect(String(listOf(key)[1]?.[first])).toMatch(/ edited$/);
  }, 60000);

  it("keeps an OPENED id-less entry that was not changed (the server never had it), and Back keeps it", async () => {
    const local = { ...entry(2), id: undefined };
    const { container } = await openSection(Section, key, [entry(1), local]);
    await waitFor(() => expect(listOf(key).length).toBe(2));
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    expect(container.querySelector("input"), "the entry is open").not.toBeNull();
    await settle();

    await reloadWith(key, [{ ...entry(1), [field]: "Fixed by AI" }]);

    expect(listOf(key).map((e) => e.id ?? "(new)")).toEqual(["e1", "(new)"]);
    expect(listOf(key)[1]?.[first]).toBe(entry(2)[first as keyof ReturnType<typeof entry>]);

    // Back closes the form: the entry goes back to the list (it was dropped from the resume when handled as removed)
    await pressBack(container);
    expect(listOf(key).map((e) => e.id ?? "(new)")).toEqual(["e1", "(new)"]);
    expect(listOf(key)[0]?.[field]).toBe("Fixed by AI");
    expect(listOf(key)[1]?.[first]).toBe(entry(2)[first as keyof ReturnType<typeof entry>]);
  }, 60000);

  it("keeps an OPENED id-less entry identical to a separate server entry, and Back keeps both", async () => {
    // two entries with the same fields: e1 on the server, its id-less twin only in the editor
    const twin = { ...entry(1), id: undefined };
    const { container } = await openSection(Section, key, [entry(1), twin]);
    await waitFor(() => expect(listOf(key).length).toBe(2));
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: `${input().value} edited` } });
    await settle();
    // the opened entry is the id-less twin, not e1: the typing is in the second, id-less entry
    expect(listOf(key)[1]?.id, "the twin is open").toBeUndefined();
    expect(String(listOf(key)[1]?.[first])).toMatch(/ edited$/);
    expect(listOf(key)[0]?.[first]).toBe(entry(1)[first as keyof ReturnType<typeof entry>]);

    // the fix was in another section: the server's copy of this section is e1 as it was
    await reloadWith(key, [entry(1)], "Fixed by AI");
    expect(listOf(key).map((e) => e.id ?? "(new)")).toEqual(["e1", "(new)"]);

    expect(input()?.value).toMatch(/ edited$/);

    // Back drops the typing and puts the twin back in its place
    await pressBack(container);
    expect(listOf(key).map((e) => e.id ?? "(new)")).toEqual(["e1", "(new)"]);
    expect(listOf(key).map((e) => e[first])).toEqual([entry(1), entry(1)].map((e) => e[first as keyof ReturnType<typeof entry>]));
  }, 60000);

  it("keeps an OPENED id-less entry when the fix emptied the section, and Back keeps it in its place", async () => {
    const [local1, local2] = [{ ...entry(1), id: undefined }, { ...entry(2), id: undefined }];
    const { container } = await openSection(Section, key, [local1, local2]);
    await waitFor(() => expect(listOf(key).length).toBe(2));
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: `${input().value} edited` } });
    await settle();

    await reloadWith(key, []);
    expect(input()?.value).toMatch(/ edited$/);

    // Back drops the typing and puts the entry back where it was
    await pressBack(container);
    expect(listOf(key).map((e) => e[first])).toEqual([entry(1), entry(2)].map((e) => e[first as keyof ReturnType<typeof entry>]));
  }, 60000);

  it("keeps an OPENED entry's typing as a new entry when the fix emptied the section", async () => {
    const { container } = await openSection(Section, key);
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: `${input().value} edited` } });
    await settle();

    await reloadWith(key, []);

    expect(input()?.value).toMatch(/ edited$/);
    expect(listOf(key).map((e) => e.id ?? "(new)")).toEqual(["(new)"]);
  }, 60000);

  it("keeps the form's entry in the resume when the section had nothing saved and the fix was elsewhere", async () => {
    const { container } = await openSection(Section, key, []);
    const input = () => container.querySelector("input") as HTMLInputElement;
    fireEvent.change(input(), { target: { value: "Typed new" } });
    await settle();
    expect(JSON.stringify(listOf(key))).toContain("Typed new");

    await reloadWith(key, [], "Fixed by AI");

    expect(latest.resumeData.professionalSummary.summary).toBe("Fixed by AI");
    expect(input()?.value).toBe("Typed new");
    expect(JSON.stringify(listOf(key)), "Save sends the resume's list: the form's entry must be in it").toContain("Typed new");
  }, 60000);

  it("control: an opened entry with nothing typed still remounts and shows the fix to that entry", async () => {
    const { container } = await openSection(Section, key);
    await act(async () => { fireEvent.click(container.querySelectorAll("button")[2]); });
    expect(container.querySelector("input"), "the entry is open").not.toBeNull();

    await reloadWithFix(key, field, "e2");

    expect(listOf(key).find((e) => e.id === "e2")?.[field]).toBe("Fixed by AI");
    await waitFor(() => expect(screen.getByText(addLabel)).toBeInTheDocument());
  }, 60000);
});

describe.each([["Internships", Internships, "internships"], ["WorkExperience", WorkExperience, "workExperience"]] as const)(
  "%s: a reload while a first entry is typed into a field that alone does not make it an entry",
  (_file, Section, key) => {
    it("keeps the form when the server's copy brings an entry", async () => {
      await openSection(Section, key, []);
      fireEvent.change(screen.getByPlaceholderText("Project you worked on in this role"), { target: { value: "Typed project" } });
      await settle();

      await reloadWith(key, [entry(1)]);

      expect(listOf(key).map((e) => e.id)).toContain("e1");
      expect(screen.getByPlaceholderText("Project you worked on in this role")).toHaveValue("Typed project");
    }, 60000);
  },
);
