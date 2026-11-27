import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
// Module mocks, browser stand-ins and the per-test reset shared by the mock-interview page suites.
import {
  mocks,
  MockWebSocket,
  MockAudioContext,
  mediaStream,
  report,
  importMockSidebar,
  importReadinessGate,
  importMockInterviewPage,
  importLiveSessionPage,
  importReportPage,
  installMockInterviewPageHarness,
} from "./mockInterviewPageHarness";

// The live setup flow and the coding round have their own files (see the harness).

installMockInterviewPageHarness([importMockInterviewPage, importMockSidebar, importReadinessGate, importLiveSessionPage]);

describe("MockInterviewPage", () => {
  it("asks unauthenticated users to sign in before starting the live interview", async () => {
    const MockInterviewPage = await importMockInterviewPage();
    render(<MockInterviewPage />);

    fireEvent.click(screen.getAllByRole("button", { name: /start mock interview/i })[0]);

    expect(mocks.push).not.toHaveBeenCalledWith("/mock-interview/live");
    expect(screen.getByRole("dialog", { name: /sign in required/i })).toHaveTextContent("signin /mock-interview/live");
  });

  it("navigates authenticated users directly to the live interview setup", async () => {
    mocks.isAuthenticated = true;
    const MockInterviewPage = await importMockInterviewPage();
    render(<MockInterviewPage />);

    fireEvent.click(screen.getAllByRole("button", { name: /start mock interview/i })[0]);

    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/live");
    expect(screen.queryByRole("dialog", { name: /sign in required/i })).not.toBeInTheDocument();
  });

  it("does not open sign-in or navigate while auth status is still loading", async () => {
    mocks.authLoading = true;
    const MockInterviewPage = await importMockInterviewPage();
    render(<MockInterviewPage />);

    const startButtons = screen.getAllByRole("button", { name: /checking sign in/i });
    expect(startButtons.length).toBeGreaterThan(0);
    expect(startButtons[0]).toBeDisabled();

    fireEvent.click(startButtons[0]);

    expect(mocks.push).not.toHaveBeenCalledWith("/mock-interview/live");
    expect(screen.queryByRole("dialog", { name: /sign in required/i })).not.toBeInTheDocument();
  });
});

