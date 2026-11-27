/* eslint-disable @typescript-eslint/no-explicit-any, prefer-const -- AB#3546: pre-existing lint debt of the moved file (49 any, 1 prefer-const); the CI new-error gate sees a moved file as new, so the debt is silenced here, not fixed (Stage 5) */
import { httpClient } from '@/modules/foundation/http/doors/http';
import { SECTION_CONFIG, sectionConfigFor, SUBCATEGORY_TO_DB_TOPIC } from '@/modules/candidate-features/practice/mockTestConstants';
import { getExcludeQuestionIds } from '@/modules/candidate-features/practice/seenQuestionIds';

export interface MockTestCompany {
  id?: string;
  name?: string;
  company_id?: string;
  company_name?: string;
  rating?: number;
  categories?: string[];
  questions?: number;
  total_questions?: number;
  duration?: number;
  total_duration_minutes?: number;
  // Not a strict 'Easy' | 'Medium' | 'Hard' union: the API sends this
  // lowercase in practice, which callers normalise themselves (see
  // mock-test/browse/page.tsx's case-insensitive match against it).
  difficulty?: string;
  attempts?: number;
  attempts_count?: number;
  total_attempts?: number;
  description?: string;
  config?: Record<string, any>;
  sections?: MockTestSection[];
}

export interface MockTestSection {
  section_id: string;
  section_name: string;
  duration_minutes: number;
  question_count: number;
}

export interface MockTestSession {
  session_id: string;
  company_name: string | null;
  sections: MockTestSection[];
  expires_at: string;
}

export interface ApiQuestion {
  id: string | number;
  text: string;
  options: string[];
}

export const getMockTestCompanies = async (): Promise<MockTestCompany[]> => {
  try {
    const response = await httpClient.get<any>('/mock-test/companies');


    // Handle different response formats
    let companies: MockTestCompany[] = [];

    if (Array.isArray(response.data)) {
      companies = response.data;
    } else if (Array.isArray(response.data?.data)) {
      companies = response.data.data;
    } else if (response.data?.companies && Array.isArray(response.data.companies)) {
      companies = response.data.companies;
    }


    console.log('[getMockTestCompanies] raw:', JSON.stringify(companies, null, 2));
    return companies;
  } catch (err: any) {
    throw err;
  }
};

/**
 * GET /mock-test/companies/attempts — {company_id: attempts} for the signed-in
 * user, keyed by whatever company_template_id generateMockTest actually sent.
 *
 * The seeded templates' own company_id can differ from the short slug the
 * frontend uses everywhere else (e.g. "tcs_nqt" vs "tcs"), which the list
 * endpoint's own embedded attempts_count is keyed by — so that field can read
 * 0 for a company whose template id doesn't match what was actually sent at
 * generate time, even once genuinely attempted. This endpoint is keyed by the
 * real sent id instead, so it is the reliable source for a card's count.
 */
export const getCompanyAttempts = async (): Promise<Record<string, number>> => {
  try {
    const response = await httpClient.get<{ attempts?: Record<string, number> }>(
      '/mock-test/companies/attempts',
    );
    return response.data?.attempts ?? {};
  } catch {
    // Advisory only — a failed fetch here should not block the companies list
    // from rendering; callers fall back to the list's own attempts_count.
    return {};
  }
};

export const getMockTestCompanyById = async (companyId: string): Promise<any> => {
  try {
    const response = await httpClient.get<any>(`/mock-test/companies/${companyId}`);


    // Handle different response formats
    let companyData: any;

    if (response.data?.data) {
      companyData = response.data.data;
    } else if (response.data?.company) {
      companyData = response.data.company;
    } else {
      companyData = response.data;
    }

    return companyData;
  } catch (err: any) {
    throw err;
  }
};

// Upper bound on `count` for one /mock-test/generate call — at least the
// biggest SECTION_CONFIG entry (or a section gets quietly trimmed back down),
// capped at the backend's own limit (GenerateTestRequest: count <= 100) so a
// future SECTION_CONFIG value above that doesn't just 422 at generate time.
export const MAX_QUESTIONS_PER_GENERATE = Math.min(
  100,
  Math.max(...Object.values(SECTION_CONFIG).map(s => s.questions)),
);

// Backend rejects exclude_question_ids with > 50 items
// ("VALIDATION_ERROR: exclude_question_ids cannot exceed 50 items").
// Belt-and-braces cap: keeps stale localStorage contents from older
// versions (which stored up to 800 IDs) from breaking the request.
const MAX_EXCLUDE_IDS = 50;

// careerbot-api GenerateTestRequest.company_template_id: max_length=50,
// pattern ^[A-Za-z0-9_-]+$.
const COMPANY_TEMPLATE_ID_RE = /^[A-Za-z0-9_-]{1,50}$/;

// True for careerbot-api's 422 validation body (platform/errors/
// exception_handler.py: error.validation_errors, mirrored under
// error.details) when company_template_id is the ONLY field it names: an api
// without the field (before #727, extra='forbid') or one that refuses its
// value. Any other 422, or one that names another field too, is not this.
const rejectsOnlyCompanyTemplateId = (err: unknown): boolean => {
  interface ValidationEntry { field?: unknown }
  interface ValidationBody {
    error?: { validation_errors?: ValidationEntry[]; details?: { validation_errors?: ValidationEntry[] } };
  }
  const e = err as { response?: { status?: number; data?: ValidationBody } };
  if (e?.response?.status !== 422) return false;
  const apiError = e.response.data?.error;
  const entries = apiError?.validation_errors ?? apiError?.details?.validation_errors;
  return Array.isArray(entries) && entries.length > 0
    && entries.every((v) => v?.field === 'company_template_id');
};

const limitExcludeIds = (ids: string[]): string[] =>
  ids.length <= MAX_EXCLUDE_IDS ? ids : ids.slice(-MAX_EXCLUDE_IDS);

export interface MockTestApiError {
  /** Human-readable text that is always safe to render directly in the UI. */
  message: string;
  /** True when the request was rejected for lack of credits (HTTP 402). */
  insufficientCredits: boolean;
  creditsRequired?: number;
  creditsRemaining?: number;
}

/**
 * Normalise an error from any /mock-test endpoint into something renderable.
 *
 * The backend wraps every failure as
 *   { success: false, error: { message, error_code, details } }
 * so the old `data.detail ?? data.message ?? data.error` fallback chain fell
 * through to `data.error` — an OBJECT — and rendered as "[object Object]".
 * That turned a plain out-of-credits 402 into what looked like a generation
 * failure, which is why "custom test is not generating" was reported.
 */
export const parseMockTestError = (err: unknown): MockTestApiError => {
  interface ErrorDetails {
    error?: string;
    message?: string;
    credits_required?: number;
    credits_remaining?: number;
  }
  interface ErrorEnvelope {
    message?: string;
    error_code?: string;
    details?: ErrorDetails;
  }
  interface ErrorBody {
    error?: ErrorEnvelope | string;
    detail?: string;
    message?: string;
  }
  const e = err as { response?: { status?: number; data?: ErrorBody }; message?: string };
  const status = e?.response?.status;
  const data   = e?.response?.data;

  // `error` is the structured envelope on most routes, but a bare string on a few.
  const rawError   = data?.error;
  const structured = rawError && typeof rawError === 'object' ? rawError : null;
  const details    = structured?.details;

  const insufficientCredits =
    status === 402 ||
    structured?.error_code === 'HTTP_402' ||
    details?.error === 'INSUFFICIENT_CREDITS';

  const creditsRequired  = typeof details?.credits_required  === 'number' ? details.credits_required  : undefined;
  const creditsRemaining = typeof details?.credits_remaining === 'number' ? details.credits_remaining : undefined;

  if (insufficientCredits) {
    const balance = creditsRequired != null && creditsRemaining != null
      ? ` This test needs ${creditsRequired} credits and you have ${creditsRemaining}.`
      : '';
    return {
      message: `Not enough credits to start this test.${balance}`,
      insufficientCredits: true,
      creditsRequired,
      creditsRemaining,
    };
  }

  // Only ever accept a STRING as the message — anything else is what produced
  // "[object Object]" before.
  const message =
    (typeof details?.message   === 'string' && details.message)   ||
    (typeof structured?.message === 'string' && structured.message) ||
    (typeof rawError            === 'string' && rawError)           ||
    (typeof data?.detail        === 'string' && data.detail)        ||
    (typeof data?.message       === 'string' && data.message)       ||
    e?.message ||
    'Something went wrong. Please try again.';

  return { message, insufficientCredits: false, creditsRequired, creditsRemaining };
};

/** The only difficulty values the backend accepts (mock_test schemas.py: VALID_DIFFICULTIES). */
export type MockTestDifficulty = 'easy' | 'medium' | 'hard';

export const MOCK_TEST_DIFFICULTIES: MockTestDifficulty[] = ['easy', 'medium', 'hard'];

export const isMockTestDifficulty = (v: unknown): v is MockTestDifficulty =>
  typeof v === 'string' && (MOCK_TEST_DIFFICULTIES as string[]).includes(v);

// `/mock-test/generate` has answered both with the session object directly and
// with it wrapped in `{ data }`; the unwrap at the end of this function handles
// both, so the type admits both instead of falling back to `any`.
type GenerateMockTestResponse = MockTestSession & { data?: MockTestSession };

