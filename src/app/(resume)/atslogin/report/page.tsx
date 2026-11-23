"use client";

import React, { useEffect, useMemo, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";

import { enhanceResume, getEnhancedResume } from "@/api/enhancerApi";
import { cleanTargetRole, resolveTargetRole } from "@/utils/targetRole";
import { countUserAppliedFixes } from "@/utils/appliedFixes";
import { reuseSavedScanEnabled } from "@/utils/reuseSavedScan";
import { verifyFreshEnhancement } from "@/utils/verifyEnhancedRefresh";
import PriorFixesDialog from "@/components/common/PriorFixesDialog";
import { clearStoredFixedSuggestions, clearStoredFixedText } from "@/app/(resume)/builder/creation/_utils/fixedSuggestionsStorage";
import { cacheBuilderResume, readEnhancedResumeIds, rememberEnhancedResumeId, writeReportCache } from "./atsReportCache";
import { buildAtsReport, buildEnhancerFixUrl, FORMAT_CHECK_KEYS, formatChecksFromAnalysis, nestedRecords, readsAsKeywordList } from "./atsReportModel";
import ATSScanReport from "../_components/ATSScanReport";
import { readAtsAnalysis } from "@/api/resumeatsapi";
import { PROJECTION_KEYS } from "@/utils/aiScanResponse";
import type { EnhancedResumeHistoryItem } from "@/types/api.types";

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * The score and suggestions the server holds NOW for a saved record. After the user fixes things in
 * the enhancer and comes back, the stored scan is out of date; the record carries the current one.
 */
const finiteNumber = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

/** What latestScan reads off a saved record (its parser analysis, skills and role): they belong to that record. */
const RECORD_SIGNAL_KEYS = ["parser_format_analysis", "scan_skills", "parser_target_role"] as const;

/**
 * A report without the server's projection of the score: it belongs to one scan, so a newer scan must not inherit it.
 * The signals read off the old saved record go too: the fresh scan's own (responseSignals) replace them. So does the
 * old scan's top-level `format_analysis`: the report falls back to it for Format & Parsing Issues, and a fresh response
 * that has its own puts it back.
 */
function withoutProjection(report: Record<string, unknown>): Record<string, unknown> {
  const rest = { ...report };
  for (const key of [...PROJECTION_KEYS, ...RECORD_SIGNAL_KEYS, "format_analysis"]) delete rest[key];
  return rest;
}

/**
 * The scan signals that drive the lower Improvements cards (role, keywords, format checks), under the names the report
 * reads them by. Only these are carried over from the scan response; its score, sections, findings (`action_items`) and
 * projection belong to that scan and never to a record that has changed since.
 */
const LOWER_IMPROVEMENT_KEYS = [
  "role_focus", "detected_role", "matched_keywords", "present_keywords", "keywords_present", "strength_keywords", "found_keywords",
  "required_keywords", "target_keywords", "missing_keywords", "keywords_missing", "missing_skills", "keyword_gaps", "missing_terms",
  "keyword_analysis", "enhancement_report", "format_issues", "parsing_issues", "format_checks", "parsing_checks", "ats_checks",
  "document_checks",
] as const;

/**
 * The parser's own document analysis and the skills the scan recognised: they feed Format & Parsing Issues and the
 * present keywords. Only names and findings are kept, not the resume text. Every RECORD_SIGNAL_KEYS key is in the
 * result (undefined when no source has it), so a value from an older read of the report never stays.
 */
function recordSignals(candidates: unknown[], fallbackFormatAnalysis?: unknown, scanCandidates: unknown[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of RECORD_SIGNAL_KEYS) out[key] = undefined;
  // Each field is taken from the first source that has it: a minimal `enhanced_data` must not hide the rest.
  const sources = candidates.filter(isObject);
  const scanSources = scanCandidates.filter(isObject);
  const has = (value: unknown) => value !== undefined && value !== null && !(Array.isArray(value) && value.length === 0);
  // The scan's sources (a record refresh) are read only when no record source holds the field at all: a list the record
  // holds empty (every skill removed in the enhancer) is the record's answer, not a gap for the older scan to fill.
  const firstWith = (key: string) => {
    const own = sources.map((source) => source[key]);
    const found = own.find(has);
    if (found !== undefined || own.some((value) => value !== undefined && value !== null)) return found;
    return scanSources.map((source) => source[key]).find(has);
  };
  const formatAnalysis = firstWith("format_analysis") ?? fallbackFormatAnalysis;
  // Own key: the report's scan-check reader treats any `format_analysis` key as a list of checks.
  if (isObject(formatAnalysis)) out.parser_format_analysis = formatAnalysis;
  // Only skills actually listed in the resume. Skills the parser inferred from verbs or the role are not present keywords.
  const names = ["technical_skills"].flatMap((key) => {
    const list = firstWith(key);
    // a skill is a string, or an object named under `skill` (the scan's technical skills) or `name`
    return Array.isArray(list) ? list.map((item) => (typeof item === "string" ? item : isObject(item) ? [item.skill, item.name, item.normalized_name].find((v): v is string => typeof v === "string" && v.trim() !== "") ?? "" : "")).filter(Boolean) : [];
  });
  if (names.length > 0) out.scan_skills = Array.from(new Set(names));
  // The role the parsed resume names, shown as the detected role. Display only: `target_role` stays the role the report
  // was scored for, because a re-scan sends it (another role is a cache miss, a charged scan and a different score).
  const analysedRole = firstWith("target_role");
  if (typeof analysedRole === "string" && analysedRole.trim()) out.parser_target_role = analysedRole.trim();
  return out;
}

/** Where a scan's response (or the report stored from it) holds its parsed resume, in the order the signals are read. */
function scanSignalSources(scan: Record<string, unknown>): unknown[] {
  const state = isObject(scan.enhancer_state) ? scan.enhancer_state : undefined;
  return [scan.enhanced_data, state?.resume_json, state?.resume, scan.enhanced_resume];
}

/** The signals of a fresh scan's response, read the same way as a saved record's. */
function responseSignals(response: Record<string, unknown>): Record<string, unknown> {
  return recordSignals(scanSignalSources(response), response.format_analysis);
}

/**
 * An explicit list of checks a scan envelope holds under `format_analysis` / `parsing_analysis` (the list itself, or one
 * under checks/issues/results, as the report reads it). The parser's analysis object without such a list is not one.
 */
const ANALYSIS_CHECK_KEYS = ["format_analysis", "parsing_analysis"] as const;
function explicitCheckList(value: unknown): unknown[] | Record<string, unknown[]> | undefined {
  if (Array.isArray(value)) return value;
  if (!isObject(value)) return undefined;
  const listKey = ["checks", "issues", "results"].find((key) => Array.isArray(value[key]));
  return listKey ? { [listKey]: value[listKey] as unknown[] } : undefined;
}

/**
 * The fields a record refresh applies its precedence to, each with every name the report reads it by (buildAtsReport
 * combines the names of one field, from the display, the envelopes in it and the top level).
 */
const ROLE_FIELD = ["role_focus", "detected_role"];
const MATCHED_FIELD = ["matched_keywords", "present_keywords", "keywords_present", "strength_keywords", "found_keywords", "matched", "present", "found", "present_terms"];
const REQUIRED_FIELD = ["required_keywords", "target_keywords"];
const MISSING_FIELD = ["missing_keywords", "keywords_missing", "missing_skills", "keyword_gaps", "missing_terms", "missing", "gaps", "absent_keywords"];
const REPORT_FIELDS: ReadonlyArray<ReadonlyArray<string>> = [ROLE_FIELD, MATCHED_FIELD, REQUIRED_FIELD, MISSING_FIELD, FORMAT_CHECK_KEYS];
// Envelopes the report reads keyword lists from: containers of fields, merged rather than replaced.
const KEYWORD_ENVELOPES = ["keyword_analysis", "enhancement_report"];
// Fields the report reads through a chain of names in one object (`matched_keywords ?? strength_keywords ?? ...`).
const CHAINED_FIELDS = [ROLE_FIELD, MATCHED_FIELD, REQUIRED_FIELD, MISSING_FIELD];
// The report reads these at the top level too; the short keyword aliases (matched, missing, ...) only inside an envelope.
const TOP_LEVEL_FIELD_KEYS: ReadonlyArray<string> = [...LOWER_IMPROVEMENT_KEYS, ...ANALYSIS_CHECK_KEYS];

/**
 * A copy of a scan envelope without the given fields, walked the way the report reads it (nestedRecords: every nested
 * object and the objects in its lists, as deep as it goes).
 */
function withoutKeys(value: unknown, keys: ReadonlySet<string>, depth = 0): unknown {
  if (keys.size === 0 || depth > 4) return value;
  if (Array.isArray(value)) return value.map((entry) => (isObject(entry) ? withoutKeys(entry, keys, depth) : entry));
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.has(key)).map(([key, child]) => [key, withoutKeys(child, keys, depth + 1)]));
}

