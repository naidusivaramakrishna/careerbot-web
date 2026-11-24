import { getScoreSectionAction } from "@/modules/candidate-features/resume-builder/doors/scoreSectionRouting";

/**
 * View model for the ATS scan report (score, per-section scores, suggestions with details).
 *
 * Built from what the scan stored: `ats_display` (careerbot-ai's scan through the backend) with a
 * fallback to the legacy `ats_score.section_breakdown`. Nothing here applies a fix: the report only
 * explains the score. Fixing happens in the enhancer (see `buildEnhancerFixUrl`).
 */

/** careerbot-ai's own impact levels (by the points a fix recovers: over 5 high, over 2 medium, else low). */
export type ReportImpact = "high" | "medium" | "low";
/** auto = the AI can write it; manual = needs the user's input; info = nothing to click, explanation only. */
export type ReportFixKind = "auto" | "manual" | "info";

export interface ReportItem {
  id: string;
  /** The ATS section the suggestion belongs to, so it can be named when it is listed by impact. */
  section: string;
  title: string;
  /** Why it was flagged (or what is missing). */
  reason: string | null;
  /** Current text and the suggested replacement, when the fix rewrites something. */
  before: string | null;
  after: string | null;
  impact: ReportImpact;
  /** Global priority across the whole resume, 1 = most urgent. */
  rank: number | null;
  /** Overall-score points recovered by this fix. */
  points: number | null;
  kind: ReportFixKind;
}

export interface ReportSection {
  name: string;
  scorePct: number;
  weightedPts: number;
  maxPts: number;
  notApplicable: boolean;
  /** Explanation-only rows (e.g. why the Summary lost points). */
  reasons: string[];
  items: ReportItem[];
  /** Builder section that edits this ATS section, or null when nothing can be edited for it. */
  editorSection: string | null;
}

/** A fix the scan applied for the user: what it changed, so the report can show it. */
export interface AutoFixedItem {
  id: string;
  title: string;
  section: string | null;
  /** Why it was suggested, when the scan said. */
  reason: string | null;
  before: string | null;
  after: string | null;
  points: number | null;
}

export interface FormatCheck {
  id: string;
  label: string;
  status: "Pass" | "Warning" | "Fail" | "Review";
}

export interface AtsReportModel {
  score: number;
  band: { label: string; tone: "good" | "fair" | "poor" };
  /** Score reachable by applying the fixes, when it can be told. */
  potentialScore: number | null;
  sections: ReportSection[];
  /** Fixes the scan applied for the user (flagged `auto: true`; only a scan made in the older auto mode has any); the score and the lists above include them. */
  autoFixed: AutoFixedItem[];
  /** Every fix the scan applied, including ones the ledger cannot describe (not in `autoFixed`). */
  autoFixedCount: number;
  issueCount: number;
  /** Total points the listed fixes recover. */
  recoverablePoints: number;
  /** Role and keyword signals, only when the scan returned them. */
  roleFocus: string | null;
  matchedKeywords: string[];
  missingKeywords: string[];
  formatChecks: FormatCheck[];
}

type Rec = Record<string, unknown>;

const isRec = (value: unknown): value is Rec => value !== null && typeof value === "object" && !Array.isArray(value);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? (value.trim() === "" ? null : Number(value)) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const round1 = (value: number) => Math.round(value * 10) / 10;
const textList = (value: unknown): string[] => {
  if (Array.isArray(value)) return Array.from(new Set(value.flatMap((item) => {
    const directItem = text(item);
    if (directItem) return [directItem];
    if (!isRec(item)) return [];
    return textList(item.keyword ?? item.name ?? item.skill ?? item.term ?? item.label ?? item.value ?? item.text);
  })));
  const direct = text(value);
  if (direct) return direct.split(/[,|]/).map((item) => item.trim()).filter(Boolean);
  if (isRec(value)) return textList(value.keywords ?? value.items ?? value.values ?? value.terms ?? value.skills ?? value.results);
  return [];
};

/** Whether textList reads `value` as a keyword list, an empty one included: a list, a text, or an object naming a list. */
export const readsAsKeywordList = (value: unknown): boolean => Array.isArray(value) || text(value) !== null
  || (isRec(value) && readsAsKeywordList(value.keywords ?? value.items ?? value.values ?? value.terms ?? value.skills ?? value.results));