describe("MockSidebar", () => {
  it("hides on the public landing route", async () => {
    mocks.pathname = "/mock-interview";
    const MockSidebar = await importMockSidebar();
    const { container } = render(<MockSidebar />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders compact rail actions and optional prep without practice gating", async () => {
    mocks.stageState = { ...mocks.stageState, history_count: 2 };
    const MockSidebar = await importMockSidebar();
    render(<MockSidebar />);
    expect(screen.getByRole("navigation", { name: /mock interview navigation/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /01 mock interview/i })).toHaveAttribute("title", "Mock Interview");
    expect(screen.getByRole("button", { name: /02 history & reports/i })).toHaveAttribute("title", "History & Reports");
    fireEvent.click(screen.getByRole("button", { name: /01 mock interview/i }));
    fireEvent.click(screen.getByRole("button", { name: /02 history & reports/i }));
    fireEvent.click(screen.getByRole("button", { name: /optional prep notes and practice/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/live");
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/history");
    expect(mocks.push).toHaveBeenCalledWith("/prep/notes");
  });
});

describe("ReadinessGate", () => {
  it("keeps live interview available when practice score is weak", async () => {
    const ReadinessGate = await importReadinessGate();
    const onPracticeMore = vi.fn();
    render(<ReadinessGate isReady={false} avgScore={3.2} reasons={["Needs stronger examples"]} weakQuestions={[{ question_id: "q1", question_text: "Describe a conflict.", score: 3.5 }]} onPracticeMore={onPracticeMore} />);
    expect(screen.getByText("Live Interview Is Available")).toBeInTheDocument();
    expect(screen.getByText(/practice is optional/i)).toBeInTheDocument();
    expect(screen.getByText("Describe a conflict.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /start live interview/i }));
    fireEvent.click(screen.getByRole("button", { name: /practice weak questions/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/live");
    expect(onPracticeMore).toHaveBeenCalledTimes(1);
  });

  it("shows strong-practice state while more practice remains optional", async () => {
    const ReadinessGate = await importReadinessGate();
    const onPracticeMore = vi.fn();
    render(<ReadinessGate isReady avgScore={8.8} reasons={[]} weakQuestions={[]} onPracticeMore={onPracticeMore} />);
    expect(screen.getByText("Practice Looks Strong")).toBeInTheDocument();
    expect(screen.getByText("Average score: 8.8/10")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /practice more \(optional\)/i }));
    expect(onPracticeMore).toHaveBeenCalledTimes(1);
  });
});

describe("LiveInterviewSessionPage", () => {
  it("uses the microphone and camera selected during the room check", async () => {
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "mock_interview_device_selection"
      ? JSON.stringify({ microphoneId: "mic-1", cameraId: "cam-1" })
      : null);
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123" });
    });

    await waitFor(() => expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(2));
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({
      video: { deviceId: { exact: "cam-1" } },
      audio: false,
    });
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        deviceId: { exact: "mic-1" },
      },
      video: false,
    });
  });

  it("opens websocket from stored setup data and always shows the single fixed interviewer", async () => {
    // A stale higher interviewer_index (from before interviewers collapsed to
    // one entry) must safely fall back to Ananya, not crash or show garbage.
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "live_session_data" ? JSON.stringify({ session_id: "live-session-123", ticket_id: "ticket-1", ws_url: "/live/ws-ticket" }) : key === "live_session_type" ? "HR" : key === "live_session_interviewer" ? JSON.stringify({ session_id: "live-session-123", interviewer_index: 2, interviewer_name: "Meera", gender: "female" }) : null);
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    expect(MockWebSocket.instances[0].url).toBe("ws://test.local/live/ws-ticket?ticket=ticket-1");
    act(() => { MockWebSocket.instances[0].open(); MockWebSocket.instances[0].emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });
    expect(screen.getByRole("status")).toHaveTextContent("Speaking");
    expect(screen.getByText("Question 1 of 6")).toBeInTheDocument();
    expect(screen.getByText("Ananya")).toBeInTheDocument();
    expect(screen.getByText("AI Interviewer")).toBeInTheDocument();
  }, 150_000);

  it("keeps one active socket per session and ignores events from the replaced connection", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    const view = render(<LiveSessionPage />);
    const first = MockWebSocket.instances[0];
    const staleMessageHandler = first.onmessage;
    act(() => {
      first.open();
      first.emit({ type: "session_ready", session_id: "live-session-123" });
    });

    mocks.params = { sessionId: "replacement-session" };
    view.rerender(<LiveSessionPage />);

    expect(first.close).toHaveBeenCalledTimes(1);
    expect(MockWebSocket.instances).toHaveLength(2);
    const replacement = MockWebSocket.instances[1];

    act(() => {
      staleMessageHandler?.({ data: JSON.stringify({ type: "question_next", question_text: "Stale question" }) } as MessageEvent);
      replacement.open();
      replacement.emit({ type: "session_ready", session_id: "replacement-session" });
      replacement.emit({ type: "question_next", question_text: "Current question" });
    });

    expect(screen.queryByText("Stale question")).not.toBeInTheDocument();
    expect(screen.getAllByText("Current question").length).toBeGreaterThan(0);
  });

  it("stops queued interviewer audio and rejects late events after completion", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    const staleMessageHandler = ws.onmessage;
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123" });
      ws.emit({ type: "interviewer_audio_delta", audio_base64: "AAABAA==", mime_type: "audio/pcm" });
    });
    expect(MockAudioContext.bufferSources).toHaveLength(1);

    act(() => {
      ws.emit({ type: "interview_complete", report_id: "report-1", overall_score: 75 });
    });

    expect(MockAudioContext.bufferSources[0].stop).toHaveBeenCalledTimes(1);
    expect(ws.close).toHaveBeenCalledTimes(1);
    act(() => {
      staleMessageHandler?.({ data: JSON.stringify({ type: "interviewer_audio_delta", audio_base64: "AAABAA==", mime_type: "audio/pcm" }) } as MessageEvent);
    });
    expect(MockAudioContext.bufferSources).toHaveLength(1);
  });

  it("stops the socket, microphone and playback when the live page unmounts", async () => {
    const cameraStop = vi.fn();
    const microphoneStop = vi.fn();
    vi.mocked(navigator.mediaDevices.getUserMedia)
      .mockResolvedValueOnce({ getTracks: () => [{ stop: cameraStop }] } as unknown as MediaStream)
      .mockResolvedValueOnce({ getTracks: () => [{ stop: microphoneStop }] } as unknown as MediaStream);

    const LiveSessionPage = await importLiveSessionPage();
    const view = render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123" });
      ws.emit({ type: "interviewer_audio_delta", audio_base64: "AAABAA==", mime_type: "audio/pcm" });
    });
    await waitFor(() => expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(2));

    view.unmount();

    expect(ws.close).toHaveBeenCalledTimes(1);
    expect(microphoneStop).toHaveBeenCalled();
    expect(cameraStop).toHaveBeenCalled();
    expect(MockAudioContext.bufferSources[0].stop).toHaveBeenCalled();
  });

  it("streams the interviewer's question via transcript deltas, then enters listening on turn_complete", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
    });
    expect(screen.getByText(/ananya is asking/i)).toBeInTheDocument();

    act(() => {
      ws.emit({ type: "interviewer_transcript_delta", text: "Tell me " });
      ws.emit({ type: "interviewer_transcript_delta", text: "about a difficult project." });
      // currentQuestion (what non-streaming phases render) is only set once
      // the final frame arrives — the delta stream alone drives visibleQuestionText.
      ws.emit({ type: "interviewer_transcript_final", text: "Tell me about a difficult project." });
    });
    expect(screen.getAllByText("Tell me about a difficult project.")).toHaveLength(3);

    act(() => { ws.emit({ type: "turn_complete" }); });
    expect(screen.queryByText(/ananya is asking/i)).not.toBeInTheDocument();
    expect(screen.getByText(/ananya is listening/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /done speaking/i })).not.toBeInTheDocument();
  });

  it("numbers the opening question as 1 when the backend announces it via question_next, then counts up", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 20, estimated_duration_m: 20 });
      ws.emit({ type: "question_next", question_text: "Tell me about yourself." });
    });
    expect(screen.getByText("Question 1 of 20")).toBeInTheDocument();
    expect(screen.queryByText("Question 2 of 20")).not.toBeInTheDocument();

    act(() => { ws.emit({ type: "question_next", question_text: "Why this role?" }); });
    expect(screen.getByText("Question 2 of 20")).toBeInTheDocument();
  });

  it("streams live transcript while listening and finalizes it on answer_capture_complete, without sending a retired end_answer", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "candidate_turn_open" });
      ws.emit({ type: "transcript_partial", text: "I worked with a cross functional team" });
    });
    expect(screen.getByText("I worked with a cross functional team")).toBeInTheDocument();

    // candidate_turn_closed is only a VAD/mic boundary now — the candidate may
    // resume speaking (another item) before the AI decides the answer is done,
    // so it must NOT flip the phase to "processing" by itself.
    act(() => { ws.emit({ type: "candidate_turn_closed" }); });
    expect(screen.queryByText(/reviewing answer/i)).not.toBeInTheDocument();
    expect(screen.getByText("I worked with a cross functional team")).toBeInTheDocument();

    act(() => { ws.emit({ type: "answer_capture_complete", final_text: "I worked with a cross functional team" }); });
    expect(screen.getByText(/reviewing answer/i)).toBeInTheDocument();
    expect(within(screen.getByRole("log", { name: "Live transcript" })).getByText("You")).toBeInTheDocument();
    expect(screen.getByText("I worked with a cross functional team")).toBeInTheDocument();
    expect(ws.send).not.toHaveBeenCalledWith(JSON.stringify({ type: "end_answer" }));
  });

  it("treats partials as temporary: a closed turn does not promote one to the final answer, and it clears when no final arrives", async () => {
    vi.useFakeTimers();
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "transcript_partial", item_id: "item-1", text: "I led" });
      ws.emit({ type: "transcript_partial", item_id: "item-1", text: " a small" });
      ws.emit({ type: "transcript_partial", item_id: "item-1", text: " team" });
    });
    // Each partial carries only the new piece; the caption continues from the previous one.
    expect(screen.getByText("I led a small team")).toBeInTheDocument();

    act(() => { ws.emit({ type: "candidate_turn_closed" }); });
    expect(screen.getByText("I led a small team")).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(5_100); });
    expect(screen.queryByText("I led a small team")).not.toBeInTheDocument();
  });

  it("starts a fresh caption when partials arrive for a different item_id", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "transcript_partial", item_id: "item-1", text: "First part" });
      ws.emit({ type: "transcript_partial", item_id: "item-2", text: "Second" });
      ws.emit({ type: "transcript_partial", item_id: "item-2", text: " part" });
    });
    expect(screen.getByText("Second part")).toBeInTheDocument();
    expect(screen.queryByText(/First part/)).not.toBeInTheDocument();
  });

  it("replaces the partial caption with transcript_final", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "transcript_partial", item_id: "item-1", text: "I led a smal" });
      ws.emit({ type: "transcript_final", item_id: "item-1", text: "I led a small team." });
    });
    expect(screen.getByText("I led a small team.")).toBeInTheDocument();
    expect(screen.queryByText("I led a smal")).not.toBeInTheDocument();
  });

  it("keeps the finalized part of the answer on screen while the next part is still streaming (ADO 3014)", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "transcript_final", item_id: "item-1", text: "I led a small team." });
      // The candidate paused and carried on: server VAD opened a second item.
      ws.emit({ type: "transcript_partial", item_id: "item-2", text: "We shipped" });
      ws.emit({ type: "transcript_partial", item_id: "item-2", text: " on time" });
    });
    // The first sentence used to vanish here: the caption showed the partial OR the final, never both.
    expect(screen.getByText("I led a small team. We shipped on time")).toBeInTheDocument();

    act(() => { ws.emit({ type: "transcript_final", item_id: "item-2", text: "We shipped on time." }); });
    expect(screen.getByText("I led a small team. We shipped on time.")).toBeInTheDocument();
  });

  it("a late transcript_final for an earlier item keeps the caption that is still streaming", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "transcript_partial", item_id: "item-2", text: "We shipped" });
      // item-1's final lands AFTER item-2 started streaming (finals can be late).
      ws.emit({ type: "transcript_final", item_id: "item-1", text: "I led a small team." });
      ws.emit({ type: "transcript_partial", item_id: "item-2", text: " on time" });
    });
    // Clearing on any final used to drop "We shipped" here.
    expect(screen.getByText("I led a small team. We shipped on time")).toBeInTheDocument();

    // A final with no item id cannot be matched to item-2, so item-2 keeps streaming.
    act(() => {
      ws.emit({ type: "transcript_final", text: "Then we celebrated." });
      ws.emit({ type: "transcript_partial", item_id: "item-2", text: " again" });
    });
    expect(screen.getByText("I led a small team. Then we celebrated. We shipped on time again")).toBeInTheDocument();
  });

  it("shows a transcription-unavailable notice on transcription_error and ignores late/ignored transcript events", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "transcript_partial_ignored", text: "should not show" });
      ws.emit({ type: "transcript_late", text: "late text" });
      ws.emit({ type: "candidate_turn_late" });
    });
    expect(screen.queryByText("should not show")).not.toBeInTheDocument();
    expect(screen.queryByText("late text")).not.toBeInTheDocument();

    act(() => { ws.emit({ type: "transcription_error", message: "stt down" }); });
    expect(screen.getByText(/transcription unavailable/i)).toBeInTheDocument();

    act(() => { ws.emit({ type: "transcript_partial", text: "back again" }); });
    expect(screen.queryByText(/transcription unavailable/i)).not.toBeInTheDocument();
    expect(screen.getByText("back again")).toBeInTheDocument();
  });

  it("preserves quiet mic audio and sends silence only while the interviewer's audio is playing", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
    });
    await waitFor(() => expect(MockAudioContext.scriptProcessors.length).toBeGreaterThan(0));
    const processor = MockAudioContext.scriptProcessors[0];

    const feed = (amplitude: number) => {
      ws.send.mockClear();
      processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(amplitude) } });
      const frame = ws.send.mock.calls.map(([raw]) => JSON.parse(raw as string)).find((m) => m.type === "audio_chunk");
      expect(frame).toBeDefined();
      return Buffer.from(frame.data, "base64").some((byte) => byte !== 0);
    };

    expect(feed(0.2)).toBe(true);                     // normal speech goes through
    expect(feed(0.0005)).toBe(true);                  // quiet speech is not destroyed by a fixed gate

    expect(feed(0.2)).toBe(true);
    act(() => { ws.emit({ type: "interviewer_audio_delta", audio_base64: "AAABAA==" }); });
    expect(feed(0.2)).toBe(false);                    // interviewer audio is still scheduled: mic sends silence
  });

  it("never mutes the mic because the avatar reports 'talking', so the interviewer can hear the answer", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      // The avatar stays "talking" until the AI hears the candidate; muting on
      // it would deadlock (silence -> answer timeout -> next question).
      ws.emit({ type: "avatar_state", state: "talking" });
    });
    await waitFor(() => expect(MockAudioContext.scriptProcessors.length).toBeGreaterThan(0));
    const processor = MockAudioContext.scriptProcessors[0];

    ws.send.mockClear();
    processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(0.2) } });
    const frame = ws.send.mock.calls.map(([raw]) => JSON.parse(raw as string)).find((m) => m.type === "audio_chunk");
    expect(frame).toBeDefined();
    expect(Buffer.from(frame.data, "base64").some((byte) => byte !== 0)).toBe(true);
  });

  it("does not mute the mic when the audio context is suspended (its clock never advances)", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "interviewer_audio_delta", audio_base64: "AAABAA==" });
    });
    await waitFor(() => expect(MockAudioContext.scriptProcessors.length).toBeGreaterThan(0));

    // Audio is queued, but the interviewer's context is suspended, so it is not really playing.
    MockAudioContext.contexts.forEach((c) => { c.state = "suspended"; });
    const processor = MockAudioContext.scriptProcessors[0];
    ws.send.mockClear();
    processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(0.2) } });
    const frame = ws.send.mock.calls.map(([raw]) => JSON.parse(raw as string)).find((m) => m.type === "audio_chunk");
    expect(Buffer.from(frame.data, "base64").some((byte) => byte !== 0)).toBe(true);
  });

  it("switches from 'speaking' to 'listening' once the interviewer's audio has finished playing, even if the server sends no turn_complete", async () => {
    vi.useFakeTimers();
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "interviewer_audio_delta", audio_base64: "AAABAA==" });
    });
    expect(screen.getByText(/ananya is asking/i)).toBeInTheDocument();

    // Still playing (the mock clock has not reached the end of the scheduled audio).
    act(() => { vi.advanceTimersByTime(3_000); });
    expect(screen.getByText(/ananya is asking/i)).toBeInTheDocument();

    // Playback ends: the audio clock passes the scheduled end and stays quiet.
    MockAudioContext.contexts.forEach((c) => { c.currentTime = 100; });
    act(() => { vi.advanceTimersByTime(3_000); });
    expect(screen.queryByText(/ananya is asking/i)).not.toBeInTheDocument();
    expect(screen.getByText(/ananya is listening/i)).toBeInTheDocument();
  });

  it("treats the candidate speaking (turn open, live transcript) as their turn, without overriding a finished interview", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
    });
    expect(screen.getByText(/ananya is asking/i)).toBeInTheDocument();

    act(() => { ws.emit({ type: "candidate_turn_open" }); });
    expect(screen.getByText(/ananya is listening/i)).toBeInTheDocument();

    // Live transcript alone is enough too (new question -> speaking -> partial).
    act(() => { ws.emit({ type: "question_next", question_text: "Why this role?" }); });
    expect(screen.getByText(/ananya is asking/i)).toBeInTheDocument();
    act(() => { ws.emit({ type: "transcript_partial", text: "Because I enjoy" }); });
    expect(screen.getByText("Because I enjoy")).toBeInTheDocument();

    act(() => { ws.emit({ type: "question_next", question_text: "Any questions for us?" }); });
    act(() => { ws.emit({ type: "candidate_turn_open" }); });
    expect(screen.getByText(/ananya is listening/i)).toBeInTheDocument();

    // A late candidate event never pulls a completed interview back into the room.
    act(() => {
      ws.emit({ type: "interview_complete", report_id: "r1", overall_score: 50 });
      ws.emit({ type: "candidate_turn_open" });
    });
    expect(screen.getByText("Interview Complete!")).toBeInTheDocument();
  });

  it("handles mic and camera failures with visible recovery", async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation((constraints) => {
      if ((constraints as MediaStreamConstraints).video) return Promise.reject(new Error("camera denied"));
      if ((constraints as MediaStreamConstraints).audio) return Promise.reject(new Error("mic denied"));
      return Promise.resolve(mediaStream());
    });
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });
    expect(await screen.findByText(/camera unavailable/i)).toBeInTheDocument();
    expect(await screen.findByText(/microphone permission needs attention/i)).toBeInTheDocument();
    vi.mocked(navigator.mediaDevices.getUserMedia).mockResolvedValue(mediaStream());
    fireEvent.click(screen.getByRole("button", { name: /retry mic/i }));
    await waitFor(() => expect(screen.queryByText(/microphone permission needs attention/i)).not.toBeInTheDocument());
  });

  it("confirms end interview before sending end_interview, then routes to history not a report", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });
    fireEvent.click(screen.getByRole("button", { name: "End interview from header" }));
    const dialog = screen.getByRole("dialog", { name: /end interview early/i });
    expect(dialog).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "End" }));
    expect(ws.send).toHaveBeenCalledWith(JSON.stringify({ type: "end_interview" }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/history");
  });

  it("uses backend report_id when interview completes", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    act(() => { MockWebSocket.instances[0].open(); MockWebSocket.instances[0].emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); MockWebSocket.instances[0].emit({ type: "interview_complete", report_id: "report-from-backend", overall_score: 8.4 }); });
    fireEvent.click(screen.getByRole("button", { name: /view my report/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/report/report-from-backend");
  });

  it("treats session_paused as purely informational — no dialog, interview_complete in the same burst lands on the completed screen", async () => {
    // live-interview-reconnect-and-simli-avatar.txt: reconnect is removed —
    // session_paused is now immediately followed by interview_complete,
    // then the socket closes for good. No "Connection Lost" dialog anymore.
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "session_paused", reason: "hard_time_limit" });
    });

    expect(screen.queryByRole("dialog", { name: /connection lost/i })).not.toBeInTheDocument();

    act(() => {
      ws.emit({ type: "interview_complete", report_id: "r1", overall_score: 70 });
    });

    expect(screen.getByText("Interview Complete!")).toBeInTheDocument();
  });

  it("treats every WebSocket close during an active interview as terminal — lands on the completed screen, never a reconnect dialog", async () => {
    // Reconnect is fully removed. If the socket drops abnormally and
    // interview_complete never arrives (a true network failure), the client
    // must not show a "reconnecting" spinner or retry — it goes straight to
    // the completed/report screen using sessionId as the report fallback.
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.onclose?.({ code: 1006 } as CloseEvent);
    });

    expect(screen.queryByRole("dialog", { name: /connection lost/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument();
    expect(screen.getByText("Interview Complete!")).toBeInTheDocument();
  });

  it("sends an abnormal close that happens BEFORE session_ready back to setup — never the completed screen", async () => {
    // The socket never came up (server down / proxy reset gives a bare 1006,
    // not one of the 4001-4003 codes). No interview started, so there are no
    // saved answers and no report — claiming "Interview Complete!" here would
    // be false and "View My Report" would resolve to a sessionId with no report.
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.onclose?.({ code: 1006 } as CloseEvent);
    });

    expect(screen.queryByText("Interview Complete!")).not.toBeInTheDocument();
    expect(mocks.replace).toHaveBeenCalledWith("/mock-interview/live");
  });

  it("treats a 1011 close AFTER session_ready as a terminal drop — completed screen, not back to setup", async () => {
    // 1011 is the generic server "internal error" code. Before session_ready it
    // means the AI provider was unreachable (nothing started -> setup). After
    // session_ready the interview was under way, so it ends like any other drop.
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
    });
    act(() => { ws.onclose?.({ code: 1011 } as CloseEvent); });

    expect(mocks.replace).not.toHaveBeenCalledWith("/mock-interview/live");
    expect(screen.getByText("Interview Complete!")).toBeInTheDocument();
  });

  it("still sends a 1011 close BEFORE session_ready back to setup", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    act(() => { MockWebSocket.instances[0].onclose?.({ code: 1011 } as CloseEvent); });
    expect(mocks.replace).toHaveBeenCalledWith("/mock-interview/live");
  });

  it("keeps the backend report_id when an abnormal close lands in the same burst as interview_complete", async () => {
    // phaseRef is only synced in an effect after commit, so a close handled in
    // the same tick as interview_complete still sees a stale phase.
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
    });
    act(() => {
      ws.emit({ type: "interview_complete", report_id: "report-from-backend", overall_score: 8.4 });
      ws.onclose?.({ code: 1006 } as CloseEvent);
    });

    fireEvent.click(screen.getByRole("button", { name: /view my report/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/report/report-from-backend");
  });

  it("shows and dismisses backend error messages without ending the room", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    act(() => {
      MockWebSocket.instances[0].open();
      MockWebSocket.instances[0].emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      MockWebSocket.instances[0].emit({ type: "error", code: "STT_TIMEOUT", message: "Speech service timed out. Please continue." });
    });

    expect(screen.getByText("Speech service timed out. Please continue.")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Speech service timed out. Please continue.").closest("div")!.querySelector("button")!);
    expect(screen.queryByText("Speech service timed out. Please continue.")).not.toBeInTheDocument();
  });

  it("mutes and unmutes interviewer audio by adjusting the persistent player's gain, without tearing it down", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      // Base64 for two Int16 PCM samples — enough to create the player.
      ws.emit({ type: "interviewer_audio_delta", audio_base64: "AAABAA==" });
    });

    const gainNode = MockAudioContext.gainInstances.at(-1)!;
    expect(gainNode.gain.value).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: /mute interviewer audio/i }));
    expect(gainNode.gain.value).toBe(0);

    fireEvent.click(screen.getByRole("button", { name: /unmute interviewer audio/i }));
    expect(gainNode.gain.value).toBe(1);
  });

  it("the control-bar End Interview asks for the same confirmation as the header End, and sends nothing until confirmed", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });

    fireEvent.click(screen.getByRole("button", { name: /^end interview$/i }));
    const dialog = screen.getByRole("dialog", { name: /end interview early/i });
    expect(ws.send).not.toHaveBeenCalledWith(JSON.stringify({ type: "end_interview" }));
    expect(mocks.push).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: /continue interview/i }));
    expect(screen.queryByRole("dialog", { name: /end interview early/i })).not.toBeInTheDocument();
    expect(ws.send).not.toHaveBeenCalledWith(JSON.stringify({ type: "end_interview" }));
  });

  it("Mute silences the candidate's microphone (sent as zeros), not the interviewer's speaker", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });
    await waitFor(() => expect(MockAudioContext.scriptProcessors.length).toBeGreaterThan(0));
    const processor = MockAudioContext.scriptProcessors[0];
    const feedSpeech = () => {
      ws.send.mockClear();
      processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(0.2) } });
      const frame = ws.send.mock.calls.map(([raw]) => JSON.parse(raw as string)).find((m) => m.type === "audio_chunk");
      expect(frame).toBeDefined(); // the stream stays continuous for the server's VAD
      return Buffer.from(frame.data, "base64").some((byte) => byte !== 0);
    };

    expect(feedSpeech()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Mute microphone" }));
    expect(feedSpeech()).toBe(false);
    // The interviewer's speaker is a separate control and stays on.
    expect(screen.getByRole("button", { name: "Mute interviewer audio" })).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(screen.getByRole("button", { name: "Unmute microphone" }));
    expect(feedSpeech()).toBe(true);
  });

  it("hiding the self-view never disables the camera track the proctoring recorder records", async () => {
    const track = { enabled: true, stop: vi.fn() };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
    const recorded: MediaStream[] = [];
    vi.stubGlobal("MediaRecorder", class {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "video/webm";
      ondataavailable: unknown = null;
      onstop: unknown = null;
      constructor(s: MediaStream) { recorded.push(s); }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; }
    });
    vi.mocked(navigator.mediaDevices.getUserMedia).mockResolvedValue(stream);
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });
    await waitFor(() => expect(recorded).toContain(stream));

    fireEvent.click(screen.getByRole("button", { name: /stop video|hide self-view/i }));
    expect(track.enabled).toBe(true);
    expect(screen.getByRole("button", { name: /show self-view/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/camera keeps recording/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /show self-view/i }));
    expect(track.enabled).toBe(true);
    expect(screen.getByRole("button", { name: /hide self-view/i })).toHaveAttribute("aria-pressed", "false");
  });

  it("an error that looks terminal BEFORE session_ready is shown as an error, never as 'Interview Complete!'", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "error", code: "SESSION_NOT_FOUND", message: "Session not found." }); });
    expect(screen.queryByText("Interview Complete!")).not.toBeInTheDocument();
    expect(screen.getByText("Session not found.")).toBeInTheDocument();
  });

  it("an error that says the interviewer connection was lost AFTER session_ready ends on the completed screen", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); });
    act(() => { ws.emit({ type: "error", code: "AI_DISCONNECTED", message: "Lost connection to the interviewer." }); });
    expect(screen.getByText("Interview Complete!")).toBeInTheDocument();
  });

  it("shows the technical + coding score breakdown from interview_complete on the completed screen", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123" });
      ws.emit({ type: "interview_complete", report_id: "r-tc", overall_score: 74, score_components: { technical_score: 70, coding_score: null }, score_weight_status: "coding_unavailable_renormalized" });
    });
    expect(screen.getByText("Technical + coding score")).toBeInTheDocument();
    expect(screen.getByText("70")).toBeInTheDocument();
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
    expect(screen.getByText(/uses spoken performance only/i)).toBeInTheDocument();
  });
});

