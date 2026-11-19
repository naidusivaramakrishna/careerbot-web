/** Panel waits for processing; the click path blocks unusable final answers. */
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
