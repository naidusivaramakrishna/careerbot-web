/**
 * describe-situation "Finish Assessment" (PR #487): a failed or never-received
 * answer, or one still processing, stops Finish before anything is submitted
 * (the panel enables Finish once nothing is processing); an "insufficient"
 * evaluation is final (shown at once, not retried as "still processing").
 * A final stop releases the camera; when only this page's answer is unusable,
 * the user records it again here (bounded), and the re-upload is waited on.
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
  stopRecording: vi.fn(),
  getCurrentQuestion: vi.fn(),
  uploadAudio: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
// The summary panel is the only dynamic component with onFinish: render it as a
// plain button so the test drives handleFinalSubmit directly.
// The section modal and the recorder become plain buttons too.
type DynamicProps = {
  onFinish?: () => void; onClose?: () => void; isOpen?: boolean;
  onStart?: () => void; onRecordingComplete?: (b: Blob) => void; disabled?: boolean;
};
vi.mock("next/dynamic", () => ({
  default: () => (props: DynamicProps) => {
    if (props.onFinish) {
      return (
        <div data-testid="panel" data-open={String(!!props.isOpen)}>
          <button type="button" onClick={props.onFinish}>Panel Finish</button>
          {props.onClose && <button type="button" onClick={props.onClose}>Panel Close</button>}
        </div>
      );
    }
    if (props.onStart) return <button type="button" onClick={props.onStart}>Start Section</button>;
    if (props.onRecordingComplete) {
      const record = props.onRecordingComplete;
      return <button type="button" disabled={props.disabled} onClick={() => record(new Blob(["x".repeat(200)], { type: "audio/webm" }))}>Record</button>;
    }
    return null;
  },
}));
vi.mock("@/modules/assessment-runner/kit/VideoRecordingContext", () => ({
  useVideoRecording: () => ({ stopRecording: mocks.stopRecording }),
}));
vi.mock("@/modules/assessment-runner/kit/audioUtils", () => ({
  validateAudioBlob: vi.fn().mockResolvedValue({ isValid: true, duration: 30, hasSound: true }),
  formatDuration: () => "0:30",
  formatFileSize: () => "1 KB",
}));
vi.mock("@/modules/candidate-features/profile/userApi", () => ({ getProfile: vi.fn().mockResolvedValue({ email: "user@example.com" }) }));
vi.mock("@/modules/candidate-features/practice/communicationApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/practice/communicationApi")>()),
  submitVideoEvaluation: mocks.submitVideoEvaluation,
  getCurrentQuestion: mocks.getCurrentQuestion,
  uploadAudio: mocks.uploadAudio,
  evaluateAudio: mocks.evaluateAudio,
  completeSession: mocks.completeSession,
  evaluateMcq: vi.fn(),
  waitForAudioTranscriptions: mocks.waitForAudioTranscriptions,
}));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import Page from "@/app/(interview)/communication/describe-situation/page";
import { AUDIO_STILL_PROCESSING_MESSAGE, RERECORD_ANSWER_MESSAGE, audioNotArrivedMessage, incompleteAudioMessage } from "@/modules/candidate-features/practice/communicationApi";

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
  mocks.stopRecording.mockResolvedValue(null);
  mocks.getCurrentQuestion.mockResolvedValue({ question_id: "T-DS-Q01", question_number: 44, question_text: "Describe a situation" });
  mocks.uploadAudio.mockResolvedValue({ success: true });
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
    // Final stop: the camera, mic and recorder are released.
    expect(mocks.stopRecording).toHaveBeenCalledTimes(1);
    // The panel closes and the honest reason stays on the page.
    await waitFor(() => expect(screen.getByTestId("panel")).toHaveAttribute("data-open", "false"));
    expect(screen.getByText(message)).toBeInTheDocument();
  }, 60_000);

  it("does not promise a re-record the page cannot offer for other sections' answers", () => {
    const message = incompleteAudioMessage(2, 21);
    expect(message).not.toMatch(/please re-record the affected answers/i);
    expect(message).toMatch(/cannot be recorded again from this page/);
  });

  it("gives the summary panel a way to close", () => {
    render(<Page />);
    expect(screen.getByRole("button", { name: "Panel Close" })).toBeInTheDocument();
  });

  it("stops before any submission while a transcription is still processing", async () => {
    mocks.waitForAudioTranscriptions.mockRejectedValue(new Error(AUDIO_STILL_PROCESSING_MESSAGE));
    const message = await clickFinish();
    expect(message).toBe(AUDIO_STILL_PROCESSING_MESSAGE);
    expect(mocks.completeSession).not.toHaveBeenCalled();
    expect(mocks.evaluateAudio).not.toHaveBeenCalled();
    // Temporary: the assessment goes on, so the camera keeps recording.
    expect(mocks.stopRecording).not.toHaveBeenCalled();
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

describe("describe-situation Finish: re-recording this page's own answer", () => {
  const ownFailed = audioStatus({ completed: 20, failed: 1, missing: ["Q44"], questions: { Q44: "failed" }, overall_status: "partial" });

  async function recordAndOpenPanel() {
    fireEvent.click(await screen.findByRole("button", { name: "Record" }));
    const finish = screen.getByRole("button", { name: /^Finish/ });
    await waitFor(() => expect(finish).not.toBeDisabled());
    fireEvent.click(finish);
    await waitFor(() => expect(mocks.uploadAudio).toHaveBeenCalled());
  }

  async function finishAndGetAlert(n: number) {
    fireEvent.click(screen.getByRole("button", { name: "Panel Finish" }));
    await waitFor(() => expect(alertSpy).toHaveBeenCalledTimes(n), { timeout: 20_000 });
    return String(alertSpy.mock.calls[n - 1][0]);
  }

  it("asks to record it again (camera kept, nothing submitted), then finishes after the re-upload", async () => {
    mocks.waitForAudioTranscriptions.mockResolvedValueOnce(ownFailed).mockResolvedValueOnce(audioStatus({ questions: { Q44: "completed" } }));
    mocks.evaluateAudio.mockResolvedValue({ status: "completed", audio_evaluation_id: "a1" });
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Start Section" }));
    await recordAndOpenPanel();

    expect(await finishAndGetAlert(1)).toBe(RERECORD_ANSWER_MESSAGE);
    expect(mocks.completeSession).not.toHaveBeenCalled();
    expect(mocks.stopRecording).not.toHaveBeenCalled();
    expect(mocks.waitForAudioTranscriptions).toHaveBeenLastCalledWith("session_1", { reuploaded: [] });

    // The recorder is enabled again for the new recording.
    await waitFor(() => expect(screen.getByRole("button", { name: "Record" })).not.toBeDisabled());
    mocks.uploadAudio.mockClear();
    await recordAndOpenPanel();
    expect(mocks.uploadAudio).toHaveBeenCalledWith(expect.objectContaining({ question_number: 44, question_id: "T-DS-Q01" }));

    fireEvent.click(screen.getByRole("button", { name: "Panel Finish" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/communication/feedback"), { timeout: 20_000 });
    // The re-uploaded answer's stale "failed" is waited on, not taken as final.
    expect(mocks.waitForAudioTranscriptions).toHaveBeenLastCalledWith("session_1", { reuploaded: ["Q44"] });
    expect(mocks.completeSession).toHaveBeenCalledTimes(1);
    expect(alertSpy).toHaveBeenCalledTimes(1);
  }, 60_000);

  it("reopening the closed panel does not upload the same recording again", async () => {
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Start Section" }));
    await recordAndOpenPanel();
    expect(mocks.uploadAudio).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId("panel")).toHaveAttribute("data-open", "true"));
    fireEvent.click(screen.getByRole("button", { name: "Panel Close" }));
    await waitFor(() => expect(screen.getByTestId("panel")).toHaveAttribute("data-open", "false"));
    fireEvent.click(screen.getByRole("button", { name: /^Finish/ }));
    await waitFor(() => expect(screen.getByTestId("panel")).toHaveAttribute("data-open", "true"));
    expect(mocks.uploadAudio).toHaveBeenCalledTimes(1);
  }, 60_000);

  it("clears the answered marker of the answer that must be recorded again", async () => {
    mocks.waitForAudioTranscriptions.mockResolvedValue(ownFailed);
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Start Section" }));
    await recordAndOpenPanel();
    await waitFor(() => expect(sessionStorage.getItem("q_44_completed")).toBe("true"));
    expect(await finishAndGetAlert(1)).toBe(RERECORD_ANSWER_MESSAGE);
    expect(sessionStorage.getItem("q_44_completed")).toBeNull();
  }, 60_000);

  it("stops for good after the bounded re-records and releases the camera", async () => {
    mocks.waitForAudioTranscriptions.mockResolvedValue(ownFailed);
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Start Section" }));
    await recordAndOpenPanel();
    expect(await finishAndGetAlert(1)).toBe(RERECORD_ANSWER_MESSAGE);
    await recordAndOpenPanel();
    expect(await finishAndGetAlert(2)).toBe(RERECORD_ANSWER_MESSAGE);
    await recordAndOpenPanel();
    expect(await finishAndGetAlert(3)).toBe(incompleteAudioMessage(1, 21));
    expect(mocks.stopRecording).toHaveBeenCalledTimes(1);
    expect(mocks.completeSession).not.toHaveBeenCalled();
    // The recorder is replaced by the reason: no further re-record is offered.
    await waitFor(() => expect(screen.queryByRole("button", { name: "Record" })).not.toBeInTheDocument());
    expect(screen.getByText(incompleteAudioMessage(1, 21))).toBeInTheDocument();
  }, 60_000);

  it("an earlier answer that has not arrived yet is retryable: camera and panel kept, then it finishes", async () => {
    const notArrived = audioStatus({ completed: 20, missing: ["Q07"], questions: { Q07: "pending" }, overall_status: "partial" });
    mocks.waitForAudioTranscriptions.mockResolvedValueOnce(notArrived).mockResolvedValueOnce(audioStatus({}));
    mocks.evaluateAudio.mockResolvedValue({ status: "completed", audio_evaluation_id: "a1" });
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Start Section" }));
    await recordAndOpenPanel();
    expect(await finishAndGetAlert(1)).toBe(audioNotArrivedMessage(1, 21));
    expect(mocks.stopRecording).not.toHaveBeenCalled();
    expect(mocks.completeSession).not.toHaveBeenCalled();
    expect(screen.getByTestId("panel")).toHaveAttribute("data-open", "true");
    expect(screen.getByRole("button", { name: "Record" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Panel Finish" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/communication/feedback"), { timeout: 20_000 });
    expect(mocks.completeSession).toHaveBeenCalledTimes(1);
    expect(alertSpy).toHaveBeenCalledTimes(1);
  }, 60_000);

  it("waits for a missing answer while this page's own failed answer can still be recorded again", async () => {
    mocks.waitForAudioTranscriptions.mockResolvedValue(audioStatus({
      completed: 19, failed: 1, missing: ["Q07", "Q44"], questions: { Q07: "pending", Q44: "failed" }, overall_status: "partial",
    }));
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Start Section" }));
    await recordAndOpenPanel();
    expect(await finishAndGetAlert(1)).toBe(audioNotArrivedMessage(1, 21));
    expect(mocks.stopRecording).not.toHaveBeenCalled();
    expect(screen.getByTestId("panel")).toHaveAttribute("data-open", "true");
  }, 60_000);

  it("waits for this page's own answer while it has no status yet instead of discarding it", async () => {
    mocks.waitForAudioTranscriptions.mockResolvedValue(audioStatus({ completed: 20, missing: ["Q44"], questions: { Q44: "pending" }, overall_status: "partial" }));
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Start Section" }));
    await recordAndOpenPanel();
    expect(await finishAndGetAlert(1)).toBe(audioNotArrivedMessage(1, 21));
    expect(sessionStorage.getItem("q_44_completed")).toBe("true");
    expect(screen.getByTestId("panel")).toHaveAttribute("data-open", "true");
  }, 60_000);

  it("waits a bounded number of times for an answer that never arrives, then stops for good", async () => {
    mocks.waitForAudioTranscriptions.mockResolvedValue(audioStatus({ completed: 20, missing: ["Q07"], questions: { Q07: "pending" }, overall_status: "partial" }));
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Start Section" }));
    await recordAndOpenPanel();
    for (let n = 1; n <= 3; n += 1) expect(await finishAndGetAlert(n)).toBe(audioNotArrivedMessage(1, 21));
    expect(mocks.stopRecording).not.toHaveBeenCalled();
    expect(await finishAndGetAlert(4)).toBe(incompleteAudioMessage(1, 21));
    expect(mocks.stopRecording).toHaveBeenCalledTimes(1);
    expect(mocks.completeSession).not.toHaveBeenCalled();
  }, 60_000);

  it("a re-recorded answer gets its own waits, not the ones an earlier answer used up", async () => {
    const q07Pending = audioStatus({ completed: 20, missing: ["Q07"], questions: { Q07: "pending" }, overall_status: "partial" });
    const ownPending = audioStatus({ completed: 20, missing: ["Q44"], questions: { Q44: "pending" }, overall_status: "partial" });
    mocks.waitForAudioTranscriptions
      .mockResolvedValueOnce(q07Pending).mockResolvedValueOnce(q07Pending).mockResolvedValueOnce(q07Pending)
      .mockResolvedValueOnce(ownFailed).mockResolvedValue(ownPending);
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Start Section" }));
    await recordAndOpenPanel();
    for (let n = 1; n <= 3; n += 1) expect(await finishAndGetAlert(n)).toBe(audioNotArrivedMessage(1, 21));
    expect(await finishAndGetAlert(4)).toBe(RERECORD_ANSWER_MESSAGE);
    await recordAndOpenPanel();
    expect(await finishAndGetAlert(5)).toBe(audioNotArrivedMessage(1, 21));
    expect(mocks.stopRecording).not.toHaveBeenCalled();
  }, 60_000);

  it("control: another section's unusable answer is not offered for re-recording here", async () => {
    mocks.waitForAudioTranscriptions.mockResolvedValue(audioStatus({ completed: 20, failed: 1, missing: ["Q07"], overall_status: "partial" }));
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Start Section" }));
    await recordAndOpenPanel();
    expect(await finishAndGetAlert(1)).toBe(incompleteAudioMessage(1, 21));
    expect(mocks.stopRecording).toHaveBeenCalledTimes(1);
  }, 60_000);
});