describe("LiveInterviewSessionPage session timer", () => {
  // PR #421 changed the clock to MM:SS on purpose; minutes keep counting past 59.
  it("shows the elapsed session time as MM:SS in the room header", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); });
    expect(screen.getByLabelText("Session duration 00:00")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(65_000); });
    expect(screen.getByLabelText("Session duration 01:05")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(3_600_000); });
    expect(screen.getByLabelText("Session duration 61:05")).toBeInTheDocument();
  }, 150_000);

  it("counts down from the create response's time_limit_seconds when there is one", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "live_session_data" ? JSON.stringify({ session_id: "live-session-123", ticket_id: "ticket-1", ws_url: "/live/ws-ticket", time_limit_seconds: 1200 }) : null);
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); });
    expect(screen.getByLabelText("Time remaining 20:00")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(65_000); });
    expect(screen.getByLabelText("Time remaining 18:55")).toBeInTheDocument();
  }, 150_000);
});

describe("ReportPage", () => {
  // Warm the report page's import tree once, outside any single test's time limit.
  beforeAll(async () => {
    await importReportPage();
  }, 600_000);

  it("loads completed report with summary, transcript and actions", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue(report());
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    expect(await screen.findByText("Mock Interview Report")).toBeInTheDocument();
    expect(screen.getByText("Strong interview performance.")).toBeInTheDocument();
    expect(screen.getByText("Tell me about teamwork.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download pdf/i })).toBeInTheDocument();
  }, 150_000);

  it.each([
    ["HR", "/prep/hr"],
    ["live_technical", "/prep/technical"],
    ["live_managerial", "/prep/managerial"],
    ["something_else", "/prep/notes"],
  ])("sends 'Practice Weak Questions' to the notes page matching a %s report", async (type, expectedHref) => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue(report({ type }));
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: /practice weak questions/i }))[0]);
    expect(mocks.push).toHaveBeenCalledWith(expectedHref);
  });

  it("shows low 0-100 scores below 10 as sent, and only scales the 0-10 fields", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue({
      report_id: "r1",
      session_id: "report-123",
      user_id: "u1",
      type: "live_hr",
      overall_score: 8, // 0-100: a very weak interview, NOT 8/10
      scores: { hr_score: 8, communication_score: 5, confidence_score: 9 }, // 0-100
      competency_scores: { communication: 8 }, // report-level competencies are 0-100 (average of the per-answer ones) -> 8
      answers: [
        {
          question_id: "q1",
          question_text: "Tell me about yourself.",
          score: 0.8,
          note: "Very brief.",
          // Per-answer competencies are 0-100, so 1.8 is 2, not 18.
          competency_scores: { confidence_articulation: 1.8 },
        },
      ],
      pressure_tag: null,
      score_source: "openai_realtime_text/turn_timeout",
      created_at: "2026-09-24T08:25:45.713000",
    });
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    // Overall score stays 8 (not 80 / "Strong").
    expect(screen.getByRole("img", { name: /overall score 8 out of 100, needs improvement/i })).toBeInTheDocument();
    // Report-level competency 8 on the 0-100 scale is 8, not 80.
    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "8");

    // Per-answer competency 1.8 on the 0-100 scale is 2, not 18.
    fireEvent.click(screen.getByRole("button", { name: /tell me about yourself/i }));
    expect(screen.getByRole("meter", { name: "Confidence articulation" })).toHaveAttribute("aria-valuenow", "2");
  });

  it("uses the *_score keys as 0-100 in the category fallback, and the old keys as 0-10", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue({
      report_id: "r1", session_id: "report-123", user_id: "u1", type: "live_hr", overall_score: 40,
      scores: { hr_score: 6, communication: 7, confidence_score: 9 }, // 6 and 9 are 0-100, 7 is 0-10
      answers: [], pressure_tag: null, weighted_score: 40, created_at: "2026-09-24T08:25:45.713000",
    });
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    expect(screen.getByRole("meter", { name: "HR readiness" })).toHaveAttribute("aria-valuenow", "6");
    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "70");
    expect(screen.getByRole("meter", { name: "Confidence" })).toHaveAttribute("aria-valuenow", "9");
  });

  it("keeps older 0-10 reports working (overall_score 8.1 is 81)", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue(report()); // scores.overall 8.1, no live markers
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    expect(screen.getByRole("img", { name: /overall score 81 out of 100, strong/i })).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "80");
  });

  it("renders the live realtime backend's real report payload accurately, without fabricated values", async () => {
    mocks.params = { sessionId: "report-123" };
    const answer = (id: string, text: string, score: number, note: string, comm: number) => ({
      question_id: id,
      question_text: text,
      score,
      competency_scores: { communication: comm, behavioral_competency: 23.0, confidence_articulation: 21.8 },
      question_competencies: [],
      performance_level: "Incomplete",
      note,
    });
    // Shape of a live_hr report as careerbot-api writes it: duration_seconds,
    // *_score keys on a 0-100 scale, a `note` per answer, report-level
    // competency_scores = the plain average of the per-answer 0-100 ones
    // (mock_interview_live.py, competency_avg), end_reason, grade and
    // interview_readiness. The older 0-10 shape is covered by the next test.
    mocks.getReport.mockResolvedValue({
      report_id: "r1",
      session_id: "report-123",
      user_id: "u1",
      type: "live_hr",
      overall_score: 21.6,
      scores: { hr_score: 21.6, communication_score: 30.0, confidence_score: 22.0 },
      answers: [
        answer("HR_OPENAI_001", "Tell me about yourself.", 1.73, "Lacked detail and connection to the role.", 20),
        answer("HR_OPENAI_002", "Which projects sparked your interest?", 6.5, "Solid motivation shared.", 27.4),
        answer("HR_OPENAI_006", "Describe a time you collaborated.", 2.35, "Minimal explanation of teamwork.", 26),
      ],
      not_scored: false,
      pressure_tag: null,
      end_reason: "max_questions_reached",
      duration_seconds: 906.1,
      competency_scores: { communication: 24.5, behavioral_competency: 23.0, confidence_articulation: 21.8 },
      performance_level: "Incomplete",
      grade: "D",
      performance_summary: "Significant areas for improvement in self-introduction and collaboration.",
      strengths: ["Showed basic communication skills."],
      improvement_areas: ["Enhance clarity and structure in self-introduction."],
      interview_readiness: { ready_for_interview: false, recommended_practice_areas: ["self-introduction", "team collaboration"] },
      created_at: "2026-09-24T08:25:45.713000",
    });
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    // Header facts come from the real fields.
    expect(screen.getAllByText("15 min").length).toBeGreaterThan(0);
    expect(screen.getByText("HR interview")).toBeInTheDocument();
    // The end-reason badge is temporarily disabled (commented out) — must not render.
    expect(screen.queryByText(/session ended:/i)).not.toBeInTheDocument();

    // Backend grade, level and written summary are shown.
    expect(screen.getByText("D")).toBeInTheDocument();
    expect(screen.getAllByText("Incomplete").length).toBeGreaterThan(0);
    expect(screen.getByText("Significant areas for improvement in self-introduction and collaboration.")).toBeInTheDocument();

    // Readiness verdict and recommended practice areas.
    expect(screen.getByText("Not yet interview-ready")).toBeInTheDocument();
    expect(screen.getByText("team collaboration")).toBeInTheDocument();

    // Competency breakdown uses the backend's competencies (0-100, as sent), lowest flagged.
    const confidence = screen.getByRole("meter", { name: "Confidence articulation" });
    expect(confidence).toHaveAttribute("aria-valuenow", "22");
    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "25");
    expect(screen.getByText("Focus area")).toBeInTheDocument();

    // Redo list keeps each question's REAL number (Q1 and Q3, not Q1 and Q2) and its note.
    expect(screen.getByText("Q1:").parentElement).toHaveTextContent("Q1: Tell me about yourself.");
    expect(screen.getByText("Q3:").parentElement).toHaveTextContent("Q3: Describe a time you collaborated.");
    // Q2 (6.5/10) is not a redo item. Search inside the redo region, because
    // the number and the text are separate nodes there.
    const redo = screen.getByRole("region", { name: "Questions to redo" });
    expect(within(redo).getAllByRole("listitem")).toHaveLength(2);
    expect(within(redo).queryByText(/Which projects sparked your interest/)).not.toBeInTheDocument();
    expect(screen.getByText("Lacked detail and connection to the role.")).toBeInTheDocument();

    // Values the backend did not send are not invented.
    expect(screen.queryByText("0 min")).not.toBeInTheDocument();
    expect(screen.queryByText(/Interviewer.s perspective/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Pressure Handling/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Performance affected by pressure/i)).not.toBeInTheDocument();
  });

  it("still reads the older 0-10 report-level competency shape (3.7 beside per-answer 20-27 is 37)", async () => {
    mocks.params = { sessionId: "report-123" };
    const answer = (id: string, comm: number) => ({
      question_id: id,
      question_text: `Question ${id}`,
      score: 3,
      competency_scores: { communication: comm, behavioral_competency: 22.0, confidence_articulation: 21.8 },
      question_competencies: [],
    });
    // The fixture this suite used before ADO 3000: report-level values on 0-10
    // while each answer's are on 0-100. Such stored reports must not drop to 4/100.
    mocks.getReport.mockResolvedValue({
      report_id: "r1",
      session_id: "report-123",
      user_id: "u1",
      type: "live_hr",
      overall_score: 21.6,
      scores: { hr_score: 21.6, communication_score: 30.0, confidence_score: 22.0 },
      answers: [answer("q1", 20), answer("q2", 27.4), answer("q3", 26)],
      not_scored: false,
      pressure_tag: null,
      competency_scores: { communication: 3.7, behavioral_competency: 3.2, confidence_articulation: 2.3 },
      created_at: "2026-09-24T08:25:45.713000",
    });
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "37");
    expect(screen.getByRole("meter", { name: "Behavioral competency" })).toHaveAttribute("aria-valuenow", "32");
    expect(screen.getByRole("meter", { name: "Confidence articulation" })).toHaveAttribute("aria-valuenow", "23");
  });

  it("falls back to category scores for the breakdown on older payloads, and shows question details only on expand", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue(report({
      scores: { overall: 8.1, hr_score: 21.6, communication_score: 30.0, confidence_score: 22.0 },
    }));
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "30");

    const row = screen.getByRole("button", { name: /tell me about teamwork/i });
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Clear structure.")).not.toBeInTheDocument();
    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Clear structure.")).toBeInTheDocument();
  });

  // PR #421 removed the report page's "Back" button on purpose (the sidebar
  // and the actions at the end of the report are the ways out now).
  it("has no 'Back' button on the report page", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue(report());
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    expect(await screen.findByText("Strong interview performance.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^back$/i })).not.toBeInTheDocument();
  });

  it("retries delayed report and then shows final not-found state", async () => {
    vi.useFakeTimers();
    mocks.params = { sessionId: "missing-report" };
    mocks.getReport.mockRejectedValue(new Error("404"));
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    expect(screen.getByText(/preparing report/i)).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(7_500); });
    expect(screen.getByText("Report Not Found")).toBeInTheDocument();
    expect(mocks.getReport).toHaveBeenCalledTimes(6);
    fireEvent.click(screen.getByRole("button", { name: /view history/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/history");
  });

  it("recovers when delayed report succeeds and supports PDF download", async () => {
    mocks.params = { sessionId: "eventual-report" };
    mocks.getReport.mockRejectedValueOnce(new Error("404")).mockResolvedValueOnce(report({ report_id: "eventual-report" }));
    mocks.downloadReportPdf.mockResolvedValue(undefined);
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    expect(await screen.findByText("Mock Interview Report", {}, { timeout: 2500 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /download pdf/i }));
    await waitFor(() => expect(mocks.downloadReportPdf).toHaveBeenCalledWith("eventual-report"));
  });
});
