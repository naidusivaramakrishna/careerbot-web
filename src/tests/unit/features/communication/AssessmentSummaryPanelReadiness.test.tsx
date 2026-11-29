/** Panel waits for processing; the click path blocks unusable final answers. */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";

const getAudioStatus = vi.hoisted(() => vi.fn());
vi.mock("@/modules/candidate-features/practice/communicationApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/practice/communicationApi")>()),
  getAudioStatus,
}));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import AssessmentSummaryPanel from "@/modules/candidate-features/practice/communication/components/AssessmentSummaryPanel";

const base = { session_id: "session_1", total_expected: 21, questions: {}, missing: [] };

afterEach(() => {
  cleanup();
  getAudioStatus.mockReset();
  localStorage.clear();
});

async function renderStatus(status: Record<string, unknown>) {
  localStorage.setItem("session_id", "session_1");
  getAudioStatus.mockResolvedValue({ ...base, ...status });
  render(<AssessmentSummaryPanel isOpen onFinish={vi.fn()} isSubmitting={false} />);
  await vi.waitFor(() => expect(getAudioStatus).toHaveBeenCalled());
}

describe("AssessmentSummaryPanel Finish gate", () => {
  it("enables Finish when every transcription completed", async () => {
    await renderStatus({ completed: 21, processing: 0, failed: 0, overall_status: "completed" });
    expect(await screen.findByRole("button", { name: /finish assessment/i })).toBeEnabled();
  });

  it("enables the final check when a failed answer is no longer processing", async () => {
    await renderStatus({ completed: 20, processing: 0, failed: 1, overall_status: "partial" });
    expect(await screen.findByRole("button", { name: /finish assessment/i })).toBeEnabled();
  });

  it("enables the final check when an answer never arrived and none is processing", async () => {
    await renderStatus({ completed: 20, processing: 0, failed: 0, overall_status: "partial", missing: ["Q21"] });
    expect(await screen.findByRole("button", { name: /finish assessment/i })).toBeEnabled();
  });

  it("keeps Finish disabled while a transcription is processing", async () => {
    await renderStatus({ completed: 20, processing: 1, failed: 0, overall_status: "partial" });
    expect(await screen.findByRole("button", { name: /processing transcriptions/i })).toBeDisabled();
  });
});

describe("AssessmentSummaryPanel states", () => {
  it("shows the attention warning once a failed answer is final, with Finish enabled for the final check", async () => {
    await renderStatus({ completed: 20, processing: 0, failed: 1, overall_status: "partial", missing: ["Q44"] });
    expect(await screen.findByText("Transcription needs attention")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /finish assessment/i })).toBeEnabled();
  });

  it("shows processing, not attention, while another answer is still processing", async () => {
    await renderStatus({ completed: 19, processing: 1, failed: 1, overall_status: "partial" });
    expect(await screen.findByRole("button", { name: /processing transcriptions/i })).toBeDisabled();
    expect(screen.queryByText("Transcription needs attention")).not.toBeInTheDocument();
  });

  it("no attention warning when every transcription completed", async () => {
    await renderStatus({ completed: 21, processing: 0, failed: 0, overall_status: "completed" });
    await screen.findByRole("button", { name: /finish assessment/i });
    expect(screen.queryByText("Transcription needs attention")).not.toBeInTheDocument();
  });

  it("does not label the disabled button as a retry action when the status is unavailable", async () => {
    localStorage.setItem("session_id", "session_1");
    getAudioStatus.mockRejectedValue(new Error("network"));
    render(<AssessmentSummaryPanel isOpen onFinish={vi.fn()} isSubmitting={false} />);
    expect(await screen.findByText("Unable to verify transcriptions")).toBeInTheDocument();
    const button = screen.getByRole("button", { name: /checking transcriptions/i });
    expect(button).toBeDisabled();
    expect(screen.queryByText(/retry transcription check/i)).not.toBeInTheDocument();
  });

  it("before the first status check, says it is checking (not 'retry')", () => {
    localStorage.setItem("session_id", "session_1");
    getAudioStatus.mockReturnValue(new Promise(() => {}));
    render(<AssessmentSummaryPanel isOpen onFinish={vi.fn()} isSubmitting={false} />);
    expect(screen.getByRole("button", { name: /checking transcriptions/i })).toBeDisabled();
  });

  it("can be closed when the page passes onClose (not while submitting)", async () => {
    const onClose = vi.fn();
    localStorage.setItem("session_id", "session_1");
    getAudioStatus.mockResolvedValue({ ...base, completed: 21, processing: 0, failed: 0, overall_status: "completed" });
    const { rerender } = render(<AssessmentSummaryPanel isOpen onFinish={vi.fn()} onClose={onClose} isSubmitting={false} />);
    await screen.findByRole("button", { name: /finish assessment/i });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(<AssessmentSummaryPanel isOpen onFinish={vi.fn()} onClose={onClose} isSubmitting />);
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  });
});