/**
 * The names the report reads each keyword field by, in the order it reads them in one object (the first readable one
 * wins), and the short aliases it reads only inside a scan envelope. The report page's record refresh uses the same lists.
 */
export const KEYWORD_FIELDS = {
  matched: { names: ["matched_keywords", "strength_keywords", "present_keywords", "found_keywords", "keywords_present"], aliases: ["matched", "present", "found", "present_terms"] },
  required: { names: ["required_keywords", "target_keywords"], aliases: [] },
  missing: { names: ["missing_keywords", "keyword_gaps", "missing_skills", "missing_terms", "keywords_missing"], aliases: ["missing", "gaps", "absent_keywords", "missing_terms"] },
} as const;
export type KeywordField = keyof typeof KEYWORD_FIELDS;
/** The role names a record or scan answers the role with (the report then falls back on the parsed resume's and the scanned role). */
export const ROLE_FIELD_NAMES = ["role_focus", "detected_role"] as const;
/** The role one object names, as the report reads it (`parser_target_role` is the parsed resume's, see the report page). */
export const roleIn = (source: Rec): string | null => text(source.role_focus ?? source.detected_role ?? source.parser_target_role ?? source.target_role);
// In one object the first name with a readable value: a count under one name does not hide a list under another.
const firstReadable = (source: Rec, names: ReadonlyArray<string>): unknown => names.map((name) => source[name]).find(readsAsKeywordList);

/**
 * A keyword field as the report reads it from these objects (`envelopes` also by the short aliases), or undefined when
 * none holds a readable value. In one object the first READABLE name is taken: a count under one name does not hide a
 * list under another. An explicit empty list is [].
 */
export function readKeywordField(envelopes: Rec[], topLevel: Rec[], field: KeywordField): string[] | undefined {
  const { names, aliases } = KEYWORD_FIELDS[field];
  // in the report's order: the full names everywhere (envelopes, then the top level), then the aliases in the envelopes
  const lists = [...[...envelopes, ...topLevel].map((source) => firstReadable(source, names)), ...envelopes.map((source) => firstReadable(source, aliases))]
    .filter((value) => value !== undefined);
  return lists.length > 0 ? Array.from(new Set(lists.flatMap(textList))) : undefined;
}

/** The format checks these objects hold, or undefined when none lists any (an explicit empty list is []). */
export function readFormatChecks(records: Rec[]): FormatCheck[] | undefined {
  return records.some((record) => FORMAT_CHECK_KEYS.some((key) => readsAsCheckList(key, record[key]))) ? formatChecksFrom(records) : undefined;
}

/** Every object of a report's scan envelopes the report reads role, keywords and checks from (not its top level). */
export function reportEnvelopes(raw: Rec): Rec[] {
  const enhancerState = isRec(raw.enhancer_state) ? raw.enhancer_state : undefined;
  const display = isRec(raw.ats_display) ? raw.ats_display : isRec(enhancerState?.ats_display) ? (enhancerState!.ats_display as Rec) : undefined;
  const atsScore = [raw.ats_score, raw.ats_breakdown, enhancerState?.ats_breakdown].find(isRec);
  return [display, atsScore, raw.keyword_analysis, raw.enhancement_report].flatMap((source) => nestedRecords(source));
}

/** Read a small, bounded nested response tree because different scan versions store keyword signals in different envelopes. */
export function nestedRecords(value: unknown, depth = 0): Rec[] {
  if (!isRec(value) || depth > 4) return [];
  const children = Object.values(value).flatMap((child) => Array.isArray(child)
    ? child.flatMap((entry) => nestedRecords(entry, depth + 1))
    : nestedRecords(child, depth + 1));
  return [value, ...children];
}

/** Summary keys an object-valued check map may carry next to its checks. */
const CHECK_MAP_METADATA = new Set(["score", "total", "count", "summary", "version", "max_score", "overall", "passed_count", "failed_count"]);

/** Every field the format checks are read from (the report page's record refresh applies its precedence to the same list). */
export const FORMAT_CHECK_KEYS: ReadonlyArray<string> = [
  "format_issues", "parsing_issues", "format_checks", "parsing_checks", "ats_checks",
  "format_analysis", "parsing_analysis", "document_checks",
];

