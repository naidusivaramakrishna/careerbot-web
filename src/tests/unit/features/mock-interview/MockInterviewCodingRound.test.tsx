import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
// Module mocks, browser stand-ins and the per-test reset shared by the mock-interview page suites.
import {
  mocks,
  MockAudioContext,
  MockWebSocket,
  getRole,
  queryRole,
  importLiveSessionPage,
  installMockInterviewPageHarness,
} from "./mockInterviewPageHarness";

// Split from MockInterviewPage.test.tsx so the page suites run in parallel workers (see the harness).

installMockInterviewPageHarness([importLiveSessionPage]);

describe("LiveInterviewSessionPage coding round (technical+coding)", () => {
  // careerbot-api develop2 mock_interview_live.py: the frame it really sends.
  const codingRoundStart = {
    type: "coding_round_start",
    problem: {
      slug: "two-sum",
      title: "Two Sum",
      difficulty: "medium",
      statement: "Return the indices of the two numbers that add up to target.",
      examples: [{ input: "[2,7,11,15], 9", output: "[0,1]" }],
      constraints: ["2 <= n <= 10^4"],
      starter_code: { python: "def two_sum(nums, target):\n    pass\n" },
    },
    instructions: "Write your solution below. You'll have follow-up questions to optimize your approach.",
  };
  // The editor appears after the 3 s CodingTransition countdown (and loads
  // lazily). Poll for it with a plain selector: a polled *ByRole / *ByLabelText
  // query rebuilds its error over the whole room on every miss, which starves
  // the countdown's timers. Then read it by its label once. Role queries use
  // the harness's getRole / queryRole (a *ByRole query costs seconds here).
  const findCodeEditor = async () => {
    await waitFor(() => { if (!document.querySelector('[aria-label="Code editor"]')) throw new Error("Code editor not shown yet"); }, { timeout: 15_000 });
    return screen.getByLabelText("Code editor");
  };
  const sentFrames = (ws: MockWebSocket) => ws.send.mock.calls.map(([raw]) => JSON.parse(raw as string));

  async function startCodingRound() {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); ws.emit(codingRoundStart); });
    return ws;
  }

  it("shows the api's problem and a default time limit, grades over the socket and handles code_graded / followup_graded", async () => {
    const ws = await startCodingRound();
    const avatarAudio = document.querySelector("audio");
    expect(avatarAudio).not.toBeNull();
    expect(getRole("heading", "Two Sum")).toBeInTheDocument();
    expect(screen.getByText("30 min time limit")).toBeInTheDocument();

    const editor = await findCodeEditor();
    expect(editor).toHaveValue("def two_sum(nums, target):\n    pass\n");
    expect(screen.getByText(/add up to target/)).toBeInTheDocument();
    expect(queryRole("button", /skip coding round/i)).toBeNull();
    // The avatar's media elements stay mounted (only hidden) so the
    // interviewer can still be heard during the coding round.
    expect(avatarAudio!.isConnected).toBe(true);

    fireEvent.change(editor, { target: { value: "def two_sum(n, t): return [0, 1]" } });
    fireEvent.click(getRole("button", /grade code/i));
    expect(sentFrames(ws)).toContainEqual({ type: "submit_code", code: "def two_sum(n, t): return [0, 1]", language: "python" });
    expect(sentFrames(ws).some((f) => f.type === "coding_answer")).toBe(false);
    expect(getRole("button", "Grading…")).toBeDisabled();

    // The technical+coding AI leg stays connected: its voice events must not swap the editor out.
    act(() => { ws.emit({ type: "turn_complete" }); });
    expect(screen.getByLabelText("Code editor")).toBeInTheDocument();

    act(() => { ws.emit({ type: "code_graded", score: 82, criteria: {}, summary: "Correct, O(n).", follow_up_count: 1 }); });
    expect(screen.getByText("Score: 82/100")).toBeInTheDocument();
    fireEvent.click(getRole("button", "Submit follow-up 1 of 1"));
    expect(sentFrames(ws)).toContainEqual({ type: "followup_answer", code: "def two_sum(n, t): return [0, 1]", attempt_number: 1 });

    act(() => { ws.emit({ type: "followup_graded", attempt_number: 1, score: 90, summary: "Optimal.", next_followup_available: false }); });
    expect(screen.getByText(/90\/100/)).toBeInTheDocument();
    expect(queryRole("button", /submit follow-up/i)).toBeNull();

    // Finish waits for the api's interview_complete (the completed screen
    // uploads the proctoring video) instead of leaving like "End early".
    fireEvent.click(getRole("button", "Finish interview"));
    expect(sentFrames(ws)).toContainEqual({ type: "end_interview" });
    expect(mocks.push).not.toHaveBeenCalledWith("/mock-interview/history");
    act(() => { ws.emit({ type: "interview_complete", report_id: "report-coding", overall_score: 82 }); });
    fireEvent.click(getRole("button", /view my report/i));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/report/report-coding");
  }, 450_000);

  it("stops microphone frames at the coding handoff and ignores only the stale coding-audio response", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); });
    await waitFor(() => expect(MockAudioContext.scriptProcessors.length).toBeGreaterThan(0));
    const processor = MockAudioContext.scriptProcessors[0];
    const queuedAudioCallback = processor.onaudioprocess;

    ws.send.mockClear();
    act(() => { ws.emit(codingRoundStart); });
    expect(processor.onaudioprocess).toBeNull();

    // A callback already queued by the browser is guarded after handoff.
    queuedAudioCallback?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(0.2) } });
    expect(sentFrames(ws).some((frame) => frame.type === "audio_chunk")).toBe(false);

    act(() => { ws.emit({ type: "error", code: "INVALID_ACTION", message: "Audio is not expected during the coding round." }); });
    expect(screen.queryByText("Audio is not expected during the coding round.")).not.toBeInTheDocument();

    // Genuine coding errors remain visible and actionable.
    act(() => { ws.emit({ type: "error", code: "CODE_GRADING_FAILED", message: "Could not grade your code. Please try again." }); });
    expect(screen.getByText("Could not grade your code. Please try again.")).toBeInTheDocument();
  }, 450_000);

  it("lets the candidate submit again after a grading error frame", async () => {
    const ws = await startCodingRound();
    await findCodeEditor();
    fireEvent.click(getRole("button", /grade code/i));
    expect(getRole("button", "Grading…")).toBeDisabled();

    // An unrelated error (e.g. from the voice leg) does not end the wait.
    act(() => { ws.emit({ type: "error", code: "STT_TIMEOUT", message: "Speech service timed out." }); });
    expect(getRole("button", "Grading…")).toBeDisabled();

    act(() => { ws.emit({ type: "error", code: "CODE_GRADING_FAILED", message: "Could not grade your code. Please try again." }); });
    expect(screen.getByText("Could not grade your code. Please try again.")).toBeInTheDocument();
    fireEvent.click(getRole("button", /grade code/i));
    expect(sentFrames(ws).filter((f) => f.type === "submit_code")).toHaveLength(2);

    // The grade that follows clears the grading error.
    act(() => { ws.emit({ type: "code_graded", score: 70, summary: "Works.", follow_up_count: 1 }); });
    expect(screen.getByText("Score: 70/100")).toBeInTheDocument();
    expect(screen.queryByText("Could not grade your code. Please try again.")).not.toBeInTheDocument();

    // But not an unrelated error that replaced it, even one with the same (fallback) text.
    fireEvent.click(getRole("button", "Submit follow-up 1 of 1"));
    act(() => { ws.emit({ type: "error", code: "FOLLOWUP_GRADING_FAILED" }); });
    act(() => { ws.emit({ type: "error", code: "STT_TIMEOUT" }); });
    act(() => { ws.emit({ type: "followup_graded", attempt_number: 1, score: 80, summary: "Better.", next_followup_available: false }); });
    expect(screen.getByText(/the interview service reported an issue/i)).toBeInTheDocument();
  }, 450_000);

  it("lands on the completed screen when the socket closes cleanly after Finish without interview_complete", async () => {
    const ws = await startCodingRound();
    await findCodeEditor();
    act(() => { ws.emit({ type: "code_graded", score: 60, follow_up_count: 0 }); });
    fireEvent.click(getRole("button", "Finish interview"));
    expect(sentFrames(ws)).toContainEqual({ type: "end_interview" });
    act(() => { ws.onclose?.({ code: 1000 } as CloseEvent); });
    expect(getRole("button", /view my report/i)).toBeInTheDocument();
  }, 450_000);

  it("keeps the room's media mounted but hidden during coding, also after voice events move the phase", async () => {
    const ws = await startCodingRound();
    const selfViewButton = getRole("button", /expand interviewee video/i);
    const avatarAudio = document.querySelector("audio");
    await findCodeEditor();

    expect(selfViewButton.isConnected).toBe(true);
    expect(avatarAudio!.isConnected).toBe(true);
    expect(selfViewButton.closest(".mi-live-room-content")).toHaveClass("hidden");

    act(() => { ws.emit({ type: "turn_complete" }); });
    expect(screen.getByLabelText("Code editor")).toBeInTheDocument();
    expect(selfViewButton.isConnected).toBe(true);
    expect(selfViewButton.closest(".mi-live-room-content")).toHaveClass("hidden");
  }, 450_000);

  it("accepts the coding_problem frame, and ignores one without a slug", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); });

    act(() => { ws.emit({ type: "coding_problem", title: "Slugless Problem", statement: "x", examples: [], constraints: "n > 0", starter_code: {} }); });
    expect(screen.queryByText(/Slugless Problem/)).not.toBeInTheDocument();

    const { problem } = codingRoundStart;
    act(() => { ws.emit({ type: "coding_problem", ...problem, constraints: "2 <= n <= 10^4" }); });
    expect(getRole("heading", "Two Sum")).toBeInTheDocument();
    expect(screen.getByText("30 min time limit")).toBeInTheDocument();
    const editor = await findCodeEditor();
    expect(editor).toHaveValue("def two_sum(nums, target):\n    pass\n");
    expect(screen.getByText("2 <= n <= 10^4")).toBeInTheDocument();
  }, 450_000);

  it("uses the frame's time_limit_s when the backend sends one", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); ws.emit({ ...codingRoundStart, time_limit_s: 900 }); });
    expect(screen.getByText("15 min time limit")).toBeInTheDocument();
  });
});
