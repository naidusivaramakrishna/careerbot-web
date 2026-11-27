/** AB#2990: AI Writer shows 4 or 5 points, topping up a thin answer with one more request. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { mergeOptions, MIN_OPTIONS, MAX_OPTIONS } from "@/modules/candidate-features/resume-builder/creation/_lib/suggestionOptions";

const generate = vi.fn();
vi.mock("@/modules/candidate-features/resume-core/suggestionGenerationApi", () => ({ generateAIDescription: (...a: unknown[]) => generate(...a) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { error: vi.fn(), warn: vi.fn() } }));

import { useAISuggestions } from "@/modules/candidate-features/resume-builder/creation/_hooks/useAISuggestions";

describe("mergeOptions", () => {
  it("keeps the first answer, adds only new points, and stops at the maximum", () => {
    expect(mergeOptions(["A"], ["B", "C", "D", "E", "F", "G"])).toEqual(["A", "B", "C", "D", "E"]);
    expect(MAX_OPTIONS).toBe(5);
  });
  it("ignores repeats whatever their case or spacing, and blanks", () => {
    expect(mergeOptions(["Led a team"], ["  led   a TEAM ", "", "Built an API"])).toEqual(["Led a team", "Built an API"]);
  });
});

describe("useAISuggestions: bullet sections get 4 or 5 points", () => {
  beforeEach(() => { generate.mockReset(); });

  const run = async (type?: "experience" | "project" | "summary") => {
    const { result } = renderHook(() => useAISuggestions({ topUp: true }));   // what the builder's bullet sections use
    await act(async () => { await result.current.generateSuggestions(0, "prompt", type); });
    return result.current;
  };

  it("asks once more when the AI answers with one point, and shows the combined, different points", async () => {
    generate.mockResolvedValueOnce(["Led a team of 5"]).mockResolvedValueOnce(["Built an API", "Led a team of 5", "Cut costs", "Mentored juniors"]);
    const out = await run("experience");
    expect(generate).toHaveBeenCalledTimes(2);
    expect(out.suggestions[0]).toEqual(["Led a team of 5", "Built an API", "Cut costs", "Mentored juniors"]);
    expect(out.suggestions[0].length).toBeGreaterThanOrEqual(MIN_OPTIONS);
    expect(out.activePopup).toBe(0);
  });

  it("does not ask again when 4 or 5 points came back", async () => {
    generate.mockResolvedValue(["a", "b", "c", "d"]);
    const out = await run("project");
    expect(generate).toHaveBeenCalledTimes(1);
    expect(out.suggestions[0]).toEqual(["a", "b", "c", "d"]);
  });

  it("still shows the first answer when the extra request fails", async () => {
    generate.mockResolvedValueOnce(["only one"]).mockRejectedValueOnce(new Error("boom"));
    const out = await run("experience");
    expect(out.suggestions[0]).toEqual(["only one"]);
    expect(out.activePopup).toBe(0);
  });

  it("leaves the summary (a single paragraph the user replaces) with one request", async () => {
    generate.mockResolvedValue(["one summary"]);
    await run("summary");
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("an empty first answer is still an error, with no top-up", async () => {
    generate.mockRejectedValue(new Error("No content returned from AI"));
    const out = await run("experience");
    expect(generate).toHaveBeenCalledTimes(1);
    expect(out.activePopup).toBeNull();
  });
});

// The top-up is a second /ai/generate-description call per click and its cost is not settled: it is opt-in, the
// builder's bullet sections opt in, and the profile forms (which share this hook) never send the extra request.
describe("useAISuggestions: who may send the top-up request", () => {
  beforeEach(() => { generate.mockReset(); });

  it("sends one request per click by default (the profile forms' Experience, Projects and Summary)", async () => {
    generate.mockResolvedValue(["only one"]);
    const { result } = renderHook(() => useAISuggestions());
    for (const type of ["experience", "project", "summary"] as const) {
      await act(async () => { await result.current.generateSuggestions(0, "prompt", type); });
    }
    expect(generate).toHaveBeenCalledTimes(3);
    expect(result.current.suggestions[0]).toEqual(["only one"]);
  });

  it("with the top-up on, sends at most two requests per click, even when the second answer is thin too", async () => {
    generate.mockResolvedValue(["only one"]);
    const { result } = renderHook(() => useAISuggestions({ topUp: true }));
    await act(async () => { await result.current.generateSuggestions(0, "prompt", "experience"); });
    expect(generate).toHaveBeenCalledTimes(2);
    await act(async () => { await result.current.generateSuggestions(1, "prompt", "project"); });
    expect(generate).toHaveBeenCalledTimes(4);
  });

  it("the profile forms do not opt in; every builder bullet section does", async () => {
    const { readFileSync } = await import("node:fs");
    // Stage 3: the profile forms and the builder section editors were moved into src/modules (the old paths are re-export bridges)
    const read = (path: string) => readFileSync(`${process.cwd()}/src/modules/${path}`, "utf8");
    for (const form of ["projects/ProjectsForm.tsx", "experience/ExperienceForm.tsx", "PersonalInfoSection.tsx"]) {
      const source = read(`candidate-features/profile/_components/${form}`);
      expect(source, form).toContain("useAISuggestions()");
      expect(source, form).not.toMatch(/topUp/);
    }
    for (const section of ["WorkExperience", "Internships", "Projects", "Achievements", "Hobbies", "Interests", "ServiceRecord"]) {
      expect(read(`candidate-features/resume-builder/creation/_components/editor/sections/${section}.tsx`), section).toContain("useAISuggestions({ topUp: true })");
    }
  });
});

// The request budget per click stated at useAISuggestions: 1 by default, at most 2 with the top-up, nothing extra for
// a click on an entry that is still loading, and no top-up after unmount.
describe("useAISuggestions: request budget per click", () => {
  beforeEach(() => { generate.mockReset(); });

  const deferred = () => {
    let resolve!: (value: string[]) => void;
    const promise = new Promise<string[]>((r) => { resolve = r; });
    return { promise, resolve };
  };

  it("a profile-form click (no top-up) sends exactly 1 request, even when the answer has one point", async () => {
    generate.mockResolvedValue(["only one"]);
    const { result } = renderHook(() => useAISuggestions());
    await act(async () => { await result.current.generateSuggestions(0, "prompt", "experience"); });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("a builder click sends at most 2 requests, and 1 when the first answer is long enough", async () => {
    generate.mockResolvedValue(["only one"]);
    const { result } = renderHook(() => useAISuggestions({ topUp: true }));
    await act(async () => { await result.current.generateSuggestions(0, "prompt", "experience"); });
    expect(generate).toHaveBeenCalledTimes(2);
    generate.mockReset();
    generate.mockResolvedValue(["a", "b", "c", "d"]);
    await act(async () => { await result.current.generateSuggestions(1, "prompt", "experience"); });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("a rapid double-click on the same entry does not multiply requests (builder: still at most 2)", async () => {
    const first = deferred();
    generate.mockReturnValueOnce(first.promise).mockResolvedValue(["b", "c", "d"]);
    const { result } = renderHook(() => useAISuggestions({ topUp: true }));
    let one!: Promise<void>;
    let two!: Promise<void>;
    act(() => {
      one = result.current.generateSuggestions(0, "prompt", "experience");
      two = result.current.generateSuggestions(0, "prompt", "experience");
    });
    expect(generate).toHaveBeenCalledTimes(1);
    await act(async () => { first.resolve(["a"]); await one; await two; });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(result.current.suggestions[0]).toEqual(["a", "b", "c", "d"]);
  });

  it("a rapid double-click from a profile form sends 1 request", async () => {
    const first = deferred();
    generate.mockReturnValueOnce(first.promise);
    const { result } = renderHook(() => useAISuggestions());
    let one!: Promise<void>;
    act(() => {
      one = result.current.generateSuggestions(0, "prompt", "project");
      void result.current.generateSuggestions(0, "prompt", "project");
      void result.current.generateSuggestions(0, "prompt", "project");
    });
    await act(async () => { first.resolve(["only one"]); await one; });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("the entry can be asked again once its request has finished", async () => {
    generate.mockResolvedValue(["a", "b", "c", "d"]);
    const { result } = renderHook(() => useAISuggestions({ topUp: true }));
    await act(async () => { await result.current.generateSuggestions(0, "prompt", "experience"); });
    await act(async () => { await result.current.generateSuggestions(0, "prompt", "experience"); });
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("a click on another entry while one loads is its own click, and keeps its spinner", async () => {
    const first = deferred();
    const second = deferred();
    generate.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useAISuggestions({ topUp: true }));
    let one!: Promise<void>;
    let two!: Promise<void>;
    act(() => { one = result.current.generateSuggestions(0, "prompt", "experience"); });
    act(() => { two = result.current.generateSuggestions(1, "prompt", "experience"); });
    expect(generate).toHaveBeenCalledTimes(2);
    await act(async () => { first.resolve(["a", "b", "c", "d"]); await one; });
    expect(result.current.loadingIndex).toBe(1);
    await act(async () => { second.resolve(["e", "f", "g", "h"]); await two; });
    expect(result.current.loadingIndex).toBeNull();
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("sends no top-up when the editor unmounts before the first answer", async () => {
    const first = deferred();
    generate.mockReturnValueOnce(first.promise).mockResolvedValue(["b", "c", "d"]);
    const { result, unmount } = renderHook(() => useAISuggestions({ topUp: true }));
    let one!: Promise<void>;
    act(() => { one = result.current.generateSuggestions(0, "prompt", "experience"); });
    unmount();
    await act(async () => { first.resolve(["a"]); await one; });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("shows no error toast for a request that fails after the editor unmounted (control: it does while mounted)", async () => {
    const { toast } = await import("sonner");
    vi.mocked(toast.error).mockClear();
    let reject!: (err: Error) => void;
    generate.mockReturnValueOnce(new Promise<string[]>((_, r) => { reject = r; }));
    const { result, unmount } = renderHook(() => useAISuggestions({ topUp: true }));
    let one!: Promise<void>;
    act(() => { one = result.current.generateSuggestions(0, "prompt", "experience"); });
    unmount();
    await act(async () => { reject(new Error("boom")); await one; });
    expect(toast.error).not.toHaveBeenCalled();

    generate.mockRejectedValueOnce(new Error("boom"));
    const mounted = renderHook(() => useAISuggestions({ topUp: true }));
    await act(async () => { await mounted.result.current.generateSuggestions(0, "prompt", "experience"); });
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("the top-up opts out of the HTTP layer's AI re-send; the first request does not", async () => {
    generate.mockResolvedValueOnce(["only one"]).mockResolvedValueOnce(["b", "c", "d"]);
    const { result } = renderHook(() => useAISuggestions({ topUp: true }));
    await act(async () => { await result.current.generateSuggestions(0, "prompt", "experience"); });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[0]).toEqual(["experience", "prompt"]);
    expect(generate.mock.calls[1]).toEqual(["experience", "prompt", { skipAiRetry: true }]);
  });

  it("when the later entry answers first, the spinner goes back to the entry still loading", async () => {
    const first = deferred();
    const second = deferred();
    generate.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useAISuggestions({ topUp: true }));
    let one!: Promise<void>;
    let two!: Promise<void>;
    act(() => { one = result.current.generateSuggestions(0, "prompt", "experience"); });
    act(() => { two = result.current.generateSuggestions(1, "prompt", "experience"); });
    await act(async () => { second.resolve(["e", "f", "g", "h"]); await two; });
    expect(result.current.loadingIndex).toBe(0);
    await act(async () => { first.resolve(["a", "b", "c", "d"]); await one; });
    expect(result.current.loadingIndex).toBeNull();
  });
});
