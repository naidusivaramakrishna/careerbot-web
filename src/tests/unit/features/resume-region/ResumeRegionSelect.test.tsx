/**
 * PR #519 ai-review (8808f413) P2: a failed region save was never undone, so the
 * preview and the exports used a region the server did not have; two quick
 * changes could also finish out of order. The select now restores the previous
 * region on failure and is disabled while a save runs.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import React from "react";

const { ctx, mockUpdate, mockEnhanced, params } = vi.hoisted(() => ({
  ctx: { value: null as unknown as Record<string, unknown> },
  mockUpdate: vi.fn(),
  mockEnhanced: vi.fn(),
  params: { value: new URLSearchParams() },
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => params.value }));
vi.mock("@/api/resumeApi", () => ({ updateResume: (...a: unknown[]) => mockUpdate(...a) }));
vi.mock("@/api/enhancerApi", () => ({ setEnhancedResumeRegion: (...a: unknown[]) => mockEnhanced(...a) }));
vi.mock("@/app/(resume)/builder/creation/_context/ResumeContext", () => ({ useResume: () => ctx.value }));

import ResumeRegionSelect from "@/app/(resume)/builder/creation/_components/ResumeRegionSelect";

// A small stateful stand-in for the context, so setResumeData updaters really apply.
function Harness({ initial }: { initial: Record<string, unknown> }) {
  const [resumeData, setResumeData] = React.useState(initial);
  ctx.value = { resumeData, resumeId: "enh-1", setResumeData };
  return <ResumeRegionSelect />;
}

const select = () => screen.getByTestId("resume-region-select") as HTMLSelectElement;

beforeEach(() => {
  mockUpdate.mockReset();
  mockEnhanced.mockReset();
  params.value = new URLSearchParams();
});

describe("ResumeRegionSelect", () => {
  it("restores the saved region when the save fails", async () => {
    mockUpdate.mockRejectedValue(new Error("500"));
    render(<Harness initial={{ resume_id: "r1", region: "uk" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "us" } });
    });
    expect(mockUpdate).toHaveBeenCalledWith("r1", { region: "us" });
    expect(select().value).toBe("uk");
    expect(screen.getByText("Could not save the region. Please try again.")).toBeTruthy();
  });

  it("keeps the new region when the save succeeds (control)", async () => {
    mockUpdate.mockResolvedValue({});
    render(<Harness initial={{ resume_id: "r1", region: "uk" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "us" } });
    });
    expect(select().value).toBe("us");
    expect(select().disabled).toBe(false);
  });

  it("is disabled while a save runs, so saves cannot finish out of order", async () => {
    let resolve!: () => void;
    mockEnhanced.mockImplementation(() => new Promise<void>((r) => { resolve = r; }));
    params.value = new URLSearchParams("source=enhanced");
    render(<Harness initial={{ region: "india" }} />);
    await act(async () => {
      fireEvent.change(select(), { target: { value: "uk" } });
    });
    expect(mockEnhanced).toHaveBeenCalledWith("enh-1", "uk");
    expect(select().disabled).toBe(true);
    await act(async () => { resolve(); });
    expect(select().disabled).toBe(false);
    expect(select().value).toBe("uk");
  });
});
