"use client";

import React, { useEffect, useMemo, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";

import { enhanceResume, getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import { cleanTargetRole, resolveTargetRole } from "@/modules/candidate-features/resume-core/targetRole";
import { countUserAppliedFixes } from "@/modules/candidate-features/enhancer/appliedFixes";
import { reuseSavedScanEnabled } from "@/modules/candidate-features/enhancer/reuseSavedScan";
import { verifyFreshEnhancement } from "@/modules/candidate-features/enhancer/verifyEnhancedRefresh";
import PriorFixesDialog from "@/modules/candidate-features/enhancer/PriorFixesDialog";
import { clearStoredFixedSuggestions, clearStoredFixedText } from "@/modules/candidate-features/resume-builder/creation/_utils/fixedSuggestionsStorage";
import { cacheBuilderResume, readEnhancedResumeIds, rememberEnhancedResumeId, writeReportCache } from "@/modules/candidate-features/ats/login/report/atsReportCache";
import {
  buildAtsReport, buildEnhancerFixUrl, FORMAT_CHECK_KEYS, formatChecksFromAnalysis, KEYWORD_FIELDS, nestedRecords, readFormatChecks, readKeywordField,
  readsAsCheckList, readsAsKeywordList, reportEnvelopes, ROLE_FIELD_NAMES, roleIn,
} from "@/modules/candidate-features/ats/login/report/atsReportModel";
import ATSScanReport from "@/modules/candidate-features/ats/login/_components/ATSScanReport";
import { readAtsAnalysis } from "@/modules/candidate-features/ats/api/resumeatsapi";
import { atsScanOwner, atsScanRequiresOwner, atsScanStamp, findStoredAtsReport, isAtsScanContested } from "@/modules/candidate-features/ats/store/atsAnalysisStore";
import { atsScanClaimSettled, currentAccountState, isAtsScanClaimPending, onAccountMayHaveChanged, recordAtsVisit } from "@/modules/candidate-features/ats/store/resumeNavMemory";
import { PROJECTION_KEYS } from "@/modules/candidate-features/enhancer/aiScanResponse";
import type { EnhancedResumeHistoryItem } from "@/modules/candidate-features/resume-core/types/api.types";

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
 * that has its own puts it back. The same for the old scan's role, keyword and check lists outside its display (the
 * report combines them with the fresh scan's): its score and keyword envelopes stay, without them.
 */
function withoutProjection(report: Record<string, unknown>): Record<string, unknown> {
  const rest = { ...report };
  for (const key of [...PROJECTION_KEYS, ...RECORD_SIGNAL_KEYS, ...TOP_LEVEL_FIELD_NAMES]) delete rest[key];
  for (const key of ["ats_score", "ats_breakdown", ...KEYWORD_ENVELOPES]) if (isObject(rest[key])) rest[key] = withoutFields(rest[key], FIELD_NAMES);
  const state = rest.enhancer_state;
  if (isObject(state) && isObject(state.ats_breakdown)) rest.enhancer_state = { ...state, ats_breakdown: withoutFields(state.ats_breakdown, FIELD_NAMES) };
  return rest;
}

/**
 * The fields that drive the lower Improvements cards (role, keywords, format checks), under every name the report reads
 * them by (atsReportModel). Only these are carried over from the scan response; its score, sections, findings
 * (`action_items`) and projection belong to that scan and never to a record that has changed since.
 */
const FIELD_NAMES: ReadonlySet<string> = new Set([...ROLE_FIELD_NAMES, ...FORMAT_CHECK_KEYS,
  ...Object.values(KEYWORD_FIELDS).flatMap(({ names, aliases }) => [...names, ...aliases])]);
// The names the report reads at the top level as well (the short keyword aliases only inside an envelope).
const TOP_LEVEL_FIELD_NAMES: ReadonlyArray<string> = [...ROLE_FIELD_NAMES, ...FORMAT_CHECK_KEYS, ...Object.values(KEYWORD_FIELDS).flatMap(({ names }) => names)];
// Envelopes the report reads keyword lists from, at the top level.
const KEYWORD_ENVELOPES = ["keyword_analysis", "enhancement_report"] as const;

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

/** Whether the report reads `value` under the field name `key` as that field: a non-blank role, a keyword or check list. */
function readsAsField(key: string, value: unknown): boolean {
  if ((ROLE_FIELD_NAMES as ReadonlyArray<string>).includes(key)) return typeof value === "string" && value.trim() !== "";
  return FORMAT_CHECK_KEYS.includes(key) ? readsAsCheckList(key, value) : readsAsKeywordList(value);
}

/**
 * A copy of a scan's report part without its values of the given fields, walked the way the report reads it
 * (nestedRecords: every nested object and the objects in its lists). Under a field name, a value the report does not
 * read as the field (`gaps: { experience_gaps }`, `parsing_analysis: { score }`) is a container: it stays, without the
 * fields inside it.
 */
function withoutFields(value: unknown, names: ReadonlySet<string>, depth = 0): unknown {
  if (depth > 4 || names.size === 0) return value;
  if (Array.isArray(value)) return value.map((entry) => (isObject(entry) ? withoutFields(entry, names, depth) : entry));
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([key, child]) => !(names.has(key) && readsAsField(key, child)))
    .map(([key, child]) => [key, withoutFields(child, names, depth + 1)]));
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
  // 1. What each side answers for each field, read the way the report reads it: a typed value, or undefined when the side
  // holds nothing readable (no value, a count, a blank role, a check map of summary fields only). An explicit empty list
  // is an answer. The record is read where the report reads it: its display (one without a score is not shown, but what
  // it holds is still the record's answer) and what nests in it, its ats_score and keyword envelopes, and its top level.
  const recordEnvelopes = [display, rec.ats_score, rec.keyword_analysis ?? state?.keyword_analysis, rec.enhancement_report ?? state?.enhancement_report]
    .flatMap((envelope) => nestedRecords(envelope));
  const answers = (envelopes: Record<string, unknown>[], topLevel: Record<string, unknown>[]) => ({
    matched: readKeywordField(envelopes, topLevel, "matched"),
    required: readKeywordField(envelopes, topLevel, "required"),
    missing: readKeywordField(envelopes, topLevel, "missing"),
    checks: readFormatChecks([...envelopes, ...topLevel]),
  });
  const own = { ...answers(recordEnvelopes, [rec, state].filter(isObject)),
    role: [...recordEnvelopes, rec, state].filter(isObject).flatMap((source) => ROLE_FIELD_NAMES.map((name) => source[name]))
      .find((value): value is string => typeof value === "string" && value.trim() !== "")?.trim() };
  const scanEnvelopes = reportEnvelopes(scanned);
  // The scan's role as the report shows it: the first source that names one; a role it names otherwise than as
  // role_focus / detected_role (the scanned target_role) stays where it is.
  const roleSource = [...scanEnvelopes, scanned].find((source) => roleIn(source) !== null);
  const scan = { ...answers(scanEnvelopes, [scanned]),
    role: roleSource && ROLE_FIELD_NAMES.some((name) => roleSource[name] !== undefined && roleSource[name] !== null) ? roleIn(roleSource) ?? undefined : undefined };
  const ownSignals = recordSignals(recordSources);
  // The record's parser analysis: the first one that finds something, in its parsed resume, display or top level.
  const recordAnalysis = [...recordSources.map((source) => (isObject(source) ? source.format_analysis : undefined)),
    display?.format_analysis, rec.format_analysis, state?.format_analysis].find((analysis) => formatChecksFromAnalysis(analysis).length > 0);
  // 2. ONE precedence rule over those answers: the record's answer of a field wins, else the scan's (older records often
  // do not persist the lower Improvements signals). The report works the missing keywords out from the required ones, so
  // the two are one answer; a parser analysis of the record's that finds something answers the checks.
  const ownGaps = own.required !== undefined || own.missing !== undefined;
  const ownChecks = own.checks ?? (recordAnalysis !== undefined ? [] : undefined);
  const namesOf = (field: keyof typeof KEYWORD_FIELDS) => [...KEYWORD_FIELDS[field].names, ...KEYWORD_FIELDS[field].aliases];
  const held: ReadonlySet<string> = new Set([...(own.role !== undefined ? ROLE_FIELD_NAMES : []), ...(own.matched !== undefined ? namesOf("matched") : []),
    ...(ownGaps ? [...namesOf("required"), ...namesOf("missing")] : []), ...(ownChecks !== undefined ? FORMAT_CHECK_KEYS : [])]);
  // The record's scored display replaces the scan's: a role the record's display names (under any name) is shown as on it,
  // else the role the scan's display showed comes along.
  const scanDisplayRole = roleSource && nestedRecords(scannedDisplay).includes(roleSource) ? roleIn(roleSource) ?? undefined : scan.role;
  const scanRole = !recordDisplay ? scan.role : nestedRecords(recordDisplay).some((source) => roleIn(source) !== null) ? undefined : scanDisplayRole;
  const answer = Object.fromEntries(Object.entries({
    role_focus: own.role ?? scanRole,
    matched_keywords: own.matched ?? scan.matched,
    required_keywords: ownGaps ? own.required : scan.required,
    missing_keywords: ownGaps ? own.missing : scan.missing,
    format_checks: ownChecks ?? scan.checks,
  }).filter(([, value]) => value !== undefined));
  // 3. Each answer is written where the report reads first: the display shown (the record's when it has a score, else
  // the scan's), or the top level. The scan's value of a field the record answers goes from everywhere the report reads
  // it; the scan's value of any other field is the answer itself, so it may stay where it is. The record's parts are
  // kept as they are.
  const scanOnly = (value: unknown) => withoutFields(value, held);
  for (const key of TOP_LEVEL_FIELD_NAMES) if (held.has(key)) out[key] = undefined;
  if (recordDisplay) {
    out.ats_display = { ...recordDisplay, ...answer };
    out.finalWeightedScore = recordDisplay.score;
  } else if (scannedDisplay) out.ats_display = { ...(scanOnly(scannedDisplay) as Record<string, unknown>), ...answer };
  else Object.assign(out, answer);
  // The score envelope is read for keywords and checks as well: the record's own (its current score), else the scan's.
  if (isObject(rec.ats_score)) out.ats_score = rec.ats_score;
  else {
    for (const key of ["ats_score", "ats_breakdown"]) if (isObject(scanned[key])) out[key] = scanOnly(scanned[key]);
    if (isObject(scannedState?.ats_breakdown)) out.enhancer_state = { ...scannedState, ats_breakdown: scanOnly(scannedState.ats_breakdown) };
  }
  for (const key of KEYWORD_ENVELOPES) {
    const envelope = rec[key] ?? state?.[key];
    if (envelope !== undefined && envelope !== null) out[key] = envelope;
    else if (scanned[key] !== undefined) out[key] = scanOnly(scanned[key]);
  }
  // The record's own parsed resume first, then every place a fresh scan reads them from (responseSignals).
  Object.assign(out, recordSignals(recordSources, scanned.format_analysis, scanSignalSources(scanned)));
  // What the report falls back on when a field's list is empty: for a field the record answers, only the record's own.
  // The parser analysis is the record's when it answers the checks, else the scan's (the record's finds nothing).
  out.parser_format_analysis = ownChecks !== undefined ? recordAnalysis : responseSignals(scanned).parser_format_analysis;
  if (own.matched !== undefined) out.scan_skills = ownSignals.scan_skills;
  if (own.role !== undefined) out.parser_target_role = ownSignals.parser_target_role;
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

/**
 * Whether the stored `scan` may be shown to the account signed in now. Every account in this browser shares the cache
 * (atsAnalysisStore.ts): a scan recorded for an account is shown to that account only, and a scan during which the
 * signed-in account changed (contested) to nobody. A scan this tab is still recording waits for that record. A scan
 * with no record at all (older ones) shows as before. The account is read as every other reader reads it (currentAccount:
 * an access token that just expired is refreshed once before the account counts as unknown).
 * `hadRecord`: the page took the scan up with a record. A record goes only with its scan (pruneOwners: the scan was
 * replaced or removed), so such a scan with no record now is not an older scan: it is hidden.
 * A scan this code made (atsScanRequiresOwner) is shown only on that proof: a readable record naming the signed-in
 * account. Every other state (no record yet, a claim abandoned or expired, a record pruned or kept only in another
 * tab's sessionStorage) hides it. Only an older scan, stored before scans carried that mark, shows with no record.
 */
async function storedScanVisibility(scan: Record<string, unknown>, hadRecord = false): Promise<"show" | "hide" | "unknown"> {
  await atsScanClaimSettled(scan);
  if (isAtsScanContested(scan)) return "hide";
  const owner = atsScanOwner(scan);
  if (owner === null) return hadRecord || atsScanRequiresOwner(scan) ? "hide" : "show";
  const { account, signedOut } = await currentAccountState();
  // The session is gone (the check and the refresh were both refused, as after a sign-out in another tab): nobody is
  // signed in, so an account's report is hidden. Any other failure to read it is unknown: not shown on open, not hidden
  // on a re-check.
  if (account === null) return signedOut ? "hide" : "unknown";
  return account === owner ? "show" : "hide";
}
/** How often an open report is re-checked against the signed-in account while the tab is visible. */
const ACCOUNT_RECHECK_MS = 30_000;
const mayShowStoredScan = async (scan: Record<string, unknown>, hadRecord: boolean): Promise<boolean> => (await storedScanVisibility(scan, hadRecord)) === "show";
/** An older scan (stored before scans were marked owner-required) with no record and no claim running: shown as before,
 * with no account check. */
const isOlderScan = (scan: Record<string, unknown>): boolean =>
  !atsScanRequiresOwner(scan) && atsScanOwner(scan) === null && !isAtsScanContested(scan) && !isAtsScanClaimPending(scan);
/** Whether `scan` is the scan the page holds (`held`): the same stamp; two scans stored without one (older ones), the same
 * content. */
function isSameScan(held: Record<string, unknown> | null, scan: Record<string, unknown>): boolean {
  if (!held) return false;
  const stamp = atsScanStamp(scan);
  const heldStamp = atsScanStamp(held);
  if (stamp !== null || heldStamp !== null) return stamp === heldStamp;
  try { return JSON.stringify(held) === JSON.stringify(scan); } catch { return false; }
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
  // The scan this page is for (shown, or held back because it is not the signed-in account's), re-checked when the
  // signed-in account may have changed.
  const pageScan = useRef<Record<string, unknown> | null>(null);
  // Whether pageScan had a record (an owner, or contested) when the page took it up: the re-check never skips it then.
  const pageScanHadRecord = useRef(false);
  /** Notes that pageScan, if it is still `scan`, has a record now (also one a claim wrote after the page took it up). */
  const noteRecord = (scan: Record<string, unknown>) => {
    if (pageScan.current === scan && (atsScanOwner(scan) !== null || isAtsScanContested(scan))) pageScanHadRecord.current = true;
  };
  const ownerCheck = useRef(0);
  // Set while a re-check holds the report back from the signed-in account: work that finishes meanwhile (a rescan
  // started before the account changed) updates the scan but does not show it.
  const heldBack = useRef(false);
  /** Whether the report on screen is `resumeId`'s. Work started for one resume (a rescan) that finishes after the page moved to
   * another resume's report must not become that report; a page that kept showing its report (no scan stored for the new
   * resume_id) still takes it. */
  const isShown = (resumeId: string | undefined): boolean => {
    const shown = pageScan.current?.resume_id;
    return typeof shown !== "string" || shown === resumeId;
  };

  useEffect(() => {
    let live = true;
    let checkingOwner = false;
    const check = ++ownerCheck.current;
    // pageScan is replaced only by a scan found for the new resume_id: when none is stored, the report already shown
    // stays (as before), and so does its re-check.
    try {
      // The scan result is written to a resume-specific key and to the legacy
      // key for backwards compatibility. A reload can lose one storage entry
      // (for example after a quota fallback), so safely recover from the
      // matching legacy payload rather than showing a false "No Report Found".
      // The sidebar's "ATS Scan" restore uses the same lookup (resumeNavMemory.ts).
      const data = findStoredAtsReport(requestedResumeId);

      if (data) {
        const previous = pageScan.current;
        const sameScan = isSameScan(previous, data);
        // The "prior fixes" question, a setup error and the enhancer record the Fix buttons open belong to the report they
        // were raised for.
        if (previous && !sameScan) {
          setPriorFixCount(0);
          setSetupError(null);
          setEnhancedId(null);
        }
        pageScan.current = data;
        pageScanHadRecord.current = false;
        noteRecord(data);
        if (requestedResumeId) {
          // Non-fatal cache recovery; also strips images from reports cached before image stripping existed.
          writeReportCache(`atsAnalysis_${requestedResumeId}`, data);
        }
        // Another account's scan is "No Report Found" (mayShowStoredScan). A scan with no record shows at once, as before;
        // when the account cannot be read even after a token refresh, a scan recorded for an account is not shown.
        if (isOlderScan(data)) {
          heldBack.current = false;
          setReportPayload(data);
        } else {
          checkingOwner = true;
          // A re-check can supersede this check, and one that cannot read the account leaves the screen as it is. So a
          // report of another scan on screen (an earlier resume_id's) goes now, held back until a check shows this scan;
          // the same scan stays as it is (shown, or held back when a check hid it).
          if (!sameScan) {
            heldBack.current = true;
            setReportPayload(null);
          }
          setLoading(true);
          void mayShowStoredScan(data, pageScanHadRecord.current).then((show) => {
            noteRecord(data);
            if (!live || check !== ownerCheck.current) return;
            // Replaces a report shown for an earlier resume_id too, so another account's scan never sits under it.
            heldBack.current = !show;
            setReportPayload(show ? data : null);
            setLoading(false);
          });
        }
      }
    } finally {
      if (!checkingOwner) setLoading(false);
    }
    return () => { live = false; };
  }, [requestedResumeId]);

  // The account can change while the report is open (another tab signs out and signs a different account in on the same
  // cookies, or this page signs in): check the scan again, so a report stays visible only to the account it was made
  // for. A sign-in or sign-out in this page hides it at once; the other signals keep it shown while it is re-checked.
  // An account that cannot be read (offline, a stalled check) is not an account change: the report stays as it is,
  // except after a sign-in or sign-out here. A hidden report comes back when a later check reads its account. Only the
  // newest check counts.
  useEffect(() => {
    let live = true;
    const recheck = (inThisPage: boolean) => {
      const scan = pageScan.current;
      const hadRecord = pageScanHadRecord.current;
      // A scan taken up with a record is re-checked even when its record is gone now (it was replaced): it is hidden then.
      if (!scan || (!hadRecord && isOlderScan(scan))) return;
      const check = ++ownerCheck.current;
      if (inThisPage) {
        heldBack.current = true;
        setReportPayload(null);
        setLoading(true);
      }
      void storedScanVisibility(scan, hadRecord).then((visibility) => {
        noteRecord(scan);
        if (!live || check !== ownerCheck.current) return;
        setLoading(false);
        if (visibility === "unknown" && !inThisPage) return;
        // pageScan, not `scan`: the page may have rewritten the same scan meanwhile (persistReport adds its record).
        heldBack.current = visibility !== "show";
        setReportPayload(visibility === "show" ? pageScan.current : null);
      });
    };
    const stop = onAccountMayHaveChanged(recheck);
    // The cookies change without this tab being told when another window signs a different account in and this tab keeps
    // the focus (a window side by side, a second monitor): none of the signals above fire. Check on a timer while the tab
    // is visible; a scan with no record is skipped by recheck, so only a report that belongs to an account costs a request.
    const timer = setInterval(() => { if (document.visibilityState !== "hidden") recheck(false); }, ACCOUNT_RECHECK_MS);
    return () => { live = false; stop(); clearInterval(timer); };
  }, []);

  // The sidebar records the ATS page when the route changes. A new resume_id on this route is not a route change, so
  // the report records it here (the first one is the sidebar's), and ATS Scan reopens the report the user saw last.
  const recordedResumeId = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const first = recordedResumeId.current === undefined;
    recordedResumeId.current = requestedResumeId;
    if (first) return;
    recordAtsVisit("/atslogin/report", requestedResumeId ? `?resume_id=${encodeURIComponent(requestedResumeId)}` : "");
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

  /** The report on screen was replaced by a newer scan of the same resume: take that scan over, under the account rules. */
  const adoptStoredScan = (data: Record<string, unknown>) => {
    const check = ++ownerCheck.current;
    pageScan.current = data;
    pageScanHadRecord.current = false;
    noteRecord(data);
    setEnhancedId(null);
    setPriorFixCount(0);
    setSetupError(null);
    if (isOlderScan(data)) {
      heldBack.current = false;
      setReportPayload(data);
      return;
    }
    // The old scan on screen has no owner record any more (recording the new scan pruned it), so no account check would
    // look at it again: it is replaced now, and the new scan is shown only to the account it was made for.
    heldBack.current = true;
    setReportPayload(null);
    setLoading(true);
    void mayShowStoredScan(data, pageScanHadRecord.current).then((show) => {
      noteRecord(data);
      if (check !== ownerCheck.current) return;
      heldBack.current = !show;
      setReportPayload(show ? data : null);
      setLoading(false);
    });
  };

  /**
   * `hadRecord`: whether the scan the work started from had a record (an owner, or contested) when it started.
   * Returns "written" (the scan on screen was stored), "replaced" (it had been replaced by a newer scan: the page took that
   * one over, and the caller's work is not for it; also when its record is gone and the page hid it) or "skipped" (not
   * stored: its record is gone, or another report is on screen).
   */
  const persistReport = (payload: Record<string, unknown>, hadRecord = false): "written" | "replaced" | "skipped" => {
    const resumeId = typeof payload.resume_id === "string" ? payload.resume_id : undefined;
    // The scan this payload belongs to may have been replaced while the work ran (another tab scanned the same resume
    // again): recording the new scan pruned the old scan's owner record, and writing the old one back would leave a scan with
    // no owner, shown to any account. A replaced scan is not written.
    const stored = resumeId ? findStoredAtsReport(resumeId) : null;
    if (stored && atsScanStamp(stored) !== atsScanStamp(payload)) {
      if (!isShown(resumeId)) return "skipped";
      adoptStoredScan(stored);
      return "replaced";
    }
    // Its record can also be pruned with nothing stored for the resume now (cleared, then another scan recorded): written
    // back without it, an owned scan would show as an older scan, to any account.
    if ((hadRecord || atsScanRequiresOwner(payload)) && atsScanOwner(payload) === null && !isAtsScanContested(payload)) {
      // Nor does the report on screen stay when it is that scan: no record names it any more, so it would show as an older
      // scan and no account check would look at it. Another scan on screen (another resume's) is left alone.
      if (!isShown(resumeId) || atsScanStamp(pageScan.current) !== atsScanStamp(payload)) return "skipped";
      if (!heldBack.current) toast.error("This report is no longer stored. Please scan the resume again.");
      heldBack.current = true;
      setReportPayload(null);
      return "replaced";
    }
    if (!isShown(resumeId)) {
      // The page is on another resume's report now: keep this scan under its own resume's key only.
      if (resumeId) writeReportCache(`atsAnalysis_${resumeId}`, payload);
      return "skipped";
    }
    // Quota/availability is a cache concern only -- it must never turn a
    // server-confirmed scan into an uncaught error. writeReportCache strips
    // embedded images (as storeAtsAnalysis does) and drops a stale
    // localStorage copy when the fresh write fails.
    writeReportCache("atsAnalysisData", payload);
    if (resumeId) writeReportCache(`atsAnalysis_${resumeId}`, payload);
    pageScan.current = payload; // the scan the account re-check looks at
    noteRecord(payload);
    if (!heldBack.current) setReportPayload(payload);
    return "written";
  };

  /** Find or create the enhancer record for the scanned resume. The user stays on the report. */
  const ensureEnhancedResumeForReport = async (): Promise<{ enhancedResumeId: string; report: Record<string, unknown> }> => {
    const d = reportPayload ?? getStoredReport();
    if (!d) throw new Error("Your ATS report is no longer available. Please scan the resume again.");
    const resumeId = d.resume_id as string | undefined;
    if (!resumeId) throw new Error("The scanned resume ID is missing. Please scan the resume again.");
    // The saved-fixes question belongs on this resume's report only, not on the report the page may have moved to.
    const askPriorFixes = (count: number) => { if (isShown(resumeId)) setPriorFixCount(count); };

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
      askPriorFixes(priorFixesAsked(enhancedResumeId, d) ? 0 : savedFixCount);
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
    askPriorFixes(await countAppliedFixes(response, result.enhanced_resume_id));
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
    const hadRecord = atsScanOwner(d) !== null || isAtsScanContested(d);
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
        const count = await countAppliedFixes(response, result.enhanced_resume_id);
        setPriorFixCount(isShown(resumeId) ? Math.max(1, count) : 0); // asked again only on this resume's report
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
      const outcome = persistReport({ ...withoutProjection(d), ...response, ...responseSignals(response), target_role: response.target_role ?? d.target_role, enhanced_resume_id: result.enhanced_resume_id, enhanced_resume: sourceData }, hadRecord);
      // Not for a report the page replaced or hid (persistReport): that scan is no longer on screen.
      if (outcome !== "replaced") markPriorFixesAsked(result.enhanced_resume_id, d);
      // The question about the old fixes is answered whichever report is on screen now: left open it would offer "Start
      // fresh" for the report the page moved to. The enhancer record is for the report this rescan was run for.
      setPriorFixCount(0);
      setSetupError(null);
      if (outcome !== "replaced" && isShown(resumeId)) setEnhancedId(result.enhanced_resume_id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not scan the original resume again.";
      // On another resume's report the error and the open question are not that report's: the error would hold back its
      // enhancer setup, and "Start fresh" would rescan that resume.
      if (isShown(resumeId)) setSetupError(message);
      else { setPriorFixCount(0); toast.error(message); }
    } finally {
      setRescanning(false);
    }
  };

  // Prepare/reuse the enhancer record once, so the Fix buttons have somewhere to go.
  useEffect(() => {
    if (!reportPayload || enhancedId || setupError) return;
    let active = true;
    const hadRecord = atsScanOwner(reportPayload) !== null || isAtsScanContested(reportPayload);
    ensureEnhancedResumeForReport()
      .then(({ enhancedResumeId, report }) => {
        if (!active) return; // the shown report changed meanwhile (this effect reruns for it)
        // Persist here, in the same batch as setEnhancedId: calling
        // setReportPayload inside the setup itself re-triggered this effect
        // before the ID was set (an endless loop under React act()).
        // "replaced" also when its record is gone and the page hid it: no enhancer record for it either.
        if (persistReport(report, hadRecord) === "replaced") return; // the page took the newer scan over and prepares it afresh
        // The page may have moved to another resume's report (its owner check still running): this record is not its.
        if (isShown(typeof report.resume_id === "string" ? report.resume_id : undefined)) setEnhancedId(enhancedResumeId);
      })
      .catch((error) => {
        // Not on another resume's report (its owner check still running): it would hold back that report's own setup.
        if (active && isShown(typeof reportPayload.resume_id === "string" ? reportPayload.resume_id : undefined)) {
          setSetupError(error instanceof Error ? error.message : "Could not prepare the enhancer.");
        }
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