export const generateMockTest = async (
  companyId: string,
  categories: string[] = ['arithmetic'],
  subcategories: string[] = [],
  parentSessionId?: string,
  timeoutMs: number = 60000,
  // Defaults derived from SECTION_CONFIG instead of a stale hardcoded 10/20 —
  // a future caller that omits these gets the current standard section size,
  // not numbers nobody has used since before this PR.
  count: number = sectionConfigFor(categories[0] || 'arithmetic').questions,
  timeLimit: number = sectionConfigFor(categories[0] || 'arithmetic').minutes,
): Promise<MockTestSession> => {
  const category = categories[0] || 'arithmetic';
  // A company test (TCS NQT, Accenture, ...) passes no subcategory at all —
  // it wants questions spread across every topic stored for the section, not
  // one narrowed topic. Only a caller that actually gave one (the custom
  // builder) gets a `subcategory` key in the payload; there is no fallback
  // default any more, since sending one for a company test would narrow it
  // to a single topic instead of the section's full stored set.
  const rawSubcategory = subcategories[0];
  // Send the exact DB topic string when we have one mapped (see
  // SUBCATEGORY_TO_DB_TOPIC) — the backend query matches on that literal
  // string, not the slug. Falls back to the raw slug for anything unmapped
  // (e.g. `technical`'s subcategories), unchanged from prior behaviour.
  const subcategory = rawSubcategory
    ? (SUBCATEGORY_TO_DB_TOPIC[rawSubcategory] || rawSubcategory)
    : undefined;
  // Exclude questions the user has already seen so the backend doesn't re-serve
  // them. Merges the global bucket with this companyId's own scope (see
  // utils/seenQuestionIds) — every company now draws from one unified pool
  // (no company_context reaches /generate), so a question seen under TCS can
  // just as easily come back under Infosys without the global bucket here.
  // Capped at MAX_EXCLUDE_IDS to satisfy backend validation.
  const excludeIds = limitExcludeIds(getExcludeQuestionIds(companyId));
  const cappedCount = Math.min(Math.max(1, count), MAX_QUESTIONS_PER_GENERATE);
  if (cappedCount !== count) {
    console.warn(`[generateMockTest] count ${count} exceeds backend limit; sending ${cappedCount}`);
  }
  const payload: Record<string, any> = {
    count: cappedCount,
    time_limit: timeLimit,
    type: 'mcq',
    category,
    cross_verify: false,
    exclude_question_ids: excludeIds,
  };

  if (subcategory) {
    payload.subcategory = subcategory;
  }

  if (parentSessionId) {
    payload.parent_session_id = parentSessionId;
  }

  // Attempts tracking (getCompanyAttempts / the companies list's own
  // attempts_count) is keyed by whatever company_template_id a generate call
  // actually sends — without it, every company's attempt count reads 0
  // regardless of how many times it was really taken. Not sent for a custom
  // test, which has no company template at all. Only an id the backend's
  // field accepts (COMPANY_TEMPLATE_ID_RE's own length/pattern limits) is
  // sent: the request has extra='forbid', so a value it rejects would fail the
  // whole generate call instead of just going uncounted. careerbot-api before
  // #727 has no such field at all; that 422 is retried once without it below
  // (rejectsOnlyCompanyTemplateId), so either deploy order still starts tests.
  if (companyId && companyId !== 'custom' && COMPANY_TEMPLATE_ID_RE.test(companyId)) {
    payload.company_template_id = companyId;
  }

  console.log('[generateMockTest] sending payload:', JSON.stringify({ ...payload, exclude_question_ids: `<${excludeIds.length} ids>` }, null, 2));

  try {
    // _skipAiRetry: exactly ONE retry layer may own an AI_SERVICE_UNAVAILABLE
    // failure here. The HTTP interceptor in lib/http.ts retries 3x (2s/4s/6s)
    // silently; this endpoint's only caller — mock-test/[id]/page.tsx
    // handleStartSection — retries 3x (2s/4s/6s) WITH a toast and a Skip
    // affordance. Left to both, they multiply: 4 x 4 = 16 POSTs over ~60s, and
    // every POST can create a session and spend credits. The page-level loop
    // wins because it is the one the candidate can see and cancel.
    // _skipCrashReplay: same reason for the interceptor's plain-text-500
    // branch: it still refreshes the token but no longer replays the POST, so a
    // bare 500 costs 1 POST per page attempt (4 in total, not 8).
    // Typed rather than `any`: the endpoint has returned the session both bare
    // and wrapped in `{ data }`, and the unwrap below relies on that. An `any`
    // here hid which shape was expected, and the lint gate counts it as a new
    // error the moment this line is touched.
    const postGenerate = (body: typeof payload) =>
      httpClient.post<GenerateMockTestResponse>('/mock-test/generate', body, { timeout: timeoutMs, _skipAiRetry: true, _skipCrashReplay: true });
    let response;
    try {
      response = await postGenerate(payload);
    } catch (firstErr: unknown) {
      if (!('company_template_id' in payload) || !rejectsOnlyCompanyTemplateId(firstErr)) throw firstErr;
      // An older careerbot-api (before #727) rejected the request only for
      // company_template_id; a 422 creates no session and spends no credits,
      // so send it once more without the field. The attempt goes uncounted,
      // which is what that api does anyway.
      console.warn('[generateMockTest] backend does not accept company_template_id yet; retrying without it');
      const withoutTemplateId = { ...payload };
      delete withoutTemplateId.company_template_id;
      response = await postGenerate(withoutTemplateId);
    }
    console.log('[generateMockTest] response:', JSON.stringify(response.data, null, 2));
    const session = response.data?.data ?? response.data;
    return session;
  } catch (err: any) {
    const d = err?.response?.data;
    // Log every diagnostic we can extract — previous version only logged
    // fields under err.response, so a network-level failure (no response)
    // produced an empty `{}` and we couldn't tell what broke.
    console.error('[generateMockTest] FAILED', {
      name: err?.name,
      message: err?.message,
      code: err?.code,
      status: err?.response?.status,
      statusText: err?.response?.statusText,
      response_data: d,
      error_code: d?.error?.error_code,
      error_message: d?.error?.message,
      error_id: d?.error?.error_id,
      request_id: d?.error?.request_id,
      timestamp: d?.error?.timestamp,
      path: d?.error?.path,
      url: err?.config?.url,
      method: err?.config?.method,
      timeout_ms: err?.config?.timeout,
      payload,
    });
    throw err;
  }
};

export const getSectionQuestions = async (sessionId: string, sectionId: string): Promise<ApiQuestion[]> => {

  const url = `/mock-test/${sessionId}/section/${sectionId}`;


  try {
    const response = await httpClient.get<any>(url);


    // Extract questions from response
    const questions = response.data?.questions;

    if (!Array.isArray(questions)) {
      return [];
    }

    return questions;
  } catch (err: any) {
    throw err;
  }
};

export interface AnswerFeedback {
  saved: boolean;
  is_correct: boolean;
  score: number;
  accuracy: number;
  completeness: number;
  clarity: number;
  feedback: string;
  explanation: string;
  solution_steps: string[];
  common_mistakes: string[];
  correct_answer: string;
  model_answer: string;
}

export const submitAnswer = async (
  sessionId: string,
  questionId: string | number,
  answer: string,
  timeTakenSeconds: number = 5
): Promise<AnswerFeedback | null> => {
  try {
    const response = await httpClient.post(`/mock-test/${sessionId}/answer`, {
      question_id: questionId,
      user_answer: answer,
      time_taken_seconds: timeTakenSeconds,
    });
    return response.data as AnswerFeedback;
  } catch (err: any) {
    throw err;
  }
};

export const submitSection = async (sessionId: string, sectionId: string, answers?: Array<{question_id: string | number, answer: string}>): Promise<void> => {
  try {
    const payload = answers ? { answers: answers.map(a => ({ question_id: a.question_id, user_answer: a.answer })) } : {};
    await httpClient.post(`/mock-test/${sessionId}/section/${sectionId}/submit`, payload);
  } catch (err: any) {
    throw err;
  }
};

/**
 * @deprecated careerbot-api has no `POST /mock-test/{session_id}/submit` (only
 * `.../section/{section_id}/submit` and `/parent/{parent_session_id}/submit`), so
 * this always 404s. No app code calls it any more; use submitSection /
 * submitParentSession. Left in place (not deleted) to keep this change minimal;
 * runner tests still name it as a mock key. Safe to delete in a follow-up.
 */
export const submitTest = async (sessionId: string): Promise<void> => {
  try {
    await httpClient.post(`/mock-test/${sessionId}/submit`, {});
  } catch (err: any) {
    throw err;
  }
};

/**
 * Submit the whole test. Idempotent server-side — resubmitting a parent returns
 * the existing report — so retrying after a network failure is safe.
 *
 * The explicit timeout matters: the shared client defaults to 120s, and a stalled
 * submit left the user on a "Scoring your test" spinner for two full minutes with
 * no way out, which reads as a dead button. Aggregation is a DB roll-up that
 * normally answers in well under a second.
 */
