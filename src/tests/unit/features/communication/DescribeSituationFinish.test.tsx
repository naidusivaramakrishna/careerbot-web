/**
 * describe-situation "Finish Assessment" (PR #487): a failed or never-received
 * answer, or one still processing, stops Finish before anything is submitted
 * (the panel enables Finish once nothing is processing); an "insufficient"
 * evaluation is final (shown at once, not retried as "still processing").
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  evaluateAudio: vi.fn(),
  waitForAudioTranscriptions: vi.fn(),
  completeSession: vi.fn(),
  submitVideoEvaluation: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
// The summary panel is the only dynamic component with onFinish: render it as a
// plain button so the test drives handleFinalSubmit directly.
vi.mock("next/dynamic", () => ({
  default: () => (props: { onFinish?: () => void }) =>
    props.onFinish ? <button type="button" onClick={props.onFinish}>Panel Finish</button> : null,
}));
vi.mock("@/contexts/VideoRecordingContext", () => ({
  useVideoRecording: () => ({ stopRecording: vi.fn().mockResolvedValue(null) }),
}));
vi.mock("@/api/userApi", () => ({ getProfile: vi.fn().mockResolvedValue({ email: "user@example.com" }) }));
vi.mock("@/api/communicationApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/communicationApi")>()),
  submitVideoEvaluation: mocks.submitVideoEvaluation,
  getCurrentQuestion: vi.fn(),
  uploadAudio: vi.fn(),
  evaluateAudio: mocks.evaluateAudio,
  completeSession: mocks.completeSession,
  evaluateMcq: vi.fn(),
  waitForAudioTranscriptions: mocks.waitForAudioTranscriptions,
}));
vi.mock("@/lib/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import Page from "@/app/(interview)/communication/describe-situation/page";
import { AUDIO_STILL_PROCESSING_MESSAGE, incompleteAudioMessage } from "@/api/communicationApi";

const audioStatus = (over: Record<string, unknown>) => ({
  session_id: "session_1", total_expected: 21, completed: 21, processing: 0, failed: 0,
  overall_status: "completed", questions: {}, missing: [], ...over,
});

const alertSpy = vi.fn();

beforeEach(() => {
  localStorage.setItem("session_id", "session_1");
  localStorage.setItem("test_id", "test_1");
  mocks.waitForAudioTranscriptions.mockResolvedValue(audioStatus({}));
  mocks.completeSession.mockResolvedValue({});
  vi.stubGlobal("alert", alertSpy);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

async function clickFinish() {
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Panel Finish" }));
  await waitFor(() => expect(alertSpy).toHaveBeenCalledTimes(1), { timeout: 20_000 });
  return String(alertSpy.mock.calls[0][0]);
}

describe("describe-situation Finish: audio evaluation outcomes", () => {
  it("stops before any submission when an answer failed or never arrived", async () => {
    mocks.waitForAudioTranscriptions.mockResolvedValue(audioStatus({ completed: 19, failed: 1, missing: ["Q20", "Q21"], overall_status: "partial" }));
    const message = await clickFinish();
    expect(message).toBe(incompleteAudioMessage(2, 21));
    expect(mocks.completeSession).not.toHaveBeenCalled();
    expect(mocks.evaluateAudio).not.toHaveBeenCalled();
    expect(mocks.submitVideoEvaluation).not.toHaveBeenCalled();
  }, 60_000);

  it("stops before any submission while a transcription is still processing", async () => {
    mocks.waitForAudioTranscriptions.mockRejectedValue(new Error(AUDIO_STILL_PROCESSING_MESSAGE));
    const message = await clickFinish();
    expect(message).toBe(AUDIO_STILL_PROCESSING_MESSAGE);
    expect(mocks.completeSession).not.toHaveBeenCalled();
    expect(mocks.evaluateAudio).not.toHaveBeenCalled();
  }, 60_000);

  it("shows an 'insufficient' evaluation at once and does not retry it", async () => {
    mocks.evaluateAudio.mockResolvedValue({ status: "insufficient", missing_sections: ["Q3", "Q7"] });
    const message = await clickFinish();
    expect(message).toBe("Missing 2 audio recordings. Please complete all sections.");
    expect(mocks.evaluateAudio).toHaveBeenCalledTimes(1);
    expect(mocks.waitForAudioTranscriptions).toHaveBeenCalledTimes(1);
    expect(mocks.push).not.toHaveBeenCalled();
  }, 60_000);

  it("retries the evaluate endpoint's lagging refusal, then asks for another try", async () => {
    // careerbot-api's incomplete-set refusal, as the http client surfaces it.
    mocks.evaluateAudio.mockRejectedValue(new Error(
      "Please complete all 21 progressive audio questions before submitting for evaluation. You have completed 20/21.",
    ));
    const message = await clickFinish();
    expect(mocks.evaluateAudio).toHaveBeenCalledTimes(3);
    expect(message).toMatch(/^Not every audio answer has a transcript on the server yet\./);
    expect(mocks.push).not.toHaveBeenCalled();
  }, 60_000);
});
