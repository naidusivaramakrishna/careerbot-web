/** Audio readiness, strict evaluation, and video timeout regression tests. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({ httpClient: http }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import {
  AUDIO_STATUS_UNAVAILABLE_MESSAGE,
  AUDIO_STILL_PROCESSING_MESSAGE,
  VIDEO_EVALUATION_TIMEOUT_MS,
  audioStatusQuestionKey,
  countFinalFailedAudioAnswers,
  countNotArrivedAudioAnswers,
  countUnusableAudioAnswers,
  evaluateAudio,
  isOnlyUnusableAnswer,
  isAudioStatusFinishable,
  isAudioStatusSettled,
  submitVideoEvaluation,
  waitForAudioTranscriptions,
  type AudioStatusResponse,
} from "@/modules/candidate-features/practice/communicationApi";

const status = (over: Partial<AudioStatusResponse>): AudioStatusResponse => ({
  session_id: "session_1", total_expected: 21, completed: 21, processing: 0, failed: 0,
  overall_status: "completed", questions: {}, missing: [], ...over,
});

beforeEach(() => {
  http.get.mockReset();
  http.post.mockReset();
});

describe("isAudioStatusSettled", () => {
  it("is settled when every question has a final status", () => {
    expect(isAudioStatusSettled(status({}))).toBe(true);
    expect(isAudioStatusSettled(status({ completed: 20, failed: 1, overall_status: "partial" }))).toBe(true);
  });

  it("is not settled while processing or while an answer has no final status", () => {
    expect(isAudioStatusSettled(status({ completed: 20, processing: 1, overall_status: "partial" }))).toBe(false);
    expect(isAudioStatusSettled(status({ completed: 20, missing: ["Q21"], overall_status: "partial" }))).toBe(false);
    expect(isAudioStatusSettled(status({ total_expected: 0, completed: 0, overall_status: "not_started" }))).toBe(false);
  });
});

describe("isAudioStatusFinishable", () => {
  it("allows the final check once nothing is processing", () => {
    expect(isAudioStatusFinishable(status({}))).toBe(true);
    expect(isAudioStatusFinishable(status({ completed: 20, failed: 1, overall_status: "partial" }))).toBe(true);
    expect(isAudioStatusFinishable(status({ completed: 20, missing: ["Q21"], overall_status: "partial" }))).toBe(true);
  });

  it("keeps Finish blocked while a transcription is processing", () => {
    expect(isAudioStatusFinishable(status({ completed: 20, processing: 1, overall_status: "partial" }))).toBe(false);
  });
});

describe("waitForAudioTranscriptions", () => {
  it("returns a final failed status so the caller can block submission", async () => {
    const failed = status({ completed: 20, failed: 1, overall_status: "partial" });
    http.get.mockResolvedValue({ data: failed });
    await expect(waitForAudioTranscriptions("session_1", { attempts: 3, delayMs: 0 })).resolves.toEqual(failed);
    expect(http.get).toHaveBeenCalledTimes(1);
  });

  it("waits until the last transcription completes", async () => {
    http.get
      .mockResolvedValueOnce({ data: status({ completed: 20, processing: 1, overall_status: "partial" }) })
      .mockResolvedValueOnce({ data: status({}) });
    await expect(waitForAudioTranscriptions("session_1", { attempts: 3, delayMs: 0 })).resolves.toEqual(status({}));
    expect(http.get).toHaveBeenCalledTimes(2);
  });

  it("throws when processing remains after the last attempt", async () => {
    http.get.mockResolvedValue({ data: status({ completed: 20, processing: 1, overall_status: "partial" }) });
    await expect(waitForAudioTranscriptions("session_1", { attempts: 3, delayMs: 0 })).rejects.toThrow(AUDIO_STILL_PROCESSING_MESSAGE);
    expect(http.get).toHaveBeenCalledTimes(3);
  });

  it("fails closed when current status cannot be verified", async () => {
    http.get
      .mockResolvedValueOnce({ data: status({ completed: 20, processing: 1, overall_status: "partial" }) })
      .mockRejectedValue(new Error("network"));
    await expect(waitForAudioTranscriptions("session_1", { attempts: 3, delayMs: 0 })).rejects.toThrow(AUDIO_STATUS_UNAVAILABLE_MESSAGE);

    http.get.mockReset();
    http.get.mockRejectedValue(new Error("network"));
    await expect(waitForAudioTranscriptions("session_1", { attempts: 2, delayMs: 0 })).rejects.toThrow(AUDIO_STATUS_UNAVAILABLE_MESSAGE);
  });

  it("returns a missing status after a short grace", async () => {
    const missing = status({ completed: 20, missing: ["Q21"], overall_status: "partial" });
    http.get.mockResolvedValue({ data: missing });
    await expect(waitForAudioTranscriptions("session_1", { attempts: 20, delayMs: 0, missingGraceAttempts: 3 })).resolves.toEqual(missing);
    expect(http.get).toHaveBeenCalledTimes(3);
  });

  it("does not restart missing grace when status calls fail in between", async () => {
    const missing = { data: status({ completed: 20, missing: ["Q21"], overall_status: "partial" }) };
    http.get
      .mockResolvedValueOnce(missing)
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(missing)
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue(missing);
    await waitForAudioTranscriptions("session_1", { attempts: 20, delayMs: 0, missingGraceAttempts: 3 });
    expect(http.get).toHaveBeenCalledTimes(5);
  });

  it("accepts a late upload that arrives within the grace", async () => {
    http.get
      .mockResolvedValueOnce({ data: status({ completed: 20, missing: ["Q21"], overall_status: "partial" }) })
      .mockResolvedValueOnce({ data: status({}) });
    await expect(waitForAudioTranscriptions("session_1", { attempts: 20, delayMs: 0 })).resolves.toEqual(status({}));
    expect(http.get).toHaveBeenCalledTimes(2);
  });
});

describe("countUnusableAudioAnswers", () => {
  it("counts failed and never-received answers once nothing is processing", () => {
    expect(countUnusableAudioAnswers(status({}))).toBe(0);
    expect(countUnusableAudioAnswers(status({ completed: 19, failed: 1, missing: ["Q21"], overall_status: "partial" }))).toBe(2);
    expect(countUnusableAudioAnswers(status({ total_expected: 0, completed: 0, overall_status: "not_started" }))).toBe(0);
  });

  it("counts nothing while a transcription is processing", () => {
    expect(countUnusableAudioAnswers(status({ completed: 20, processing: 1, overall_status: "partial" }))).toBe(0);
  });
});

describe("evaluateAudio strict completion", () => {
  it("defaults allow_partial to false", async () => {
    http.post.mockResolvedValue({ data: { status: "completed" } });
    await evaluateAudio({ session_id: "session_1", email_id: "user@example.com", test_id: "t1" });
    expect(http.post.mock.calls[0][1]).toMatchObject({ allow_partial: false });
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

describe("re-recording one answer (describe-situation)", () => {
  it("builds the status key the way careerbot-api does (Q{n:02d})", () => {
    expect(audioStatusQuestionKey(44)).toBe("Q44");
    expect(audioStatusQuestionKey(3)).toBe("Q03");
  });

  it("is true only when that answer is the single unusable one", () => {
    const own = status({ completed: 20, failed: 1, missing: ["Q44"], questions: { Q44: "failed" }, overall_status: "partial" });
    expect(isOnlyUnusableAnswer(own, "Q44")).toBe(true);
    expect(isOnlyUnusableAnswer(status({ completed: 20, missing: ["Q44"], overall_status: "partial" }), "Q44")).toBe(true);
    expect(isOnlyUnusableAnswer(status({ completed: 20, failed: 1, missing: ["Q07"], overall_status: "partial" }), "Q44")).toBe(false);
    expect(isOnlyUnusableAnswer(status({ completed: 19, failed: 1, missing: ["Q07", "Q44"], overall_status: "partial" }), "Q44")).toBe(false);
    expect(isOnlyUnusableAnswer(status({ completed: 20, processing: 1, missing: ["Q44"], overall_status: "partial" }), "Q44")).toBe(false);
    expect(isOnlyUnusableAnswer(status({}), "Q44")).toBe(false);
  });

  it("waits past a re-uploaded answer's stale 'failed' status until it completes", async () => {
    const stale = status({ completed: 20, failed: 1, missing: ["Q44"], questions: { Q44: "failed" }, overall_status: "partial" });
    const done = status({ questions: { Q44: "completed" } });
    http.get
      .mockResolvedValueOnce({ data: stale })
      .mockResolvedValueOnce({ data: stale })
      .mockResolvedValueOnce({ data: stale })
      .mockResolvedValueOnce({ data: stale })
      .mockResolvedValueOnce({ data: done });
    const result = await waitForAudioTranscriptions("session_1", { delayMs: 0, reuploaded: ["Q44"] });
    expect(result).toEqual(done);
    expect(http.get).toHaveBeenCalledTimes(5);
  });

  it("returns a re-uploaded answer that is still 'failed' when the wait ends (bounded)", async () => {
    const stale = status({ completed: 20, failed: 1, missing: ["Q44"], questions: { Q44: "failed" }, overall_status: "partial" });
    http.get.mockResolvedValue({ data: stale });
    const result = await waitForAudioTranscriptions("session_1", { attempts: 6, delayMs: 0, reuploaded: ["Q44"] });
    expect(result).toEqual(stale);
    expect(http.get).toHaveBeenCalledTimes(6);
  });

  it("control: without a re-upload, a failed answer is final at once", async () => {
    const failed = status({ completed: 20, failed: 1, missing: ["Q44"], questions: { Q44: "failed" }, overall_status: "partial" });
    http.get.mockResolvedValue({ data: failed });
    expect(await waitForAudioTranscriptions("session_1", { delayMs: 0 })).toEqual(failed);
    expect(http.get).toHaveBeenCalledTimes(1);
  });
});

describe("isOnlyUnusableAnswer: a failed answer not listed in `missing`", () => {
  it("still counts it as this question's (defensive: the api lists failed answers in `missing` today)", () => {
    expect(isOnlyUnusableAnswer(status({ completed: 20, failed: 1, missing: [], questions: { Q44: "failed" }, overall_status: "partial" }), "Q44")).toBe(true);
    expect(isOnlyUnusableAnswer(status({ completed: 20, failed: 1, missing: [], questions: { Q07: "failed" }, overall_status: "partial" }), "Q44")).toBe(false);
  });
});

describe("countFinalFailedAudioAnswers: only a failed answer is final", () => {
  it("does not count an answer that has not arrived yet (careerbot-api `pending`)", () => {
    expect(countFinalFailedAudioAnswers(status({ completed: 20, missing: ["Q07"], questions: { Q07: "pending" }, overall_status: "partial" }))).toBe(0);
  });

  it("counts failed answers, except one the page can still have recorded again", () => {
    const mixed = status({ completed: 19, failed: 1, missing: ["Q07", "Q44"], questions: { Q07: "pending", Q44: "failed" }, overall_status: "partial" });
    expect(countFinalFailedAudioAnswers(mixed)).toBe(1);
    expect(countFinalFailedAudioAnswers(mixed, "Q44")).toBe(0);
    expect(countFinalFailedAudioAnswers(status({ completed: 20, failed: 1, missing: ["Q07"], questions: { Q07: "failed" }, overall_status: "partial" }), "Q44")).toBe(1);
  });

  it("countNotArrivedAudioAnswers counts the unusable answers that are not failed", () => {
    expect(countNotArrivedAudioAnswers(status({ completed: 19, failed: 1, missing: ["Q07", "Q44"], questions: { Q07: "pending", Q44: "failed" }, overall_status: "partial" }))).toBe(1);
    expect(countNotArrivedAudioAnswers(status({ completed: 20, failed: 1, missing: ["Q07"], questions: { Q07: "failed" }, overall_status: "partial" }))).toBe(0);
    expect(countNotArrivedAudioAnswers(status({ completed: 19, processing: 2, overall_status: "partial" }))).toBe(0);
  });

  it("is 0 while anything is processing or when every answer is usable", () => {
    expect(countFinalFailedAudioAnswers(status({ completed: 19, processing: 1, failed: 1, overall_status: "partial" }))).toBe(0);
    expect(countFinalFailedAudioAnswers(status({}))).toBe(0);
  });
});