export const submitParentSession = async (
  parentSessionId: string,
  timeoutMs: number = 45000,
): Promise<void> => {
  await httpClient.post(`/mock-test/parent/${parentSessionId}/submit`, {}, { timeout: timeoutMs });
};

/**
 * Everything needed to locate a failed report in the backend log, carried on the
 * thrown error. Without this a tester's screenshot said only "Unable to Load
 * Results", and the error_id / request_id that pinpoint the failure server-side
 * were discarded at the point of failure.
 */
export interface ResultErrorDiagnostics {
  parentSessionId: string;
  status?: number | 'network';
  errorCode?: string;
  errorId?: string;
  requestId?: string;
  backendMessage?: string;
  attempts: number;
}

export class MockTestResultError extends Error {
  diagnostics: ResultErrorDiagnostics;
  constructor(message: string, diagnostics: ResultErrorDiagnostics) {
    super(message);
    this.name = 'MockTestResultError';
    this.diagnostics = diagnostics;
  }
}

const buildResultDiagnostics = (
  err: unknown,
  parentSessionId: string,
  attempts: number,
): ResultErrorDiagnostics => {
  const e = err as { response?: { status?: number; data?: { error?: Record<string, unknown> } } };
  const backendError = e?.response?.data?.error;
  const structured = backendError && typeof backendError === 'object' ? backendError : undefined;
  const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
  return {
    parentSessionId,
    status: e?.response?.status ?? 'network',
    errorCode: str(structured?.error_code),
    errorId: str(structured?.error_id),
    requestId: str(structured?.request_id),
    backendMessage: str(structured?.message),
    attempts,
  };
};

/**
 * Fetch results from the /submit endpoint which returns full data with explanations
 */
export const getParentSessionResultFromSubmit = async (parentSessionId: string): Promise<TestResult> => {
  try {
    console.log('[getParentSessionResultFromSubmit] Calling /submit endpoint...');
    const response = await httpClient.get<any>(`/mock-test/parent/${parentSessionId}/submit`);
    console.log('[getParentSessionResultFromSubmit] Response received:', response.data);
    let rawData = response.data?.data || response.data;
    if (rawData?.tests && Array.isArray(rawData.tests)) rawData = rawData.tests[0];
    return mapRawResult(rawData);
  } catch (err: any) {
    console.error('[getParentSessionResultFromSubmit] Failed:', err?.response?.status, err?.message);
    throw err;
  }
};

export const getParentSessionResult = async (parentSessionId: string): Promise<TestResult> => {
  const MAX_ATTEMPTS = 8;
  const POLL_DELAY_MS = 2500;

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      console.log(`[getParentSessionResult] Attempt ${attempt}/${MAX_ATTEMPTS}: Fetching from /submit endpoint...`);
      const submitUrl = `/mock-test/parent/${parentSessionId}/submit`;
      console.log(`[getParentSessionResult] URL: ${submitUrl}`);

      const response = await retryWithBackoff(
        () => httpClient.post<any>(submitUrl, {}),
        3,
        1000
      );

      console.log('[getParentSessionResult] ✓ /submit succeeded');
      console.log('[getParentSessionResult] Response data keys:', Object.keys(response.data || {}));

      if (response.data?.questions) {
        console.log(`[getParentSessionResult] ✓ Found ${response.data.questions.length} questions with explanations`);
      }

      let rawData = response.data?.data || response.data;
      if (rawData?.tests && Array.isArray(rawData.tests)) rawData = rawData.tests[0];

      if (!rawData || typeof rawData !== 'object') {
        throw new Error('Invalid response: expected object');
      }

      if ((!rawData.section_scores || rawData.section_scores.length === 0) && attempt < MAX_ATTEMPTS) {
        await new Promise(resolve => setTimeout(resolve, POLL_DELAY_MS));
        continue;
      }

      if (!rawData.section_scores) rawData.section_scores = [];

      return mapRawResult(rawData);
    } catch (err: any) {
      const status = err?.response?.status;
      const message = err?.message || 'Unknown error';
      const diagnostics = buildResultDiagnostics(err, parentSessionId, attempt);

      // Prefer the backend's own message — it names the actual cause (e.g.
      // "No sessions found for parent_session_id '…'") instead of our guess.
      let errorMsg = '';
      if (status === 404) {
        errorMsg = diagnostics.backendMessage
          ?? `No report found for this test yet. It may not have been submitted successfully.`;
      } else if (status === 500) {
        errorMsg = diagnostics.backendMessage ?? 'The server failed while building your report.';
      } else {
        errorMsg = diagnostics.backendMessage ?? `Error (${status ?? 'network'}): ${message}`;
      }

      lastError = new MockTestResultError(errorMsg, diagnostics);

      if (status === 404 && attempt < MAX_ATTEMPTS) {
        await new Promise(resolve => setTimeout(resolve, POLL_DELAY_MS));
        continue;
      }

      throw lastError;
    }
  }

  throw lastError ?? new Error(`Failed to fetch results for parent session ${parentSessionId}`);
};

export interface TestResult {
  total_score: number;
  total_questions: number;
  /** True while the backend has no per-question scoring for this result yet. */
  scores_pending?: boolean;
  grade: string;
  average_accuracy?: number;
  time_taken?: number;
  time_remaining?: number;
  not_attempted?: number;
  incorrect?: number;
  sections?: {
    /** Unique per row (two rows can share a name); use it as the React key. */
    row_key?: string;
    name: string;
    score: number;      // correct answer count
    total: number;      // total question count
    marks: number;      // marks scored
    total_marks: number; // total marks available
    accuracy: number;   // score_percent from backend
    correct: number;
    wrong: number;
    skipped: number;
    time?: string;
    difficulty?: string;
    // The actual topic(s) this section drew from (e.g. "Arithmetic
    // Progression" for a custom test that picked one). Undefined when the
    // backend doesn't send one, or the section spread across every stored
    // topic (a company test, or a custom section with none picked) — the
    // results page shows "All topics" in that case rather than guessing.
    subcategory?: string;
  }[];
  questions?: {
    question_id: string;
    question_text: string;
    options: string[];
    user_answer: string;
    correct_answer: string;
    is_correct: boolean;
    explanation: string;
    solution_steps: string[] | null;
    common_mistakes: string[] | null;
    difficulty?: string;
    time_taken_seconds?: number;
    // Backend returns these per question (service.py submit_test_by_parent) so a
    // completed attempt can be regrouped by section for review — the flat list
    // alone loses which section each question belonged to.
    section_id?: string;
    category?: string;
  }[];
  strengths?: string[];
  improvements?: string[];
  recommendations?: string[];
}

// Helper function to retry with exponential backoff
const retryWithBackoff = async <T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> => {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      const status = err?.response?.status;
      const isRateLimited = status === 429;
      const isLastAttempt = attempt === maxRetries - 1;

      if (!isRateLimited || isLastAttempt) {
        throw err; // Re-throw if not rate limited or if it's the last attempt
      }

      // Exponential backoff: 1s, 2s, 4s, etc.
      const delay = baseDelay * Math.pow(2, attempt);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  throw new Error('Max retries exceeded');
};

/** The per-question fields the topic-label lookup reads; everything else is ignored. */
interface RawQuestionTopicFields {
  section_id?: string;
  subcategory?: unknown;
  topic?: unknown;
}

/** A 413 from the video upload, carrying the user-facing message for it. */
export class VideoTooLargeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VideoTooLargeError';
    Object.setPrototypeOf(this, VideoTooLargeError.prototype);
  }
}

/** The raw section_scores fields the duplicate-section collapse reads. */
interface RawSectionScoreKeyFields {
  section_id?: unknown;
  category?: unknown;
  section_name?: unknown;
  correct?: unknown;
  wrong?: unknown;
  time_taken_minutes?: unknown;
}

/** One raw parent-result section_scores row, as the result mapper reads it. */
interface RawSectionScore extends RawSectionScoreKeyFields {
  section_id?: string;
  section_name?: string;
  correct?: number;
  wrong?: number;
  skipped?: number;
  total?: number;
  total_questions?: number;
  total_marks?: number;
  marks?: number;
  score_percent?: number;
  time_taken_minutes?: number | null;
  time_spent?: string;
  difficulty?: string;
  subcategory?: unknown;
  topic?: unknown;
}

const nonEmptyString = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null;

/**
 * A section row's question count: the backend's explicit `total`, else the sum
 * of the three states. Shared by the result mapper and the History list so
 * both count the same rows the same way.
 */
const sectionQuestionCount = (s: RawSectionScore): number =>
  s.total ?? s.total_questions ?? ((s.correct ?? 0) + (s.wrong ?? 0) + (s.skipped ?? 0));

/** The key collapseDuplicateSectionScores groups rows by (null: never grouped). */
const sectionRowKey = (r: RawSectionScoreKeyFields): string | null =>
  nonEmptyString(r.section_id) ?? nonEmptyString(r.category) ?? nonEmptyString(r.section_name);

/**
 * A unique, stable identity per retained row, for React keys: the collapse
 * deliberately keeps two rows that share a display name (two engaged
 * 'Aptitude' rows, or several 'Unknown' ones), so the name cannot be a key.
 * The section key, suffixed with its occurrence number when it repeats.
 */
