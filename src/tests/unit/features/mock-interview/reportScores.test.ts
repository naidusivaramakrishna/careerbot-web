import { describe, expect, it } from "vitest";
import type { ReportResponse } from "@/modules/candidate-features/practice/mockInterviewApi";
import { QUESTION_SCORE_TICKS, getFocusDimension, getReportDimensions, isPercentScaleReport, normalizeOverallScore, toPercent } from "@/modules/candidate-features/practice/mock-interview/_lib/reportScores";

const base = (overrides: Record<string, unknown> = {}) =>
  ({ report_id: "r", session_id: "s", user_id: "u", type: "live_hr", answers: [], pressure_tag: null, created_at: "2026-09-24T00:00:00Z", scores: {}, overall_score: 0, ...overrides }) as unknown as ReportResponse;

describe("toPercent", () => {
  it("multiplies 0-10 values and keeps 0-100 values, by the declared scale, never by the value", () => {
    expect(toPercent(3.7, "tenths")).toBe(37);
    expect(toPercent(8, "tenths")).toBe(80);
    // A low 0-100 score must stay low: 8 out of 100 is 8, not 80.
    expect(toPercent(8, "percent")).toBe(8);
    expect(toPercent(1.8, "percent")).toBe(2);
    expect(toPercent(21.6, "percent")).toBe(22);
  });

  it("clamps to 0-100 and treats missing or invalid values as 0", () => {
    expect(toPercent(140, "percent")).toBe(100);
    expect(toPercent(-5, "percent")).toBe(0);
    expect(toPercent(12, "tenths")).toBe(100);
    expect(toPercent(undefined, "percent")).toBe(0);
    expect(toPercent(Number.NaN, "tenths")).toBe(0);
  });
});

describe("isPercentScaleReport / normalizeOverallScore", () => {
  it("recognises a live realtime report by its markers", () => {
    expect(isPercentScaleReport(base({ scores: { hr_score: 8 } }))).toBe(true);
    expect(isPercentScaleReport(base({ weighted_score: 8 }))).toBe(true);
    expect(isPercentScaleReport(base({ score_source: "openai_realtime_text" }))).toBe(true);
    expect(isPercentScaleReport(base({ scores: { overall: 8.1, hr: 8 } }))).toBe(false);
  });

  it("uses a live report's overall_score as sent, even when it is below 10", () => {
    expect(normalizeOverallScore(base({ overall_score: 8, scores: { hr_score: 8 } }))).toBe(8);
    expect(normalizeOverallScore(base({ overall_score: 21.6, weighted_score: 21.6 }))).toBe(21.6);
  });

  it("keeps the 10-or-less rule only for older reports with no live markers", () => {
    expect(normalizeOverallScore(base({ overall_score: 8.1, scores: { overall: 8.1 } }))).toBe(81);
    expect(normalizeOverallScore(base({ overall_score: 84, scores: { overall: 8.4 } }))).toBe(84);
  });
});

describe("competency breakdown (ADO 3000)", () => {
  it("reads report-level competency_scores on the 0-100 scale the backend averages them on", () => {
    // Per-answer competency scores are 0-100 and the backend's report-level
    // value is their plain average, so ~45 here is 45/100. Reading it as 0-10
    // made it 450, clamped to 100 -- every competency showed 100/100 while the
    // answers scored 4-5 out of 10.
    const dims = getReportDimensions(base({
      score_source: "hybrid_rule_openai",
      competency_scores: { domain_knowledge: 46.5, problem_solving: 41, communication: 52.25 },
    }));
    expect(dims.map((d) => [d.key, d.score])).toEqual([
      ["domain_knowledge", 47],
      ["problem_solving", 41],
      ["communication", 52],
    ]);
  });

  it("reads the older 0-10 report-level shape only when the answers prove it (report <= 10, answers average > 10)", () => {
    const ans = (comm: number, conf: number) => ({ question_id: "q", question_text: "q", score: 3, competency_scores: { communication: comm, confidence: conf } });
    // Legacy: 3.7 beside per-answer 20-27 can only be 0-10 -> 37.
    const legacy = getReportDimensions(base({
      score_source: "hybrid_rule_openai",
      competency_scores: { communication: 3.7, confidence: 2.3 },
      answers: [ans(20, 20), ans(27.4, 25), ans(26, 24)],
    }));
    expect(legacy.map((d) => d.score)).toEqual([37, 23]);
    // Genuinely weak 0-100 scores: the answers average <= 10 too, so 8 stays 8.
    const weak = getReportDimensions(base({
      competency_scores: { communication: 8, confidence: 6 },
      answers: [ans(8, 6), ans(8, 6)],
    }));
    expect(weak.map((d) => d.score)).toEqual([8, 6]);
    // No per-answer competencies to compare with: follow the contract (0-100).
    const noAnswers = getReportDimensions(base({ competency_scores: { communication: 5 } }));
    expect(noAnswers.map((d) => d.score)).toEqual([5]);
    // Mixed: one value above 10 means the report is on 0-100.
    const mixed = getReportDimensions(base({
      competency_scores: { communication: 24.5, confidence: 9 },
      answers: [ans(20, 9), ans(29, 9)],
    }));
    expect(mixed.map((d) => d.score)).toEqual([25, 9]);
    // A zero competency in a 0-10 report proves nothing either way: still 0-10.
    const legacyWithZero = getReportDimensions(base({
      competency_scores: { communication: 3.7, confidence: 0 },
      answers: [ans(20, 0), ans(30, 0)],
    }));
    expect(legacyWithZero.map((d) => d.score)).toEqual([37, 0]);
    // One key matches its 0-100 average while another looks 0-10: conflicting, so the 0-100 contract wins.
    const conflicting = getReportDimensions(base({
      competency_scores: { communication: 2.5, confidence: 6 },
      answers: [ans(20, 6), ans(30, 6)],
    }));
    expect(conflicting.map((d) => d.score)).toEqual([3, 6]);
  });

  it("flags a focus area only when one competency is strictly lower than every other", () => {
    const d = (key: string, score: number) => ({ key, label: key, score });
    expect(getFocusDimension([d("a", 60), d("b", 40), d("c", 70)])?.key).toBe("b");
    // All equal: nothing stands out, so no flag (it used to default to the first row).
    expect(getFocusDimension([d("a", 100), d("b", 100), d("c", 100)])).toBeNull();
    // Two share the lowest score: neither is "the" focus area.
    expect(getFocusDimension([d("a", 40), d("b", 40), d("c", 70)])).toBeNull();
    expect(getFocusDimension([d("a", 40)])).toBeNull();
    expect(getFocusDimension([])).toBeNull();
  });

  it("uses evenly spaced ticks for the 0-10 score-by-question axis", () => {
    expect(QUESTION_SCORE_TICKS).toEqual([0, 2, 4, 6, 8, 10]);
  });
});
