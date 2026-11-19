/**
 * The summary panel enables Finish once nothing is being transcribed
 * (isAudioStatusFinishable): a failed or never-received answer does not change
 * by waiting and must not block Finish for good (PR #487). The click path then
 * gives late uploads a short grace and reports what is still missing.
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
  return screen.getByRole("button", { name: /finish assessment|processing transcriptions/i });
}

describe("AssessmentSummaryPanel Finish gate", () => {
  it("enables Finish when every transcription completed", async () => {
    await finishButton({ completed: 21, processing: 0, failed: 0, overall_status: "completed" });
    expect(await screen.findByRole("button", { name: /finish assessment/i })).toBeEnabled();
  });

  it("enables Finish when one transcription failed and none is processing", async () => {
    await finishButton({ completed: 20, processing: 0, failed: 1, overall_status: "partial" });
    expect(await screen.findByRole("button", { name: /finish assessment/i })).toBeEnabled();
  });

  it("enables Finish when an answer never arrived and none is processing", async () => {
    await finishButton({ completed: 20, processing: 0, failed: 0, overall_status: "partial", missing: ["Q21"] });
    expect(await screen.findByRole("button", { name: /finish assessment/i })).toBeEnabled();
  });

  it("keeps Finish disabled while a transcription is processing", async () => {
    const button = await finishButton({ completed: 20, processing: 1, failed: 0, overall_status: "partial" });
    expect(button).toBeDisabled();
    expect(screen.queryByRole("button", { name: /finish assessment/i })).not.toBeInTheDocument();
  });
});