function latestScan(record: EnhancedResumeHistoryItem | null, scanned: Record<string, unknown>): Record<string, unknown> {
  if (!record) return {};
  const rec = record as unknown as Record<string, unknown>;
  const state = isObject(rec.enhancer_state) ? rec.enhancer_state : undefined;
  const display = isObject(rec.ats_display) ? rec.ats_display : isObject(state?.ats_display) ? state!.ats_display : undefined;
  // The scan's display where the report reads it: its own `ats_display`, else its enhancer state's.
  const scannedState = isObject(scanned.enhancer_state) ? scanned.enhancer_state : undefined;
  const scannedDisplay = isObject(scanned.ats_display) ? scanned.ats_display : isObject(scannedState?.ats_display) ? scannedState!.ats_display : undefined;
  // Where the record holds its parsed resume (its parser analysis, skills and role).
  const recordSources = [rec.enhanced_data, state?.resume_json, state?.resume];
  const out: Record<string, unknown> = {};
  const recordDisplay = isObject(display) && typeof display.score === "number" ? display : undefined;
  // What the record itself would show for each field (see REPORT_FIELDS), read where the report reads it: its display and
  // what nests in it, its ats_score and keyword envelopes, and its top level. Only a value the report reads as one
  // counts: a keyword list as textList reads it (an empty one included), a check list or map (for format_analysis /
  // parsing_analysis only an explicit list), a non-blank role. A count, an object without a list or a blank role is no
  // answer. A parser analysis of the record's that finds something (an empty one is no answer) holds the checks too.
  const fieldValue = (key: string, value: unknown) => {
    if ((ANALYSIS_CHECK_KEYS as ReadonlyArray<string>).includes(key)) return explicitCheckList(value);
    const reads = ROLE_FIELD.includes(key) ? typeof value === "string" && value.trim() !== ""
      : [...MATCHED_FIELD, ...REQUIRED_FIELD, ...MISSING_FIELD].includes(key) ? readsAsKeywordList(value)
        : Array.isArray(value) || isObject(value);
    return reads ? value : undefined;
  };
  // (A record display without a score is not shown, but what it holds is still the record's answer.)
  const recordEnvelopes = [display, rec.ats_score, rec.keyword_analysis ?? state?.keyword_analysis, rec.enhancement_report ?? state?.enhancement_report]
    .flatMap((envelope) => nestedRecords(envelope));
  const recordHas = (key: string) => recordEnvelopes.some((envelope) => fieldValue(key, envelope[key]) !== undefined)
    || (TOP_LEVEL_FIELD_KEYS.includes(key) && [rec[key], state?.[key]].some((value) => fieldValue(key, value) !== undefined));
  const ownSignals = recordSignals(recordSources);
  // The record's parser analysis: the first one that finds something, in its parsed resume, display or top level.
  const recordAnalysis = [...recordSources.map((source) => (isObject(source) ? source.format_analysis : undefined)),
    display?.format_analysis, rec.format_analysis, state?.format_analysis].find((analysis) => formatChecksFromAnalysis(analysis).length > 0);
  const checksHeld = FORMAT_CHECK_KEYS.some(recordHas) || recordAnalysis !== undefined;
  // ONE precedence rule for every field: when the record holds it (any of its names, even as an empty list), that is
  // the record's answer and the scan's value goes from everywhere the report reads it; otherwise the scan's value stays
  // (older records often do not persist the lower Improvements signals).
  // The report works the missing keywords out from the required ones when no missing list is given: the two are one answer.
  const keywordGapsHeld = [...REQUIRED_FIELD, ...MISSING_FIELD].some(recordHas);
  const holds = (names: ReadonlyArray<string>) => (names === FORMAT_CHECK_KEYS ? checksHeld
    : names === REQUIRED_FIELD || names === MISSING_FIELD ? keywordGapsHeld : names.some(recordHas));
  const held = new Set(REPORT_FIELDS.filter(holds).flat());
  const notHeld = new Set(REPORT_FIELDS.flat().filter((key) => !held.has(key)));
  const scanOnly = (value: unknown) => withoutKeys(value, held);
  // The values of the given fields, under the path the report reads them by: the scan's (fields the record does not
  // hold) or the record's (fields it holds). Lists such as sections and fixes, and the score and findings, are not
  // taken; inside a keyword envelope its lists are looked into as well, as the report does.
  const pickFields = (value: unknown, keys: ReadonlySet<string>, fromScan: boolean, inEnvelope = false, depth = 0): unknown => {
    if (depth > 4) return undefined;
    if (Array.isArray(value)) {
      const entries = inEnvelope ? value.map((entry) => pickFields(entry, keys, fromScan, true, depth)).filter((entry) => entry !== undefined) : [];
      return entries.length > 0 ? entries : undefined;
    }
    if (!isObject(value)) return undefined;
    const picked: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      if (fromScan && held.has(key)) continue;
      // a name the report reads as a field, else a container to look into (`gaps: { missing_keywords }`)
      const asField = keys.has(key) ? fieldValue(key, child) : undefined;
      const own = asField !== undefined ? (fromScan ? scanOnly(asField) : asField)
        : pickFields(child, keys, fromScan, inEnvelope || KEYWORD_ENVELOPES.includes(key), depth + 1);
      if (own !== undefined) picked[key] = own;
    }
    return Object.keys(picked).length > 0 ? picked : undefined;
  };
  const scanFields = (value: unknown, inEnvelope = false) => pickFields(value, notHeld, true, inEnvelope);
  // A record envelope over the scan's fields: the record's own values win; under a name the record gives no readable
  // value, the scan's (a list-less analysis object of the record's keeps its other fields next to the scan's list).
  const underRecord = (scanPart: unknown, recordPart: unknown): unknown => {
    if (!isObject(scanPart) || !isObject(recordPart)) return recordPart ?? scanPart;
    const merged: Record<string, unknown> = { ...scanPart };
    for (const [key, value] of Object.entries(recordPart)) {
      const scanValue = scanPart[key];
      if (scanValue === undefined) {
        // An unreadable value (a count) would stop the report's chain of names before the scan's list under another name.
        const chain = notHeld.has(key) && fieldValue(key, value) === undefined ? CHAINED_FIELDS.find((names) => names.includes(key)) : undefined;
        if (!chain?.some((name) => scanPart[name] !== undefined)) merged[key] = value;
      } else {
        merged[key] = notHeld.has(key) ? (isObject(value) && isObject(scanValue) ? { ...value, ...scanValue } : scanValue) : underRecord(scanValue, value);
      }
    }
    return merged;
  };
  if (recordDisplay) {
    // The record is authoritative for its current score and sections; the scan's display adds only the fields the
    // record does not hold (only the list of an analysis object, not the rest of it).
    out.ats_display = underRecord(scanFields(scannedDisplay), recordDisplay);
    out.finalWeightedScore = recordDisplay.score;
  } else if (scannedDisplay && held.size > 0) {
    // The scan's display is still the one shown: without the fields the record holds, with the record's values of them.
    out.ats_display = underRecord(scanOnly(scannedDisplay), pickFields(display, held, false));
  }
  // The score envelope is read for keywords and checks as well.
  const scanScoreEnvelope = [scanned.ats_score, scanned.ats_breakdown, scannedState?.ats_breakdown].find(isObject);
  if (isObject(rec.ats_score)) out.ats_score = underRecord(scanFields(scanScoreEnvelope), rec.ats_score);
  else if (held.size > 0) {
    for (const key of ["ats_score", "ats_breakdown"]) if (isObject(scanned[key])) out[key] = scanOnly(scanned[key]);
    if (isObject(scannedState?.ats_breakdown)) out.enhancer_state = { ...scannedState, ats_breakdown: scanOnly(scannedState.ats_breakdown) };
  }
  // The record's own parsed resume first, then every place a fresh scan reads them from (responseSignals).
  Object.assign(out, recordSignals(recordSources, scanned.format_analysis, scanSignalSources(scanned)));
  // What the report falls back on when a field's list is empty: for a field the record holds, only the record's own.
  // The parser analysis is the record's when it holds the checks, else the scan's (the record's finds nothing).
  out.parser_format_analysis = checksHeld ? recordAnalysis : responseSignals(scanned).parser_format_analysis;
  if (held.has(MATCHED_FIELD[0])) out.scan_skills = ownSignals.scan_skills;
  if (held.has(ROLE_FIELD[0])) out.parser_target_role = ownSignals.parser_target_role;
  // The same rule at the top level: the record's value of a field it holds (undefined when it holds it only in its
  // display), else the scan's.
  for (const key of TOP_LEVEL_FIELD_KEYS) {
    if (KEYWORD_ENVELOPES.includes(key)) {
      const recordEnvelope = rec[key] ?? state?.[key];
      const scanEnvelope = scanned[key] ?? scannedDisplay?.[key];
      const value = recordEnvelope !== undefined && recordEnvelope !== null ? underRecord(scanFields(scanEnvelope, true), recordEnvelope) : scanOnly(scanEnvelope);
      if (value !== undefined) out[key] = value;
    } else if (held.has(key)) out[key] = [rec[key], state?.[key]].map((value) => fieldValue(key, value)).find((value) => value !== undefined);
    else if ((LOWER_IMPROVEMENT_KEYS as ReadonlyArray<string>).includes(key)) {
      const value = scanOnly(scanned[key] ?? scannedDisplay?.[key]);
      if (value !== undefined) out[key] = value;
    }
  }
  // The server's projection (estimate of the score after the fixes ...) belongs to one score. When the record has a
  // projection of its own, or a score other than the scan's (the user fixed things), the projection of the scan must not
  // stay: take the record's own, or none, and the report works the estimate out from the fixes that are left. A record
  // with the same score and no projection of its own (an older record) leaves the scan's estimate alone.
  const recordScore = finiteNumber(isObject(display) ? display.score : undefined)
    ?? (isObject(rec.ats_score) ? finiteNumber(rec.ats_score.final_score ?? rec.ats_score.FinalScore) : undefined);
  const scanScore = finiteNumber(scanned.finalWeightedScore)
    ?? (isObject(scannedDisplay) ? finiteNumber(scannedDisplay.score) : undefined);
  const ownProjection = PROJECTION_KEYS.some((key) => rec[key] !== undefined || state?.[key] !== undefined);
  if (ownProjection || (recordScore !== undefined && scanScore !== undefined && recordScore !== scanScore)) {
    for (const key of PROJECTION_KEYS) out[key] = rec[key] ?? state?.[key];
  }
  // What the scan applied for the user, as the saved record has it now (an Undo in the enhancer removes one).
  // A saved record with no list holds none (an Undo removed it): the scan-time list must not stay.
  out.applied_fixes = Array.isArray(rec.applied_fixes) ? rec.applied_fixes : [];
  return out;
}

