import { isAuthenticated } from "@/modules/foundation/auth/doors/isAuthenticated";
import { getCorrelationId } from "@/modules/foundation/tracing/doors/correlationId";
import { logApiRequest, logApiResponse, logApiError } from "@/modules/foundation/tracing";
import { enhanceResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { getResume } from "@/modules/candidate-features/resume-core/doors/parserApi";
import { apiErrorCode, TARGET_ROLE_REQUIRED } from "@/modules/foundation/utils/doors/apiErrorCode";
import { cleanTargetRole, resolveTargetRole } from "@/modules/candidate-features/resume-core/doors/targetRole";
import { PROJECTION_KEYS } from "@/modules/candidate-features/enhancer/doors/aiScanResponse";
import { isNetworkFetchFailure, NETWORK_FAILURE_MESSAGE } from "@/modules/candidate-features/ats/networkError";
import { ATS_SCAN_OWNER_REQUIRED, keepAtsScanRecordWithScan, readAtsAnalysis } from "@/modules/candidate-features/ats/store/atsAnalysisStore";

/**
 * No role anywhere on the resume: the caller asks the user for one (the API requires it, as careerbot-ai does).
 * The parse that was already done travels with the error, so the scan can go on from it once the role is typed.
 */
const targetRoleRequired = (parsed?: unknown) => Object.assign(
  new Error("We could not tell which role to score your resume for. Open ATS Scan, enter the role you are targeting and try again."),
  { code: TARGET_ROLE_REQUIRED, parsed },
);

// Same-origin build (NEXT_PUBLIC_BASE_URL=/api/v1): '' so requests go to the
// page's own address -- the only host a college address's sign-in cookies are
// sent to. Otherwise the fixed backend address, as before.
function apiBase(): string {
  return process.env.NEXT_PUBLIC_BASE_URL === '/api/v1'
    ? ''
    : process.env.NEXT_PUBLIC_SERVER_URL || '';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// Parser responses can contain an extracted profile picture as a data URL or
// a large base64 string. The ATS report uses the authenticated preview endpoint
// for rendering, so binary image data must not be duplicated into browser
// storage (doing so can exceed the ~5 MB localStorage quota after a successful
// backend/AI response and incorrectly surface as a parsing failure).
export function withoutEmbeddedImages(value: unknown, key = ""): unknown {
  const imageKey = /(?:^|_)(?:profile_?)?(?:picture|photo|image|avatar|thumbnail)(?:_|$)|base64|binary/i.test(key);
  if (typeof value === "string") {
    if (
      value.startsWith("data:image/") ||
      (imageKey && value.length > 2048) ||
      value.length > 128 * 1024
    ) return undefined;
    return value;
  }
  if (Array.isArray(value)) {
    if (imageKey && value.length > 256 && value.every(item => typeof item === "number")) return undefined;
    return value.map(item => withoutEmbeddedImages(item)).filter(item => item !== undefined);
  }
  if (!isObject(value)) return value;

  const cleaned: Record<string, unknown> = {};
  for (const [childKey, childValue] of Object.entries(value)) {
    const normalized = withoutEmbeddedImages(childValue, childKey);
    if (normalized !== undefined) cleaned[childKey] = normalized;
  }
  return cleaned;
}

export function storeAtsAnalysis(key: string, payload: unknown): void {
  const serialized = JSON.stringify(withoutEmbeddedImages(payload));
  try {
    localStorage.setItem(key, serialized);
  } catch {
    // Storage availability/quota is a cache concern and must never turn a
    // successful parse + ATS analysis into a frontend processing failure.
    // First, write to sessionStorage. Then aggressively clear localStorage so
    // stale data doesn't shadow the fresh sessionStorage copy when readers
    // check localStorage first.
    let sessionStorageOk = false;
    try {
      sessionStorage.setItem(key, serialized);
      sessionStorageOk = true;
    } catch { /* non-fatal — reader still has localStorage as stale fallback */ }

    // Only clear localStorage after confirming sessionStorage worked, so we
    // don't lose all copies if both storages are unavailable.
    if (sessionStorageOk) {
      try { localStorage.removeItem(key); } catch { /* non-fatal */ }
    }
  }
  // A rewrite of a scan whose owner this tab could keep only in sessionStorage must not leave it shared, ownerless.
  keepAtsScanRecordWithScan(payload);
}

// readAtsAnalysis (localStorage first, then the quota fallback) lives in lib/atsAnalysisStore.ts, next to the
// report lookup the sidebar shares with the report page; re-exported here for its existing importers.
export { readAtsAnalysis };

/** The mode every ATS scan is made in, and the mark a stored scan carries so an older one is not reused as this one. */
const SCAN_MODE = "manual" as const;

/**
 * The server's projection of the score (current score, points possible ...) and its estimate of the score after the
 * fixes, as the scan payload stores them, so the report shows that number instead of guessing one from the points.
 * The estimate is kept only when it makes sense (between the current score and 100), under the one name the report
 * reads; a raw value that does not make sense is left out.
 */
function storedScoreProjection(
  enhanceResult: Record<string, unknown>,
  atsDisplay: Record<string, unknown>,
  atsBreakdown: Record<string, unknown>,
  finalScore: number,
): Record<string, unknown> {
  const projection = Object.fromEntries(
    PROJECTION_KEYS
      .filter((key) => key !== "estimated_score_after_fixes" && Object.prototype.hasOwnProperty.call(enhanceResult, key))
      .map((key) => [key, enhanceResult[key]])
  );
  const estimatedScore = [
    enhanceResult.estimated_score_after_fixes,
    enhanceResult.estimated_after_fixes,
    enhanceResult.projected_score,
    enhanceResult.potential_score,
    enhanceResult.score_after_fixes,
    enhanceResult.post_fix_score,
    atsDisplay.estimated_score_after_fixes,
    atsDisplay.estimated_after_fixes,
    atsDisplay.projected_score,
    atsBreakdown.estimated_score_after_fixes,
  ]
    // Number(null) and Number("") are 0: an absent estimate must not pass as one when the score is 0.
    .map(value => (typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN))
    .find(value => Number.isFinite(value) && value >= finalScore && value <= 100);
  return estimatedScore !== undefined ? { ...projection, estimated_score_after_fixes: estimatedScore } : projection;
}

function hasScoreProjectionContract(value: unknown): boolean {
  if (!isObject(value)) return false;
  const candidates = [value, value.ats_score, value.ats_breakdown, value.ats_display, value.enhancer_state];
  return candidates.some((candidate) => isObject(candidate) && (
    Object.prototype.hasOwnProperty.call(candidate, "score_status") ||
    Object.prototype.hasOwnProperty.call(candidate, "estimated_score_after_fixes")
  ));
}
const SERVER_ERROR_PATTERN = /internal server error|status code 500|http 500/i;
// careerbot-api returns 5xx failures as a JSON envelope
// {"success":false,"error":{"message","error_code",...}} (app/core/exception_handler.py).
// Its catch-all handler uses INTERNAL_SERVER_ERROR and the enhance endpoint's
// catch-all uses SERVER_ERROR; neither contains the plain-text phrases above.
const SERVER_ERROR_CODES = new Set(["INTERNAL_SERVER_ERROR", "SERVER_ERROR"]);

function isServerFailure(err: unknown): boolean {
  const status = isObject(err) ? err.status : undefined;
  if (typeof status === "number" && status >= 500) return true;

  const message = (err as { message?: string })?.message ?? String(err);
  if (SERVER_ERROR_PATTERN.test(message)) return true;
  try {
    const body: unknown = JSON.parse(message);
    const code = isObject(body) && isObject(body.error) ? body.error.error_code : undefined;
    return typeof code === "string" && (SERVER_ERROR_CODES.has(code) || /^HTTP_5\d\d$/.test(code));
  } catch {
    return false;
  }
}
const PARSE_SERVER_ERROR_MESSAGE =
  "We could not read your resume right now. Please try again in a moment. If the problem continues, contact support with the time of this attempt.";
const ENHANCE_SERVER_ERROR_MESSAGE =
  "ATS analysis could not be completed after your resume was parsed. Please try again in a moment. If the problem continues, contact support with the time of this attempt.";
const SCANNED_RESUME_MESSAGE =
  "This appears to be a scanned or image-based resume. Please upload a PDF or DOCX with selectable text.";

function parserFailureMessage(parsed: unknown): string | null {
  if (!isObject(parsed)) return "The resume parser returned an invalid response. Please upload the file again.";

  const parsedData = isObject(parsed.parsed_data) ? parsed.parsed_data : null;
  const needsOcr = parsed.ocr_needed === true || parsedData?.ocr_needed === true;
  // Only error fields count as details. `message` on a response without an
  // error is usually a success note ("Resume parsed successfully").
  const details = [parsedData?.error, parsed.error]
    .find((value): value is string => typeof value === "string" && value.trim().length > 0);

  if (needsOcr) {
    // The backend text is diagnostic (e.g. raw JSON); users get the friendly copy.
    if (details) logApiError("POST", "parse_resume", new Error(details));
    return SCANNED_RESUME_MESSAGE;
  }

  const resumeId = parsed.resume_id;
  if (typeof resumeId !== "string" || !resumeId.trim()) {
    return details ?? "Your resume could not be prepared for ATS analysis because the parser did not return a resume ID. Please upload the file again.";
  }

  return null;
}

/* ------------------------------------------------------
   STEP 1 — Upload + Parse Resume
------------------------------------------------------ */
export const parseResume = async (file: File) => {
  if (!(await isAuthenticated())) throw new Error("Not authenticated");

  const correlationId = getCorrelationId();
  const formData = new FormData();
  formData.append("file", file);

  const url = `${apiBase()}/api/v1/parser/parse_resume/`;
  logApiRequest('POST', url, { fileName: file.name, fileSize: file.size });

  try {
    const response = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: {
        ...(correlationId && { 'X-Correlation-ID': correlationId }),
      },
      body: formData,
    });

    const traceId = response.headers.get('x-trace-id');
    logApiResponse('POST', url, response.status, traceId || undefined);

    if (!response.ok) {
      const text = await response.text();
      try {
        const body = JSON.parse(text);

        // Detect common backend parser responses that indicate an image/scanned PDF
        const backendMessage =
          body?.error?.message || body?.message || JSON.stringify(body);

        const lower = String(backendMessage).toLowerCase();

        if (
          lower.includes("image") ||
          lower.includes("scann") ||
          lower.includes("ocr") ||
          lower.includes("large images") ||
          (body?.error && body?.error?.code === "UNPROCESSABLEABLE_ENTITY")
        ) {
          // Return a normalized parsed response indicating OCR is needed.
          return {
            parsed_data: { ocr_needed: true, error: backendMessage },
          };
        }
      } catch {
        // ignore JSON parse errors and fall through to throwing raw text
      }

      // Keep the HTTP status so callers can classify 5xx failures even when
      // the body is careerbot-api's JSON envelope rather than plain text.
      throw Object.assign(new Error(text), { status: response.status });
    }
    return response.json();
  } catch (error) {
    logApiError('POST', url, error);
    throw error;
  }
};

