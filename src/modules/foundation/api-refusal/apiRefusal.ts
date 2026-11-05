/**
 * The API refusal protocol for a college-disabled engine feature (moved
 * unchanged from src/lib/collegeFeatures.ts, Stage 3 P2a-4 S2, AB#3124).
 *
 * careerbot-api refuses an engine start with 403
 * `details.error === "COLLEGE_FEATURE_DISABLED"`; the http client (foundation)
 * reads it and announces it as the window event below, which the college UI
 * listens to. Owner-approved exception to R3 (2026-11-05): foundation knows
 * this one API error contract and nothing else of the college feature code.
 * Design: WEB_SESSION_ADAPTER_DESIGN.md section 2.2.
 */
export const COLLEGE_FEATURE_DISABLED = 'COLLEGE_FEATURE_DISABLED';

/** Features that are an engine a student starts. Same list as the API's
 *  ENGINE_FEATURES; the other switchable keys (resume_tools, job_matching,
 *  rankings) are not enforced on an engine today. */
export const ENGINE_FEATURES = [
  'mock_test',
  'coding_test',
  'mock_interview',
  'english_assessment',
] as const;

export type EngineFeature = (typeof ENGINE_FEATURES)[number];

export function isEngineFeature(value: unknown): value is EngineFeature {
  return typeof value === 'string' && (ENGINE_FEATURES as readonly string[]).includes(value);
}

// ── the API refusal ─────────────────────────────────────────────

/**
 * The feature named by a COLLEGE_FEATURE_DISABLED refusal, or null.
 *
 * Reads the axios error as it leaves careerbot-api's global handler:
 *   { success: false, error: { error_code: "HTTP_403",
 *       details: { error: "COLLEGE_FEATURE_DISABLED", feature, reason } } }
 */
export function collegeFeatureFromError(err: unknown): EngineFeature | null {
  const response = (err as { response?: { status?: number; data?: unknown } } | null)?.response;
  if (!response || response.status !== 403) return null;
  const data = response.data as { error?: { details?: { error?: unknown; feature?: unknown } } } | null;
  const details = data?.error?.details;
  if (!details || details.error !== COLLEGE_FEATURE_DISABLED) return null;
  return isEngineFeature(details.feature) ? details.feature : null;
}

const REFUSED_EVENT = 'careerbot-college-feature-refused';

/** Announce that the API refused a feature for this student. */
export function notifyCollegeFeatureRefused(feature: EngineFeature): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<EngineFeature>(REFUSED_EVENT, { detail: feature }));
}

export function onCollegeFeatureRefused(handler: (feature: EngineFeature) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (e: Event) => {
    const feature = (e as CustomEvent<unknown>).detail;
    if (isEngineFeature(feature)) handler(feature);
  };
  window.addEventListener(REFUSED_EVENT, listener);
  return () => window.removeEventListener(REFUSED_EVENT, listener);
}