// An analysis object (the parser's `format_analysis`: { formatting, length, ats_friendly }) is not a map of checks: only
// a list it holds under checks/issues/results is read as checks; the parser's shape goes through formatChecksFromAnalysis.
const ANALYSIS_KEYS = new Set(["format_analysis", "parsing_analysis"]);

/** The check rows a field holds, or undefined when it lists none (no list, an analysis object without one, a map of summary fields only). */
function checkRows(key: string, rawChecks: unknown): unknown[] | undefined {
  if (Array.isArray(rawChecks)) return rawChecks;
  if (!isRec(rawChecks)) return undefined;
  const listKey = ["checks", "issues", "results"].find((name) => Array.isArray(rawChecks[name]));
  if (listKey) return rawChecks[listKey] as unknown[];
  if (ANALYSIS_KEYS.has(key)) return undefined;
  const rows = Object.entries(rawChecks)
    // summary fields of a check map (score: 80, total: 5) are not checks
    .filter(([label, value]) => typeof value !== "number" && !CHECK_MAP_METADATA.has(label.toLowerCase()))
    .map(([label, value]) => isRec(value)
      ? { label, ...value }
      // a bare true/false under an arbitrary name (has_tables: true) says a thing exists, not that a check passed
      : { label, status: typeof value === "boolean" ? "review" : value });
  return rows.length > 0 ? rows : undefined;
}

/** Whether `value` under `key` is something the report reads as checks (an explicit empty list included). */
export const readsAsCheckList = (key: string, value: unknown): boolean => checkRows(key, value) !== undefined;

function formatChecksFrom(records: Rec[]): FormatCheck[] {
  const statusFor = (value: unknown): FormatCheck["status"] => {
    if (value === true) return "Pass";
    if (value === false) return "Fail";
    const valueText = text(value)?.toLowerCase() ?? "";
    // Anchored at the start of the value: "not ok" or "passive" must not read as a pass.
    if (/^(pass|passed|ok|success|clear)\b/.test(valueText)) return "Pass";
    if (/^(fail|failed|error|critical|high)\b/.test(valueText)) return "Fail";
    if (/^(warn|warning|medium)\b/.test(valueText)) return "Warning";
    return "Review";
  };
  const checks: FormatCheck[] = [];
  for (const record of records) {
    for (const key of FORMAT_CHECK_KEYS) {
      for (const row of checkRows(key, record[key]) ?? []) {
        const rowRecord = isRec(row) ? row : undefined;
        const label = text(row) ?? text(rowRecord?.message ?? rowRecord?.title ?? rowRecord?.issue ?? rowRecord?.description ?? rowRecord?.name ?? rowRecord?.label);
        if (!label) continue;
        checks.push({
          id: text(rowRecord?.id) ?? `${key}:${label}`,
          label,
          status: statusFor(rowRecord?.status ?? rowRecord?.result ?? rowRecord?.severity ?? rowRecord?.passed ?? rowRecord?.is_passed ?? "warning"),
        });
      }
    }
  }
  return checks.filter((check, index, values) => values.findIndex((candidate) => candidate.label === check.label) === index);
}

/** The recommended pages as [min, max]: a pair, or a single page count ([1] means exactly one page). */
const PAGE_RANGE = (value: unknown): [number, number] | null =>
  Array.isArray(value) && (value.length === 1 || value.length === 2) && value.every((n) => typeof n === "number" && Number.isFinite(n))
    ? [Math.min(...value), Math.max(...value)]
    : null;

/**
 * Format checks from the parser's own document analysis (`format_analysis`, which the scan record keeps): its verdict,
 * the resume length against the recommended pages, and every formatting issue it found. These are findings about the
 * file, never guesses from section names. Used only when the scan sent no format checks of its own.
 */