const uniqueSectionRowKeys = (rows: RawSectionScoreKeyFields[]): string[] => {
  const used = new Set<string>();
  return rows.map(r => {
    const base = sectionRowKey(r) ?? 'section';
    let key = base;
    for (let n = 1; used.has(key); n += 1) key = `${base}#${n}`;
    used.add(key);
    return key;
  });
};

/**
 * Collapses duplicate section_scores rows to one row per section, before
 * anything sums over them.
 *
 * An abandoned/retried child session (its generate call retried after a
 * transient AI/gateway error, or left behind by ACTIVE_SESSION_EXISTS) still
 * gets its own row in the parent's section_scores. Confirmed live: 5 rows for
 * 4 categories, the duplicate "Arithmetic" row never attempted (skipped: 20,
 * time_taken_minutes: 0), inflating the question count and every derived total
 * (score, grade, average accuracy, strengths/improvements, time) by a full
 * extra section.
 *
 * Keyed on the section's stable id, never on the display name the mapper
 * defaults to 'Unknown': careerbot-api sets section_id to the section's
 * category (generate_test: section_id = categories[0].lower()), so a retried
 * child for the same category repeats it while two different sections never
 * share it. Falls back to category, then to a real (non-empty) section_name;
 * a row with none of the three is never collapsed with anything.
 *
 * Only rows with NO answered questions (correct + wrong === 0) are dropped,
 * and only when another row with the same key is kept: a row that holds real
 * answers is never discarded, so two engaged rows with one key both stay. A
 * group in which NO row has answers keeps whichever row has the most real
 * time_taken_minutes, not just the first one seen: a candidate who timed out
 * on the real section (correct + wrong === 0, but real minutes spent) and a
 * ghost duplicate (correct + wrong === 0 AND 0 minutes) both have no
 * answers, so picking "first seen" could just as easily keep the ghost (0
 * minutes) over the real row, understating time taken on the Results page
 * even though the question/score totals were already correct either way.
 * Kept rows stay in their original relative order.
 */
export const collapseDuplicateSectionScores = <T extends RawSectionScoreKeyFields>(rows: T[]): T[] => {
  const keyOf = sectionRowKey;
  const engaged = (r: T) =>
    (typeof r.correct === 'number' ? r.correct : 0) + (typeof r.wrong === 'number' ? r.wrong : 0) > 0;
  const minutesOf = (r: T) => (typeof r.time_taken_minutes === 'number' ? r.time_taken_minutes : 0);
  const keysWithAnswers = new Set<string>();
  for (const row of rows) {
    const key = keyOf(row);
    if (key !== null && engaged(row)) keysWithAnswers.add(key);
  }
  // Among a key's unanswered rows (only reached when none of them is
  // engaged), the one with the most time_taken_minutes wins; a later row
  // only displaces the current pick on a STRICTLY greater value, so the
  // first-seen row wins any tie (including 0 vs 0, the all-ghost case).
  const bestUnansweredRowByKey = new Map<string, T>();
  for (const row of rows) {
    const key = keyOf(row);
    if (key === null || engaged(row) || keysWithAnswers.has(key)) continue;
    const current = bestUnansweredRowByKey.get(key);
    if (!current || minutesOf(row) > minutesOf(current)) bestUnansweredRowByKey.set(key, row);
  }
  return rows.filter(row => {
    const key = keyOf(row);
    if (key === null || engaged(row)) return true;
    if (keysWithAnswers.has(key)) return false;
    return bestUnansweredRowByKey.get(key) === row;
  });
};

const mapRawResult = (rawData: any): TestResult => {
  // The section's actual topic(s), for the Section Breakdown's sub-label.
  // Two possible sources, tried in order: the section_scores row itself
  // (s.subcategory / s.topic, if the backend sends one directly), or — more
  // reliably, since topic is stored per QUESTION in the DB — the distinct
  // subcategory/topic values among that section's own questions. Exactly one
  // distinct value names the topic; none, or more than one (a company test,
  // or a custom section with nothing picked, draws across every stored
  // topic), means there is no single topic to name.
  const rawQuestions: RawQuestionTopicFields[] = Array.isArray(rawData.questions) ? rawData.questions : [];
  const topicsBySectionId = new Map<string, Set<string>>();
  for (const q of rawQuestions) {
    const sid = q.section_id;
    const topic = typeof q.subcategory === 'string' && q.subcategory.trim()
      ? q.subcategory.trim()
      : typeof q.topic === 'string' && q.topic.trim() ? q.topic.trim() : null;
    if (!sid || !topic) continue;
    if (!topicsBySectionId.has(sid)) topicsBySectionId.set(sid, new Set());
    topicsBySectionId.get(sid)!.add(topic);
  }

  // One row per section (see collapseDuplicateSectionScores); every total
  // below is derived from these rows only.
  const sectionScoreRows = collapseDuplicateSectionScores<RawSectionScore>(
    Array.isArray(rawData.section_scores) ? rawData.section_scores : [],
  );
  const rowKeys = uniqueSectionRowKeys(sectionScoreRows);

  const mappedSections = sectionScoreRows.map((s: RawSectionScore, rowIndex: number) => {
    const correct = s.correct ?? 0;
    const wrong = s.wrong ?? 0;
    const skipped = s.skipped ?? 0;
    // Prefer the backend's explicit question count (`total`); fall back to the sum
    // of the three states. Never fabricate a denominator — the old `|| 10` invented
    // a count for sections with no activity, making the report disagree with itself.
    const questionCount = sectionQuestionCount(s);

    // Marks come from `total_marks` (1 per question). `s.total` is the QUESTION count,
    // not marks — using it as marks (and defaulting to 100) was wrong.
    const totalMarks = s.total_marks ?? questionCount;
    const marksScored = s.marks ?? correct;

    const directTopic = typeof s.subcategory === 'string' && s.subcategory.trim()
      ? s.subcategory.trim()
      : typeof s.topic === 'string' && s.topic.trim() ? s.topic.trim() : null;
    const topicsFromQuestions = s.section_id ? topicsBySectionId.get(s.section_id) : undefined;
    const subcategory = directTopic
      ?? (topicsFromQuestions && topicsFromQuestions.size === 1 ? [...topicsFromQuestions][0] : undefined);

    return {
      row_key: rowKeys[rowIndex],
      name: s.section_name || 'Unknown',
      score: correct,
      total: questionCount,
      marks: marksScored,
      total_marks: totalMarks,
      accuracy: s.score_percent ?? (questionCount > 0 ? Math.round((correct / questionCount) * 100) : 0),
      correct,
      wrong,
      skipped,
      time: s.time_taken_minutes != null ? `${s.time_taken_minutes} min` : s.time_spent,
      difficulty: s.difficulty || undefined,
      subcategory,
    };
  });

  const totalCorrect = mappedSections.reduce((sum: number, s: any) => sum + s.score, 0);
  const totalQuestions = mappedSections.reduce((sum: number, s: any) => sum + s.total, 0);

  // Use question counts when sections are available (even if totalCorrect = 0 — all skipped is a valid score of 0).
  // Only fall back to backend marks when section_scores are completely absent.
  const scoreForDisplay = totalQuestions > 0 ? totalCorrect : (rawData.overall_score ?? rawData.overall_marks ?? 0);
  const questionsForDisplay = totalQuestions > 0 ? totalQuestions : (rawData.total_marks ?? 100);

  // Grade matches the displayed scoreForDisplay/questionsForDisplay — deliberately
  // NOT an unweighted mean of per-section accuracy, which can disagree with it
  // whenever sections differ in size (e.g. a 0/0 section pulling the average down
  // despite not affecting the actual total). Named `grade`, not `gradeFromAccuracy`:
  // it's computed from score/total, not from the accuracy metric below.
  const grade = calculateGrade(scoreForDisplay, questionsForDisplay);
  // average_accuracy is a distinct, separately-displayed metric (the report's
  // "Overall Assessment" accuracy) — an unweighted per-section mean on purpose,
  // not a grade input.
  const overallAccuracy = mappedSections.length > 0
    ? mappedSections.reduce((sum: number, s: { accuracy?: number }) => sum + (s.accuracy ?? 0), 0) / mappedSections.length
    : (questionsForDisplay > 0 ? (scoreForDisplay / questionsForDisplay) * 100 : 0);

  // Map per-question review data
  const mappedQuestions = Array.isArray(rawData.questions)
    ? rawData.questions.map((q: any, idx: number) => {
        // Capture all explanation-related fields from backend
        const explanation = q.explanation ?? q.detail ?? '';
        const solutionSteps = Array.isArray(q.solution_steps) ? q.solution_steps :
                             Array.isArray(q.steps) ? q.steps : null;
        const commonMistakes = Array.isArray(q.common_mistakes) ? q.common_mistakes :
                              Array.isArray(q.mistakes) ? q.mistakes : null;

        const mapped = {
          question_id: q.question_id,
          question_text: q.question_text,
          options: Array.isArray(q.options) ? q.options : [],
          user_answer: q.user_answer ?? '',
          correct_answer: q.correct_answer ?? '',
          is_correct: q.is_correct ?? false,
          section_id: q.section_id,
          category: q.category,
          explanation: explanation,
          solution_steps: solutionSteps,
          common_mistakes: commonMistakes,
          difficulty: q.difficulty,
          time_taken_seconds: q.time_taken_seconds,
        };

        // Detailed logging for all questions
        if (idx < 3) {
          console.log(`[getParentSessionResult] Q${idx + 1} raw backend data:`, {
            raw_q_keys: Object.keys(q),
            explanation: q.explanation,
            solution_steps: q.solution_steps,
            common_mistakes: q.common_mistakes,
            mapped_explanation: mapped.explanation,
            mapped_solution_steps: mapped.solution_steps,
            mapped_common_mistakes: mapped.common_mistakes,
          });
        }

        return mapped;
      })
    : [];

  // Derive strengths/improvements from section data when the backend
  // doesn't return them (it never does — these fields are always absent).
  const derivedStrengths = mappedSections
    .filter((s: any) => s.accuracy >= 70)
    .map((s: any) => `${s.name}: ${s.accuracy}% accuracy`);

  const derivedImprovements = mappedSections
    .filter((s: any) => s.accuracy < 60)
    .map((s: any) => `${s.name}: ${s.accuracy}% accuracy — needs more practice`);

  // The backend has no top-level time_taken — only a time_taken_minutes per
  // section — so this was always "—" in the report's Overall Assessment.
  // Sum the sections' own minutes when the top-level field is absent; each
  // section's time is real data, just never added up into a total.
  const timeTakenSeconds = typeof rawData.time_taken === 'number'
    ? rawData.time_taken
    : sectionScoreRows.reduce(
        (sum: number, s: { time_taken_minutes?: unknown }) => sum + (typeof s.time_taken_minutes === 'number' ? s.time_taken_minutes * 60 : 0),
        0,
      ) || undefined;

  return {
    total_score: scoreForDisplay,
    total_questions: questionsForDisplay,
    // Taken from the raw section counts, before the display fallback above
    // (total_marks ?? 100) can hide them: true means no section has any
    // question data yet, so the results page shows its "still processing" banner.
    scores_pending: totalQuestions === 0,
    grade,
    average_accuracy: Math.round(overallAccuracy),
    time_taken: timeTakenSeconds,
    time_remaining: rawData.time_remaining,
    not_attempted: rawData.not_attempted ?? 0,
    incorrect: rawData.incorrect ?? 0,
    sections: mappedSections,
    questions: mappedQuestions,
    strengths: rawData.strengths?.length ? rawData.strengths : derivedStrengths,
    improvements: rawData.weaknesses?.length ? rawData.weaknesses : derivedImprovements,
    recommendations: rawData.recommendations || [],
  };
};

