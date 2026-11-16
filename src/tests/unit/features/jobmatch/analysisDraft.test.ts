import { afterEach, describe, expect, it, vi } from "vitest";
import { patchAnalysisDraftScore, readAnalysisProgress } from "@/app/(jobs)/jobmatch/_components/analysis/analysisDraft";

const KEY = "jm_analysisDraft";
afterEach(() => sessionStorage.clear());

describe("analysis draft shared by the detailed analysis and the results overview (ADO 3021)", () => {
  it("reads the live score and added skills for the same match", () => {
    sessionStorage.setItem(KEY, JSON.stringify({ matchId: "m1", liveScore: 42.9, addedSkillFields: ["Docker", 3] }));
    expect(readAnalysisProgress({ match_id: "m1" })).toEqual({ score: 42.9, addedSkills: ["Docker"] });
    expect(readAnalysisProgress({ data: { id: "m1" } })).toEqual({ score: 42.9, addedSkills: ["Docker"] });
  });

  it("returns null for another match, no id, a missing score or broken JSON", () => {
    sessionStorage.setItem(KEY, JSON.stringify({ matchId: "m1", liveScore: 42.9 }));
    expect(readAnalysisProgress({ match_id: "m2" })).toBeNull();
    expect(readAnalysisProgress({})).toBeNull();
    sessionStorage.setItem(KEY, JSON.stringify({ matchId: "m1" }));
    expect(readAnalysisProgress({ match_id: "m1" })).toBeNull();
    sessionStorage.setItem(KEY, "{not json");
    expect(readAnalysisProgress({ match_id: "m1" })).toBeNull();
  });

  it("patches the score of the matching draft only", () => {
    sessionStorage.setItem(KEY, JSON.stringify({ matchId: "m1", liveScore: 35, addedSkillFields: ["Go"] }));
    patchAnalysisDraftScore("m2", 99);
    patchAnalysisDraftScore(undefined, 99);
    patchAnalysisDraftScore("m1", Number.NaN);
    expect(JSON.parse(sessionStorage.getItem(KEY)!).liveScore).toBe(35);
    const heard = vi.fn();
    window.addEventListener("jm-analysis-draft-updated", heard);
    patchAnalysisDraftScore("m1", 42.9);
    window.removeEventListener("jm-analysis-draft-updated", heard);
    expect(heard).toHaveBeenCalledOnce();
    expect(JSON.parse(sessionStorage.getItem(KEY)!)).toEqual({ matchId: "m1", liveScore: 42.9, addedSkillFields: ["Go"] });
  });
});