export function formatChecksFromAnalysis(analysis: unknown): FormatCheck[] {
  if (!isRec(analysis)) return [];
  const checks: FormatCheck[] = [];
  const friendly = isRec(analysis.ats_friendly) ? analysis.ats_friendly : undefined;
  const verdict = text(friendly?.verdict)?.toLowerCase();
  if (verdict) {
    const ok = verdict === "friendly" || verdict === "ats_friendly" || verdict === "pass";
    checks.push({ id: "format:verdict", label: ok ? "Document structure is ATS-friendly" : "Document structure may not be ATS-friendly", status: ok ? "Pass" : "Fail" });
  }
  const length = isRec(analysis.length) ? analysis.length : undefined;
  const pages = num(length?.page_count);
  if (pages !== null && pages > 0) {
    const range = PAGE_RANGE(length?.recommended_pages);
    const within = range === null || (pages >= range[0] && pages <= range[1]);
    checks.push({ id: "format:length", label: `Resume length: ${pages} page${pages === 1 ? "" : "s"}`, status: within ? "Pass" : "Warning" });
  }
  const formatting = isRec(analysis.formatting) ? analysis.formatting : undefined;
  const issues = Array.isArray(formatting?.issues) ? (formatting!.issues as unknown[]).map(text).filter((t): t is string => t !== null) : [];
  issues.forEach((label, index) => checks.push({ id: `format:issue:${index}`, label, status: "Warning" }));
  if (issues.length === 0) {
    // reasons duplicate the issues; they are shown only when the issue list is empty
    const reasons = Array.isArray(friendly?.reasons) ? (friendly!.reasons as unknown[]) : [];
    reasons.forEach((reason, index) => {
      const label = isRec(reason) ? text(reason.message) : text(reason);
      if (!label) return;
      const severity = isRec(reason) ? text(reason.severity)?.toLowerCase() ?? "" : "";
      checks.push({ id: `format:reason:${index}`, label, status: /error|critical|high/.test(severity) ? "Fail" : "Warning" });
    });
  }
  return checks;
}

/** Bulk offers belong to the enhancer ("apply all"), never to the report. */
const isBulkId = (id: string) => id === "apply_all_fixes" || id.endsWith("_apply_all");

const TITLES: Array<[RegExp, string]> = [
  [/^suggested_summary/, "Rewrite your summary"],
  [/^headline_missing$/, "Add a professional headline"],
  [/^headline_weak$/, "Make your headline name the role you want"],
  [/_sentence_weak_/, "Strengthen a weak bullet point"],
  [/_tech_stack_missing$/, "Add the technologies you used"],
  [/_bullets_missing$/, "Add bullet points describing your work"],
  [/_(start|end)_date_missing$|_duration_missing$/, "Add the missing dates"],
  [/_(role|company|title)_missing$/, "Add the missing job details"],
  [/_off_domain$/, "Remove content that does not match your target role"],
  [/_domain_mismatch$/, "Your resume does not match the target role"],
  [/^(experience|internships|projects|education)_none$/, "Add this missing section"],
  [/^education_issue_/, "Complete your education details"],
  [/^skills_evidence_gap$/, "Show your listed skills in your work"],
  [/^skills_off_domain$/, "Remove skills outside your target role"],
  [/^skills_duplicate_entries$/, "Remove duplicate skills"],
  [/^skills_missing$/, "Add your technical skills"],
  [/^soft_skills_/, "Add soft skills"],
  [/^missing_certifications$/, "Add your certifications"],
  [/^cert_\d+_unbacked$/, "Back your certificate with matching skills"],
  [/^cert_\d+_(issuer|year|invalid)$|^cert_issue_/, "Complete your certificate details"],
  [/^certifications_off_domain$/, "Remove certificates outside your target role"],
  [/^contact_issue_/, "Complete your contact details"],
  [/^ats_/, "Fix a document format issue"],
  [/^careerprogression_score_gap$/, "Show more scope in your latest role"],
];

