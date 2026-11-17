/**
 * Audio-status readiness used before "Finish Assessment" (describe-situation),
 * and the video-evaluation request timeout (PR #487).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/http", () => ({ httpClient: http }));
vi.mock("@/lib/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import {
  AUDIO_STILL_PROCESSING_MESSAGE,
  VIDEO_EVALUATION_TIMEOUT_MS,
  isAudioStatusSettled,
  submitVideoEvaluation,
  waitForAudioTranscriptions,
  type AudioStatusResponse,
} from "@/api/communicationApi";

const status = (over: Partial<AudioStatusResponse>): AudioStatusResponse => ({
  session_id: "session_1",
  total_expected: 21,
  completed: 21,
  processing: 0,
  failed: 0,
  overall_status: "completed",
  questions: {},
  missing: [],
  ...over,
});

beforeEach(() => {
  http.get.mockReset();
  http.post.mockReset();
});

describe("isAudioStatusSettled", () => {
  it("is settled when every question completed (the backend sends overall_status 'completed')", () => {
    expect(isAudioStatusSettled(status({}))).toBe(true);
  });

  it("is settled when some transcriptions failed and none is processing", () => {
    expect(isAudioStatusSettled(status({ completed: 20, failed: 1, overall_status: "partial" }))).toBe(true);
  });

  it("is not settled while a transcription is processing or a question is still pending", () => {
    expect(isAudioStatusSettled(status({ completed: 20, processing: 1, overall_status: "partial" }))).toBe(false);
    expect(isAudioStatusSettled(status({ completed: 20, overall_status: "partial" }))).toBe(false);
    expect(isAudioStatusSettled(status({ total_expected: 0, completed: 0, overall_status: "not_started" }))).toBe(false);
  });
});

describe("waitForAudioTranscriptions", () => {
  it("returns at once when the status is settled with a failed transcription", async () => {
    http.get.mockResolvedValue({ data: status({ completed: 20, failed: 1, overall_status: "partial" }) });
    await expect(waitForAudioTranscriptions("session_1", { attempts: 3, delayMs: 0 })).resolves.toBeUndefined();
    expect(http.get).toHaveBeenCalledTimes(1);
  });

  it("waits until the last transcription completes", async () => {
    http.get
      .mockResolvedValueOnce({ data: status({ completed: 20, processing: 1, overall_status: "partial" }) })
      .mockResolvedValueOnce({ data: status({}) });
    await waitForAudioTranscriptions("session_1", { attempts: 3, delayMs: 0 });
    expect(http.get).toHaveBeenCalledTimes(2);
  });

  it("throws only when a transcription is still processing after the last attempt", async () => {
    http.get.mockResolvedValue({ data: status({ completed: 20, processing: 1, overall_status: "partial" }) });
    await expect(waitForAudioTranscriptions("session_1", { attempts: 3, delayMs: 0 })).rejects.toThrow(AUDIO_STILL_PROCESSING_MESSAGE);
    expect(http.get).toHaveBeenCalledTimes(3);
  });

  it("does not report 'still processing' from an old status when the later status calls failed", async () => {
    http.get
      .mockResolvedValueOnce({ data: status({ completed: 20, processing: 1, overall_status: "partial" }) })
      .mockRejectedValue(new Error("network"));
    await expect(waitForAudioTranscriptions("session_1", { attempts: 3, delayMs: 0 })).resolves.toBeUndefined();
  });

  it("lets the evaluation decide when a question never arrives or the status call keeps failing", async () => {
    http.get.mockResolvedValue({ data: status({ completed: 20, overall_status: "partial", missing: ["Q44"] }) });
    await expect(waitForAudioTranscriptions("session_1", { attempts: 2, delayMs: 0 })).resolves.toBeUndefined();

    http.get.mockReset();
    http.get.mockRejectedValue(new Error("network"));
    await expect(waitForAudioTranscriptions("session_1", { attempts: 2, delayMs: 0 })).resolves.toBeUndefined();
  });
});

describe("submitVideoEvaluation timeout", () => {
  it("allows more than the backend's 10-minute video analysis", async () => {
    http.post.mockResolvedValue({ data: {} });
    await submitVideoEvaluation({ email_id: "user@example.com", test_id: "t1", file: new Blob(["x"], { type: "video/webm" }) });
    const config = http.post.mock.calls[0][2] as { timeout?: number };
    expect(config.timeout).toBe(VIDEO_EVALUATION_TIMEOUT_MS);
    expect(config.timeout).toBeGreaterThan(10 * 60 * 1000);
  });
});