export const getTestResult = async (sessionId: string): Promise<TestResult> => {
  const MAX_ATTEMPTS = 8;
  const POLL_DELAY_MS = 2500;

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await retryWithBackoff(
        () => httpClient.get<any>(`/mock-test/${sessionId}/result`),
        3,
        1000
      );

      let rawData = response.data?.data || response.data;
      if (rawData?.tests && Array.isArray(rawData.tests)) rawData = rawData.tests[0];

      if (!rawData || typeof rawData !== 'object') {
        throw new Error('Invalid response: expected object');
      }

      // If section_scores is empty and we have retries left, wait and try again.
      if ((!rawData.section_scores || rawData.section_scores.length === 0) && attempt < MAX_ATTEMPTS) {
        await new Promise(resolve => setTimeout(resolve, POLL_DELAY_MS));
        continue;
      }

      if (!rawData.section_scores || rawData.section_scores.length === 0) {
        rawData.section_scores = [];
      }

      return mapRawResult(rawData);
    } catch (err: any) {
      const status = err?.response?.status;
      const message = err?.message || 'Unknown error';

      let errorMsg = '';
      if (status === 404) {
        errorMsg = `404: Results not found for session ${sessionId}. Results may still be processing.`;
      } else if (status === 500) {
        errorMsg = 'Server error while fetching results.';
      } else if (status === 400) {
        errorMsg = 'Invalid request. Session ID may be malformed.';
      } else {
        errorMsg = `Error (${status ?? 'network'}): ${message}`;
      }

      lastError = new Error(errorMsg);

      // Retry on 404 — backend may still be computing
      if (status === 404 && attempt < MAX_ATTEMPTS) {
        await new Promise(resolve => setTimeout(resolve, POLL_DELAY_MS));
        continue;
      }

      throw lastError;
    }
  }

  throw lastError ?? new Error(`Failed to fetch results for session ${sessionId}`);
};

// Helper function to calculate grade based on score
function calculateGrade(score: number, total: number): string {
  const percentage = (score / total) * 100;
  if (percentage >= 90) return 'A';
  if (percentage >= 80) return 'B';
  if (percentage >= 70) return 'C';
  if (percentage >= 60) return 'D';
  return 'F';
}

export const reportIssue = async (sessionId: string, questionId: string | number, description: string, issueType: string = 'other'): Promise<void> => {
  try {
    await httpClient.post(`/mock-test/${sessionId}/report-issue`, {
      question_id: questionId,
      issue_type: issueType,
      description,
    });
  } catch (err: any) {
    throw err;
  }
};

// ─── Video (proctoring) evaluation ───────────────────────────────────────────

/** Mirrors VideoEvaluationResponse in mock_test_service/schemas.py. */
export interface VideoEvaluation {
  evaluation_id: string;
  session_id: string;
  filename?: string | null;
  duration_seconds: number;
  /** AI payload, passed through unchanged so new fields arrive without a release. */
  result: Record<string, unknown>;
  created_at?: string | null;
}

/** Matches MOCK_TEST_VIDEO_MAX_BYTES on the backend (default 1 GB). */
export const MOCK_TEST_VIDEO_MAX_BYTES = 1024 * 1024 * 1024;

/** Matches VIDEO_ACCEPTED_FORMATS in mock_interview_service/constants.py. */
export const MOCK_TEST_VIDEO_EXTENSIONS = [
  '.mp4', '.mov', '.webm', '.avi', '.mkv', '.mpeg', '.mpg', '.wmv', '.m4v', '.flv',
];

/**
 * Reject locally what the backend would reject anyway, so an 80-minute recording
 * isn't uploaded just to come back 413. Returns null when the file is acceptable.
 */
export const validateAttemptVideo = (blob: Blob, filename: string): string | null => {
  if (!blob.size) return 'The recording is empty.';
  if (blob.size > MOCK_TEST_VIDEO_MAX_BYTES) {
    const mb = (blob.size / (1024 * 1024)).toFixed(0);
    const limit = (MOCK_TEST_VIDEO_MAX_BYTES / (1024 * 1024)).toFixed(0);
    return `Recording is ${mb} MB — the limit is ${limit} MB.`;
  }
  const dot = filename.lastIndexOf('.');
  const ext = dot >= 0 ? filename.slice(dot).toLowerCase() : '';
  if (!MOCK_TEST_VIDEO_EXTENSIONS.includes(ext)) {
    return `Unsupported video format ${ext || 'unknown'}. Accepted: ${MOCK_TEST_VIDEO_EXTENSIONS.join(', ')}.`;
  }
  return null;
};

/**
 * POST /mock-test/{session_id}/video-evaluation (multipart).
 *
 * `sessionId` may be a child section session OR the parent_session_id — the
 * backend resolves either (see evaluate_video), so the runner can pass the same
 * parent id it already uses for submit and results.
 */
export const uploadSessionVideo = async (
  sessionId: string,
  video: Blob,
  filename: string = 'attempt.webm',
  options: { onProgress?: (percent: number) => void; timeoutMs?: number } = {},
): Promise<VideoEvaluation> => {
  const localError = validateAttemptVideo(video, filename);
  if (localError) throw new Error(localError);

  // Strip the codecs parameter: MediaRecorder produces "video/webm;codecs=vp9",
  // and the AI evaluator matches on the bare container type.
  const cleanType = (video.type || 'video/webm').split(';')[0];
  const cleanBlob = video.type === cleanType ? video : new Blob([video], { type: cleanType });

  const formData = new FormData();
  formData.append('file', cleanBlob, filename);

  try {
    const response = await httpClient.post<VideoEvaluation>(
      `/mock-test/${sessionId}/video-evaluation`,
      formData,
      {
        // Let the browser set the multipart boundary.
        headers: { 'Content-Type': undefined },
        // A long recording is a large upload — the shared 120s default would abort it.
        timeout: options.timeoutMs ?? 15 * 60 * 1000,
        onUploadProgress: options.onProgress
          ? (e) => {
              if (!e.total) return;
              options.onProgress!(Math.min(100, Math.round((e.loaded / e.total) * 100)));
            }
          : undefined,
      },
    );
    return (response.data as { data?: VideoEvaluation })?.data ?? response.data;
  } catch (error: unknown) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    const message = (error as { message?: string })?.message || 'Video upload failed';

    if (status === 500) {
      throw new Error('The video evaluation service is currently unavailable. Please try again in a moment.');
    }
    if (status === 413) {
      // A 413 can come from this endpoint's own size check (detail already
      // names the real sizes it measured, e.g. "Video is 103.0 MB — the
      // limit is 50 MB.") or from an infrastructure layer in front of it
      // (reverse proxy, gateway) with a body-size cap unrelated to
      // MOCK_TEST_VIDEO_MAX_BYTES. Claiming "Maximum size is 1 GB" either
      // way was wrong whenever the real constraint was something else — a
      // 103 MB file, well under the app's 1 GB limit, could still be
      // rejected by a smaller proxy cap, and this then told the user a
      // limit they were nowhere near hitting. Pass through the backend's
      // own detail when it sent one; say only "too large" otherwise,
      // without inventing a number.
      const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      throw new VideoTooLargeError(typeof detail === 'string' && detail.trim() ? detail : 'The video file was rejected for being too large.');
    }
    if (status === 408 || status === 504) {
      throw new Error('Video upload timed out. Please try with a shorter recording or better internet connection.');
    }
    throw error;
  }
};

