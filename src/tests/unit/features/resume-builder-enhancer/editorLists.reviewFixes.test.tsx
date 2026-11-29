/**
 * The resume editor's lists (part 2 of the editor, PR #732): what their saves, deletes, AI and dialog must do.
 *
 * - Education: the last entry cannot be deleted from the list (the server refuses it, AB#3240), and a refusal is
 *   explained with the section's own sentence.
 * - A bullet's unchecked mark goes only once the server has the delete: a refused or failed delete keeps it.
 * - A save that fails after an earlier save already sent the same change puts nothing back (entry and custom lists).
 * - Career progression (a paragraph) is stored so that markup is text, and its preview card is sanitized.
 * - The AI is told a paragraph is a paragraph, and is not offered a text longer than its prompt takes.
 * - The confirm dialog keeps the keyboard inside, closes on Escape wherever the focus is, and gives the focus back.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import React, { useRef, useState } from "react";
import { DragDropContext } from "@hello-pangea/dnd";

const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
const aiProps = vi.hoisted(() => ({ last: null as null | { about: Record<string, unknown> } }));

vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } },
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  deleteResumeSectionItem: vi.fn(),
  updateResume: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/MonthYearPicker", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_utils/sectionDeleteGuard", () => ({
  waitForSectionAutosaveBeforeDelete: vi.fn(async () => undefined),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage")>()),
  setContentHidden: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/BulletAIAssistant", () => ({
  default: (props: { about: Record<string, unknown> }) => {
    aiProps.last = props;
    return <div data-testid="bullet-ai" />;
  },
}));

import { toast } from "sonner";
import { deleteResumeSectionItem, getResumeById, updateResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { setContentHidden } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenContentStorage";
import { ResumeProvider, useResume, type CustomSection, type ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ServiceRecord from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ServiceRecord";
import ConfirmDialog from "@/modules/candidate-features/resume-builder/creation/_components/editor/ConfirmDialog";
import { useEntrySections } from "@/modules/candidate-features/resume-builder/creation/_hooks/useEntrySections";
import { useEntryList } from "@/modules/candidate-features/resume-builder/creation/_hooks/useEntryList";
import { useCustomSectionList } from "@/modules/candidate-features/resume-builder/creation/_hooks/useCustomSectionList";
import { useSaveLine } from "@/modules/candidate-features/resume-builder/creation/_hooks/useSaveLine";
import { ENTRY_SECTIONS } from "@/modules/candidate-features/resume-builder/creation/_utils/entrySections";
import { bulletKey, splitBullets } from "@/modules/candidate-features/resume-builder/creation/_utils/bullets";
import type { WorkItem } from "@/modules/candidate-features/resume-builder/creation/_utils/workEntries";

type Data = Record<string, unknown>;
const asResume = (data: Data) => data as unknown as ResumeData;
const latestData: { current: Data } = { current: {} };

/** The editor around one section's list: the hook, its list and its dialog, saving to the mocked API. */
function Lists({ initial, section, hidden = [] }: { initial: Data; section: string; hidden?: string[] }) {
  const [resumeData, setResumeData] = useState(asResume(initial));
  const dataRef = useRef(asResume(initial));
  const line = useSaveLine();
  latestData.current = dataRef.current as unknown as Data;
  const lists = useEntrySections({
    resumeData, setResumeData, dataRef, resumeId: () => "r1", enhanced: false, settle: () => Promise.resolve(), line,
    onSaved: () => undefined, owner: "u1", contextResumeId: "r1", hidden, openList: section, openForm: null, openEntry: () => undefined,
  });
  return <DragDropContext onDragEnd={lists.onDragEnd}>{lists.listOf(section)}{lists.dialog}</DragDropContext>;
}

const sentLists = () => vi.mocked(updateResume).mock.calls.map((call) => JSON.stringify(call[1]));
const confirmDelete = () => fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
const typeInto = (box: HTMLElement, text: string) => {
  fireEvent.change(box, { target: { value: text } });
  fireEvent.keyDown(box, { key: "Enter" });
};

