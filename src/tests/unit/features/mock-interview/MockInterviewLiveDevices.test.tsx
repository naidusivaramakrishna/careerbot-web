import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
// Module mocks, browser stand-ins and the per-test reset shared by the mock-interview page suites.
import {
  mocks,
  MockWebSocket,
  MockAudioContext,
  mediaStream,
  importLiveSessionPage,
  installMockInterviewPageHarness,
} from "./mockInterviewPageHarness";

// Live room: saved-device recovery, proctoring footage across camera retries,
// and the own avatar's listening reaction (PR #657 review fixes).
const avatar = vi.hoisted(() => ({
  own: false,
  api: {
    attach: vi.fn(() => () => {}),
    destroy: vi.fn(),
    interrupt: vi.fn(),
    setCaption: vi.fn(),
    studentSpeaking: vi.fn(),
    setName: vi.fn(),
    getAudioInfo: vi.fn(() => ({ attached: false, audioDelayMs: null })),
    setPaused: vi.fn(),
  },
}));

vi.mock("@/modules/candidate-features/practice/mock-interview/_lib/ownAvatar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/practice/mock-interview/_lib/ownAvatar")>()),
  decideAvatarStart: (onClassic: () => void, onOwn: () => void) => {
    (avatar.own ? onOwn : onClassic)();
    return () => {};
  },
  mountOwnAvatar: vi.fn(async () => avatar.api),
  unmountOwnAvatar: vi.fn(),
}));

installMockInterviewPageHarness([importLiveSessionPage]);

type Constraints = { audio?: unknown; video?: unknown };
const missing = (name: string) => Object.assign(new Error(name), { name });

function useSavedDevices(selection: { microphoneId?: string; cameraId?: string }) {
  vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) =>
    key === "mock_interview_device_selection" ? JSON.stringify(selection) : null);
}

async function openRoom() {
  const LiveSessionPage = await importLiveSessionPage();
  render(<LiveSessionPage />);
  const ws = MockWebSocket.instances[0];
  act(() => {
    ws.open();
    ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
  });
  return ws;
}

const lastCall = (kind: "audio" | "video") =>
  vi.mocked(navigator.mediaDevices.getUserMedia).mock.calls
    .map(([c]) => c as Constraints)
    .filter((c) => c[kind])
    .at(-1);

