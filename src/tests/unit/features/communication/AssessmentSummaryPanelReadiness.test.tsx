/**
 * The summary panel's Finish gate uses the same "settled" rule as the
 * describe-situation Finish flow: every required transcription must complete
 * successfully before the assessment can be submitted.
 */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";

const getAudioStatus = vi.hoisted(() => vi.fn());
vi.mock("@/api/communicationApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/communicationApi")>()),
  getAudioStatus,
}));
vi.mock("@/lib/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import AssessmentSummaryPanel from "@/app/(interview)/communication/components/AssessmentSummaryPanel";

const base = { session_id: "session_1", total_expected: 21, questions: {}, missing: [] };

afterEach(() => {
  cleanup();
  getAudioStatus.mockReset();
  localStorage.clear();
});

async function finishButton(status: Record<string, unknown>) {
  localStorage.setItem("session_id", "session_1");
  getAudioStatus.mockResolvedValue({ ...base, ...status });
  render(<AssessmentSummaryPanel isOpen onFinish={vi.fn()} isSubmitting={false} />);
  await vi.waitFor(() => expect(getAudioStatus).toHaveBeenCalled());
  return screen.findByRole("button", {
    name: /finish assessment|processing transcriptions|re-record required/i,
  });
}

describe("AssessmentSummaryPanel Finish gate", () => {
  it("enables Finish when every transcription completed", async () => {
    await finishButton({ completed: 21, processing: 0, failed: 0, overall_status: "completed" });
    expect(await screen.findByRole("button", { name: /finish assessment/i })).toBeEnabled();
  });

  it("keeps Finish disabled when one transcription failed", async () => {
    const button = await finishButton({ completed: 20, processing: 0, failed: 1, overall_status: "partial" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleName(/re-record required/i);
    expect(screen.getByText(/re-record the affected answers before finishing/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /finish assessment/i })).not.toBeInTheDocument();
  });

  it("keeps Finish disabled while a transcription is processing", async () => {
    const button = await finishButton({ completed: 20, processing: 1, failed: 0, overall_status: "partial" });
    expect(button).toBeDisabled();
    expect(screen.queryByRole("button", { name: /finish assessment/i })).not.toBeInTheDocument();
  });
});
