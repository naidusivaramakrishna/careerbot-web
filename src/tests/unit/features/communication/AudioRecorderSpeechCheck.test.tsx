/**
 * AudioRecorder's no-speech check (PR #487): a silent recording is rejected
 * through onRecordingError where the page handles it; pages without that
 * handler (the communication assessment pages) still receive every recording
 * and run their own audio validation.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";

vi.mock("@/modules/foundation/logger/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
const uploadAudio = vi.hoisted(() => vi.fn());
vi.mock("@/modules/candidate-features/practice/communicationApi", () => ({ uploadAudio }));

import AudioRecorder, { NO_SPEECH_DETECTED_MESSAGE } from "@/modules/candidate-features/practice/communication/components/AudioRecorder";

let micAmplitude = 0;
// When set, one amplitude per animation frame (frame 0 is the first draw).
let frameAmplitudes: number[] | null = null;
let frame = 0;

class FakeMediaRecorder {
  static isTypeSupported = () => true;
  state: "inactive" | "recording" = "inactive";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: ((e: Event) => unknown) | null = null;
  start() { this.state = "recording"; }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["audio"], { type: "audio/webm" }) });
    void this.onstop?.(new Event("stop"));
  }
}

class FakeAudioContext {
  createMediaStreamSource() { return { connect: () => undefined }; }
  createAnalyser() {
    return {
      fftSize: 0,
      getByteTimeDomainData: (data: Uint8Array) => {
        data.fill(128);
        // The peak is what counts: one sample at the amplitude, the rest silent.
        data[0] = 128 + (frameAmplitudes ? frameAmplitudes[frame++] ?? 0 : micAmplitude);
      },
    };
  }
  close() { return Promise.resolve(); }
}

beforeEach(() => {
  micAmplitude = 0;
  frameAmplitudes = null;
  frame = 0;
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }) },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  uploadAudio.mockReset();
});

async function recordOnce() {
  fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
  const stop = await screen.findByRole("button", { name: /stop recording/i });
  await act(async () => { fireEvent.click(stop); });
  await screen.findByRole("button", { name: /start recording/i });
}

describe("AudioRecorder no-speech check", () => {
  it("reports a silent recording through onRecordingError and does not hand it on", async () => {
    const onRecordingComplete = vi.fn();
    const onRecordingError = vi.fn();
    render(<AudioRecorder onRecordingComplete={onRecordingComplete} onRecordingError={onRecordingError} />);
    await recordOnce();
    expect(onRecordingError).toHaveBeenCalledWith(NO_SPEECH_DETECTED_MESSAGE);
    expect(onRecordingComplete).not.toHaveBeenCalled();
  });

  it("hands on a recording with speech", async () => {
    micAmplitude = 40;
    const onRecordingComplete = vi.fn();
    const onRecordingError = vi.fn();
    render(<AudioRecorder onRecordingComplete={onRecordingComplete} onRecordingError={onRecordingError} />);
    await recordOnce();
    expect(onRecordingComplete).toHaveBeenCalledTimes(1);
    expect(onRecordingError).not.toHaveBeenCalled();
  });

  it("still hands a silent recording on when the page has no onRecordingError (the page validates it)", async () => {
    const onRecordingComplete = vi.fn();
    render(<AudioRecorder onRecordingComplete={onRecordingComplete} />);
    await recordOnce();
    expect(onRecordingComplete).toHaveBeenCalledTimes(1);
    expect(onRecordingComplete.mock.calls[0][0]).toBeInstanceOf(Blob);
  });

  it("does not progressively upload a recording it rejected", async () => {
    const onRecordingError = vi.fn();
    render(<AudioRecorder onRecordingError={onRecordingError} enableProgressiveUpload sessionId="s1" questionId="q1" />);
    await recordOnce();
    await waitFor(() => expect(onRecordingError).toHaveBeenCalled());
    expect(uploadAudio).not.toHaveBeenCalled();
  });

  // PR #755 raised the threshold from 10 to 18. It filters steady low-level
  // noise (hiss, fan); one frame at or above 18 still counts as speech.
  it.each([
    [17, false],
    [18, true],
  ])("peak amplitude %i -> speech detected: %s", async (amplitude, speech) => {
    micAmplitude = amplitude;
    const onRecordingComplete = vi.fn();
    const onRecordingError = vi.fn();
    render(<AudioRecorder onRecordingComplete={onRecordingComplete} onRecordingError={onRecordingError} />);
    await recordOnce();
    expect(onRecordingComplete).toHaveBeenCalledTimes(speech ? 1 : 0);
    expect(onRecordingError).toHaveBeenCalledTimes(speech ? 0 : 1);
  });

  it("one frame above the threshold among silent frames counts as speech (a single spike is not filtered)", async () => {
    frameAmplitudes = [0, 0, 30, 0, 0];
    let pending: FrameRequestCallback | null = null;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { pending = cb; return 1; });
    const onRecordingComplete = vi.fn();
    const onRecordingError = vi.fn();
    render(<AudioRecorder onRecordingComplete={onRecordingComplete} onRecordingError={onRecordingError} />);
    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    const stop = await screen.findByRole("button", { name: /stop recording/i });
    for (let i = 0; i < 4 && pending; i++) {
      const cb: FrameRequestCallback = pending;
      pending = null;
      act(() => { cb(0); });
    }
    expect(frame).toBe(5);
    await act(async () => { fireEvent.click(stop); });
    await screen.findByRole("button", { name: /start recording/i });
    expect(onRecordingComplete).toHaveBeenCalledTimes(1);
    expect(onRecordingError).not.toHaveBeenCalled();
  });
});