/* ------------------------------------------------------
   STEP 2 — Clear Cache for a Resume
------------------------------------------------------ */
export const clearCacheForResume = async (resumeId: string) => {
  const response = await fetch(
    `${apiBase()}/api/v1/parser/clear-cache/${resumeId}`,
    {
      method: "DELETE",
      credentials: "include",
    }
  );

  if (!response.ok) {
    throw new Error("Failed to clear cache");
  }
};

/* ------------------------------------------------------
   STEP 3 — Complete Resume → ATS Flow
   Step 1: POST /parser/parse_resume/ → resume_id + parsed_data
   Step 2: POST /resume/enhance       → enhancer_state.ats_breakdown (ATS score)
------------------------------------------------------ */
/** The real stages of a scan, reported as each one starts. */
export type ScanStage = "parsing" | "scoring" | "finishing";

export interface ScanOptions {
  /** Role to score the resume for. Needed when the resume names none (e.g. a fresher with no headline). */
  targetRole?: string;
  /**
   * The parse of this same file from an earlier attempt (returned with `target_role_required`): the scan goes on
   * from it, so asking for a role does not upload and parse the file a second time.
   */
  parsed?: Awaited<ReturnType<typeof parseResume>>;
  onStage?: (stage: ScanStage) => void;
}

export const processResumeComplete = async (file: File, options: ScanOptions = {}) => {
  const { targetRole, onStage } = options;
  try {
    // Step 1: Parse Resume (skipped when an earlier attempt on this file already did it)
    let parsed = options.parsed;
    if (!parsed) {
      onStage?.("parsing");
      try {
        parsed = await parseResume(file);
      } catch (parseErr) {
        const parseMessage = (parseErr as { message?: string })?.message ?? String(parseErr);
        // No HTTP answer at all (the browser's bare "Failed to fetch"): say what to try, not the browser's text.
        throw new Error(
          isServerFailure(parseErr) ? PARSE_SERVER_ERROR_MESSAGE
            : isNetworkFetchFailure(parseErr) ? NETWORK_FAILURE_MESSAGE
              : parseMessage,
        );
      }
      const parserError = parserFailureMessage(parsed);
      if (parserError) throw new Error(parserError);
    }

    const resumeId = parsed.resume_id;
    const parsedData = parsed?.parsed_data ?? {};

    // If the parser served this file from cache, check whether we already
    // have the full enhancement result stored locally — if so, skip the
    // enhance + getResume calls entirely (no credits charged).
    if (parsed.cache_hit && resumeId) {
      const localKey = `atsAnalysis_${resumeId}`;

      // Reusing a stored scan is still a new scan of this file as far as the report is concerned: stamp it, and keep
      // the stamp where the report reads it. The report asks about earlier fixes once per scan (keyed by
      // `scanned_at`), so a re-upload of the same file must not look like the scan it already asked about.
      // A role the user typed for this scan decides: a stored scan made for another role is not it.
      const wantedRole = cleanTargetRole(targetRole)?.toLowerCase();
      const madeForWantedRole = (payload: { target_role?: unknown }) =>
        !wantedRole || cleanTargetRole(payload.target_role)?.toLowerCase() === wantedRole;

      // A scan stored before scans were made in manual mode (no `scan_mode`) was made in auto mode: it has fixes applied
      // to the resume that this scan would not apply. Scan again (the server's cache makes that free) instead of reusing it.
      const madeInScanMode = (payload: { scan_mode?: unknown }) => payload.scan_mode === SCAN_MODE;

      const reuseStored = <T extends object>(payload: T) => {
        const reused = { ...payload, scanned_at: new Date().toISOString(), [ATS_SCAN_OWNER_REQUIRED]: true };
        storeAtsAnalysis(localKey, reused);
        storeAtsAnalysis("atsAnalysisData", reused);
        return { success: true as const, ...reused };
      };

      // Check resume-specific key first
      const cached = readAtsAnalysis(localKey);
      if (cached) {
        try {
          const cachedPayload = JSON.parse(cached);
          // Old local payloads do not contain the backend projection contract, and older ones still were made in
          // auto mode. Force one fresh enhancement for those.
          if (hasScoreProjectionContract(cachedPayload) && madeInScanMode(cachedPayload) && madeForWantedRole(cachedPayload)) return reuseStored(cachedPayload);
        } catch { /* corrupted — fall through */ }
      }

      // Fallback: check the legacy "atsAnalysisData" key — if it belongs to
      // this same resume_id, reuse it and migrate it to the new key.
      const legacy = readAtsAnalysis("atsAnalysisData");
      if (legacy) {
        try {
          const legacyPayload = JSON.parse(legacy);
          if (legacyPayload.resume_id === resumeId && hasScoreProjectionContract(legacyPayload) && madeInScanMode(legacyPayload) && madeForWantedRole(legacyPayload)) return reuseStored(legacyPayload);
        } catch { /* fall through to fresh analysis */ }
      }
    }

    // Step 2: Enhance — now also returns the ATS breakdown
    let enhanceResult;
    const role = cleanTargetRole(targetRole) || resolveTargetRole(parsedData);
    if (!role) throw targetRoleRequired(parsed);
    onStage?.("scoring");
    try {
      enhanceResult = await enhanceResume({
        resume_id: resumeId,
        // Manual mode: the scan only scores the resume. It applies no fix; the report lists them and the user chooses.
        mode: SCAN_MODE,
        target_role: role,
      });
    } catch (enhanceErr) {
      const enhanceMessage = (enhanceErr as { message?: string })?.message ?? String(enhanceErr);
      const failure = new Error(isServerFailure(enhanceErr) ? ENHANCE_SERVER_ERROR_MESSAGE : enhanceMessage) as Error & { code?: string };
      failure.code = apiErrorCode(enhanceErr);
      throw failure;
    }
    onStage?.("finishing");
    if (!enhanceResult || enhanceResult.success === false) {
      throw new Error("ATS analysis could not be completed after your resume was parsed. Please try again.");
    }
    const atsBreakdown = enhanceResult.enhancer_state?.ats_breakdown ?? {};
    const atsDisplay = enhanceResult.ats_display;
    const enhancedResumeId = enhanceResult.enhanced_resume_id ?? null;
    const enhancedResume =
      enhanceResult.enhanced_resume ||
      enhanceResult.enhancer_state?.resume ||
      null;

    // Step 3: Fetch full resume from MongoDB (has all sections after LLM enhancement)
    let resumeData: Record<string, unknown> | null = null;
    try {
      resumeData = await getResume(resumeId) as Record<string, unknown>;
    } catch { /* non-fatal — fallback to parsed_data */ }

    // Prefer ats_display.score (new format), fall back to ats_breakdown fields (legacy)
    const atsBreakdownRec = atsBreakdown as Record<string, unknown>;
    const atsDisplayRec = (atsDisplay ?? {}) as Record<string, unknown>;
    const enhanceResultRec = enhanceResult as unknown as Record<string, unknown>;
    const finalScore: number = Number(
      atsDisplay?.score ??
      atsBreakdownRec.FinalScore ??
      atsBreakdownRec.Percentage ??
      atsBreakdownRec.overall_score ??
      atsBreakdownRec.final_score ??
      atsBreakdownRec.percentage ??
      atsBreakdownRec.score ??
      atsBreakdownRec.TotalScore ??
      0
    );

    const payload = {
      resume_id: resumeId,
      enhanced_resume_id: enhancedResumeId,
      target_role: role,
      scan_mode: SCAN_MODE,                     // a stored scan made in another mode (an older one) is not reused as this one
      scanned_at: new Date().toISOString(),     // tells one scan from another (the report asks about earlier fixes once per scan)
      // Shown only to the account its owner record names (startAtsScanClaim); hidden while it has none.
      [ATS_SCAN_OWNER_REQUIRED]: true,
      ats_breakdown_id: null,
      parsed_data: parsedData,
      resume_data: resumeData,        // full MongoDB doc — most complete source
      enhanced_resume: enhancedResume,
      ats_score: atsBreakdown,
      ats_display: atsDisplay || null,
      // The fixes the scan applied for the user, so the report can say what changed.
      applied_fixes: Array.isArray(enhanceResultRec.applied_fixes) ? enhanceResultRec.applied_fixes : [],
      ...storedScoreProjection(enhanceResultRec, atsDisplayRec, atsBreakdownRec, finalScore),
      finalWeightedScore: finalScore,
      missingFields: [],
      scanned_pdf: false,
    };

    // Store under a resume-specific key so future cache hits can skip enhance
    if (resumeId) {
      storeAtsAnalysis(`atsAnalysis_${resumeId}`, payload);
    }
    storeAtsAnalysis("atsAnalysisData", payload);

    return { success: true as const, ...payload };
  } catch (err: unknown) {
    let message = (err as { message?: string })?.message ?? String(err);

    // Detect and normalize credit/quota errors
    const lowerMsg = message.toLowerCase();
    if (lowerMsg.includes("credit") ||
        lowerMsg.includes("quota") ||
        lowerMsg.includes("insufficient") ||
        lowerMsg.includes("limit exceeded") ||
        lowerMsg.includes("payment required") ||
        lowerMsg.includes("402")) {
      message = "You don't have enough credits to analyze this resume. Please upgrade your plan or purchase credits.";
    } else if (isNetworkFetchFailure(err)) {
      message = NETWORK_FAILURE_MESSAGE;
    }

    return {
      success: false as const,
      error: message,
      code: (err as { code?: string } | null)?.code,
      parsed: (err as { parsed?: Awaited<ReturnType<typeof parseResume>> } | null)?.parsed,   // lets the caller go on from it
    };
  }
};