describe("LiveInterviewSessionPage saved devices", () => {
  it("a missing saved microphone says so and Retry mic falls back to the default microphone", async () => {
    avatar.own = false;
    useSavedDevices({ microphoneId: "mic-gone" });
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(async (c) => {
      const audio = (c as Constraints).audio as { deviceId?: unknown } | undefined;
      if (audio?.deviceId) throw missing("OverconstrainedError");
      return mediaStream();
    });
    await openRoom();

    expect(await screen.findByText(/selected microphone is not available/i)).toBeInTheDocument();
    expect(screen.queryByText(/allow microphone permission/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Retry mic"));
    await waitFor(() => expect(lastCall("audio")?.audio).toEqual({
      channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true,
    }));
    await waitFor(() => expect(screen.queryByText(/selected microphone is not available/i)).not.toBeInTheDocument());
  });

  it("a permission error keeps the permission message and retries the selected microphone", async () => {
    avatar.own = false;
    useSavedDevices({ microphoneId: "mic-1" });
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(async (c) => {
      if ((c as Constraints).audio) throw missing("NotAllowedError");
      return mediaStream();
    });
    await openRoom();

    expect(await screen.findByText(/allow microphone permission/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Retry mic"));
    await waitFor(() => expect(vi.mocked(navigator.mediaDevices.getUserMedia).mock.calls.filter(([c]) => (c as Constraints).audio)).toHaveLength(2));
    expect(lastCall("audio")?.audio).toMatchObject({ deviceId: { exact: "mic-1" } });
  });

  it("a missing saved camera says so and Retry camera falls back to the default camera", async () => {
    avatar.own = false;
    useSavedDevices({ cameraId: "cam-gone" });
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(async (c) => {
      const video = (c as Constraints).video;
      if (video && typeof video === "object") throw missing("NotFoundError");
      return mediaStream();
    });
    await openRoom();

    expect(await screen.findByText(/selected camera is not available/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Retry camera"));
    await waitFor(() => expect(lastCall("video")?.video).toBe(true));
  });
});

describe("LiveInterviewSessionPage proctoring recording", () => {
  // Without the feed each camera is its own recording, and two recordings joined
  // byte by byte do not decode: every recording is sent, oldest first, one after
  // the other, so no footage from either side of a camera retry is dropped.
  it.each([
    { name: "the earlier recording is the longer one", first: "before-before", second: "after" },
    { name: "the later recording is the longer one", first: "before", second: "after-after-after" },
  ])("after a camera retry, submits both recordings in order when $name", async ({ first, second }) => {
    avatar.own = false;
    const recorders: Array<{ ondataavailable: ((e: { data: Blob }) => void) | null; state: string }> = [];
    vi.stubGlobal("MediaRecorder", class {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "video/webm";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      constructor() { recorders.push(this); }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; this.onstop?.(); }
    });
    const endedHandlers: Array<() => void> = [];
    const cameraStream = () => {
      const track = { stop: vi.fn(), getSettings: () => ({}), addEventListener: (_: string, cb: () => void) => endedHandlers.push(cb) };
      return { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
    };
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(async (c) =>
      ((c as Constraints).video ? cameraStream() : mediaStream()));
    // The first upload fails only after a while: the second waits for it, then still goes.
    let failFirst: (e: Error) => void = () => {};
    vi.mocked(mocks.evaluateLiveSessionVideo)
      .mockImplementationOnce(() => new Promise<void>((_, reject) => { failFirst = reject; }));

    const ws = await openRoom();
    await waitFor(() => expect(recorders).toHaveLength(1));
    act(() => { recorders[0].ondataavailable?.({ data: new Blob([first]) }); });

    act(() => { endedHandlers[0](); });
    fireEvent.click(await screen.findByText("Retry camera"));
    await waitFor(() => expect(recorders).toHaveLength(2));
    act(() => { recorders[1].ondataavailable?.({ data: new Blob([second]) }); });

    act(() => { ws.emit({ type: "interview_complete", report_id: "report-123" }); });
    await waitFor(() => expect(mocks.evaluateLiveSessionVideo).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(mocks.evaluateLiveSessionVideo).toHaveBeenCalledTimes(1);
    act(() => { failFirst(new Error("network")); });
    await waitFor(() => expect(mocks.evaluateLiveSessionVideo).toHaveBeenCalledTimes(2));
    const calls = vi.mocked(mocks.evaluateLiveSessionVideo).mock.calls as unknown as Array<[string, Blob, number | undefined]>;
    expect(calls.map(([id, blob, part]) => [id, blob.size, part])).toEqual([
      ["live-session-123", first.length, 1],
      ["live-session-123", second.length, 2],
    ]);
  });

  it("still submits the earlier footage when the camera retry itself fails", async () => {
    avatar.own = false;
    const recorders: Array<{ ondataavailable: ((e: { data: Blob }) => void) | null }> = [];
    vi.stubGlobal("MediaRecorder", class {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "video/webm";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      constructor() { recorders.push(this); }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; this.onstop?.(); }
    });
    const endedHandlers: Array<() => void> = [];
    let cameraOpens = 0;
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(async (c) => {
      if (!(c as Constraints).video) return mediaStream();
      cameraOpens += 1;
      if (cameraOpens > 1) throw missing("NotFoundError");
      const track = { stop: vi.fn(), getSettings: () => ({}), addEventListener: (_: string, cb: () => void) => endedHandlers.push(cb) };
      return { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
    });

    const ws = await openRoom();
    await waitFor(() => expect(recorders).toHaveLength(1));
    act(() => { recorders[0].ondataavailable?.({ data: new Blob(["before"]) }); });
    act(() => { endedHandlers[0](); });
    fireEvent.click(await screen.findByText("Retry camera"));
    await waitFor(() => expect(cameraOpens).toBe(2));

    act(() => { ws.emit({ type: "interview_complete", report_id: "report-123" }); });
    await waitFor(() => expect(mocks.evaluateLiveSessionVideo).toHaveBeenCalledTimes(1));
    const blob = vi.mocked(mocks.evaluateLiveSessionVideo).mock.calls[0] as unknown as [string, Blob, number | undefined];
    expect(blob[1].size).toBe("before".length);
    expect(blob[2]).toBeUndefined(); // a single recording keeps the plain file name
  });
});

describe("LiveInterviewSessionPage proctoring feed", () => {
  // The recorder records one canvas track that paints whichever camera is live,
  // so a camera retry does not start a second recording.
  it("a camera retry keeps one recording with the footage from before and after it", async () => {
    avatar.own = false;
    const feedTrack = { stop: vi.fn() };
    const feedStream = { getTracks: () => [feedTrack] } as unknown as MediaStream;
    const ctx = { drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: "" };
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    Object.defineProperty(HTMLCanvasElement.prototype, "captureStream", { configurable: true, value: vi.fn(() => feedStream) });
    const recorders: Array<{ stream: MediaStream; ondataavailable: ((e: { data: Blob }) => void) | null }> = [];
    vi.stubGlobal("MediaRecorder", class {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "video/webm";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      stream: MediaStream;
      constructor(stream: MediaStream) { this.stream = stream; recorders.push(this); }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; this.onstop?.(); }
    });
    const endedHandlers: Array<() => void> = [];
    let cameraOpens = 0;
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(async (c) => {
      if (!(c as Constraints).video) return mediaStream();
      cameraOpens += 1;
      const track = { stop: vi.fn(), getSettings: () => ({}), addEventListener: (_: string, cb: () => void) => endedHandlers.push(cb) };
      return { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
    });

    try {
      const ws = await openRoom();
      await waitFor(() => expect(recorders).toHaveLength(1));
      expect(recorders[0].stream).toBe(feedStream);
      act(() => { recorders[0].ondataavailable?.({ data: new Blob(["before"]) }); });

      act(() => { endedHandlers[0](); });
      fireEvent.click(await screen.findByText("Retry camera"));
      await waitFor(() => expect(cameraOpens).toBe(2));
      await waitFor(() => expect(screen.queryByText("Retry camera")).not.toBeInTheDocument());
      expect(recorders).toHaveLength(1);
      act(() => { recorders[0].ondataavailable?.({ data: new Blob(["after"]) }); });

      act(() => { ws.emit({ type: "interview_complete", report_id: "report-123" }); });
      await waitFor(() => expect(mocks.evaluateLiveSessionVideo).toHaveBeenCalledTimes(1));
      const call = vi.mocked(mocks.evaluateLiveSessionVideo).mock.calls[0] as unknown as [string, Blob, number | undefined];
      expect(call[1].size).toBe("beforeafter".length);
      expect(call[2]).toBeUndefined();
      expect(feedTrack.stop).toHaveBeenCalled();
    } finally {
      delete (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream;
      getContext.mockRestore();
      play.mockRestore();
    }
  });
});

describe("LiveInterviewSessionPage proctoring feed fallback", () => {
  it("records the camera itself when the browser will not record the feed", async () => {
    avatar.own = false;
    const feedTrack = { stop: vi.fn() };
    const feedStream = { getTracks: () => [feedTrack] } as unknown as MediaStream;
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: "" } as unknown as CanvasRenderingContext2D);
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    Object.defineProperty(HTMLCanvasElement.prototype, "captureStream", { configurable: true, value: vi.fn(() => feedStream) });
    const recorded: MediaStream[] = [];
    vi.stubGlobal("MediaRecorder", class {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "video/webm";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      constructor(stream: MediaStream) {
        if (stream === feedStream) throw Object.assign(new Error("no canvas"), { name: "NotSupportedError" });
        recorded.push(stream);
      }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; this.onstop?.(); }
    });
    const camera = { getTracks: () => [], getVideoTracks: () => [] } as unknown as MediaStream;
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(async (c) => ((c as Constraints).video ? camera : mediaStream()));

    try {
      await openRoom();
      await waitFor(() => expect(recorded).toEqual([camera]));
      expect(feedTrack.stop).toHaveBeenCalled();
    } finally {
      delete (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream;
      getContext.mockRestore();
      play.mockRestore();
    }
  });
});

describe("LiveInterviewSessionPage own avatar", () => {
  it("the own avatar box sits above the still photo (same z-index 1, later in the page)", async () => {
    avatar.own = true;
    await openRoom();
    const stage = await waitFor(() => screen.getByTestId("own-avatar-stage"));
    expect(stage.style.zIndex).toBe("1");
    const photo = screen.getAllByRole("img").find((el) => el.classList.contains("mi-live-avatar-media"));
    expect(photo).toBeDefined();
    // The stage comes after the photo in document order, so at equal z-index it paints on top.
    expect(photo!.compareDocumentPosition(stage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the own avatar reacts to the candidate's raw microphone level", async () => {
    avatar.own = true;
    const ws = await openRoom();
    await waitFor(() => expect(screen.getByTestId("own-avatar-stage")).toBeInTheDocument());
    await waitFor(() => expect(avatar.api.setPaused).toHaveBeenCalled());
    await waitFor(() => expect(MockAudioContext.scriptProcessors.length).toBeGreaterThan(0));
    const processor = MockAudioContext.scriptProcessors[0];
    void ws;

    act(() => { processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(0.01) } }); });
    expect(avatar.api.studentSpeaking).toHaveBeenLastCalledWith(expect.closeTo(0.2, 5));

    // Muted: nothing is uploaded, so the avatar does not react either.
    fireEvent.click(screen.getByRole("button", { name: "Mute microphone" }));
    act(() => { processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(0.01) } }); });
    expect(avatar.api.studentSpeaking).toHaveBeenLastCalledWith(0);
  });
});
