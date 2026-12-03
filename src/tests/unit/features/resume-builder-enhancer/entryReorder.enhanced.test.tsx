/**
 * Enhanced resumes: a drag or a duplicate tells the server the order is new (the server otherwise keeps stored entries
 * in place), and the answer to a save does not replace the editor's data while a later save waits.
 */
import { useRef, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { DropResult } from "@hello-pangea/dnd";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({ default: http, httpClient: http }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } } }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/resume-core/resumeApi")>()),
  updateResume: vi.fn(async () => ({})),
  deleteResumeSectionItem: vi.fn(async () => undefined),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({
  updateEnhancedResume: vi.fn(async () => ({})),
  deleteSectionItemFromEnhancedResume: vi.fn(async () => undefined),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { updateResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { updateEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import { useEntrySections } from "@/modules/candidate-features/resume-builder/creation/_hooks/useEntrySections";
import { useSaveLine } from "@/modules/candidate-features/resume-builder/creation/_hooks/useSaveLine";
import type { ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

const JOBS = ["A", "B", "C"].map((name) => ({ id: name, company: name, role: "Developer", description: `${name} point.` }));
type Request = { enhanced_sections: { workExperience: Array<{ id: string }> }; reorder_sections?: string[] };

const editor = (enhanced = true) => renderHook(() => {
  const [resumeData, setResumeData] = useState({ workExperience: JOBS } as unknown as ResumeData);
  const dataRef = useRef(resumeData);
  dataRef.current = resumeData;
  const line = useSaveLine();
  const lists = useEntrySections({
    resumeData, setResumeData, dataRef, line, enhanced,
    resumeId: () => "R1", settle: async () => undefined, onSaved: () => undefined,
    owner: "ada@example.com", contextResumeId: "R1", hidden: [], openList: "Work Experience", openForm: null, openEntry: () => undefined,
  });
  return { lists, resumeData };
});
type Editor = ReturnType<typeof editor>;
const actions = (view: Editor) => (view.result.current.lists.listOf("Work Experience") as React.ReactElement<{
  onDuplicateEntry: (entry: number) => void; onSaveBullet: (entry: number, token: string | null, text: string) => void;
}>).props;
const drag = (view: Editor, from: number, to: number) => view.result.current.lists.onDragEnd({
  type: "exp-entry:workExperience", source: { index: from, droppableId: "x" }, destination: { index: to, droppableId: "x" },
} as DropResult);
const settled = () => act(async () => { await new Promise((done) => setTimeout(done, 30)); });
const requests = () => vi.mocked(updateEnhancedResume).mock.calls.map((call) => call[1] as unknown as Request);
const ids = (request: Request) => request.enhanced_sections.workExperience.map((entry) => entry.id);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("an enhanced resume's new order", () => {
  it("a drag sends the list in its new order with the note", async () => {
    const view = editor();
    act(() => drag(view, 2, 0));
    await settled();
    expect(requests()).toHaveLength(1);
    expect(ids(requests()[0])).toEqual(["C", "A", "B"]);
    expect(requests()[0].reorder_sections).toEqual(["workExperience"]);
  });

  it("a duplicate sends the copy under its original, with the note", async () => {
    const view = editor();
    act(() => actions(view).onDuplicateEntry(0));
    await settled();
    const sent = ids(requests()[0]);
    expect(sent).toHaveLength(4);
    expect([sent[0], sent[2], sent[3]]).toEqual(["A", "B", "C"]);
    expect(requests()[0].reorder_sections).toEqual(["workExperience"]);
  });

  it("another change of the list sends no note", async () => {
    const view = editor();
    act(() => actions(view).onSaveBullet(0, null, "New point."));
    await settled();
    expect(requests()[0]).not.toHaveProperty("reorder_sections");
  });

  it("a change made before the drag is answered keeps both, and only the last answer may replace the editor's data", async () => {
    const view = editor();
    const answers: Array<() => void> = [];
    const superseded: boolean[] = [];
    vi.mocked(updateEnhancedResume).mockImplementation((_id, _request, options) => new Promise((done) => {
      answers.push(() => { superseded.push(Boolean(options?.superseded?.())); done({} as never); });
    }) as never);
    act(() => drag(view, 2, 0));
    await settled();
    act(() => actions(view).onSaveBullet(0, null, "New point."));
    await settled();
    expect(requests()).toHaveLength(1); // one at a time
    await act(async () => answers[0]());
    await settled();
    await act(async () => answers[1]());
    await settled();
    expect(superseded).toEqual([true, false]);
    expect(ids(requests()[1])).toEqual(["C", "A", "B"]);
    expect(JSON.stringify(requests()[1])).toContain("New point.");
  });

  it("a refused drag puts the list back and the next save does not claim a new order", async () => {
    const view = editor();
    vi.mocked(updateEnhancedResume).mockRejectedValueOnce(new Error("no"));
    act(() => drag(view, 2, 0));
    await settled();
    expect(view.result.current.resumeData.workExperience.map((job) => job.id)).toEqual(["A", "B", "C"]);
    act(() => actions(view).onSaveBullet(0, null, "New point."));
    await settled();
    expect(requests()[1]).not.toHaveProperty("reorder_sections");
  });

  it("the builder saves a drag as before, without the note", async () => {
    const view = editor(false);
    act(() => drag(view, 2, 0));
    await settled();
    expect(updateEnhancedResume).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(updateResume).mock.calls[0][1])).not.toContain("reorder_sections");
  });
});

describe("the request and its answer", () => {
  const answered = async (superseded?: () => boolean) => {
    const actual = await vi.importActual<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>("@/modules/candidate-features/enhancer/enhancerApi");
    const events: Array<{ origin?: string }> = [];
    const listen = (event: Event) => events.push((event as CustomEvent).detail);
    window.addEventListener("enhanced-resume-score-sync", listen);
    http.patch.mockResolvedValue({ data: {}, status: 200, headers: {} });
    await actual.updateEnhancedResume("R1", { reorder_sections: ["projects"], enhanced_sections: { projects: [] } }, superseded ? { superseded } : undefined);
    window.removeEventListener("enhanced-resume-score-sync", listen);
    return events;
  };

  it("sends the note to the server, and marks an answer a later save has superseded", async () => {
    expect((await answered(() => true))[0].origin).toBe("superseded");
    expect(JSON.stringify(http.patch.mock.calls[0][1])).toContain('"reorder_sections":["projects"]');
    expect((await answered(() => false))[0].origin).toBeUndefined();
    expect((await answered())[0].origin).toBeUndefined();
  });
});