/* ------------------------------------------------------
   Dashboard ATS step — enhance only (resume already parsed in step 1)
   Returns the final ATS score and the scan it stored, and caches the
   result so /atslogin/report can reuse it without a second enhance call.
   The caller records the owner of `scan` itself (startAtsScanClaim): read
   back from storage, the entry can already be another tab's scan.
------------------------------------------------------ */
export const runAtsScan = async (resumeId: string, targetRole?: string) => {
  let role = cleanTargetRole(targetRole);
  // A failed read (session, network) is reported as it is: only a resume that names no role asks for one.
  if (!role) role = resolveTargetRole(await getResume(resumeId));
  if (!role) throw targetRoleRequired();
  const enhanceResult = await enhanceResume({ resume_id: resumeId, mode: SCAN_MODE, target_role: role });
  const atsBreakdown = enhanceResult.enhancer_state?.ats_breakdown ?? {};
  const atsDisplay = enhanceResult.ats_display;
  const atsBreakdownRec = atsBreakdown as Record<string, unknown>;

  const finalScore: number = Number(
    atsDisplay?.score ??
    atsBreakdownRec.FinalScore ??
    atsBreakdownRec.Percentage ??
    atsBreakdownRec.overall_score ??
    atsBreakdownRec.final_score ??
    atsBreakdownRec.percentage ??
    atsBreakdownRec.score ??
    atsBreakdownRec.TotalScore ??
    0
  );

  const payload = {
    resume_id: resumeId,
    enhanced_resume_id: enhanceResult.enhanced_resume_id ?? null,
    target_role: role,
    scan_mode: SCAN_MODE,
    scanned_at: new Date().toISOString(),
    [ATS_SCAN_OWNER_REQUIRED]: true, // shown only to the account its owner record names (startAtsScanClaim)
    ats_breakdown_id: null,
    parsed_data: {},
    resume_data: null,
    // The fixes the scan applied for the user, so the report can say what changed.
    applied_fixes: Array.isArray((enhanceResult as { applied_fixes?: unknown }).applied_fixes) ? (enhanceResult as { applied_fixes: unknown[] }).applied_fixes : [],
    ...storedScoreProjection(
      enhanceResult as unknown as Record<string, unknown>,
      (atsDisplay ?? {}) as Record<string, unknown>,
      atsBreakdownRec,
      finalScore,
    ),
    enhanced_resume: enhanceResult.enhanced_resume || enhanceResult.enhancer_state?.resume || null,
    ats_score: atsBreakdown,
    ats_display: atsDisplay || null,
    finalWeightedScore: finalScore,
    missingFields: [],
    scanned_pdf: false,
  };

  storeAtsAnalysis(`atsAnalysis_${resumeId}`, payload);
  storeAtsAnalysis("atsAnalysisData", payload);

  return { score: finalScore, scan: payload };
};

/* ------------------------------------------------------
   Additional resume utilities used by dashboard and preview
------------------------------------------------------ */
export interface ResumeResponse {
  id: string;
  personalInfo?: { name?: string } | null;
  work_experience?: Array<{ role?: string }> | null;
  builder_score?: { score?: number } | null;
  updatedAt?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export const getAllResumes = async (): Promise<ResumeResponse[]> => {
  const response = await fetch(`${apiBase()}/api/v1/resumes/`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) throw new Error(await response.text());
  return response.json();
};

export const downloadResume = async (
  resumeId: string,
  format: "pdf" | "docx" | "doc" = "pdf"
): Promise<Blob> => {
  // Normalize format: frontend may send 'doc' from UI, backend expects 'docx'
  const requestedFormat = format === "doc" ? "docx" : format;

  // Use parser download endpoint (backend route): /api/v1/parser/download/{resume_id}?format={pdf|docx}
  const response = await fetch(
    `${apiBase()}/api/v1/parser/download/${resumeId}?format=${requestedFormat}`,
    {
      method: "GET",
      credentials: "include",
    }
  );

  if (!response.ok) throw new Error(await response.text());
  return response.blob();
};
