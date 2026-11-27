import type { ReportResponse } from "@/modules/candidate-features/practice/mockInterviewApi";

// Report scores come in two scales, and the scale is decided by WHICH FIELD a
// number came from, never by the number itself (a 0-100 score of 8 must not be
// read as 8/10):
//
//   0-100 ("percent"): *_score keys in `scores` (hr_score, communication_score,
//                      ...), each answer's competency_scores, a supplied radar.
//   0-10  ("tenths"):  the older keys in `scores` (overall, hr, communication,
//                      confidence, technical).
//
// Two fields cannot be told apart by name:
//   - overall_score: a live realtime report is on 0-100 (see isPercentScaleReport).
//   - report-level competency_scores: careerbot-api writes the plain average of
//     the per-answer 0-100 values, but older stored reports (and this suite's
//     earlier fixture) carry 0-10 values there. See competencyScoresScale.

export type ScoreScale = "tenths" | "percent";

const PERCENT_SCORE_KEYS = ["hr_score", "communication_score", "confidence_score", "technical_score"];

/** True for live realtime reports, whose overall_score is on the 0-100 scale. */
export function isPercentScaleReport(report: ReportResponse): boolean {
  const scores = report.scores ?? {};
  return (
    typeof report.weighted_score === "number" ||
    typeof report.score_source === "string" ||
    PERCENT_SCORE_KEYS.some((key) => typeof scores[key] === "number")
  );
}

/** Convert a score to a 0-100 integer using the scale of the field it came from. */
export function toPercent(value: number | undefined, scale: ScoreScale): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  const percent = scale === "tenths" ? value * 10 : value;
  return Math.round(Math.min(100, Math.max(0, percent)));
}

/**
 * Overall score on a 0-100 scale. Live reports are used as sent. Only reports
 * from the older backend (no live markers) fall back to the "10 or less means
 * 0-10" rule, because their overall_score has no field-level signal.
 */
export function normalizeOverallScore(report: ReportResponse): number {
  if (isPercentScaleReport(report)) return report.overall_score;
  return report.overall_score <= 10 ? Math.round(report.overall_score * 10) : report.overall_score;
}

// ─── Score breakdown ────────────────────────────────────────────────────────

export interface ReportDimension {
  key: string;
  label: string;
  score: number; // 0-100
}

