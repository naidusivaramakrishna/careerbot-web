/**
 * The AI's improvements are asked for only once the score is calculated and current, again when a new score arrives,
 * and the last list is kept while the score is out of date (a fix just applied stays on screen).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

import { useBuilderScoreSuggestions } from "@/modules/candidate-features/resume-builder/creation/_hooks/useBuilderScoreSuggestions";
import { getBuilderScoreSuggestions, type BuilderScoreSuggestionsResponse } from "@/modules/candidate-features/resume-core/resumeApi";

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ getBuilderScoreSuggestions: vi.fn() }));
const mockGet = vi.mocked(getBuilderScoreSuggestions);

const list = (id: string, score = 76): BuilderScoreSuggestionsResponse => ({
  resume_id: id, score, suggestions: [{ suggestion_id: "skills_evidence_gap", section: "Skills", fix_type: "auto", penalty_pts: 5.6 }],
});

type Props = { resumeId: string | null; enabled: boolean; key?: string | number | null };
const mount = (initial: Props) =>
  renderHook((p: Props) => useBuilderScoreSuggestions(p.resumeId, p.enabled, p.key), { initialProps: initial });

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { vi.useRealTimers(); });

describe("useBuilderScoreSuggestions", () => {
  it("asks for nothing until the score is calculated and current", () => {
    const hook = mount({ resumeId: "r1", enabled: false });
    expect(mockGet).not.toHaveBeenCalled();
    expect(hook.result.current).toEqual({ data: null, loading: false, error: null });
  });

  it("loads the list once the score is current", async () => {
    mockGet.mockResolvedValue(list("r1"));
    const hook = mount({ resumeId: "r1", enabled: true });
    expect(hook.result.current.loading).toBe(true);
    await waitFor(() => expect(hook.result.current.data?.suggestions).toHaveLength(1));
    expect(mockGet).toHaveBeenCalledWith("r1");
    expect(hook.result.current.loading).toBe(false);
  });

  it("asks again when a new score arrives", async () => {
    mockGet.mockResolvedValueOnce(list("r1", 76)).mockResolvedValueOnce(list("r1", 81));
    const hook = mount({ resumeId: "r1", enabled: true, key: "10:00" });
    await waitFor(() => expect(hook.result.current.data?.score).toBe(76));
    hook.rerender({ resumeId: "r1", enabled: true, key: "10:05" });
    await waitFor(() => expect(hook.result.current.data?.score).toBe(81));
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it("keeps the last list while the score is out of date, without asking again", async () => {
    mockGet.mockResolvedValue(list("r1"));
    const hook = mount({ resumeId: "r1", enabled: true });
    await waitFor(() => expect(hook.result.current.data).not.toBeNull());

    hook.rerender({ resumeId: "r1", enabled: false });
    expect(hook.result.current.data?.suggestions).toHaveLength(1);
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it("never returns the list of another resume", async () => {
    mockGet.mockResolvedValue(list("r1"));
    const hook = mount({ resumeId: "r1", enabled: true });
    await waitFor(() => expect(hook.result.current.data).not.toBeNull());

    hook.rerender({ resumeId: "r2", enabled: false });
    expect(hook.result.current.data).toBeNull();
  });

  it.each([404, 409])("treats %s (no current score to take suggestions from) as nothing to show, not an error", async (status) => {
    mockGet.mockRejectedValue({ response: { status } });
    const hook = mount({ resumeId: "r1", enabled: true });
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    expect(hook.result.current.error).toBeNull();
    expect(hook.result.current.data).toBeNull();
  });

  it("reports any other failure and keeps what it had", async () => {
    mockGet.mockResolvedValueOnce(list("r1")).mockRejectedValueOnce({ response: { status: 500, data: { detail: { message: "The scoring service is down." } } } });
    const hook = mount({ resumeId: "r1", enabled: true, key: "a" });
    await waitFor(() => expect(hook.result.current.data).not.toBeNull());
    hook.rerender({ resumeId: "r1", enabled: true, key: "b" });

    await waitFor(() => expect(hook.result.current.error).toBe("The scoring service is down."));
    expect(hook.result.current.data?.suggestions).toHaveLength(1);
  });

  it("tries again a few seconds later while the server is still preparing the suggestions (503)", async () => {
    vi.useFakeTimers();
    mockGet.mockRejectedValueOnce({ response: { status: 503 } }).mockResolvedValueOnce(list("r1"));
    const hook = mount({ resumeId: "r1", enabled: true });

    await act(async () => { await Promise.resolve(); });
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(hook.result.current.data).toBeNull();

    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(mockGet).toHaveBeenCalledTimes(2);
    expect(hook.result.current.data?.suggestions).toHaveLength(1);
  });

  it("stops saying it is loading when the score goes out of date while a request is still running", async () => {
    let finish: (value: BuilderScoreSuggestionsResponse) => void = () => undefined;
    mockGet.mockImplementation(() => new Promise<BuilderScoreSuggestionsResponse>((resolve) => { finish = resolve; }));
    const hook = mount({ resumeId: "r1", enabled: true });
    expect(hook.result.current.loading).toBe(true);

    hook.rerender({ resumeId: "r1", enabled: false });   // the user edited: the score is stale, the request is dropped
    expect(hook.result.current.loading).toBe(false);
    await act(async () => { finish(list("r1")); });       // its late answer is ignored
    expect(hook.result.current.data).toBeNull();
    expect(hook.result.current.loading).toBe(false);
  });

  it("does not keep another resume's error after switching to a resume that is not ready", async () => {
    mockGet.mockRejectedValue(new Error("boom"));
    const hook = mount({ resumeId: "r1", enabled: true });
    await waitFor(() => expect(hook.result.current.error).toBe("boom"));

    hook.rerender({ resumeId: "r2", enabled: false });
    expect(hook.result.current.error).toBeNull();
  });

  it("stops asking after it is unmounted", async () => {
    vi.useFakeTimers();
    mockGet.mockRejectedValue({ response: { status: 503 } });
    const hook = mount({ resumeId: "r1", enabled: true });
    await act(async () => { await Promise.resolve(); });
    hook.unmount();

    await vi.advanceTimersByTimeAsync(20000);
    expect(mockGet).toHaveBeenCalledTimes(1);
  });
});