function titleFor(id: string, reason: string | null): string {
  for (const [pattern, title] of TITLES) if (pattern.test(id)) return title;
  if (reason) {
    const first = reason.split(/(?<=[.!?])\s/)[0];
    return first.length > 90 ? `${first.slice(0, 87)}…` : first;
  }
  const words = id.replace(/_\d+/g, "").replace(/_/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Improve this section";
}

const INFORMATIONAL = (id: string) =>
  id.startsWith("ats_") || id === "careerprogression_score_gap" || id.endsWith("_domain_mismatch");

function kindOf(id: string, fixType: unknown): ReportFixKind {
  if (INFORMATIONAL(id)) return "info";
  if (fixType === "auto") return "auto";
  if (fixType === "manual") return "manual";
  return "info";
}

function impactOf(value: unknown, points: number | null, rank: number | null): ReportImpact {
  const normalized = text(value)?.trim().toLowerCase() ?? "";
  // Anchored at the start of the label: "not high" must not count as High.
  if (/^(critical|urgent|high)\b/.test(normalized)) return "high";
  if (/^(moderate|medium|med)\b/.test(normalized)) return "medium";
  if (/^(minor|low)\b/.test(normalized)) return "low";
  // Older scan responses provide a global rank but no impact label. Preserve
  // that real priority rather than classifying every small per-item estimate
  // as Low: first two findings are High, the next four are Medium.
  if (rank !== null) {
    if (rank <= 2) return "high";
    if (rank <= 6) return "medium";
  }
  if (points !== null && points > 5) return "high";
  if (points !== null && points > 2) return "medium";
  return "low";
}

function toItem(raw: Rec, section: string): ReportItem | null {
  const id = text(raw.id);
  if (!id || isBulkId(id)) return null;
  const reason = text(raw.reason) ?? (text(raw.message) && !text(raw.after_example) ? text(raw.message) : null);
  const points = num(raw.penalty_pts ?? raw.points ?? raw.impact_points ?? raw.score_impact ?? raw.estimated_points ?? raw.score_points);
  const rank = num(raw.rank ?? raw.priority_rank ?? raw.order ?? raw.priority);
  return {
    id,
    section,
    title: titleFor(id, reason),
    reason,
    before: text(raw.before_example),
    after: text(raw.after_example),
    impact: impactOf(raw.impact ?? raw.severity ?? raw.priority ?? raw.level ?? raw.impact_level, points, rank),
    rank,
    points: points !== null && points > 0 ? round1(points) : null,
    kind: kindOf(id, raw.ui_action ? "info" : raw.fix_type),
  };
}

/** Only these can be opened in the enhancer: format findings, an off-field resume and `info` items just explain. */
export const canFix = (item: ReportItem) => item.kind !== "info" && !/^ats_|_domain_mismatch$/.test(item.id);



function bySeverity(a: ReportItem, b: ReportItem): number {
  if (a.rank !== null && b.rank !== null && a.rank !== b.rank) return a.rank - b.rank;
  if (a.rank !== null && b.rank === null) return -1;
  if (a.rank === null && b.rank !== null) return 1;
  return (b.points ?? 0) - (a.points ?? 0);
}

function sectionFrom(raw: Rec, actionItems: Rec): ReportSection | null {
  const name = text(raw.name);
  if (!name) return null;
  const rows = Array.isArray(raw.fixes) ? raw.fixes : Array.isArray(actionItems[name]) ? (actionItems[name] as unknown[]) : [];
  const reasons: string[] = [];
  const items: ReportItem[] = [];
  const deductionPoints = new Map(
    (Array.isArray(raw.deductions) ? raw.deductions : [])
      .filter(isRec)
      .flatMap((deduction) => {
        const id = text(deduction.id);
        const points = num(deduction.penalty_pts ?? deduction.points ?? deduction.impact_points);
        return id && points !== null ? [[id, points] as const] : [];
      })
  );
  for (const row of rows) {
    if (!isRec(row)) continue;
    if (!text(row.id)) {
      const reason = text(row.reason);
      if (reason) reasons.push(reason);
      continue;
    }
    const item = toItem(row, name);
    if (item) {
      const deduction = item.points === null ? deductionPoints.get(item.id) : undefined;
      items.push(deduction !== undefined && deduction > 0 ? { ...item, points: round1(deduction) } : item);
    }
  }
  // Point values are owned by the AI scorer. Never divide a section gap over
  // its fixes here: that creates frontend estimates that cannot reconcile to
  // the reported score. A stale response without item points simply shows no
  // point badge until the AI service is re-scanned with the current contract.
  return {
    name,
    scorePct: Math.max(0, Math.min(100, Math.round(num(raw.score_pct) ?? 0))),
    weightedPts: round1(num(raw.weighted_pts) ?? 0),
    maxPts: round1(num(raw.max_pts) ?? 0),
    notApplicable: raw.is_not_applicable === true,
    reasons,
    items: items.sort(bySeverity),
    editorSection: getScoreSectionAction(name)?.editorSection ?? null,
  };
}

/**
 * A scan can contain the same finding in both a repeated section payload and
 * its action-items payload. Keep each scanner finding once before anything
 * counts, scores, or renders it. The ID is the primary identity; the complete
 * content signature catches duplicate records that were assigned a new ID.
 */
function dedupeReportItems(sections: ReportSection[]): ReportSection[] {
  // The scorer gives every finding its own id (for example projects_1_tech_stack_missing), so an id seen twice is the
  // same finding repeated by the payload. Text is never used: two real findings can share a title and a reason.
  const seenIds = new Set<string>();
  return sections.map((section) => ({
    ...section,
    items: section.items.filter((item) => {
      const id = item.id.trim().toLowerCase();
      if (seenIds.has(id)) return false;
      seenIds.add(id);
      return true;
    }),
  }));
}

/**
 * Older scans only stored `ats_score.section_breakdown` and a flat suggestion list: group it by section.
 * The list sat in `ats_score.suggestions` / `Suggestions`, or under a nested breakdown (`ats_score.breakdown`,
 * `ats_score.Breakdown` or the report's own `breakdown`), the containers the pre-redesign report read.
 */
function legacySections(atsScore: Rec | undefined, raw: Rec): ReportSection[] {
  const breakdown = atsScore && (atsScore.section_breakdown ?? atsScore.SectionBreakdown);
  if (!isRec(breakdown)) return [];
  const nested = [atsScore?.breakdown, atsScore?.Breakdown, raw.breakdown].find(isRec);
  const legacy = [atsScore?.suggestions, atsScore?.Suggestions, nested?.Suggestions].find(Array.isArray);
  const suggestions = (Array.isArray(legacy) ? legacy : []).filter(isRec);
  const listed = new Set<Rec>();          // a suggestion is listed once, even if two keys differ only in case
  const itemsFor = (name: string) => suggestions
    .filter((row) => !listed.has(row) && text(row.section)?.toLowerCase() === name.trim().toLowerCase())
    .map((row) => { listed.add(row); return toItem(row, name); })
    .filter((item): item is ReportItem => item !== null)
    .sort(bySeverity);
  const sections: ReportSection[] = [];
  for (const [name, value] of Object.entries(breakdown)) {
    if (!isRec(value)) continue;
    const pct = num(value.percentage ?? value.Percentage ?? value.score);
    if (pct === null) continue;
    sections.push({
      name,
      scorePct: Math.max(0, Math.min(100, Math.round(pct))),
      weightedPts: round1(num(value.raw_score ?? value.weighted_pts) ?? 0),
      maxPts: round1(num(value.max_score ?? value.max_pts ?? value.max_raw_score) ?? 0),
      notApplicable: value.is_not_applicable === true,
      reasons: [],
      items: itemsFor(name),
      editorSection: getScoreSectionAction(name)?.editorSection ?? null,
    });
  }
  return sections;
}

/** One row of the "Score Breakdown by Weight" card. */
export interface WeightedCategory {
  label: string;
  /** The share of the score this group stands for in the card (30, 40 or 30). */
  weight: number;
  /** How well the scanned sections in this group did, 0 to 100, as shown beside the bar. */
  percentage: number;
  /** `percentage` of `weight`, as the "22/30" beside the bar. */
  points: number;
  /** The scanned sections that went into it. */
  sections: string[];
}

const CATEGORY_DEFINITIONS: ReadonlyArray<{ label: string; weight: number; match: RegExp }> = [
  { label: "Format & Parseability", weight: 30, match: /\b(?:contact|format|file|date|heading|pars|table|column|graphic|ats|compatib|readab)/i },
  { label: "Content Quality", weight: 40, match: /\b(?:summary|skill|project|achievement|content|experience|internship)/i },
  { label: "Resume Structure", weight: 30, match: /\b(?:education|certification|section|structure)/i },
];

/**
 * The "Score Breakdown by Weight" card, worked out from the sections of THIS scan each time the report is built, so it
 * changes with the resume: nothing here is a fixed number. Each scanned section is counted once, in the first group whose
 * words its name has; a section that fits none of them goes to the last group, so no section is left out. A group none of
 * the scanned sections fell into is not listed (a zero would be invented). A group's percentage is the points its
 * sections earned over the points they could earn (their scores averaged when the scan gives no points), and the number
 * beside the bar is rebuilt from that rounded value so the bar and the number always agree.
 *
 * The scan sends no category scores of its own, and its overall score uses its own weighting, so these three rows are a
 * grouping of the section scores: they need not add up to the overall score.
 */
export function buildWeightedCategories(sections: ReadonlyArray<ReportSection>): WeightedCategory[] {
  const applicable = sections.filter((section) => !section.notApplicable);
  if (applicable.length === 0) return [];
  const taken = new Set<ReportSection>();
  const rows: WeightedCategory[] = [];
  CATEGORY_DEFINITIONS.forEach((category, index) => {
    const last = index === CATEGORY_DEFINITIONS.length - 1;
    const matches = applicable.filter((section) => !taken.has(section) && (last || category.match.test(section.name)));
    if (matches.length === 0) return;
    matches.forEach((section) => taken.add(section));
    const available = matches.reduce((sum, section) => sum + Math.max(0, section.maxPts), 0);
    const earned = matches.reduce((sum, section) => sum + Math.max(0, section.weightedPts), 0);
    const ratio = available > 0
      ? earned / available
      : matches.reduce((sum, section) => sum + section.scorePct, 0) / matches.length / 100;
    const points = Math.round(Math.max(0, Math.min(1, ratio)) * category.weight);
    rows.push({
      label: category.label,
      weight: category.weight,
      percentage: Math.round((points / category.weight) * 100),
      points,
      sections: matches.map((section) => section.name),
    });
  });
  return rows;
}

export function bandFor(score: number): AtsReportModel["band"] {
  if (score >= 80) return { label: "Strong", tone: "good" };
  if (score >= 60) return { label: "Fair", tone: "fair" };
  return { label: "Needs work", tone: "poor" };
}

/** Automatic fixes in the ledger, described or not (careerbot-api adds `suggestion` only when it finds the detail). */
function autoFixedTotal(ledger: unknown): number {
  if (!Array.isArray(ledger)) return 0;
  return ledger.filter((entry) => isRec(entry) && entry.auto === true
    && (text(entry.suggestion_id) ?? (isRec(entry.suggestion) ? text(entry.suggestion.id) : null)) !== null).length;
}

function autoFixedFrom(ledger: unknown): AutoFixedItem[] {
  if (!Array.isArray(ledger)) return [];
  const out: AutoFixedItem[] = [];
  for (const entry of ledger) {
    if (!isRec(entry) || entry.auto !== true || !isRec(entry.suggestion)) continue;
    const detail = entry.suggestion;
    const id = text(detail.id) ?? text(entry.suggestion_id);
    if (!id) continue;
    const reason = text(detail.reason);
    const points = num(detail.penalty_pts);
    out.push({
      id,
      title: titleFor(id, reason),
      section: text(detail.section),
      reason,
      before: text(detail.before_example),
      after: text(detail.after_example),
      points: points !== null && points > 0 ? round1(points) : null,
    });
  }
  return out;
}

export function buildAtsReport(raw: unknown): AtsReportModel | null {
  if (!isRec(raw)) return null;
  const enhancerState = isRec(raw.enhancer_state) ? raw.enhancer_state : undefined;
  const display = isRec(raw.ats_display) ? raw.ats_display : isRec(enhancerState?.ats_display) ? (enhancerState!.ats_display as Rec) : undefined;
  // Same order as the report this replaced: ats_score, then a top-level ats_breakdown (older reports), then the enhancer state's.
  const atsScore = [raw.ats_score, raw.ats_breakdown, enhancerState?.ats_breakdown].find(isRec);

  const score =
    num(display?.score) ??
    num(raw.finalWeightedScore) ??
    num(atsScore?.final_score ?? atsScore?.FinalScore ?? atsScore?.Percentage ?? atsScore?.score) ??
    null;
  if (score === null) return null;

  const actionItems = isRec(display?.action_items) ? (display!.action_items as Rec) : {};
  const rawSections = Array.isArray(display?.sections) ? (display!.sections as unknown[]) : [];
  let sections = rawSections.filter(isRec).map((s) => sectionFrom(s, actionItems)).filter((s): s is ReportSection => s !== null);
  if (sections.length === 0) sections = legacySections(atsScore, raw);
  sections = dedupeReportItems(sections);

  const issueCount = sections.reduce((n, s) => n + s.items.length, 0);
  const recoverablePoints = round1(sections.reduce((n, s) => n + s.items.reduce((m, i) => m + (i.points ?? 0), 0), 0));
  // The fallback promises only what the Fix buttons can reach: information-only findings are not added.
  const fixablePoints = round1(sections.reduce((n, s) => n + s.items.filter(canFix).reduce((m, i) => m + (i.points ?? 0), 0), 0));

  // Freshest first: `display` / `atsScore` are re-read from the saved record, the top-level keys are from scan time.
  const sources: Array<Rec | undefined> = [display, atsScore, enhancerState, raw];
  const estimate = sources
    .flatMap((s) => (s ? [s.estimated_score_after_fixes, s.estimated_after_fixes, s.projected_score, s.potential_score] : []))
    .map(num)
    .find((n): n is number => n !== null && n >= score && n <= 100);
  const potentialScore = estimate !== undefined ? Math.round(estimate)
    : fixablePoints > 0 ? Math.min(100, Math.round(score + fixablePoints)) : null;
  // Only the scan's own envelopes are searched for role and keywords. The resume itself (enhancer_state.resume,
  // enhanced_resume, parsed data) is never searched: it holds past job titles and skill lists, not the scan's answer.
  const scanRecords: Rec[] = reportEnvelopes(raw);
  // `raw` carries legacy, top-level scan fields. Alias fields such as `present` are deliberately read only from a
  // scan envelope so a similarly named field in parsed resume data can never become a keyword result.
  const directScanRecords: Rec[] = [...scanRecords, raw];
  const unique = (values: string[]) => Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
  // `parser_target_role` is the role the parsed resume names (display only, see the report page): never sent on a re-scan.
  const roleFocus = directScanRecords.map(roleIn).find((value) => value !== null) ?? null;
  const matchedFromScan = unique([
    ...directScanRecords.flatMap((source) => textList(firstReadable(source, KEYWORD_FIELDS.matched.names))),
    ...scanRecords.flatMap((source) => textList(firstReadable(source, KEYWORD_FIELDS.matched.aliases))),
  ]);
  // Only keywords the scan itself returned: skills parsed from the resume are not role keywords and are not shown as such.
  // When the scan sends no keyword list, the skills it recognised in the resume (`scan_skills`, names only) are the present ones.
  const recognisedSkills = unique(textList(raw.scan_skills)).slice(0, 12);
  const matchedKeywords = matchedFromScan.length > 0 ? matchedFromScan : recognisedSkills;
  const requiredKeywords = unique(directScanRecords.flatMap((source) => textList(firstReadable(source, KEYWORD_FIELDS.required.names))));
  const scanMissing = unique([
    ...directScanRecords.flatMap((source) => textList(firstReadable(source, KEYWORD_FIELDS.missing.names))),
    ...scanRecords.flatMap((source) => textList(firstReadable(source, KEYWORD_FIELDS.missing.aliases))),
  ]);
  // A required keyword is only missing when the scan reports which keywords are present. Without that, nothing is claimed.
  const missingKeywords = scanMissing.length > 0 ? scanMissing
    : matchedFromScan.length > 0
      ? requiredKeywords.filter((keyword) => !matchedFromScan.some((present) => present.toLowerCase() === keyword.toLowerCase()))
      : [];
  const scanFormatChecks = formatChecksFrom(directScanRecords);
  // A top-level `format_analysis` (the parser's shape, as some scan payloads carry it) is read the same way as the record's.
  const formatChecks = scanFormatChecks.length > 0 ? scanFormatChecks : formatChecksFromAnalysis(raw.parser_format_analysis ?? raw.format_analysis);

  const autoFixed = autoFixedFrom(raw.applied_fixes);
  return {
    score: round1(score),
    band: bandFor(Math.round(score)),                  // the ring shows the rounded score; the band must agree with it
    potentialScore: potentialScore !== null && potentialScore > Math.round(score) ? potentialScore : null,
    sections,
    autoFixed,
    autoFixedCount: autoFixedTotal(raw.applied_fixes),
    issueCount,
    recoverablePoints,
    roleFocus,
    matchedKeywords,
    missingKeywords,
    formatChecks,
  };
}

/** Enhancer page for a scanned resume, opened on the section the user wants to fix. */
export function buildEnhancerFixUrl(enhancedResumeId: string, atsSectionName?: string | null): string {
  const params = new URLSearchParams({ source: "enhanced", from_ats: "true" });
  if (atsSectionName) params.set("open_section", atsSectionName);
  return `/builder/creation/${encodeURIComponent(enhancedResumeId)}?${params.toString()}`;
}