/**
 * "You already improved this resume" is asked once per scan. Coming back to the report after fixing things in the
 * enhancer must not ask again (the user has just been there). Reports without a scan stamp are always asked.
 */
const priorFixesKey = (enhancedResumeId: string, report: Record<string, unknown>): string | null =>
  typeof report.scanned_at === "string" ? `ats_prior_fixes_asked:${enhancedResumeId}:${report.scanned_at}` : null;

const priorFixesAsked = (enhancedResumeId: string, report: Record<string, unknown>): boolean => {
  const key = priorFixesKey(enhancedResumeId, report);
  try { return key !== null && window.sessionStorage.getItem(key) === "1"; } catch { return false; }
};

const markPriorFixesAsked = (enhancedResumeId: string | null | undefined, report: Record<string, unknown> | null | undefined) => {
  const key = enhancedResumeId && report ? priorFixesKey(enhancedResumeId, report) : null;
  try { if (key) window.sessionStorage.setItem(key, "1"); } catch { /* the dialog just asks again */ }
};

/** Applied fixes on a saved record, the record itself, or "missing" when the server no longer has it. */
async function readSavedRecord(
  enhancedResumeId: string
): Promise<{ count: number; record: EnhancedResumeHistoryItem | null } | "missing"> {
  try {
    const record = await getEnhancedResume(enhancedResumeId);
    return { count: countUserAppliedFixes(record?.applied_fixes), record: record ?? null };
  } catch (error) {
    const raw = (error as { __raw?: unknown } | null)?.__raw;
    const text = (() => { try { return JSON.stringify(raw ?? "") + String((error as Error)?.message ?? ""); } catch { return ""; } })();
    return /enhanced_resume_not_found/i.test(text) ? "missing" : { count: 0, record: null };
  }
}