/** GET the stored evaluation. Returns null when none exists (404) rather than throwing. */
export const getSessionVideoEvaluation = async (sessionId: string): Promise<VideoEvaluation | null> => {
  try {
    const response = await httpClient.get<VideoEvaluation>(`/mock-test/${sessionId}/video-evaluation`);
    return (response.data as { data?: VideoEvaluation })?.data ?? response.data;
  } catch (err: unknown) {
    if ((err as { response?: { status?: number } })?.response?.status === 404) return null;
    throw err;
  }
};

export interface ActiveSession {
  session_id: string;
  company_id: string;
  sections: MockTestSection[];
  status: string;
}

export const getActiveSession = async (): Promise<ActiveSession | null> => {
  try {
    // GET /mock-test/active-session returns {has_active_session, session},
    // not {data} -- this read `.data` and always got undefined, so the
    // browse page's Resume button and "Active" card badge never showed for
    // any session, even a genuinely in-progress one.
    const response = await httpClient.get<{ session: ActiveSession | null }>('/mock-test/active-session');
    return response.data.session;
  } catch {
    return null;
  }
};

export interface HistoryRecord {
  session_id: string;
  // Null (not just absent) for a custom-builder attempt, which has no company
  // at all -- confirmed against real /mock-test/history data.
  company_id?: string | null;
  company_name: string | null;
  score: number;
  total: number;
  accuracy: number;
  grade: string;
  submitted_at: string;
  // True when `total` is careerbot-api's aggregate for a Custom Builder attempt
  // (no company). That aggregate sums every section row, an abandoned/retried
  // ghost section included, and without the rows the web cannot tell a real
  // 60-question custom attempt from 40 + a ghost, so History shows no count
  // for it -- and, owner decision 2026-11-25, no % or grade either, since
  // those are computed from the same total. False once the record carries section_scores (careerbot-api#897)
  // and for every company attempt, whose count is shown as before.
  question_count_unknown?: boolean;
}

/**
 * The most questions one mock-test attempt can hold: every SECTION_CONFIG
 * category once. A company test runs all four standard sections, and the
 * Custom Builder offers the same four categories, each at most once, each
 * sized by SECTION_CONFIG -- so a History aggregate above this can only come
 * from an abandoned/retried ghost section summed in by careerbot-api.
 */
const MAX_ATTEMPT_QUESTIONS = Object.values(SECTION_CONFIG).reduce((n, s) => n + s.questions, 0);

/**
 * SECTION_CONFIG's sizes came in with web #149 (merged 2026-10-02; the deploy
 * date may be a little later, an accepted approximation); before that a
 * section was 10 questions. The History cap applies only to attempts submitted
 * since then, so a legacy record (an older size, or careerbot-api's old marks
 * bug) is never re-scaled against today's sizes.
 */
const SECTION_CONFIG_SINCE_MS = Date.parse('2026-10-02T00:00:00Z');

export const getMockTestHistory = async (): Promise<HistoryRecord[]> => {
  try {
    // Fetch all history records (limit=100 to get all tests, default is 20)
    const response = await httpClient.get<any>('/mock-test/history?limit=50');

    console.log('[getMockTestHistory] raw response:', JSON.stringify(response.data, null, 2));
    // Backend returns { tests: [...], page, limit, total }
    let history = response.data?.tests || response.data?.data || (Array.isArray(response.data) ? response.data : []);


    // Map backend response to HistoryRecord format
    if (Array.isArray(history)) {
      const mapped = history.map((record: any) => {
        // When the record carries its section_scores rows, count them the way
        // the results page does (collapseDuplicateSectionScores first), so an
        // abandoned/retried ghost section cannot inflate History's count while
        // Results shows the real one. careerbot-api's /mock-test/history does
        // not send section_scores today (HistoryItemDTO has only the
        // aggregates below, careerbot-api#897), so until it does the aggregate
        // is used -- but never above the largest attempt this app can sit
        // (see MAX_ATTEMPT_QUESTIONS).
        const sectionRows: RawSectionScore[] | null = Array.isArray(record.section_scores) && record.section_scores.length > 0
          ? collapseDuplicateSectionScores<RawSectionScore>(record.section_scores)
          : null;
        const sectionQuestions = sectionRows ? sectionRows.reduce((sum, s) => sum + sectionQuestionCount(s), 0) : 0;
        const fromSections = sectionRows !== null && sectionQuestions > 0;
        const sectionCorrect = fromSections ? sectionRows.reduce((sum, s) => sum + (s.correct ?? 0), 0) : 0;
        // overall_marks = raw correct answers, overall_score = percentage, total_marks = total questions
        const score = fromSections ? sectionCorrect : record.score ?? record.overall_marks ?? Math.round(record.overall_score || 0);
        const aggregateTotal = fromSections ? sectionQuestions : record.total ?? record.total_marks ?? record.question_count ?? 100;
        // A ghost section is an UNANSWERED copy (correct + wrong === 0, see
        // collapseDuplicateSectionScores), so it leaves the correct count alone
        // and inflates only the question total. No attempt can hold more
        // questions than MAX_ATTEMPT_QUESTIONS, so an aggregate above it is
        // ghost-inflated and is capped. Only when the data is the shape a
        // ghost leaves: a real total and a real correct count were sent (not
        // the `?? 100` placeholder or a count rebuilt from the percentage), the
        // correct count fits under the cap (it is never cut), the backend's own
        // percentage (HistoryItemDTO always sends it) was computed over that
        // same inflated total (careerbot-api rounds it to one decimal), and the
        // attempt was sat under today's section sizes. Anything else is left
        // as is.
        // Known limit until careerbot-api#897: the cap is the largest attempt,
        // not this attempt's own size, so a smaller custom attempt whose ghost
        // total stays at or under the cap keeps the aggregate, and one whose
        // ghosts push it above shows the cap rather than its real size. The
        // aggregate cannot show whether the extra row was answered, so a
        // retried section that WAS partly answered (Results keeps both rows)
        // is capped too, as is a hand-edited `categories` URL with a fifth
        // section; neither is a path the app creates today. Because of that
        // limit, History shows no count for a custom attempt at all
        // (question_count_unknown below), and (owner decision 2026-11-25) no
        // % or grade either. The record's score, % and grade still stay as
        // computed here, so a capped custom attempt carries
        // score / MAX_ATTEMPT_QUESTIONS until careerbot-api#897; the History
        // page simply does not display them for a flagged attempt.
        const sentTotal = record.total ?? record.total_marks ?? record.question_count;
        const sentScore = record.score ?? record.overall_marks;
        // careerbot-api's timestamps are UTC; read one without a zone as UTC
        // (as the History page does) so the cutoff does not shift by the
        // browser's offset.
        const submittedRaw = String(record.submitted_at || record.created_at || '');
        const submittedMs = submittedRaw
          ? Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(submittedRaw) ? submittedRaw : `${submittedRaw}Z`)
          : NaN;
        const aggregatePercentMatches = typeof record.overall_score === 'number'
          && typeof sentTotal === 'number' && sentTotal > 0 && typeof sentScore === 'number'
          && Math.abs(record.overall_score - (sentScore / sentTotal) * 100) <= 0.5;
        const capped = !fromSections
          && typeof sentScore === 'number' && typeof sentTotal === 'number'
          && sentTotal > MAX_ATTEMPT_QUESTIONS && sentScore >= 0 && sentScore <= MAX_ATTEMPT_QUESTIONS
          && aggregatePercentMatches
          && Number.isFinite(submittedMs) && submittedMs >= SECTION_CONFIG_SINCE_MS;
        const total = capped ? MAX_ATTEMPT_QUESTIONS : aggregateTotal;
        // Counts we derived ourselves (collapsed rows or the cap) set the
        // accuracy and grade; the backend's percentage and grade were computed
        // over the inflated total, so they apply only to an untouched aggregate.
        const fromCounts = fromSections || capped;
        const exactAccuracy: number = fromCounts
          ? (total > 0 ? (score / total) * 100 : 0)
          : record.accuracy !== undefined
          ? (typeof record.accuracy === 'number' ? record.accuracy : parseInt(record.accuracy) || 0)
          : record.overall_score !== undefined
            ? record.overall_score
            : (total > 0 ? (score / total) * 100 : 0);
        // Display value: rounded, except a backend `accuracy` on an untouched
        // aggregate, which is shown exactly as sent (unchanged behaviour).
        const accuracy = !fromCounts && record.accuracy !== undefined ? exactAccuracy : Math.round(exactAccuracy);

        // A backend grade would be computed from the inflated aggregate, so it
        // is ignored when the counts above come from the collapsed rows or
        // the cap. The grade is taken from the unrounded accuracy, the same
        // thresholds as the results page's calculateGrade, so 89.5% is a B on
        // both pages.
        const backendGrade = fromCounts ? undefined : record.grade;
        let grade = backendGrade || 'F';
        if (!backendGrade) {
          if (exactAccuracy >= 90) grade = 'A';
          else if (exactAccuracy >= 80) grade = 'B';
          else if (exactAccuracy >= 70) grade = 'C';
          else if (exactAccuracy >= 60) grade = 'D';
        }

        return {
          session_id: record.session_id,
          company_id: record.company_id,
          // No company_id either means this was a Custom Builder attempt, not
          // an unidentified one -- "Unknown" read as if something had gone
          // wrong, and gave the search box ("search by test name or
          // company...") nothing to match. "Custom Test" is the same name
          // the runner itself already uses for this exact case.
          company_name: record.company_name
            || (record.company_id ? record.company_id.charAt(0).toUpperCase() + record.company_id.slice(1) : 'Custom Test'),
          score: score,
          total: total,
          accuracy: accuracy,
          grade: grade,
          submitted_at: record.submitted_at || record.created_at,
          // A custom attempt has no company_id (generateMockTest never sends
          // one for it) and no company_name; 'custom' is the app's own id for
          // the same case. A record that names its company (e.g. a session
          // started before company_template_id was sent) is a company attempt
          // and keeps its count.
          question_count_unknown: !fromSections && !record.company_name
            && (!record.company_id || record.company_id === 'custom'),
        } as HistoryRecord;
      });


      return mapped;
    }

    return [];
  } catch (err: any) {
    throw err;
  }
};

