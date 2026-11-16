import { afterEach, describe, expect, it, vi } from "vitest";
import { patchAnalysisDraftAddedSkill, patchAnalysisDraftScore, readAnalysisProgress } from "@/app/(jobs)/jobmatch/_components/analysis/analysisDraft";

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

describe("patchAnalysisDraftAddedSkill (ai-review 754b132e P2)", () => {
  const stored = () => JSON.parse(sessionStorage.getItem(KEY)!);

  it("removes a skill from the added list and the resume skills, for the matching draft only", () => {
    sessionStorage.setItem(KEY, JSON.stringify({ matchId: "m1", liveScore: 50, addedSkillFields: ["SQL", "Go"], resumeSections: { skills: ["React", "SQL"] } }));
    patchAnalysisDraftAddedSkill("m2", "SQL", false);
    patchAnalysisDraftAddedSkill(undefined, "SQL", false);
    expect(stored().addedSkillFields).toEqual(["SQL", "Go"]);
    const heard = vi.fn();
    window.addEventListener("jm-analysis-draft-updated", heard);
    patchAnalysisDraftAddedSkill("m1", "SQL", false);
    window.removeEventListener("jm-analysis-draft-updated", heard);
    expect(heard).toHaveBeenCalledOnce();
    expect(stored()).toEqual({ matchId: "m1", liveScore: 50, addedSkillFields: ["Go"], resumeSections: { skills: ["React"] } });
  });

  it("puts a skill back once, and leaves the added list alone when it was not marked added", () => {
    sessionStorage.setItem(KEY, JSON.stringify({ matchId: "m1", liveScore: 50, addedSkillFields: [], resumeSections: { skills: ["React"] } }));
    patchAnalysisDraftAddedSkill("m1", "SQL", true, false);
    expect(stored()).toMatchObject({ addedSkillFields: [], resumeSections: { skills: ["React", "SQL"] } });
    patchAnalysisDraftAddedSkill("m1", "SQL", true);
    patchAnalysisDraftAddedSkill("m1", "SQL", true);
    expect(stored()).toMatchObject({ addedSkillFields: ["SQL"], resumeSections: { skills: ["React", "SQL"] } });
  });
});