beforeEach(() => {
  vi.clearAllMocks();
  aiProps.last = null;
  vi.mocked(updateResume).mockResolvedValue({} as never);
});
afterEach(() => cleanup());

describe("Education: deleting from the editor list", () => {
  const school = (id: string, name: string) => ({ id, school: name, degree: "BSc" });

  it("refuses the last entry before any request, with the rule's own reason", async () => {
    render(<Lists initial={{ education: [school("e1", "MIT")] }} section="Education" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete MIT" }));
    expect(toast.error).toHaveBeenCalledWith("At least one education entry is required, so the last one can't be deleted. Add another one first.");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(deleteResumeSectionItem).not.toHaveBeenCalled();
  });

  it("explains a server refusal with the section's sentence, not a generic failure", async () => {
    vi.mocked(deleteResumeSectionItem).mockRejectedValue({ response: { status: 422, data: { detail: "At least 1 education entry is required" } } });
    render(<Lists initial={{ education: [school("e1", "MIT"), school("e2", "Yale")] }} section="Education" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Yale" }));
    confirmDelete();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith("At least one education entry is required, so the last one can't be deleted.");
  });

  it("control: deletes an entry when another saved one stays", async () => {
    vi.mocked(deleteResumeSectionItem).mockResolvedValue({} as never);
    render(<Lists initial={{ education: [school("e1", "MIT"), school("e2", "Yale")] }} section="Education" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Yale" }));
    confirmDelete();
    await waitFor(() => expect(deleteResumeSectionItem).toHaveBeenCalledWith("r1", "education", "e2"));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("other sections are not limited: the last work experience can go", async () => {
    vi.mocked(deleteResumeSectionItem).mockResolvedValue({} as never);
    render(<Lists initial={{ workExperience: [{ id: "w1", company: "Acme", role: "Engineer" }] }} section="Work Experience" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Engineer at Acme" }));
    confirmDelete();
    await waitFor(() => expect(deleteResumeSectionItem).toHaveBeenCalledWith("r1", "work_experience", "w1"));
  });
});

describe("the delete question and the list changing under it", () => {
  it("names the entry, not its place: a save put back while it is open deletes nothing else", async () => {
    const save = gate();
    vi.mocked(updateResume).mockImplementationOnce(async () => { await save.shut; throw new Error("offline"); });
    vi.mocked(deleteResumeSectionItem).mockResolvedValue({} as never);
    render(<Lists initial={{ workExperience: [{ id: "a", company: "Acme", role: "Engineer" }, { id: "b", company: "Beta", role: "Lead" }] }} section="Work Experience" />);
    fireEvent.click(screen.getByRole("button", { name: "Duplicate Engineer at Acme" }));
    // the copy sits at place 2, before Beta
    fireEvent.click(screen.getAllByRole("button", { name: "Delete Engineer at Acme" })[1]);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await act(async () => { save.open(); });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The change could not be saved. Please try again."));
    expect(screen.getAllByRole("button", { name: "Delete Engineer at Acme" })).toHaveLength(1);
    confirmDelete();
    await act(async () => { await Promise.resolve(); });
    expect(deleteResumeSectionItem).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Delete Lead at Beta" })).toBeInTheDocument();
  });

  it("control: the entry asked about is deleted", async () => {
    vi.mocked(deleteResumeSectionItem).mockResolvedValue({} as never);
    render(<Lists initial={{ workExperience: [{ id: "a", company: "Acme", role: "Engineer" }, { id: "b", company: "Beta", role: "Lead" }] }} section="Work Experience" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Lead at Beta" }));
    confirmDelete();
    await waitFor(() => expect(deleteResumeSectionItem).toHaveBeenCalledWith("r1", "work_experience", "b"));
  });

  it("no Add button while a bullet is being edited (it would close the edit and lose the text)", () => {
    render(<Lists initial={{ workExperience: [{ id: "a", company: "Acme", role: "Engineer", description: "Built A" }] }} section="Work Experience" />);
    expect(screen.getByRole("button", { name: "Add Bullet Point to Engineer at Acme" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit bullet 1 of Engineer at Acme" }));
    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Bullet Point to Engineer at Acme" })).toBeNull();
  });
});

describe("deleting an unchecked bullet", () => {
  const job = (description: string) => ({ workExperience: [{ id: "w1", company: "Acme", role: "Engineer", description }] });
  const markOf = (description: string) => bulletKey("workExperience", "w1", splitBullets(description).items[0].token);
  const cleared = (mark: string) => vi.mocked(setContentHidden).mock.calls.some(([, , key, hide]) => key === mark && hide === false);

  it("keeps the mark when the save fails, and the bullet comes back", async () => {
    const description = "Built A\nLed B";
    vi.mocked(updateResume).mockRejectedValue(new Error("offline"));
    render(<Lists initial={job(description)} section="Work Experience" hidden={[markOf(description)]} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete bullet 1 of Engineer at Acme" }));
    confirmDelete();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The change could not be saved. Please try again."));
    expect((latestData.current.workExperience as WorkItem[])[0].description).toBe(description);
    expect(cleared(markOf(description))).toBe(false);
  });

  it("keeps the mark when the delete is refused (the description stays over its limit)", async () => {
    const description = `Built A\n${"Y".repeat(1100)}\n${"Z".repeat(1100)}`;
    render(<Lists initial={job(description)} section="Work Experience" hidden={[markOf(description)]} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete bullet 1 of Engineer at Acme" }));
    confirmDelete();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This description can be at most 2000 characters."));
    await act(async () => { await Promise.resolve(); });
    expect(updateResume).not.toHaveBeenCalled();
    expect(cleared(markOf(description))).toBe(false);
  });

  it("control: clears the mark once the server has the delete", async () => {
    const description = "Built A\nLed B";
    render(<Lists initial={job(description)} section="Work Experience" hidden={[markOf(description)]} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete bullet 1 of Engineer at Acme" }));
    confirmDelete();
    await waitFor(() => expect(cleared(markOf(description))).toBe(true));
    expect(sentLists()[0]).not.toContain("Built A");
  });
});

/** A promise and the function that settles it. */
const gate = () => {
  let open!: () => void;
  const shut = new Promise<void>((resolve) => { open = resolve; });
  return { shut, open };
};

describe("a save that fails after an earlier save already sent its change", () => {
  const config = ENTRY_SECTIONS["Work Experience"];
  const initial = { workExperience: [{ id: "w1", company: "Acme", role: "Engineer", description: "One" }] } as Data;
  const withText = (text: string) => (entries: WorkItem[]) => entries.map((entry) => ({ ...entry, description: text }));

  const mount = (settle: () => Promise<unknown>) => renderHook(() => {
    const [resumeData, setResumeData] = useState(asResume(initial));
    const dataRef = useRef(asResume(initial));
    const line = useSaveLine();
    const list = useEntryList({
      resumeData, setResumeData, dataRef, resumeId: () => "r1", enhanced: false, settle, line,
      onSaved: () => undefined, owner: "u1", contextResumeId: "r1", hidden: [],
    });
    return { list, dataRef };
  });

  it("entry list: keeps the newer change the server already has", async () => {
    const first = gate();
    let calls = 0;
    const { result } = mount(() => (calls++ === 0 ? first.shut : Promise.resolve()));
    vi.mocked(updateResume).mockResolvedValueOnce({} as never).mockRejectedValueOnce(new Error("timeout"));
    let outcomes: Promise<boolean>[] = [];
    act(() => {
      outcomes = [result.current.list.save(config, withText("Two")), result.current.list.save(config, withText("Three"))];
    });
    await act(async () => { first.open(); await Promise.all(outcomes); });
    // the first save sent "Three" too, and the server took it
    expect(sentLists()[0]).toContain("Three");
    expect((result.current.dataRef.current.workExperience as WorkItem[])[0].description).toBe("Three");
    expect(toast.error).not.toHaveBeenCalled();
    expect(await Promise.all(outcomes)).toEqual([true, true]);
  });

  it("entry list: a save that fails after a delete went through does not bring the deleted entry back", async () => {
    const first = gate();
    let calls = 0;
    const two = { workExperience: [{ id: "x", company: "Acme", role: "Engineer" }, { id: "y", company: "Beta", role: "Lead" }] } as Data;
    const { result } = renderHook(() => {
      const [resumeData, setResumeData] = useState(asResume(two));
      const dataRef = useRef(asResume(two));
      const line = useSaveLine();
      const list = useEntryList({
        resumeData, setResumeData, dataRef, resumeId: () => "r1", enhanced: false, settle: () => (calls++ === 0 ? first.shut : Promise.resolve()), line,
        onSaved: () => undefined, owner: "u1", contextResumeId: "r1", hidden: [],
      });
      return { list, dataRef };
    });
    vi.mocked(deleteResumeSectionItem).mockResolvedValue({} as never);
    vi.mocked(updateResume).mockRejectedValueOnce(new Error("offline"));
    let done: Promise<unknown>[] = [];
    act(() => {
      done = [result.current.list.deleteEntry(config, 0), result.current.list.save(config, withText("Changed"))];
    });
    await act(async () => { first.open(); await Promise.all(done); });
    expect(deleteResumeSectionItem).toHaveBeenCalledWith("r1", "work_experience", "x");
    expect((result.current.dataRef.current.workExperience as WorkItem[]).map((entry) => entry.id)).toEqual(["y"]);
  });

  it("control: a lone failed save is put back and reported", async () => {
    const { result } = mount(() => Promise.resolve());
    vi.mocked(updateResume).mockRejectedValueOnce(new Error("timeout"));
    let outcome: Promise<boolean> = Promise.resolve(true);
    act(() => { outcome = result.current.list.save(config, withText("Two")); });
    await act(async () => { await outcome; });
    expect((result.current.dataRef.current.workExperience as WorkItem[])[0].description).toBe("One");
    expect(toast.error).toHaveBeenCalledWith("The change could not be saved. Please try again.");
  });

  const strengths = (value: string): CustomSection[] => [{ sectionName: "Strengths", fields: [{ id: "f1", fieldName: "Strengths", fieldType: "textarea", value }] } as unknown as CustomSection];
  const mountCustom = (settle: () => Promise<unknown>, persist: (id: string, sections: CustomSection[]) => Promise<CustomSection[] | undefined>) => renderHook(() => {
    const start = asResume({ customSections: strengths("One\nTwo\nThree") });
    const [resumeData, setResumeData] = useState(start);
    const dataRef = useRef(start);
    const line = useSaveLine();
    const list = useCustomSectionList({
      resumeData, setResumeData, dataRef, resumeId: () => "r1", owner: "u1", contextResumeId: "r1", hidden: [], persist, line, settle,
      onSaved: () => undefined, openList: "Strengths", openForm: null, openFormAt: () => undefined,
    });
    return { list, dataRef };
  });
  const drag = (from: number, to: number) => ({
    type: `custom-point:${JSON.stringify(["Strengths", "f1"])}`, source: { index: from, droppableId: "d" }, destination: { index: to, droppableId: "d" },
  }) as never;
  const valueNow = (dataRef: { current: ResumeData }) => dataRef.current.customSections?.[0].fields[0].value;

  it("custom section: keeps the newer change the server already has", async () => {
    const first = gate();
    let calls = 0;
    const sent: string[] = [];
    const persist = vi.fn(async (_id: string, sections: CustomSection[]) => {
      sent.push(String(sections[0].fields[0].value));
      if (sent.length === 2) throw new Error("timeout");
      return undefined;
    });
    const { result } = mountCustom(() => (calls++ === 0 ? first.shut : Promise.resolve()), persist);
    act(() => { result.current.list.onDragEnd(drag(0, 1)); });
    act(() => { result.current.list.onDragEnd(drag(0, 2)); });
    const newest = valueNow(result.current.dataRef);
    await act(async () => { first.open(); });
    await waitFor(() => expect(persist).toHaveBeenCalledTimes(2));
    await act(async () => { await Promise.resolve(); });
    expect(sent[0]).toBe(newest);
    expect(valueNow(result.current.dataRef)).toBe(newest);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("entry list: when two queued saves both fail, both changes go back", async () => {
    const first = gate();
    let calls = 0;
    const { result } = mount(() => (calls++ === 0 ? first.shut : Promise.resolve()));
    vi.mocked(updateResume).mockRejectedValue(new Error("offline"));
    let outcomes: Promise<boolean>[] = [];
    act(() => {
      outcomes = [result.current.list.save(config, withText("Two")), result.current.list.save(config, withText("Three"))];
    });
    await act(async () => { first.open(); await Promise.all(outcomes); });
    expect((result.current.dataRef.current.workExperience as WorkItem[])[0].description).toBe("One");
    expect(await Promise.all(outcomes)).toEqual([false, false]);
  });

  it("custom section: when two queued saves both fail, both changes go back", async () => {
    const first = gate();
    let calls = 0;
    const persist = vi.fn(async () => { throw new Error("offline"); });
    const { result } = mountCustom(() => (calls++ === 0 ? first.shut : Promise.resolve()), persist);
    act(() => { result.current.list.onDragEnd(drag(0, 1)); });
    act(() => { result.current.list.onDragEnd(drag(0, 2)); });
    await act(async () => { first.open(); });
    await waitFor(() => expect(persist).toHaveBeenCalledTimes(2));
    await act(async () => { await Promise.resolve(); });
    expect(valueNow(result.current.dataRef)).toBe("One\nTwo\nThree");
  });

  it("control: custom section, a lone failed save is put back", async () => {
    const persist = vi.fn(async () => { throw new Error("timeout"); });
    const { result } = mountCustom(() => Promise.resolve(), persist);
    act(() => { result.current.list.onDragEnd(drag(0, 1)); });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The change could not be saved. Please try again."));
    expect(valueNow(result.current.dataRef)).toBe("One\nTwo\nThree");
  });
});

describe("deleting an unchecked item of a custom section", () => {
  const field = { id: "f1", fieldName: "Strengths", fieldType: "textarea", value: "One\nTwo" };
  const markOne = `point:Strengths:f1:${splitBullets("One\nTwo").items[0].token}`;
  const cleared = () => vi.mocked(setContentHidden).mock.calls.some(([, , key, hide]) => key === markOne && hide === false);
  function Custom({ persist, settle }: { persist: (id: string, sections: CustomSection[]) => Promise<CustomSection[] | undefined>; settle: () => Promise<unknown> }) {
    const start = asResume({ customSections: [{ sectionName: "Strengths", fields: [field] }] });
    const [resumeData, setResumeData] = useState(start);
    const dataRef = useRef(start);
    const line = useSaveLine();
    const list = useCustomSectionList({
      resumeData, setResumeData, dataRef, resumeId: () => "r1", owner: "u1", contextResumeId: "r1", hidden: [markOne], persist, line, settle,
      onSaved: () => undefined, openList: "Strengths", openForm: null, openFormAt: () => undefined,
    });
    return <DragDropContext onDragEnd={list.onDragEnd}>{list.listOf("Strengths")}{list.dialog}</DragDropContext>;
  }

  it("keeps the mark while the save runs and clears it once the server has the delete", async () => {
    const first = gate();
    const persist = vi.fn(async () => undefined);
    render(<Custom persist={persist} settle={() => first.shut} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete item 1 of Strengths" }));
    confirmDelete();
    await act(async () => { await Promise.resolve(); });
    expect(cleared()).toBe(false);
    await act(async () => { first.open(); });
    await waitFor(() => expect(cleared()).toBe(true));
  });

  it("keeps the mark when the save fails", async () => {
    const persist = vi.fn(async () => { throw new Error("offline"); });
    render(<Custom persist={persist} settle={() => Promise.resolve()} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete item 1 of Strengths" }));
    confirmDelete();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The change could not be saved. Please try again."));
    expect(cleared()).toBe(false);
  });
});

describe("Service Record career progression (a paragraph)", () => {
  const record = (careerProgression: string) => ({ serviceRecord: [{ id: "s1", service: "IAS", careerProgression }] });
  const storedText = () => {
    const body = vi.mocked(updateResume).mock.calls.at(-1)?.[1] as unknown;
    const found = JSON.stringify(body).match(/"careerProgression":("(?:[^"\\]|\\.)*")/);
    return found ? (JSON.parse(found[1]) as string) : null;
  };

  it("a typed text with markup is stored escaped and reads back as the same text", async () => {
    render(<Lists initial={record("")} section="Service Record" />);
    fireEvent.click(screen.getByRole("button", { name: "Add Career Progression to IAS" }));
    const typed = "<img src=x onerror=alert(1)> Led the district";
    typeInto(screen.getByRole("textbox"), typed);
    await waitFor(() => expect(updateResume).toHaveBeenCalled());
    const stored = storedText() as string;
    expect(stored).not.toContain("<img");
    expect(stored).toContain("&lt;img");
    expect(splitBullets(stored).items.map((item) => item.text)).toEqual([typed]);
  });

  it("a rewritten line with markup is stored escaped", async () => {
    render(<Lists initial={record("Officer → Collector")} section="Service Record" />);
    fireEvent.click(screen.getByRole("button", { name: "Edit bullet 1 of IAS" }));
    typeInto(screen.getByRole("textbox"), "Collector <Joint Secretary>");
    await waitFor(() => expect(updateResume).toHaveBeenCalled());
    const stored = storedText() as string;
    expect(stored).not.toContain("<Joint");
    expect(splitBullets(stored).items.map((item) => item.text)).toEqual(["Collector <Joint Secretary>"]);
  });

  it("control: plain text stays plain", async () => {
    render(<Lists initial={record("Officer → Collector")} section="Service Record" />);
    fireEvent.click(screen.getByRole("button", { name: "Edit bullet 1 of IAS" }));
    typeInto(screen.getByRole("textbox"), "Officer → Collector & Commissioner");
    await waitFor(() => expect(updateResume).toHaveBeenCalled());
    expect(storedText()).toBe("Officer → Collector & Commissioner");
  });

  it("its AI is asked for a paragraph", () => {
    render(<Lists initial={record("Officer → Collector")} section="Service Record" />);
    fireEvent.click(screen.getByRole("button", { name: "AI Writing Assistant for bullet 1 of IAS" }));
    expect(screen.getByTestId("bullet-ai")).toBeInTheDocument();
    expect(aiProps.last?.about.paragraph).toBe(true);
  });

  it("control: a job's bullet is not a paragraph", () => {
    render(<Lists initial={{ workExperience: [{ id: "w1", company: "Acme", role: "Engineer", description: "Built A" }] }} section="Work Experience" />);
    fireEvent.click(screen.getByRole("button", { name: "AI Writing Assistant for bullet 1 of Engineer at Acme" }));
    expect(aiProps.last?.about.paragraph).toBeFalsy();
  });

  it("the AI is not offered a text longer than its prompt takes", () => {
    render(<Lists initial={record("A".repeat(2001))} section="Service Record" />);
    fireEvent.click(screen.getByRole("button", { name: "AI Writing Assistant for bullet 1 of IAS" }));
    expect(toast.error).toHaveBeenCalledWith("The AI can rewrite a text of at most 2000 characters.");
    expect(screen.queryByTestId("bullet-ai")).toBeNull();
  });

  describe("the saved entry's card in the form", () => {
    let ctx: ReturnType<typeof useResume>;
    const Probe = () => {
      ctx = useResume();
      return <p data-testid="ready">ready</p>;
    };
    beforeEach(() => {
      window.localStorage.clear();
      localStorage.setItem("current_resume_id", "r1");
      vi.mocked(getResumeById).mockResolvedValue({
        id: "r1",
        personalInfo: { fullname: "Avery", email: "avery@example.com", phone: "+14155550101", location: "Remote" },
        professionalSummary: { summary: "Summary", targetRole: "Engineer" },
      } as never);
    });

    it("runs the stored text through the sanitizer", async () => {
      const tree = (open: boolean) => (
        <ResumeProvider resumeId="r1">
          <Probe />
          {open && <ServiceRecord />}
        </ResumeProvider>
      );
      const view = render(tree(false));
      await screen.findByTestId("ready");
      await waitFor(() => expect(ctx.resumeData.personalInfo.fullname).toBe("Avery"));
      await act(async () => {
        ctx.setResumeData((prev) => ({ ...prev, ...record("<img src=x onerror=\"window.__xss=1\"><b>Officer</b>") }) as never);
      });
      view.rerender(tree(true));
      const card = await screen.findByText("Officer");
      expect(card.tagName).toBe("B");
      expect(view.container.querySelector("img")).toBeNull();
    });
  });
});

describe("ConfirmDialog", () => {
  const dialog = (onCancel = vi.fn()) => (
    <ConfirmDialog title="Delete bullet point?" message="This removes it." confirmLabel="Delete" onConfirm={vi.fn()} onCancel={onCancel} />
  );
  const button = (name: string) => within(screen.getByRole("alertdialog")).getByRole("button", { name });

  it("Tab from the last button goes back to the first, Shift+Tab from the first to the last", () => {
    render(<><button type="button">Behind</button>{dialog()}</>);
    expect(button("Cancel")).toHaveFocus();
    fireEvent.keyDown(button("Cancel"), { key: "Tab", shiftKey: true });
    expect(button("Delete")).toHaveFocus();
    fireEvent.keyDown(button("Delete"), { key: "Tab" });
    expect(button("Cancel")).toHaveFocus();
  });

  it("Tab with the focus outside the dialog brings it back inside", () => {
    render(<><button type="button">Behind</button>{dialog()}</>);
    screen.getByRole("button", { name: "Behind" }).focus();
    fireEvent.keyDown(document.activeElement as Element, { key: "Tab" });
    expect(button("Cancel")).toHaveFocus();
  });

  it("control: Tab between its own buttons is left to the browser", () => {
    render(dialog());
    const event = fireEvent.keyDown(button("Cancel"), { key: "Tab" });
    expect(event).toBe(true);
    expect(button("Cancel")).toHaveFocus();
  });

  it("Escape cancels even when the focus is on the page", () => {
    const onCancel = vi.fn();
    render(dialog(onCancel));
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("gives the focus back to what had it before it opened", () => {
    const Opener = ({ open }: { open: boolean }) => (
      <><button type="button">Delete bullet 1</button>{open && dialog()}</>
    );
    const view = render(<Opener open={false} />);
    const opener = screen.getByRole("button", { name: "Delete bullet 1" });
    opener.focus();
    view.rerender(<Opener open />);
    expect(button("Cancel")).toHaveFocus();
    view.rerender(<Opener open={false} />);
    expect(opener).toHaveFocus();
  });
});