/* ─── MAIN REPORT ─────────────────────────────────────── */
/**
 * ATS Scan is a report: the score, the section scores and every suggestion with its details.
 * Nothing is fixed here. A Fix button opens the enhancer on the matching section, where the
 * user fixes it.
 */
function ATSLoginReport() {
  const router   = useRouter();
  const searchParams = useSearchParams();
  const requestedResumeId = searchParams.get("resume_id");
  const [loading,   setLoading]   = useState(true);
  const [reportPayload, setReportPayload] = useState<Record<string, unknown> | null>(null);
  // The enhancer record the Fix buttons open.
  const [enhancedId, setEnhancedId] = useState<string | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  // Fixes already on the record this scan returned (see PriorFixesDialog).
  const [priorFixCount, setPriorFixCount] = useState(0);
  const [rescanning, setRescanning] = useState(false);

  useEffect(() => {
    try {
      // The scan result is written to a resume-specific key and to the legacy
      // key for backwards compatibility. A reload can lose one storage entry
      // (for example after a quota fallback), so safely recover from the
      // matching legacy payload rather than showing a false "No Report Found".
      const keys = requestedResumeId
        ? [`atsAnalysis_${requestedResumeId}`, "atsAnalysisData"]
        : ["atsAnalysisData"];
      let data: Record<string, unknown> | null = null;

      for (const key of keys) {
        const raw = readAtsAnalysis(key); // guarded: blocked storage reads as a miss, not a crash
        if (!raw) continue;
        try {
          const candidate = JSON.parse(raw) as Record<string, unknown>;
          if (!requestedResumeId || candidate.resume_id === requestedResumeId) {
            data = candidate;
            break;
          }
        } catch {
          // Ignore only the corrupt cache entry and continue to the next safe fallback.
        }
      }

      if (data) {
        if (requestedResumeId) {
          // Non-fatal cache recovery; also strips images from reports cached before image stripping existed.
          writeReportCache(`atsAnalysis_${requestedResumeId}`, data);
        }
        setReportPayload(data);
      }
    } finally {
      setLoading(false);
    }
  }, [requestedResumeId]);

  const model = useMemo(() => buildAtsReport(reportPayload), [reportPayload]);

  const getStoredReport = (): Record<string, unknown> | null => {
    const key = requestedResumeId ? `atsAnalysis_${requestedResumeId}` : "atsAnalysisData";
    const raw = readAtsAnalysis(key) ?? readAtsAnalysis("atsAnalysisData");
    if (!raw) return null;
    try { return JSON.parse(raw) as Record<string, unknown>; } catch { return null; }
  };

  /** The role the report was scored for (stored with it), else the one the scanned resume names. */
  const reportRole = (d: Record<string, unknown>): string => {
    // The stored role may be one the user typed ("Student"): it is read with the typed-role rules, as the scan sent it.
    const role = cleanTargetRole(d.target_role) ?? resolveTargetRole(d) ?? resolveTargetRole(d.resume_data) ?? resolveTargetRole(d.parsed_data)
      ?? resolveTargetRole(d.enhanced_resume);
    if (!role) throw new Error("We could not tell which role this resume was scored for. Please scan the resume again.");
    return role;
  };

  const persistReport = (payload: Record<string, unknown>) => {
    const resumeId = typeof payload.resume_id === "string" ? payload.resume_id : undefined;
    // Quota/availability is a cache concern only -- it must never turn a
    // server-confirmed scan into an uncaught error. writeReportCache strips
    // embedded images (as storeAtsAnalysis does) and drops a stale
    // localStorage copy when the fresh write fails.
    writeReportCache("atsAnalysisData", payload);
    if (resumeId) writeReportCache(`atsAnalysis_${resumeId}`, payload);
    setReportPayload(payload);
  };

  /** Find or create the enhancer record for the scanned resume. The user stays on the report. */
  const ensureEnhancedResumeForReport = async (): Promise<{ enhancedResumeId: string; report: Record<string, unknown> }> => {
    const d = reportPayload ?? getStoredReport();
    if (!d) throw new Error("Your ATS report is no longer available. Please scan the resume again.");
    const resumeId = d.resume_id as string | undefined;
    if (!resumeId) throw new Error("The scanned resume ID is missing. Please scan the resume again.");

    let knownRecord: EnhancedResumeHistoryItem | null = null;
    let enhancedResumeId = typeof d.enhanced_resume_id === "string" && d.enhanced_resume_id.trim()
      ? d.enhanced_resume_id.trim()
      : undefined;
    if (!enhancedResumeId) {
      const knownIds = readEnhancedResumeIds();
      const results = await Promise.allSettled(knownIds.map((id) => getEnhancedResume(id)));
      for (const result of results) {
        if (result.status === "fulfilled" && result.value.original_resume_id === resumeId) {
          knownRecord = result.value;
          enhancedResumeId = result.value.id;
          break;
        }
      }
    }

    // The report may name a saved record the server has since invalidated (a
    // re-parse of the same file marks unedited records stale; reading one then
    // answers "not found"). Only that answer means "scan again"; any other
    // failure keeps the old behaviour.
    let savedFixCount = 0;
    let savedRecord: EnhancedResumeHistoryItem | null = knownRecord;
    if (enhancedResumeId) {
      const saved = await readSavedRecord(enhancedResumeId);
      if (saved === "missing") enhancedResumeId = undefined;
      else {
        savedFixCount = saved.count;
        savedRecord = saved.record ?? savedRecord;
      }
    }

    if (enhancedResumeId) {
      const sourceData =
        (d.enhanced_resume as Record<string, unknown> | null | undefined) ||
        ((d.enhancer_state as { resume?: Record<string, unknown> } | undefined)?.resume) ||
        knownRecord?.enhanced_data ||
        (d.resume_data as Record<string, unknown> | null | undefined) || {};
      cacheBuilderResume(enhancedResumeId, sourceData);
      rememberEnhancedResumeId(enhancedResumeId);
      // A re-scan of a known file arrives here (the report already names its
      // saved record), so the fix count must be read on this path too.
      setPriorFixCount(priorFixesAsked(enhancedResumeId, d) ? 0 : savedFixCount);
      // Show what the server holds now, not what was stored when the scan ran.
      const updated = { ...d, ...latestScan(savedRecord, d), enhanced_resume_id: enhancedResumeId, enhanced_resume: sourceData };
      return { enhancedResumeId, report: updated };
    }

    // Same mode as the scan (report only, nothing applied), so the score matches the first scan. Cost: the server
    // answers from its cache for the same resume, role and mode (0 credits, `credits_used = 0 if cache_hit`); only a
    // cache miss runs the AI scan again and is charged.
    const result = await enhanceResume({
      resume_id: resumeId,
      mode: "manual",
      target_role: reportRole(d),
      ...(typeof d.ats_breakdown_id === "string" ? { ats_breakdown: d.ats_breakdown_id } : {}),
    });
    if (!result.enhanced_resume_id) throw new Error("Enhancement did not return an enhanced resume ID.");
    const response = result as unknown as Record<string, unknown>;
    const sourceData = (response.enhanced_resume as Record<string, unknown> | undefined)
      || ((response.enhancer_state as { resume?: Record<string, unknown> } | undefined)?.resume) || {};
    cacheBuilderResume(result.enhanced_resume_id, sourceData);
    rememberEnhancedResumeId(result.enhanced_resume_id);
    setPriorFixCount(await countAppliedFixes(response, result.enhanced_resume_id));
    const updated = { ...withoutProjection(d), ...response, ...responseSignals(response), target_role: response.target_role ?? d.target_role, enhanced_resume_id: result.enhanced_resume_id, enhanced_resume: sourceData };
    return { enhancedResumeId: result.enhanced_resume_id, report: updated };
  };

  /** User-applied fixes the returned record already carries: from the response, else the saved record. */
  const countAppliedFixes = async (response: Record<string, unknown>, enhancedResumeId: string): Promise<number> => {
    if (Array.isArray(response.applied_fixes)) return countUserAppliedFixes(response.applied_fixes);
    try {
      const record = await getEnhancedResume(enhancedResumeId);
      return countUserAppliedFixes(record.applied_fixes);
    } catch {
      return 0; // the note is informational; never block the workspace on it
    }
  };

  /** Scan the uploaded file again, discarding the fixes saved on its record. */
  const rescanOriginal = async () => {
    const d = reportPayload ?? getStoredReport();
    const resumeId = d?.resume_id as string | undefined;
    if (!d || !resumeId || rescanning) return;
    setSetupError(null);                  // a new attempt starts without the last attempt's error
    setRescanning(true);
    try {
      const result = await enhanceResume({
        resume_id: resumeId,
        force_refresh: true,
        // Discard the saved fixes, but keep the score of the same file and role steady between presses. Sent only
        // when the build says the backend has the change (see reuseSavedScan.ts); this is the one reset call site.
        ...(reuseSavedScanEnabled() ? { reuse_saved_scan: true } : {}),
        mode: "manual",
        target_role: reportRole(d),
        // Same breakdown the first scan was tied to.
        ...(typeof d.ats_breakdown_id === "string" ? { ats_breakdown: d.ats_breakdown_id } : {}),
      });
      if (!result.enhanced_resume_id) throw new Error("The new scan did not return a resume ID.");
      const refreshVerification = await verifyFreshEnhancement(result);
      if (refreshVerification === "retained") {
        // The service kept the saved fixes. As in the upload dialog, ask again
        // (Continue or retry) instead of replacing the report with an error.
        const response = result as unknown as Record<string, unknown>;
        setPriorFixCount(Math.max(1, await countAppliedFixes(response, result.enhanced_resume_id)));
        toast.error("The saved fixes are still present. Please try again.");
        return;
      }
      const response = result as unknown as Record<string, unknown>;
      const sourceData = (response.enhanced_resume as Record<string, unknown> | undefined)
        || ((response.enhancer_state as { resume?: Record<string, unknown> } | undefined)?.resume) || {};
      cacheBuilderResume(result.enhanced_resume_id, sourceData);
      rememberEnhancedResumeId(result.enhanced_resume_id);
      // The fresh record reuses the same ID, and this browser keeps its green
      // "fixed" cards and highlights under that ID: forget them, or the enhancer
      // reloads fixes the server no longer has.
      for (const id of new Set([result.enhanced_resume_id, enhancedId])) {
        clearStoredFixedSuggestions(id ?? undefined);
        clearStoredFixedText(id ?? "current");
      }
      persistReport({ ...withoutProjection(d), ...response, ...responseSignals(response), target_role: response.target_role ?? d.target_role, enhanced_resume_id: result.enhanced_resume_id, enhanced_resume: sourceData });
      markPriorFixesAsked(result.enhanced_resume_id, d);
      setPriorFixCount(0);
      setEnhancedId(result.enhanced_resume_id);
    } catch (error) {
      setSetupError(error instanceof Error ? error.message : "Could not scan the original resume again.");
    } finally {
      setRescanning(false);
    }
  };

  // Prepare/reuse the enhancer record once, so the Fix buttons have somewhere to go.
  useEffect(() => {
    if (!reportPayload || enhancedId || setupError) return;
    let active = true;
    ensureEnhancedResumeForReport()
      .then(({ enhancedResumeId, report }) => {
        if (!active) return;
        // Persist here, in the same batch as setEnhancedId: calling
        // setReportPayload inside the setup itself re-triggered this effect
        // before the ID was set (an endless loop under React act()).
        persistReport(report);
        setEnhancedId(enhancedResumeId);
      })
      .catch((error) => {
        if (active) setSetupError(error instanceof Error ? error.message : "Could not prepare the enhancer.");
      });
    return () => { active = false; };
    // reportPayload is replaced only together with enhancedId (above), so
    // the guard prevents a second setup/enhancement request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportPayload, enhancedId, setupError]);

/* ── Loading ─────────────────────── */
  if (loading) return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#EFF6FF" }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#fff", border: "1px solid #e2e8f0", boxShadow: "0 4px 16px rgba(0,0,0,0.08)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
          <div className="w-8 h-8 border-[3px] border-t-transparent rounded-full animate-spin" style={{ borderColor: "#3465BC", borderTopColor: "transparent" }} />
        </div>
        <p style={{ fontSize: 22, fontWeight: 700, color: "#0f172a" }}>Analyzing your resume…</p>
        <p style={{ fontSize: 13, color: "#6b7280", marginTop: 6 }}>Building your personalized report</p>
      </div>
    </div>
  );

  /* ── No data ─────────────────────── */
  if (!model) return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#EFF6FF", padding: "0 24px" }}>
      <div style={{ maxWidth: 440, width: "100%", textAlign: "center", background: "#fff", borderRadius: 20, padding: "48px 40px", border: "1px solid #e2e8f0", boxShadow: "0 4px 24px rgba(0,0,0,0.08)" }}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: "#fef2f2", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
          <XCircle style={{ width: 32, height: 32, color: "#dc2626" }} />
        </div>
        <h2 style={{ fontSize: 24, fontWeight: 700, color: "#0f172a", marginBottom: 8 }}>No Report Found</h2>
        <p style={{ fontSize: 14, color: "#6b7280", marginBottom: 28, lineHeight: 1.6 }}>Upload and scan your resume first to see your full ATS analysis.</p>
        <button onClick={() => router.push("/atslogin")} style={{ width: "100%", padding: "14px 24px", borderRadius: 12, background: "#3465BC", border: "none", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <RefreshCw style={{ width: 16, height: 16 }} /> Go to ATS Scanner
        </button>
      </div>
    </div>
  );

  const goToEnhancer = (atsSectionName?: string) => {
    if (!enhancedId) return;
    // Fixes made in the enhancer from here are the user's own: coming back must not ask about them as "earlier" fixes.
    markPriorFixesAsked(enhancedId, reportPayload ?? getStoredReport());
    router.push(buildEnhancerFixUrl(enhancedId, atsSectionName));
  };

  return (
    <>
      <PriorFixesDialog
        count={priorFixCount}
        busy={rescanning}
        onStartFresh={rescanOriginal}
        onContinue={() => { markPriorFixesAsked(enhancedId, reportPayload ?? getStoredReport()); setSetupError(null); setPriorFixCount(0); }}
      />
      <ATSScanReport
        model={model}
        fixReady={Boolean(enhancedId)}
        preparing={!enhancedId && !setupError}
        setupError={setupError}
        onRetrySetup={() => setSetupError(null)}
        onFix={goToEnhancer}
        onScanAnother={() => router.push("/atslogin")}
      />
    </>
  );
}

/* ─── EXPORT ──────────────────────────────────────────── */
export default function ATSLoginReportPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#EFF6FF" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#fff", border: "1px solid #e2e8f0", boxShadow: "0 4px 16px rgba(0,0,0,0.08)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
            <div className="w-8 h-8 border-[3px] border-t-transparent rounded-full animate-spin" style={{ borderColor: "#3465BC", borderTopColor: "transparent" }} />
          </div>
          <p style={{ fontSize: 22, fontWeight: 700, color: "#0f172a" }}>Loading report…</p>
          <p style={{ fontSize: 13, color: "#6b7280", marginTop: 6 }}>Preparing your ATS analysis</p>
        </div>
      </div>
    }>
      <ATSLoginReport />
    </Suspense>
  );
}