export interface SessionMetadata {
  session_id: string;
  company_id: string;
  company_name?: string;
  status: string;
  sections: MockTestSection[];
  created_at?: string;
  expires_at?: string;
  total_duration_minutes?: number;
  questions_attempted?: number;
  current_section_index?: number;
  progress?: number;
}


export const getSessionById = async (sessionId: string): Promise<SessionMetadata> => {
  try {
    const response = await httpClient.get<{ data: SessionMetadata }>(`/mock-test/${sessionId}`);

    const sessionData = response.data.data || response.data;


    return sessionData;
  } catch (err: any) {
    throw err;
  }
};

export interface ProgressAnalytics {
  total_tests: number;
  average_score: number;
  average_accuracy?: number; // Optional - calculated if not provided
  best_score: number;
  latest_score?: number;
  improvement?: number;
  overall_grade?: string; // Optional - calculated from average_score
  improvement_trend?: 'improving' | 'declining' | 'stable'; // Optional - calculated from improvement
}

export const getProgressAnalytics = async (): Promise<ProgressAnalytics> => {
  try {
    const response = await httpClient.get<any>('/mock-test/analytics/progress');

    console.log('[getProgressAnalytics] raw response:', JSON.stringify(response.data, null, 2));

    let analyticsData: ProgressAnalytics | null = null;

    // Normalise: unwrap common envelope shapes
    // Possible shapes: { summary: {...} }, { data: { summary: {...} } },
    //                  { data: [...], summary: {...} }, or flat object
    const raw: Record<string, any> =
      response.data?.summary && typeof response.data.summary === 'object' && !Array.isArray(response.data.summary)
        ? response.data.summary
        : response.data?.data?.summary && typeof response.data.data.summary === 'object'
          ? response.data.data.summary
          : response.data?.total_tests !== undefined
            ? response.data
            : typeof response.data === 'object' && response.data !== null
              ? response.data
              : null;

    if (!raw) {
      throw new Error('Invalid response: missing analytics data');
    }

    // average_score  — raw marks (e.g. 28 out of 40)
    const average_score: number =
      typeof raw.average_score === 'number' ? raw.average_score :
      typeof raw.avg_score     === 'number' ? raw.avg_score     : 0;

    // average_accuracy — percentage (0-100).
    // Backend may return it directly; if not, derive from average_score
    // (treat scores ≤ 1 as already a fraction, >1 as raw marks out of ~40 questions)
    let average_accuracy: number | undefined =
      typeof raw.average_accuracy === 'number' ? raw.average_accuracy :
      typeof raw.avg_accuracy     === 'number' ? raw.avg_accuracy     :
      undefined;

    if (average_accuracy === undefined && average_score > 0) {
      // If the score looks like a percentage (0-100) keep it; otherwise assume raw/40
      average_accuracy = average_score > 1 && average_score <= 100
        ? average_score          // backend already sent percentage in average_score
        : Math.round((average_score / 40) * 100);
    }

    const best_score: number =
      typeof raw.best_score  === 'number' ? raw.best_score  :
      typeof raw.highest_score === 'number' ? raw.highest_score : 0;

    const total_tests = raw.total_tests ?? raw.tests_taken ?? 0;

    // If the backend has nothing real for this user — no tests taken AND no
    // score AND no best — refuse to synthesize a fake "Grade F / Stable"
    // payload. Throw so the page's .catch hides the card entirely.
    if (total_tests === 0 && average_score === 0 && best_score === 0 && average_accuracy === undefined) {
      throw new Error('No analytics data yet — user has no completed tests');
    }

    // Grade based on accuracy percentage. Only computed when we have at least
    // one real numeric signal above; otherwise we'd have thrown.
    const pct = average_accuracy ?? (average_score > 0 ? average_score : 0);
    let overall_grade = 'F';
    if (pct >= 90) overall_grade = 'A';
    else if (pct >= 80) overall_grade = 'B';
    else if (pct >= 70) overall_grade = 'C';
    else if (pct >= 60) overall_grade = 'D';

    // Trend
    let improvement_trend: 'improving' | 'declining' | 'stable' = 'stable';
    const imp = raw.improvement ?? raw.score_improvement ?? raw.trend;
    if (typeof imp === 'number') {
      if (imp > 5) improvement_trend = 'improving';
      else if (imp < -5) improvement_trend = 'declining';
    } else if (typeof imp === 'string') {
      if (imp === 'improving') improvement_trend = 'improving';
      else if (imp === 'declining') improvement_trend = 'declining';
    }

    analyticsData = {
      total_tests,
      average_score,
      average_accuracy,
      best_score,
      latest_score:      raw.latest_score ?? raw.last_score,
      improvement:       typeof imp === 'number' ? imp : undefined,
      overall_grade,
      improvement_trend,
    };

    console.log('[getProgressAnalytics] mapped:', analyticsData);
    return analyticsData;
  } catch (err: any) {
    throw err;
  }
};

export interface WeakArea {
  topic: string;
  accuracy: number;
  suggestion: string;
}

export interface WeakAreasAnalytics {
  weak_areas: WeakArea[];
  recommendations: string[];
}

