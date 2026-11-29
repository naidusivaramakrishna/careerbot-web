import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  enhanceResume: vi.fn(),
  getResume: vi.fn(),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ enhanceResume: mocks.enhanceResume }));
vi.mock("@/modules/candidate-features/resume-core/parserApi", () => ({ getResume: mocks.getResume }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/tracing/correlationId", () => ({ getCorrelationId: () => "corr-1" }));

import { runAtsScan } from "@/modules/candidate-features/ats/api/resumeatsapi";
import { TARGET_ROLE_REQUIRED } from "@/modules/foundation/utils/apiErrorCode";

// What GET /parser/get_resume/ returns: the stored document, with the parsed resume under parsed_data.
const storedDoc = (parsed: Record<string, unknown>) => ({ _id: "r-1", owner: "u", file_name: "cv.pdf", parsed_data: parsed });

describe("runAtsScan (dashboard ATS step) finds the role on the stored resume", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    mocks.enhanceResume.mockReset().mockResolvedValue({
      success: true, enhanced_resume_id: "enh-1", ats_display: { score: 72, sections: [] }, enhancer_state: { resume: {} },
    });
    mocks.getResume.mockReset();
  });

  it("scores for the headline kept in the document's parsed_data", async () => {
    mocks.getResume.mockResolvedValue(storedDoc({ contact: { name: "Asha" }, headline: "Software Developer" }));

    await expect(runAtsScan("r-1")).resolves.toMatchObject({ score: 72 });
    expect(mocks.enhanceResume).toHaveBeenCalledWith({ resume_id: "r-1", mode: "manual", target_role: "Software Developer" });
  });

  it("scores for the latest job kept in the v1 parser's llm_data wrapper", async () => {
    mocks.getResume.mockResolvedValue(storedDoc({ contact: { name: "Asha" }, llm_data: { experience: [{ title: "Data Engineer" }] } }));

    await expect(runAtsScan("r-1")).resolves.toMatchObject({ score: 72 });
    expect(mocks.enhanceResume).toHaveBeenCalledWith({ resume_id: "r-1", mode: "manual", target_role: "Data Engineer" });
  });

  it("uses a role the caller passes without reading the resume", async () => {
    await runAtsScan("r-1", "  Data Analyst ");

    expect(mocks.getResume).not.toHaveBeenCalled();
    expect(mocks.enhanceResume).toHaveBeenCalledWith({ resume_id: "r-1", mode: "manual", target_role: "Data Analyst" });
  });

  it("keeps the server's estimate of the score after the fixes, and its projection, in the stored scan", async () => {
    mocks.getResume.mockResolvedValue(storedDoc({ headline: "Software Developer" }));
    mocks.enhanceResume.mockResolvedValue({
      success: true, enhanced_resume_id: "enh-1", ats_display: { score: 72, sections: [] }, enhancer_state: { resume: {} },
      estimated_score_after_fixes: 90, current_score: 72, points_possible: 28, score_status: "ok",
    });

    await runAtsScan("r-1");

    for (const key of ["atsAnalysis_r-1", "atsAnalysisData"]) {
      expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
        estimated_score_after_fixes: 90, current_score: 72, points_possible: 28, score_status: "ok",
      });
    }
  });

  it("does not store an absent estimate (null or empty) as 0 when the score is 0", async () => {
    mocks.getResume.mockResolvedValue(storedDoc({ headline: "Software Developer" }));
    for (const estimate of [null, "", undefined]) {
      mocks.enhanceResume.mockResolvedValue({
        success: true, enhanced_resume_id: "enh-1", ats_display: { score: 0, sections: [] }, enhancer_state: { resume: {} },
        estimated_score_after_fixes: estimate,
      });
      await runAtsScan("r-1");
      expect(JSON.parse(localStorage.getItem("atsAnalysisData")!)).not.toHaveProperty("estimated_score_after_fixes");
    }
  });

  it("marks the stored scan as made in manual mode", async () => {
    mocks.getResume.mockResolvedValue(storedDoc({ headline: "Software Developer" }));

    await runAtsScan("r-1");

    for (const key of ["atsAnalysis_r-1", "atsAnalysisData"]) expect(JSON.parse(localStorage.getItem(key)!).scan_mode).toBe("manual");
  });

  // Round 8: a scan this code makes is shown only with an owner record naming the signed-in account (atsAnalysisStore.ts).
  it("marks the stored scan as owner-required", async () => {
    mocks.getResume.mockResolvedValue(storedDoc({ headline: "Software Developer" }));

    await runAtsScan("r-1");

    for (const key of ["atsAnalysis_r-1", "atsAnalysisData"]) expect(JSON.parse(localStorage.getItem(key)!).owner_required).toBe(true);
  });

  // AB#3661 (2): the caller records the owner of this scan. Read back from storage, it can be another tab's scan by then.
  it("returns the scan it stored, so the caller claims this scan and not what storage holds later", async () => {
    mocks.getResume.mockResolvedValue(storedDoc({ headline: "Software Developer" }));

    const result = await runAtsScan("r-1");
    localStorage.setItem("atsAnalysis_r-1", JSON.stringify({ resume_id: "r-1", scanned_at: "2026-11-25T09:00:00.000Z" })); // another tab

    expect(result.score).toBe(72);
    expect(result.scan).toMatchObject({ resume_id: "r-1", target_role: "Software Developer", owner_required: true, finalWeightedScore: 72 });
    expect(typeof result.scan.scanned_at).toBe("string");
    expect(JSON.parse(localStorage.getItem("atsAnalysisData")!)).toEqual(result.scan); // the very scan that was stored
  });

  it("stores no estimate that is below the score or above 100", async () => {
    mocks.getResume.mockResolvedValue(storedDoc({ headline: "Software Developer" }));
    for (const estimate of [40, 140]) {
      mocks.enhanceResume.mockResolvedValue({
        success: true, enhanced_resume_id: "enh-1", ats_display: { score: 72, sections: [] }, enhancer_state: { resume: {} },
        estimated_score_after_fixes: estimate,
      });
      await runAtsScan("r-1");
      expect(JSON.parse(localStorage.getItem("atsAnalysisData")!)).not.toHaveProperty("estimated_score_after_fixes");
    }
  });

  it("keeps the fixes the scan applied in the stored scan, so the report can list them", async () => {
    mocks.getResume.mockResolvedValue(storedDoc({ headline: "Software Developer" }));
    const applied = [{ suggestion_id: "suggested_summary_0", auto: true, suggestion: { id: "suggested_summary_0" } }];
    mocks.enhanceResume.mockResolvedValue({
      success: true, enhanced_resume_id: "enh-1", ats_display: { score: 72, sections: [] }, enhancer_state: { resume: {} }, applied_fixes: applied,
    });

    await runAtsScan("r-1");

    for (const key of ["atsAnalysis_r-1", "atsAnalysisData"]) {
      expect(JSON.parse(localStorage.getItem(key)!).applied_fixes).toEqual(applied);
    }
  });

  it("asks for a role, without calling enhance, when the resume names none", async () => {
    mocks.getResume.mockResolvedValue(storedDoc({ contact: { name: "Asha" } }));

    await expect(runAtsScan("r-1")).rejects.toMatchObject({ code: TARGET_ROLE_REQUIRED });
    expect(mocks.enhanceResume).not.toHaveBeenCalled();
  });

  it("reports a failed resume read as it is, not as a missing role", async () => {
    mocks.getResume.mockRejectedValue(Object.assign(new Error("Your session has expired. Please sign in again."), { status: 401 }));

    const scan = runAtsScan("r-1");

    await expect(scan).rejects.toThrow("Your session has expired. Please sign in again.");
    await expect(scan).rejects.not.toMatchObject({ code: TARGET_ROLE_REQUIRED });
    expect(mocks.enhanceResume).not.toHaveBeenCalled();
  });

  it.each(["x", "na", "Not specified", "role"])("does not send the typed placeholder %p, which the API rejects", async (typed) => {
    mocks.getResume.mockResolvedValue(storedDoc({ contact: { name: "Asha" } }));

    await expect(runAtsScan("r-1", typed)).rejects.toMatchObject({ code: TARGET_ROLE_REQUIRED });
    expect(mocks.enhanceResume).not.toHaveBeenCalled();
  });
});