export function humanize(key: string): string {
  const spaced = key.replace(/_score$/, "").replace(/_/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Per-competency scores as a 0-100 breakdown; the caller states the scale of the field. */
export function mapCompetencyScores(scores: Record<string, number> | undefined, scale: ScoreScale): ReportDimension[] {
  return Object.entries(scores ?? {})
    .filter(([, v]) => typeof v === "number" && Number.isFinite(v))
    .map(([key, v]) => ({ key, label: humanize(key), score: toPercent(v, scale) }));
}

const NAMED_SCORE_KEYS = new Set([
  "overall",
  "hr", "hr_score",
  "communication", "communication_score",
  "confidence", "confidence_score",
  "technical", "technical_score",
]);

/**
 * Category scores from `scores`, each on the scale of its own field
 * (hr/communication/confidence/technical are 0-10, *_score keys are 0-100).
 * With fillFromOverall, a missing hr/communication/confidence falls back to the
 * overall score (the /report page shows those three rows always); without it
 * only scores that were actually sent appear. Unrecognised keys are kept.
 */
function categoryDimensions(report: ReportResponse, fillFromOverall: boolean): ReportDimension[] {
  const scores = report.scores ?? {};
  const overallScale: ScoreScale = isPercentScaleReport(report) ? "percent" : "tenths";
  const pick = (legacy?: number, modern?: number, useOverall = false): number | null => {
    if (typeof legacy === "number") return toPercent(legacy, "tenths");
    if (typeof modern === "number") return toPercent(modern, "percent");
    if (useOverall && fillFromOverall && typeof scores.overall === "number") return toPercent(scores.overall, overallScale);
    return null;
  };
  const named: { key: string; label: string; score: number | null }[] = [
    { key: "hr", label: "HR readiness", score: pick(scores.hr, scores.hr_score, true) },
    { key: "communication", label: "Communication", score: pick(scores.communication, scores.communication_score, true) },
    { key: "confidence", label: "Confidence", score: pick(scores.confidence, scores.confidence_score, true) },
    { key: "technical", label: "Technical", score: pick(scores.technical, scores.technical_score) },
  ];
  const extras = Object.entries(scores)
    .filter(([key, v]) => !NAMED_SCORE_KEYS.has(key) && typeof v === "number" && Number.isFinite(v))
    .map(([key, v]) => ({ key, label: humanize(key), score: toPercent(v as number, key.endsWith("_score") ? "percent" : "tenths") }));
  return [...named.filter((d): d is ReportDimension => d.score !== null), ...extras];
}

const SAME_AVERAGE_TOLERANCE = 0.5; // careerbot-api rounds the average to 0.1

/**
 * Scale of the report-level competency_scores. careerbot-api writes them as the
 * plain average of each answer's 0-100 competency_scores, so they are read as
 * 0-100 (reading them as 0-10 turned a 45 into 450, clamped to 100: every
 * competency showed 100/100, ADO 3000). An older 0-10 shape still exists in
 * stored reports, and it is recognised by comparing with the answers, never by
 * the value alone. All report-level values must be <= 10; then, per key:
 *   - the per-answer values average above 10: on 0-100 the report value would
 *     be that average, so it is 0-10 (evidence for "tenths");
 *   - the report value matches a non-zero per-answer average: it is that
 *     average, on 0-100 (evidence for "percent");
 *   - anything else (zeros, no answers for the key) proves nothing.
 * The report is read as 0-10 only with tenths evidence and no percent
 * evidence; otherwise the 0-100 contract is followed.
 */
export function competencyScoresScale(report: ReportResponse): ScoreScale {
  const reportLevel = Object.entries(report.competency_scores ?? {}).filter(
    ([, v]) => typeof v === "number" && Number.isFinite(v),
  );
  if (reportLevel.length === 0 || reportLevel.some(([, v]) => v > 10)) return "percent";
  let tenthsEvidence = false;
  for (const [key, value] of reportLevel) {
    const perAnswer = (report.answers ?? [])
      .map((a) => a?.competency_scores?.[key])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (perAnswer.length === 0) continue;
    const mean = perAnswer.reduce((sum, v) => sum + v, 0) / perAnswer.length;
    if (mean > 10) tenthsEvidence = true;
    else if (mean > 0 && Math.abs(value - mean) <= SAME_AVERAGE_TOLERANCE) return "percent";
  }
  return tenthsEvidence ? "tenths" : "percent";
}

/** Breakdown rows: report-level competencies, else a supplied radar (0-100), else category scores. */
export function getReportDimensions(report: ReportResponse, options: { fillFromOverall?: boolean } = {}): ReportDimension[] {
  const competencies = mapCompetencyScores(report.competency_scores, competencyScoresScale(report));
  if (competencies.length > 0) return competencies;
  if (report.radar) return report.radar.map((d) => ({ key: d.dimension, label: d.dimension, score: toPercent(d.score, "percent") }));
  return categoryDimensions(report, options.fillFromOverall ?? false);
}

/**
 * The breakdown row to flag as the focus area: the one competency scoring
 * strictly lower than every other. With a tie for lowest (or all equal) none
 * stands out, so nothing is flagged -- a plain min-reduce flagged the first row.
 */
export function getFocusDimension(dimensions: ReportDimension[]): ReportDimension | null {
  if (dimensions.length < 2) return null;
  const lowest = Math.min(...dimensions.map((d) => d.score));
  const atLowest = dimensions.filter((d) => d.score === lowest);
  return atLowest.length === 1 ? atLowest[0] : null;
}

/** Y-axis ticks for the 0-10 "score by question" chart (auto ticks gave 0, 3, 6, 10). */
export const QUESTION_SCORE_TICKS = [0, 2, 4, 6, 8, 10];