export const getWeakAreasAnalytics = async (): Promise<WeakAreasAnalytics> => {
  try {
    const response = await httpClient.get<any>('/mock-test/analytics/weak-areas');
    console.log('[getWeakAreasAnalytics] raw:', JSON.stringify(response.data, null, 2));


    let analyticsData: WeakAreasAnalytics | null = null;

    // Pick the best accuracy value from an item regardless of exact field name.
    // Backend may send 0–1 decimal (e.g. 0.10) or 0–100 percentage (e.g. 10).
    // Read the score from the field the backend actually sends (`score_percent`,
    // already 0-100 and rounded to 1dp), with narrow fallbacks for older shapes.
    //
    // This replaces a scan that fell back to "any non-zero numeric field" — which
    // would happily report an attempts count or a question total as if it were an
    // accuracy percentage. Nothing here guesses: an unrecognised payload reads 0
    // rather than inventing a number.
    const extractAccuracy = (item: any): number => {
      const candidates = [item?.score_percent, item?.accuracy, item?.accuracy_percentage, item?.score];
      const raw = candidates.find(v => typeof v === 'number' && !isNaN(v));
      if (typeof raw !== 'number') return 0;
      // Some older payloads express accuracy as a 0-1 fraction. Only treat a value
      // as a fraction when it is strictly below 1 — 1 itself is far more likely to
      // mean "1%" on a weak-area row than "100%".
      return Math.round(raw > 0 && raw < 1 ? raw * 100 : raw);
    };

    const isWeakItem = (item: any): boolean => {
      const acc = extractAccuracy(item);
      return item.is_weak === true || (item.is_weak !== false && acc < 70);
    };

    // Score-tiered suggestion. Used when the backend doesn't return a
    // per-topic suggestion, or when it returns the same boilerplate for
    // every row. Each band has distinct phrasing so the user gets actionable
    // advice that varies with how weak the topic actually is.
    const suggestionFor = (topic: string, accuracy: number, attempts: number): string => {
      const t = topic || 'this topic';
      const attemptsTail = attempts > 0
        ? ` (based on ${attempts} attempt${attempts === 1 ? '' : 's'})`
        : '';
      if (accuracy < 30) {
        return `Critical gap in ${t} — restart from the fundamentals before attempting more questions${attemptsTail}.`;
      }
      if (accuracy < 45) {
        return `Major weakness in ${t} — block out 30–45 min daily on core concepts and worked examples${attemptsTail}.`;
      }
      if (accuracy < 55) {
        return `${t} needs focused practice — aim for 10 fresh problems a day and review every mistake${attemptsTail}.`;
      }
      if (accuracy < 65) {
        return `${t} is below the cutoff — drill the patterns you keep missing and time yourself${attemptsTail}.`;
      }
      if (accuracy < 75) {
        return `Close to passing on ${t} — tighten accuracy on the trickier sub-types and try mixed sets${attemptsTail}.`;
      }
      if (accuracy < 85) {
        return `${t} is solid — polish the harder questions and work on speed${attemptsTail}.`;
      }
      return `Strong on ${t} — keep momentum with a weekly refresher set${attemptsTail}.`;
    };

    // Humanise a backend slug ("time_and_work") into a label ("Time And Work").
    // Only used as a last resort — the backend normally sends a real `section` name.
    const humanise = (s: string): string =>
      s.replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim();

    const toWeakArea = (item: any): WeakArea => {
      // The backend emits TWO kinds of row: a section-level one (subcategory null)
      // whose score is the section's accuracy, and per-subcategory rows scored on
      // that topic alone. Labelling both with just the section name made a topic's
      // score read as the section's score — the reported wrong accuracy.
      // Section rows keep the plain section name; subcategory rows are qualified
      // with the topic, so each number is labelled with what it measures.
      const sectionName = humanise(String(
        item.section ?? item.section_id ?? item.topic ?? item.category ?? item.name ?? 'Unknown'
      ));
      const subcategory = typeof item.subcategory === 'string' ? item.subcategory.trim() : '';
      const topic = subcategory
        ? `${sectionName} · ${humanise(subcategory)}`
        : sectionName;
      const accuracy = extractAccuracy(item);
      const attempts: number = item.attempts ?? item.total_attempts ?? item.count ?? 0;

      // Always compute the suggestion locally from the score band. The
      // backend's suggestion field has been observed to return the same
      // boilerplate text ("Need urgent improvement", "Work on …", etc.) for
      // every row regardless of accuracy, which defeats the purpose. Local
      // tiering guarantees each row reads differently.
      const suggestion = suggestionFor(topic, accuracy, attempts);

      return { topic, accuracy, suggestion };
    };

    const buildResult = (items: any[], backendRecs: unknown): WeakAreasAnalytics => {
      let weakItems = items.filter(isWeakItem);
      if (weakItems.length === 0) weakItems = items; // show all if nothing flagged

      // Section and subcategory rows are now labelled distinctly, so they are no
      // longer duplicates to be collapsed. Collapsing them by section and keeping
      // the LOWEST score is what displayed a subcategory's accuracy under the
      // section's name. Dedupe only on the final label, which can still repeat if
      // the backend sends the same row twice.
      const byLabel = new Map<string, WeakArea>();
      for (const area of weakItems.map(toWeakArea)) {
        if (!byLabel.has(area.topic)) byLabel.set(area.topic, area);
      }
      const weakAreas = [...byLabel.values()].sort((a, b) => a.accuracy - b.accuracy);
      // Only forward recommendations that the backend actually sent. Removed
      // the previous "Focus on: X, Y, Z" / "Practice weak areas regularly"
      // fabrications — those were frontend boilerplate that looked like real
      // backend advice. If the backend has nothing to say, render nothing.
      const recommendations: string[] = Array.isArray(backendRecs)
        ? backendRecs.filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
        : [];
      return { weak_areas: weakAreas, recommendations };
    };

    // Map backend response format to frontend WeakAreasAnalytics format
    const backendRecs = response.data?.recommendations;
    if (response.data?.data && Array.isArray(response.data.data)) {
      analyticsData = buildResult(response.data.data, backendRecs);
    } else if (response.data?.weak_areas && Array.isArray(response.data.weak_areas)) {
      // Don't pass through raw — normalise accuracy values
      analyticsData = buildResult(response.data.weak_areas, backendRecs);
    } else if (Array.isArray(response.data)) {
      analyticsData = buildResult(response.data, backendRecs);
    }

    if (!analyticsData) {
      throw new Error('Invalid response: missing weak areas data');
    }


    return analyticsData;
  } catch (err: any) {
    throw err;
  }
};

export interface LeaderboardEntry {
  rank: number;
  user_id?: string;
  /** May be undefined when the backend sends no name for the entry. */
  name?: string;
  is_current_user?: boolean;
  score?: number;
  accuracy?: number;
  tests_completed?: number;
  last_test_date?: string;
  badge?: string;
}

export interface Leaderboard {
  period: string;
  total_participants: number;
  your_rank?: number;
  your_score?: number;
  entries: LeaderboardEntry[];
  /**
   * The caller's OWN choice to be named on this (platform-wide) leaderboard.
   * null = the server could not read it (or an older backend did not send it):
   * never treat that as "off", which would tell a listed user they are hidden.
   */
  my_opt_in: boolean | null;
}

export const getLeaderboard = async (): Promise<Leaderboard> => {
  try {
    const response = await httpClient.get<any>('/mock-test/analytics/leaderboard');

    let leaderboardData: Leaderboard | null = null;

    const raw = response.data;

    // Handle flat response: { total_users, rank, top_10, ... }
    if (raw && typeof raw === 'object') {
      const list: any[] = Array.isArray(raw.top_10) ? raw.top_10
        : Array.isArray(raw.data) ? raw.data
        : Array.isArray(raw.entries) ? raw.entries
        : [];

      // Carry the entry through even when the backend sends no name — an older
      // backend omits the name field entirely, and dropping those entries left
      // the leaderboard with a single row. `is_current_user` is preserved so the
      // UI can label the caller's own row with their real username rather than
      // the placeholder string "You".
      const entries: LeaderboardEntry[] = list
        .map((item: any, idx: number): LeaderboardEntry => {
          const realName: string | undefined =
            item.display_name ?? item.username ?? item.name ?? item.user_name;

          const rawAcc = item.accuracy ?? item.accuracy_pct ?? item.accuracy_percentage;
          const rawTests = item.tests_completed ?? item.total_tests ?? item.tests;
          return {
            rank: item.rank ?? idx + 1,
            name: realName,
            is_current_user: !!item.is_current_user,
            score: (item.score ?? item.total_score ?? item.avg_score) != null
              ? Math.round((item.score ?? item.total_score ?? item.avg_score) * 10) / 10
              : undefined,
            accuracy: rawAcc != null ? Math.round(rawAcc) : undefined,
            tests_completed: rawTests != null ? rawTests : undefined,
            last_test_date: item.last_test_date ?? item.date ?? item.last_attempt,
            badge: item.badge ?? undefined,
          };
        });

      leaderboardData = {
        period: raw.period || 'All Time',
        total_participants: raw.total_participants ?? raw.total_users ?? raw.total_attempts ?? entries.length,
        your_rank: raw.your_rank ?? raw.rank,
        your_score: (raw.your_score ?? raw.your_avg_score ?? raw.avg_score) != null
          ? Math.round((raw.your_score ?? raw.your_avg_score ?? raw.avg_score) * 10) / 10
          : undefined,
        entries,
        my_opt_in: typeof raw.my_leaderboard_opt_in === 'boolean' ? raw.my_leaderboard_opt_in : null,
      };
    }

    if (!leaderboardData) {
      throw new Error('Invalid response: missing leaderboard data');
    }


    return leaderboardData;
  } catch (err: any) {
    throw err;
  }
};

export interface MockTestLeaderboardConsent {
  opt_in: boolean;
  changed: boolean;
}

/**
 * Turn the caller's OWN name on the mock-test leaderboard on or off.
 * The body carries no user id: the server changes only the signed-in user.
 * Separate from the college leaderboard choice (institutionApi).
 */
export const setMyMockTestLeaderboardConsent = async (
  optIn: boolean,
): Promise<MockTestLeaderboardConsent> => {
  const response = await httpClient.put<MockTestLeaderboardConsent>(
    '/mock-test/analytics/leaderboard/consent', { opt_in: optIn },
  );
  return response.data;
};

export interface QuestionExplanationRequest {
  question_text: string;
  options: string[];
  correct_answer: string;
  user_answer?: string;
  is_correct?: boolean;
}

export interface QuestionExplanationResponse {
  explanation: string;
  solution_steps: string[];
  common_mistakes: string[];
}


export const generateQuestionExplanation = async (
  request: QuestionExplanationRequest
): Promise<QuestionExplanationResponse> => {
  try {
    const prompt = `Briefly explain why "${request.correct_answer}" is correct.

Q: ${request.question_text}

Options: ${request.options.join(', ')}

Why correct: ${request.correct_answer}
${request.user_answer ? `Student chose: ${request.user_answer}` : 'Not answered'}

Explain: Why this is right and others are wrong.`;

    const aiResponse = await httpClient.post<{ content?: string; description?: string; summary?: string }>(
      '/ai/generate-description',
      { type: 'summary', prompt }
    );

    const explanation = aiResponse.data?.summary || aiResponse.data?.description || aiResponse.data?.content || '';

    return {
      explanation: explanation || '',
      solution_steps: [],
      common_mistakes: [],
    };
  } catch (err: any) {
    console.log('[generateQuestionExplanation] AI unavailable, using fallback');
    // Return fallback explanation instead of throwing
    return {
      explanation: '',
      solution_steps: [],
      common_mistakes: [],
    };
  }
};
