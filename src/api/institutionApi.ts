/**
 * Institution (college) platform API client.
 *
 * 1:1 with careerbot-api's `/api/v1/institution/*` routes:
 *
 *   GET  /institution/memberships                  listMemberships
 *   GET  /institution/feature-access               getMyFeatureAccess
 *   POST /institution/session                      createInstitutionSession
 *   POST /institution/departments                  createDepartment
 *   GET  /institution/departments                  listDepartments
 *   POST /institution/batches                      createBatch
 *   GET  /institution/batches                      listBatches
 *   POST /institution/sections                     createSection
 *   GET  /institution/sections?department_id=      listSections
 *   POST /institution/members                      createMember
 *   POST /institution/students                     createStudent
 *   GET  /institution/students                     listStudents
 *   GET  /institution/students/{id}                getStudent
 *   POST /institution/faculty-assignments          assignStudentsToFaculty
 *   POST /institution/progress                     recordProgress
 *   GET  /institution/students/{id}/progress       listStudentProgress
 *   GET  /institution/renewal                      getRenewal
 *   PUT  /institution/renewal                      submitRenewal
 *
 * TOKEN RULE (the thing that is easy to get wrong): every route except
 * `listMemberships` and `createInstitutionSession` runs on the INSTITUTION
 * token minted by POST /session — the one carrying `inst_mid`. The consumer
 * httpOnly cookie is not enough. `withInstitutionAuth` attaches it explicitly
 * and throws INVALID_TOKEN rather than letting a request run un-scoped.
 *
 * Goes through `httpClient` (src/lib/http.ts) for the shared base URL,
 * correlation id and tenant header, but opts OUT of its 401 redirect: an
 * expired *institution* token means "renew the college token" (scopedHttp),
 * not "your CareerBOT session ended".
 */
import axios, { type AxiosRequestConfig } from 'axios';
import { httpClient } from '@/lib/http';
import { onAccountChanged } from '@/lib/accountChange';
import {
  getInstitutionSession,
  institutionAuthHeader,
  setInstitutionSession,
} from '@/lib/institutionSession';
import type { InstitutionErrorReason, ReadOnlyReason } from '@/lib/institutionMessages';
import { ERROR_MESSAGES, isReadOnlyReason } from '@/lib/institutionMessages';
import type {
  Batch,
  BulkImportResponse,
  BulkStudentRow,
  CreateBatchRequest,
  CreateDepartmentRequest,
  CreateFacultyAssignmentRequest,
  CreateInstitutionSessionRequest,
  CreateMemberRequest,
  CreateProgressRequest,
  CreateSectionRequest,
  CreateStudentRequest,
  UpdateStudentRequest,
  StudentStatus,
  StudentStatusResult,
  FacultyRoster,
  RemoveAssignmentsResult,
  MoveAssignmentsRequest,
  MoveAssignmentsResult,
  Department,
  FacultyAssignmentResult,
  InstitutionMembership,
  InstitutionSession,
  ListSectionsParams,
  MemberRecord,
  ProgressRecord,
  Readiness,
  Standing,
  Leaderboard,
  LeaderboardConsent,
  CohortComparison,
  SeatOverview,
  RosterReport,
  FacultyReport,
  MyPeople,
  StudentTask,
  StudentTaskList,
  SetTasksRequest,
  SetTasksResult,
  Section,
  Student,
  Paged,
  ListStudentsParams,
  InstitutionContext,
  IssuedInvite,
  ClaimResult,
  RenewalOverview,
  SubmitRenewalRequest,
  SubmitRenewalResult,
} from '@/types/institution';

const BASE = '/institution';

/** A single field the server rejected, for inline form validation. */
export interface InstitutionFieldError {
  field: string;
  message: string;
}

// ── error class ───────────────────────────────────────────────
/**
 * Thrown by every function in this file on a non-success outcome.
 *
 * Components branch on `reason` — the canonical classification taken from the
 * envelope's `error.details.reason` when present, and derived from the HTTP
 * status only as a fallback. They never branch on `message`, which is backend
 * copy and may change.
 */
export class InstitutionApiError extends Error {
  readonly reason: InstitutionErrorReason;
  readonly status: number | undefined;
  /** Populated for INVALID_REQUEST so a form can mark the offending input. */
  readonly fieldErrors: InstitutionFieldError[];
  readonly backendErrorCode?: string;
  readonly errorId?: string;
  readonly requestId?: string;
  /** The request belonged to a college session that is no longer the active
   *  one (a college switch or account change while it was in flight). It is
   *  not a failure of the current college: never published as stale or
   *  read-only, and never shown (ErrorNotice / FormError render nothing). */
  readonly cancelled: boolean;

  constructor(args: {
    reason: InstitutionErrorReason;
    status?: number;
    message?: string;
    fieldErrors?: InstitutionFieldError[];
    backendErrorCode?: string;
    errorId?: string;
    requestId?: string;
    cancelled?: boolean;
  }) {
    super(args.message?.trim() || ERROR_MESSAGES[args.reason]);
    this.name = 'InstitutionApiError';
    this.reason = args.reason;
    this.status = args.status;
    this.fieldErrors = args.fieldErrors ?? [];
    this.backendErrorCode = args.backendErrorCode;
    this.errorId = args.errorId;
    this.requestId = args.requestId;
    this.cancelled = args.cancelled ?? false;
  }

  /** True when the college is readable but not writable. */
  get isReadOnlyState(): boolean {
    return isReadOnlyReason(this.reason);
  }
}

// ── read-only observer ────────────────────────────────────────
/**
 * There is no route that reports a college's subscription status, so the UI
 * cannot know it is paused until a write is refused. Every mapped error is
 * therefore published here; `InstitutionProvider` subscribes and flips the
 * whole area into read-only mode the first time one arrives, so a single
 * refusal in one corner disables write affordances everywhere instead of each
 * screen rediscovering it. See the report note on the missing status route.
 */
type ReadOnlyListener = (reason: ReadOnlyReason) => void;
const readOnlyListeners = new Set<ReadOnlyListener>();

export function onInstitutionReadOnly(listener: ReadOnlyListener): () => void {
  readOnlyListeners.add(listener);
  return () => {
    readOnlyListeners.delete(listener);
  };
}

type StaleSessionListener = () => void;
const staleSessionListeners = new Set<StaleSessionListener>();

/** Fires when the stored college token stops being usable.
 *
 *  Without this the UI is stuck forever: the gate sees a stored session so it
 *  skips auto-select, every scoped call is refused, and the user sits looking
 *  at a college name in the sidebar with zeroes in every panel and no way out
 *  short of clearing browser storage.
 *
 *  It is not an edge case. It happens whenever a membership is revoked, a
 *  college is removed, or the row the token names is rebuilt -- the token is
 *  still cryptographically valid, it just points at something that is gone. */
export function onInstitutionSessionStale(listener: StaleSessionListener): () => void {
  staleSessionListeners.add(listener);
  return () => {
    staleSessionListeners.delete(listener);
  };
}

/** True when the failed request was sent with the COLLEGE token. The consumer
 *  calls (memberships, session exchange) authenticate with the cookie and carry
 *  no Authorization header, so a 401 on those is a different problem. */
function carriedCollegeToken(err: unknown): boolean {
  return authorizationSent(err) !== null;
}

function publishStaleSession(
  error: InstitutionApiError,
  status?: number,
  sentCollegeToken = false,
): void {
  // The backend answers 403 with FORBIDDEN for a membership it cannot resolve
  // -- deliberately indistinguishable from "not yours", so the response does
  // not disclose whether the membership exists. The MESSAGE is what
  // distinguishes it, and matching on it is unpleasant but it is the only
  // signal available without weakening that property.
  const looksStale =
    (status === 403 || status === 401) &&
    /no active institution membership|membership not found|not usable|malformed/i.test(
      error.message ?? '',
    );
  // AN EXPIRED OR REJECTED COLLEGE TOKEN. The college token is not refreshed
  // like the login token, so once it lapses every college call answers 401 --
  // with a message ("Invalid authentication token" and similar) that none of the
  // phrases above match. That left the stored session in place, every panel at
  // zero, and nothing recovering until the tab was closed. A 401 on a request
  // that carried the COLLEGE token is the token itself being refused, so it is
  // stale by definition and is dropped so the user can pick the college again.
  const tokenRefused = status === 401 && sentCollegeToken;
  if (!looksStale && !tokenRefused) return;
  staleSessionListeners.forEach((listener) => listener());
}

function publishReadOnly(error: InstitutionApiError): void {
  const reason = error.reason;
  // Capture into a local first: narrowing on a property is discarded inside the
  // forEach closure, so `error.reason` would widen back to the full union.
  if (!isReadOnlyReason(reason)) return;
  readOnlyListeners.forEach((listener) => listener(reason));
}

// ── envelope parsing ──────────────────────────────────────────
interface ErrorEnvelope {
  success?: boolean;
  error?: {
    message?: string;
    error_code?: string;
    error_id?: string;
    request_id?: string;
    path?: string;
    details?: Record<string, unknown>;
  };
  detail?: string | Array<{ loc?: Array<string | number>; msg?: string }>;
}

/**
 * Every reason the server may name. Derived from the copy table so a reason
 * added there is recognised here too (and one added here cannot lack copy);
 * the two transport classifications are the client's own, never the server's.
 */
const KNOWN_REASONS: readonly InstitutionErrorReason[] = (
  Object.keys(ERROR_MESSAGES) as InstitutionErrorReason[]
).filter((r) => r !== 'NETWORK' && r !== 'UNKNOWN');

function reasonFromDetails(details: Record<string, unknown> | undefined): InstitutionErrorReason | null {
  const raw = details?.reason;
  if (typeof raw !== 'string') return null;
  const upper = raw.toUpperCase() as InstitutionErrorReason;
  return KNOWN_REASONS.includes(upper) ? upper : null;
}

/** Status-only fallback for a failure that carries no `details.reason`. */
function reasonFromStatus(status: number | undefined): InstitutionErrorReason {
  if (status === 400 || status === 422) return 'INVALID_REQUEST';
  if (status === 401) return 'INVALID_TOKEN';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  return 'UNKNOWN';
}

/**
 * Pull field-level errors out of whichever shape the server used. The agreed
 * envelope only documents `details.reason`, so this reads the three shapes the
 * rest of this API is known to emit and quietly yields nothing otherwise —
 * a form then shows the message at form level instead of on a field.
 */
function parseFieldErrors(data: ErrorEnvelope | undefined): InstitutionFieldError[] {
  const out: InstitutionFieldError[] = [];
  const details = data?.error?.details;

  // 1. { details: { field: "admission_number", message?: "..." } }
  if (typeof details?.field === 'string') {
    out.push({
      field: details.field,
      message:
        typeof details.message === 'string' && details.message
          ? details.message
          : data?.error?.message || ERROR_MESSAGES.INVALID_REQUEST,
    });
  }

  // 2. { details: { validation_errors: [{ field, message }] } }
  const validationErrors = details?.validation_errors;
  if (Array.isArray(validationErrors)) {
    validationErrors.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const e = entry as Record<string, unknown>;
      if (typeof e.field === 'string') {
        out.push({
          field: e.field,
          message: typeof e.message === 'string' ? e.message : ERROR_MESSAGES.INVALID_REQUEST,
        });
      }
    });
  }

  // 3. FastAPI's raw 422: { detail: [{ loc: ["body", "field"], msg }] }
  if (data && Array.isArray(data.detail)) {
    data.detail.forEach((entry) => {
      const field = entry?.loc?.filter((p) => typeof p === 'string' && p !== 'body').pop();
      if (typeof field === 'string') {
        out.push({ field, message: entry.msg || ERROR_MESSAGES.INVALID_REQUEST });
      }
    });
  }

  return out;
}

function mapError(err: unknown): InstitutionApiError {
  if (err instanceof InstitutionApiError) return err;

  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    const data = err.response?.data as ErrorEnvelope | undefined;

    // No response at all = the request never landed.
    if (!err.response) {
      return new InstitutionApiError({ reason: 'NETWORK', message: ERROR_MESSAGES.NETWORK });
    }

    // `details.reason` is authoritative; status is only a fallback. A paused
    // college answers 403, and so does a role violation — collapsing them into
    // one message would tell a placement officer they lack access to their own
    // college the day the invoice is late.
    const reason = reasonFromDetails(data?.error?.details) ?? reasonFromStatus(status);

    return new InstitutionApiError({
      reason,
      status,
      message: data?.error?.message,
      fieldErrors: reason === 'INVALID_REQUEST' ? parseFieldErrors(data) : [],
      backendErrorCode: data?.error?.error_code,
      errorId: data?.error?.error_id,
      requestId: data?.error?.request_id,
    });
  }

  return new InstitutionApiError({
    reason: 'UNKNOWN',
    message: err instanceof Error ? err.message : undefined,
  });
}

/** Map, publish read-only and stale-session state, then rethrow. */
function fail(err: unknown): never {
  const mapped = mapError(err);
  // A request from a college session that is no longer active says nothing
  // about the current one: publishing it as stale would clear the college
  // the user has just switched to.
  if (mapped.cancelled) throw mapped;
  publishReadOnly(mapped);
  publishStaleSession(
    mapped,
    axios.isAxiosError(err) ? err.response?.status : undefined,
    carriedCollegeToken(err),
  );
  throw mapped;
}

/** Map and rethrow WITHOUT publishing college state.
 *
 *  For calls that are not about the active college -- the invite claim names
 *  a college the person is not in yet. A trial-ended refusal there is about
 *  THAT college; publishing it would flip whatever college is currently open
 *  into read-only mode. */
function failWithoutPublishing(err: unknown): never {
  throw mapError(err);
}

// ── request config ────────────────────────────────────────────
/**
 * `X-Skip-Auth-Redirect` stops `http.ts` from treating an institution 401 as a
 * consumer-session expiry and bouncing the user to the login modal.
 */
const SKIP_REDIRECT_HEADERS = { 'X-Skip-Auth-Redirect': 'true' } as const;

function withInstitutionAuth(extraHeaders: Record<string, string> = {}) {
  const auth = institutionAuthHeader();
  if (!auth) {
    throw new InstitutionApiError({
      reason: 'INVALID_TOKEN',
      message: 'Pick a college to continue.',
    });
  }
  return { headers: { ...SKIP_REDIRECT_HEADERS, ...extraHeaders, Authorization: auth } };
}

/**
 * Headers for the calls that run on the LOGIN cookie and only ever for a
 * signed-in account (the memberships read inside /institution, the college
 * session exchange).
 *
 * `X-Skip-Login-Redirect`, not `X-Skip-Auth-Redirect`: http.ts still runs its
 * single-flight 401 refresh and replays the call, and only skips the bounce to
 * the login modal if the refresh itself is refused. `X-Skip-Auth-Redirect`
 * skipped the refresh too, so once the 30-minute login access token lapsed --
 * nothing refreshes it proactively inside /institution -- these calls failed
 * and the college area showed "Your college session ended" with no way on
 * (AB#2951). The college-token calls keep `X-Skip-Auth-Redirect`: a 401 there
 * is the college token, which a login refresh cannot fix (see scopedHttp).
 */
const SIGNED_IN_CONSUMER_HEADERS = { 'X-Skip-Login-Redirect': 'true' } as const;

// ── college token renewal ─────────────────────────────────────
/**
 * The college token is a normal access token with an `inst_mid` claim, minted
 * once by POST /institution/session, so it expires on the same clock as the
 * login access token -- and nothing renewed it. Every college screen opened
 * longer than that ended in "Your college session ended" (AB#2951).
 *
 * Renewal mints a new one for the SAME membership on the login cookie (which
 * http.ts refreshes on its own 401 when it has lapsed too), stores it the way
 * selectMembership does, and the refused request is sent once more. One
 * renewal at a time, shared by every request refused meanwhile -- the same
 * single-flight shape as the login refresh (userRefreshCoordinator).
 *
 * Renewal never changes which college or role the tab is in: a token minted
 * for a different college or role, a session cleared or switched while it was
 * in flight, or an in-page account change all leave it unrenewed, and the
 * refused request then goes through the stale-session recovery as before.
 */
let collegeRenewal: { membershipId: string; promise: Promise<string | null> } | null = null;
// Bumped on every in-page account change: a renewal started for the previous
// account must not store its token for the next one.
let renewalEpoch = 0;

onAccountChanged(() => {
  renewalEpoch += 1;
  collegeRenewal = null;
});

function authorizationSent(err: unknown): string | null {
  if (!axios.isAxiosError(err)) return null;
  const headers = err.config?.headers as
    | { Authorization?: unknown; get?: (name: string) => unknown }
    | undefined;
  const value = headers?.Authorization ?? headers?.get?.('Authorization');
  return typeof value === 'string' && value.length > 0 ? value : null;
}

async function mintCollegeToken(): Promise<string | null> {
  const stored = getInstitutionSession();
  if (!stored) return null;
  const epoch = renewalEpoch;
  let minted: InstitutionSession;
  try {
    const response = await httpClient.post<InstitutionSession>(
      `${BASE}/session`,
      { membership_id: stored.membership_id },
      { headers: SIGNED_IN_CONSUMER_HEADERS },
    );
    minted = response.data;
  } catch (err) {
    // Refused or unreachable: not renewed. Anything that is not an HTTP
    // failure is a bug and is not swallowed.
    if (axios.isAxiosError(err)) return null;
    throw err;
  }
  if (epoch !== renewalEpoch) return null;
  const now = getInstitutionSession();
  if (!now || now.membership_id !== stored.membership_id) return null;
  if (
    !minted ||
    typeof minted.access_token !== 'string' ||
    !minted.access_token ||
    minted.institution_id !== stored.institution_id ||
    minted.role !== stored.role
  ) {
    return null;
  }
  setInstitutionSession({ ...minted, membership_id: stored.membership_id });
  return institutionAuthHeader();
}

/**
 * A fresh college Authorization value after `refused` was turned down, or null
 * when the college session cannot be renewed. Exported for tests.
 */
function renewCollegeSession(refused: string): Promise<string | null> {
  const stored = getInstitutionSession();
  if (!stored) return Promise.resolve(null);
  // Another request already renewed THIS session while this one was in
  // flight. (The caller has already checked the session is still the one the
  // request was sent under, so a different header here is a renewal, not a
  // different college.)
  const current = institutionAuthHeader();
  if (current && current !== refused) return Promise.resolve(current);
  // Shared only by requests of the SAME membership: a renewal still running
  // for the college the user just left must not answer for the new one.
  if (!collegeRenewal || collegeRenewal.membershipId !== stored.membership_id) {
    const entry = {
      membershipId: stored.membership_id,
      promise: mintCollegeToken().finally(() => {
        if (collegeRenewal === entry) collegeRenewal = null;
      }),
    };
    collegeRenewal = entry;
  }
  return collegeRenewal.promise;
}

/** Which college session a request was sent under. */
interface SessionIdentity {
  membershipId: string;
  institutionId: string;
  role: string;
  epoch: number;
}

function activeSessionIdentity(): SessionIdentity | null {
  const s = getInstitutionSession();
  return s
    ? {
        membershipId: s.membership_id,
        institutionId: s.institution_id,
        role: s.role,
        epoch: renewalEpoch,
      }
    : null;
}

function sameSession(a: SessionIdentity | null, b: SessionIdentity | null): boolean {
  return Boolean(
    a && b && a.membershipId === b.membershipId && a.institutionId === b.institutionId
      && a.role === b.role && a.epoch === b.epoch,
  );
}

function sessionSwitched(err: unknown): InstitutionApiError {
  return new InstitutionApiError({
    reason: 'INVALID_TOKEN',
    status: axios.isAxiosError(err) ? err.response?.status : undefined,
    message: 'This request was for a college you are no longer in.',
    cancelled: true,
  });
}

/**
 * Send a college-token request; on a 401 for that token, renew it once and
 * send the request again. A 401 means the token was refused before the
 * handler ran, so resending is safe for writes too (http.ts replays the same
 * way after a login refresh). Every other failure, and a second 401, is
 * returned to the caller unchanged, so fail() still publishes stale/read-only.
 *
 * EVERY completion -- success or failure, first attempt or resend -- is bound
 * to the session it was sent under (ADO 2951 review r3). If the user switched
 * college, role or account while it was in flight, the answer belongs to the
 * session they left:
 *   - a FAILURE is never published as stale or read-only for the new session;
 *     the caller gets a cancelled InstitutionApiError.
 *   - a READ's success is not delivered into the new session's view; the
 *     caller gets a cancelled InstitutionApiError.
 *   - a WRITE's success IS returned. The server already applied it, and the
 *     answer is about the action the user took, not data for the new view;
 *     reporting it as a failure made screens say "not saved" for a write that
 *     was saved (ADO 2951 review r3, ai-review P2 on 528bdeac). Screens that
 *     refresh a list after a write already re-check the college themselves
 *     (assignments page: afterStaleWrite).
 */
async function sendWithCollegeRenewal<R>(
  kind: 'read' | 'write',
  config: AxiosRequestConfig,
  send: (config: AxiosRequestConfig) => Promise<R>,
): Promise<R> {
  // BOUND TO THE COLLEGE IT WAS SENT FOR (ADO 2951 review). The URL and body
  // were built for this session; resending them under another college's
  // token would create that invite, student or record in the wrong college.
  // withInstitutionAuth() ran at the call site in this same tick, so the
  // session read here is the one the Authorization header came from.
  const origin = activeSessionIdentity();
  // No stored session when it was sent: nothing to bind to, so nothing is
  // cancelled or renewed and the result is handled as before.
  const switched = (): boolean => origin !== null && !sameSession(origin, activeSessionIdentity());

  let first: { ok: true; value: R } | { ok: false; error: unknown };
  try {
    first = { ok: true, value: await send(config) };
  } catch (error) {
    first = { ok: false, error };
  }
  if (first.ok && kind === 'write') return first.value;
  if (switched()) throw sessionSwitched(first.ok ? undefined : first.error);
  if (first.ok) return first.value;

  const err = first.error;
  const refused = authorizationSent(err);
  if (!origin || !axios.isAxiosError(err) || err.response?.status !== 401 || !refused) throw err;
  const renewed = await renewCollegeSession(refused);
  if (switched()) throw sessionSwitched(err);
  if (!renewed) throw err;
  const headers = { ...(config.headers as Record<string, string> | undefined), Authorization: renewed };
  let retry: { ok: true; value: R } | { ok: false; error: unknown };
  try {
    retry = { ok: true, value: await send({ ...config, headers }) };
  } catch (error) {
    retry = { ok: false, error };
  }
  if (retry.ok && kind === 'write') return retry.value;
  if (switched()) throw sessionSwitched(retry.ok ? undefined : retry.error);
  if (retry.ok) return retry.value;
  throw retry.error;
}

/** httpClient for the college-token routes: same calls, plus renewal. */
const scopedHttp = {
  get: <T = unknown>(url: string, config: AxiosRequestConfig) =>
    sendWithCollegeRenewal('read', config, (c) => httpClient.get<T>(url, c)),
  post: <T = unknown>(url: string, data: object | undefined, config: AxiosRequestConfig) =>
    sendWithCollegeRenewal('write', config, (c) => httpClient.post<T>(url, data, c)),
  put: <T = unknown>(url: string, data: object | undefined, config: AxiosRequestConfig) =>
    sendWithCollegeRenewal('write', config, (c) => httpClient.put<T>(url, data, c)),
  patch: <T = unknown>(url: string, data: object | undefined, config: AxiosRequestConfig) =>
    sendWithCollegeRenewal('write', config, (c) => httpClient.patch<T>(url, data, c)),
  delete: <T = unknown>(url: string, config: AxiosRequestConfig) =>
    sendWithCollegeRenewal('write', config, (c) => httpClient.delete<T>(url, c)),
};

// ── session bootstrap (consumer token) ────────────────────────
/**
 * GET /institution/memberships
 *
 * Runs on the ORDINARY consumer session. `[]` is a normal answer — it means
 * this person is a jobseeker, not a college user. Callers must render nothing
 * college-related rather than treating it as an error.
 */
export async function listMemberships(
  options: { signedIn?: boolean } = {},
): Promise<InstitutionMembership[]> {
  try {
    // `signedIn`: the caller only runs for a signed-in account (the college
    // area, behind its server-side guard), so an expired login access token is
    // refreshed and the read replayed instead of failing. The Header asks
    // without it on every page, guests included, and keeps the old behaviour.
    const response = await httpClient.get<InstitutionMembership[]>(`${BASE}/memberships`, {
      headers: options.signedIn ? SIGNED_IN_CONSUMER_HEADERS : SKIP_REDIRECT_HEADERS,
    });
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    return fail(err);
  }
}

/**
 * GET /institution/feature-access
 *
 * What the caller's college has switched off FOR THEM -- the same answer the
 * engines use to refuse a start (careerbot-api feature_gate.py). Runs on the
 * ordinary consumer session. `[]` for a jobseeker, for staff, and when the
 * server could not tell (it allows in that case too).
 */
export async function getMyFeatureAccess(): Promise<string[]> {
  try {
    const response = await httpClient.get<{ disabled_features?: unknown }>(
      `${BASE}/feature-access`,
      { headers: SKIP_REDIRECT_HEADERS },
    );
    const list = response.data?.disabled_features;
    return Array.isArray(list) ? list.filter((f): f is string => typeof f === 'string') : [];
  } catch (err) {
    return fail(err);
  }
}

/**
 * POST /institution/session
 *
 * Exchanges a membership for the institution token. Also runs on the consumer
 * session — this is the one write that must NOT carry a previous college's
 * token. 403 here means the membership is unknown, inactive, or someone
 * else's.
 */
export async function createInstitutionSession(
  body: CreateInstitutionSessionRequest,
): Promise<InstitutionSession> {
  try {
    const response = await httpClient.post<InstitutionSession>(`${BASE}/session`, body, {
      headers: SIGNED_IN_CONSUMER_HEADERS,
    });
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

// ── departments ───────────────────────────────────────────────
export async function listDepartments(): Promise<Department[]> {
  try {
    const response = await scopedHttp.get<Department[]>(
      `${BASE}/departments`,
      withInstitutionAuth(),
    );
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    return fail(err);
  }
}

export async function createDepartment(body: CreateDepartmentRequest): Promise<Department> {
  try {
    const response = await scopedHttp.post<Department>(
      `${BASE}/departments`,
      body,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

// ── batches ───────────────────────────────────────────────────
export async function listBatches(): Promise<Batch[]> {
  try {
    const response = await scopedHttp.get<Batch[]>(`${BASE}/batches`, withInstitutionAuth());
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    return fail(err);
  }
}

export async function createBatch(body: CreateBatchRequest): Promise<Batch> {
  try {
    const response = await scopedHttp.post<Batch>(`${BASE}/batches`, body, withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

// ── sections ──────────────────────────────────────────────────
export async function listSections(params: ListSectionsParams = {}): Promise<Section[]> {
  try {
    const response = await scopedHttp.get<Section[]>(`${BASE}/sections`, {
      ...withInstitutionAuth(),
      params: params.department_id ? { department_id: params.department_id } : undefined,
    });
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    return fail(err);
  }
}

export async function createSection(body: CreateSectionRequest): Promise<Section> {
  try {
    const response = await scopedHttp.post<Section>(
      `${BASE}/sections`,
      body,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

// ── people ────────────────────────────────────────────────────
export interface StaffCandidate {
  account_id: string;
  email: string;
  full_name: string | null;
  is_verified: boolean;
  status: string;
  created_at?: string | null;
  /** False while unverified — onboarding would be refused with a 403. */
  can_hold_role: boolean;
}

export interface StaffLookupResult {
  found: boolean;
  account: StaffCandidate | null;
}

/**
 * GET /institution/staff-lookup — resolve ONE email to the account behind it.
 *
 * WHY THIS EXISTS. Onboarding needs an account_id: a server-generated uuid
 * with no lookup anywhere a college officer can reach. So the form asked for
 * an identifier nobody could obtain, and adding a head of department meant
 * asking an engineer.
 *
 * EXACT MATCH, NOT A SEARCH. There is no prefix matching, so this cannot be
 * walked to enumerate accounts — the caller already knows the address.
 *
 * Gated on the SAME action as the onboarding itself, so a CPO asking about a
 * faculty candidate is refused here rather than allowed to browse and denied
 * at the last step.
 */
export async function lookupStaff(
  email: string, role: 'hod' | 'faculty',
): Promise<StaffLookupResult> {
  try {
    const response = await scopedHttp.get<StaffLookupResult>(
      `${BASE}/staff-lookup`,
      { ...withInstitutionAuth(), params: { email, role } },
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** POST /institution/members — onboard an HOD, faculty member or student. */
export async function createMember(body: CreateMemberRequest): Promise<MemberRecord> {
  try {
    const response = await scopedHttp.post<MemberRecord>(
      `${BASE}/members`,
      body,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

export async function listStudents(
  params: ListStudentsParams = {},
): Promise<Paged<Student>> {
  try {
    const response = await scopedHttp.get<Paged<Student>>(`${BASE}/students`, {
      ...withInstitutionAuth(),
      params,
    });
    const body = response.data;
    // Defensive: an older backend returned a bare array. Normalising here keeps
    // one shape in the components rather than two.
    if (Array.isArray(body)) {
      return { items: body, total: body.length, skip: 0, limit: body.length };
    }
    return {
      items: Array.isArray(body?.items) ? body.items : [],
      total: typeof body?.total === 'number' ? body.total : 0,
      skip: body?.skip ?? 0,
      limit: body?.limit ?? 0,
    };
  } catch (err) {
    return fail(err);
  }
}

/** The caller's OWN student record.
 *
 *  The student screen used to call listStudents() and take the first row,
 *  trusting the server to have scoped it to one. Correct today, and silently
 *  wrong the moment scoping widens -- it would show someone else's record
 *  with no error anywhere. */
export async function getMyStudentProfile(): Promise<Student | null> {
  try {
    const response = await scopedHttp.get<Student>(
      `${BASE}/students/me`, withInstitutionAuth());
    return response.data ?? null;
  } catch (err) {
    // 404 is a normal answer: this account has no student record here.
    //
    // 403 is NOT, and used to be collapsed into the same null. A student whose
    // membership was revoked, or whose college is misconfigured, was told their
    // record does not exist -- so they contact the college about missing data
    // while the college looks for a record that is sitting right there. A scope
    // refusal has to say it is a scope refusal.
    const status = (err as { response?: { status?: number } })?.response?.status;
    if (status === 404) return null;
    return fail(err);
  }
}

/** What the caller may do here, asked BEFORE they try to do it.
 *
 *  A paused college used to look entirely normal until someone lost work to a
 *  403. This lets the UI show the read-only state up front. */
export async function getInstitutionContext(): Promise<InstitutionContext> {
  try {
    const response = await scopedHttp.get<InstitutionContext>(
      `${BASE}/context`, withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** Issue a claim code for a roster entry.
 *
 *  The response carries the one and only copy of the code. */
export async function issueInvite(
  studentId: string, expiresDays = 30, sendEmail = false,
): Promise<IssuedInvite> {
  try {
    const response = await scopedHttp.post<IssuedInvite>(
      `${BASE}/students/${encodeURIComponent(studentId)}/invite`,
      { expires_days: expiresDays, send_email: sendEmail },
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/**
 * Email the code the issuing screen is still showing, WITHOUT reissuing it.
 * The server keeps only the code's digest, so it needs the code back; it
 * emails it only when it matches the student's live invite, and only to the
 * email on record. Reissuing instead would revoke a code already handed out.
 */
export async function emailCurrentInvite(
  studentId: string, code: string,
): Promise<{ emailed: boolean; email_error: string | null }> {
  try {
    const response = await scopedHttp.post<{ emailed: boolean; email_error: string | null }>(
      `${BASE}/students/${encodeURIComponent(studentId)}/invite/email`,
      { code },
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** Cancel every live code for a student without issuing a new one. */
export async function revokeInvites(studentId: string): Promise<number> {
  try {
    const response = await scopedHttp.post<{ revoked: number }>(
      `${BASE}/students/${encodeURIComponent(studentId)}/invite/revoke`,
      {},
      withInstitutionAuth(),
    );
    return response.data?.revoked ?? 0;
  } catch (err) {
    return fail(err);
  }
}

/** Redeem a code and bind THIS account to the roster row it names.
 *
 *  Runs on the ORDINARY consumer session, deliberately: the person redeeming
 *  has no college membership yet -- getting one is what redeeming does. It
 *  must not carry an institution token, and it must not require one. */
export async function claimWithInviteCode(code: string): Promise<ClaimResult> {
  try {
    const response = await httpClient.post<ClaimResult>(
      `${BASE}/claim`, { code }, { headers: SKIP_REDIRECT_HEADERS });
    return response.data;
  } catch (err) {
    // Refusals here are about the college being joined, not the open one.
    return failWithoutPublishing(err);
  }
}

/** The college's staff, so a human can PICK one.
 *
 *  Assigning students to a faculty member previously meant typing an internal
 *  account id that no screen displays. */
export async function listMembers(
  role?: 'cpo' | 'hod' | 'faculty' | 'student',
): Promise<MemberRecord[]> {
  try {
    const response = await scopedHttp.get<MemberRecord[]>(`${BASE}/members`, {
      ...withInstitutionAuth(),
      params: role ? { role } : undefined,
    });
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    return fail(err);
  }
}

export async function getStudent(studentId: string): Promise<Student> {
  try {
    const response = await scopedHttp.get<Student>(
      `${BASE}/students/${encodeURIComponent(studentId)}`,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/**
 * Correct a student's details (CPO only). Send only the fields that change;
 * null clears college_email, section_id or batch_year. A 409 means the
 * admission number or email is already on the roster, or someone else changed
 * this student a moment ago.
 */
export async function updateStudent(
  studentId: string, changes: UpdateStudentRequest,
): Promise<Student> {
  try {
    const response = await scopedHttp.patch<Student>(
      `${BASE}/students/${encodeURIComponent(studentId)}`,
      changes,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/**
 * Mark a student enrolled, graduated, withdrawn or suspended (CPO only).
 * Anything but enrolled cancels unused codes and switches off their college
 * access; enrolled switches it back on.
 */
export async function setStudentStatus(
  studentId: string, status: StudentStatus,
): Promise<StudentStatusResult> {
  try {
    const response = await scopedHttp.put<StudentStatusResult>(
      `${BASE}/students/${encodeURIComponent(studentId)}/status`,
      { status },
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

export async function createStudent(body: CreateStudentRequest): Promise<Student> {
  try {
    const response = await scopedHttp.post<Student>(
      `${BASE}/students`,
      body,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/**
 * The server's cap on one chunk. Mirrored here so the screen can split the file
 * before sending rather than discovering the limit as a 422 on row 501.
 * Changing it in one place only is a contract break; a test asserts the pair.
 */
export const BULK_CHUNK_SIZE = 500;

/** Split a roster into chunks the server will accept. */
export function chunkStudents<T>(rows: T[], size = BULK_CHUNK_SIZE): T[][] {
  if (size < 1) throw new Error('chunk size must be at least 1');
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

/**
 * POST /institution/students/bulk — one chunk of a roster.
 *
 * Returns 200 with a per-row outcome even when some rows failed, so a thrown
 * error here means the CHUNK was refused (not signed in, not allowed, college
 * paused, malformed file) rather than that some students were rejected. The
 * caller must branch on both.
 */
export async function bulkOnboardStudents(
  students: BulkStudentRow[],
): Promise<BulkImportResponse> {
  try {
    const response = await scopedHttp.post<BulkImportResponse>(
      `${BASE}/students/bulk`,
      { students },
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

export async function assignStudentsToFaculty(
  body: CreateFacultyAssignmentRequest,
): Promise<FacultyAssignmentResult> {
  try {
    const response = await scopedHttp.post<FacultyAssignmentResult>(
      `${BASE}/faculty-assignments`,
      body,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** The student ids on one faculty member's roster (CPO, HOD). */
export async function listFacultyAssignments(
  facultyMembershipId: string,
): Promise<FacultyRoster> {
  try {
    const response = await scopedHttp.get<FacultyRoster>(
      `${BASE}/faculty-assignments`,
      { ...withInstitutionAuth(), params: { faculty_membership_id: facultyMembershipId } },
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** Take students off a faculty member's roster. Students not on it are skipped. */
export async function removeStudentsFromFaculty(
  body: CreateFacultyAssignmentRequest,
): Promise<RemoveAssignmentsResult> {
  try {
    const response = await scopedHttp.post<RemoveAssignmentsResult>(
      `${BASE}/faculty-assignments/remove`,
      body,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** Hand students to another faculty member (assigns first, then removes). */
export async function moveStudentsBetweenFaculty(
  body: MoveAssignmentsRequest,
): Promise<MoveAssignmentsResult> {
  try {
    const response = await scopedHttp.post<MoveAssignmentsResult>(
      `${BASE}/faculty-assignments/move`,
      body,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

// ── progress ──────────────────────────────────────────────────
/**
 * POST /institution/progress — FACULTY ONLY.
 *
 * A CPO or HOD reading the same rows still gets 403 here, so the UI must not
 * offer this control to them (see `canWriteProgress` in the shell nav).
 */
export async function recordProgress(body: CreateProgressRequest): Promise<ProgressRecord> {
  try {
    const response = await scopedHttp.post<ProgressRecord>(
      `${BASE}/progress`,
      body,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** A student's placement readiness, and the working behind it.
 *
 *  Same permission as reading their progress -- readiness is a sum of rows the
 *  caller can already see, so gating it separately would mean somebody able to
 *  read every score but not their total.
 *
 *  Pass "me" and the server resolves the caller's own record; a student's scope
 *  reaches nobody else's, so there is no id for them to supply. */
export async function getStudentReadiness(studentId: string): Promise<Readiness> {
  try {
    const response = await scopedHttp.get<Readiness>(
      `${BASE}/students/${encodeURIComponent(studentId)}/readiness`,
      withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** Where the caller comes in their own year group.
 *
 *  The cohort is DEPARTMENT + GRADUATION YEAR, decided server-side from the
 *  student's own record -- a first-year ranked against final-years is a number
 *  nobody should act on. `available: false` is a normal answer, not an error:
 *  a cohort under ten scored students is withheld, because "1st of 2" says the
 *  other student scored lower, exactly, about somebody the reader can name. */
export async function getMyStanding(): Promise<Standing> {
  try {
    const response = await scopedHttp.get<Standing>(
      `${BASE}/students/me/standing`, withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** The top of the caller's cohort.
 *
 *  Students who have not opted in are ABSENT -- not anonymised, not placeholders --
 *  and the response carries no cohort size, because "ten in the year, nine
 *  names" identifies the tenth. Entries carry no rank for the same reason: a
 *  gap in the numbering would say somebody is missing and bracket their score
 *  between the two names either side. */
export async function getLeaderboard(limit = 10): Promise<Leaderboard> {
  try {
    const response = await scopedHttp.get<Leaderboard>(
      `${BASE}/leaderboard?limit=${encodeURIComponent(String(limit))}`,
      withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** Turn the caller's OWN name on the leaderboard on or off. STUDENTS ONLY.
 *
 *  OPT-IN: nobody is named until they turn this on. There is no student id in
 *  the request -- the server resolves the caller's own row -- so this cannot
 *  be pointed at anybody else. Withdrawing is never refused; turning it on is
 *  refused while the college is paused, like any other write. */
export async function setMyLeaderboardConsent(
  optIn: boolean,
): Promise<LeaderboardConsent> {
  try {
    const response = await scopedHttp.put<LeaderboardConsent>(
      `${BASE}/students/me/leaderboard`, { opt_in: optIn },
      withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** How each department compares. AGGREGATES ONLY -- never a student.
 *
 *  Readable by every role, including a faculty member looking at a department
 *  they could never list, and safe to be so precisely because no row in it
 *  belongs to a person. */
export async function getCohortComparison(): Promise<CohortComparison> {
  try {
    const response = await scopedHttp.get<CohortComparison>(
      `${BASE}/reports/comparison`, withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** The college's seats -- bought, used, free -- and how many students are
 *  invited or signed up. Placement officer only; still readable while the
 *  college is read-only. */
export async function getSeatOverview(): Promise<SeatOverview> {
  try {
    const response = await scopedHttp.get<SeatOverview>(
      `${BASE}/seats`, withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** Every student the caller can see, with their readiness. Same scope as the
 *  roster: faster than opening each student in turn, not wider. */
export async function getRosterReport(): Promise<RosterReport> {
  try {
    const response = await scopedHttp.get<RosterReport>(
      `${BASE}/reports/roster`, withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** Each faculty member's assigned-student count and the average readiness of
 *  those students. CPO and HOD only, scoped like the roster: one request for
 *  the whole staff list, never one per faculty member. */
export async function getFacultyReport(): Promise<FacultyReport> {
  try {
    const response = await scopedHttp.get<FacultyReport>(
      `${BASE}/reports/faculty`, withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/**
 * Download the roster report as a CSV file.
 *
 * A BLOB, NOT A PLAIN LINK. The route needs the college session token, which
 * an <a href> cannot carry -- a bare link would arrive unauthenticated and
 * download a 403 page named roster.csv, which is the worst possible outcome
 * because it looks like it worked.
 *
 * The FILENAME comes from Content-Disposition when the browser lets us read
 * it, and falls back to a dated name otherwise. Never "download.csv": every
 * export otherwise lands in Downloads indistinguishable from the last one.
 */
export async function downloadRosterCsv(): Promise<{ blob: Blob; filename: string }> {
  try {
    const response = await scopedHttp.get(`${BASE}/reports/roster.csv`, {
      ...withInstitutionAuth(),
      responseType: 'blob',
    });

    const disposition = String(
      response.headers?.['content-disposition'] ?? '');
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const today = new Date().toISOString().slice(0, 10);

    return {
      blob: response.data as Blob,
      filename: match?.[1] ?? `roster-${today}.csv`,
    };
  } catch (err) {
    return fail(err);
  }
}

/** Who runs this student's college, and who watches their progress.
 *
 *  The one section of the student dashboard they cannot assemble from
 *  anything else: they know their scores, they do not know who to ask about
 *  them. */
export async function getMyPeople(): Promise<MyPeople> {
  try {
    const response = await scopedHttp.get<MyPeople>(
      `${BASE}/students/me/people`, withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** Set a piece of work for one or many students. Faculty only.
 *
 *  Returns per-student results rather than failing wholesale, so a bad id in a
 *  section of forty does not lose the other thirty-nine. */
export async function setTasks(body: SetTasksRequest): Promise<SetTasksResult> {
  try {
    const response = await scopedHttp.post<SetTasksResult>(
      `${BASE}/tasks`, body, withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/** The caller's own tasks. Outstanding first, soonest deadline first. */
export async function listMyTasks(): Promise<StudentTask[]> {
  try {
    const response = await scopedHttp.get<StudentTaskList>(
      `${BASE}/students/me/tasks`, withInstitutionAuth());
    return response.data?.items ?? [];
  } catch (err) {
    return fail(err);
  }
}

/** One student's tasks, for staff who can already read that student. */
export async function listStudentTasks(studentId: string): Promise<StudentTask[]> {
  try {
    const response = await scopedHttp.get<StudentTaskList>(
      `${BASE}/students/${encodeURIComponent(studentId)}/tasks`,
      withInstitutionAuth());
    return response.data?.items ?? [];
  } catch (err) {
    return fail(err);
  }
}

/** Tick a task off.
 *
 *  A STUDENT MAY DO THIS, and so may staff -- it is a to-do list, not an
 *  assessment. Idempotent: a second click returns changed:false and leaves the
 *  first completion time alone. */
export async function completeTask(taskId: string): Promise<{ changed: boolean }> {
  try {
    const response = await scopedHttp.post<{ changed: boolean }>(
      `${BASE}/tasks/${encodeURIComponent(taskId)}/done`, undefined,
      withInstitutionAuth());
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

export async function listStudentProgress(studentId: string): Promise<ProgressRecord[]> {
  try {
    const response = await scopedHttp.get<ProgressRecord[]>(
      `${BASE}/students/${encodeURIComponent(studentId)}/progress`,
      withInstitutionAuth(),
    );
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    return fail(err);
  }
}

// ── seat renewal (CPO) ───────────────────────────────────────
/**
 * GET /institution/renewal
 *
 * The renewal page: whether renewal is open, the enrolled students with the
 * suggested ticks, the price, the payment details and the current request.
 * ALLOWED ON A READ-ONLY COLLEGE: renewing is how a lapsed college gets out
 * of read-only, so the server skips its writable gate for this route and the
 * screen must not put it behind the read-only guard either.
 */
export async function getRenewal(): Promise<RenewalOverview> {
  try {
    const response = await scopedHttp.get<RenewalOverview>(
      `${BASE}/renewal`,
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

/**
 * PUT /institution/renewal
 *
 * Submit or resubmit (replaces the request until CareerBOT confirms the
 * payment). `expected_version` is the version the screen loaded, 0 for the
 * first submit; a mismatch is RENEWAL_VERSION_CONFLICT and the screen reloads.
 * Only these three fields: the server forbids extras.
 */
export async function submitRenewal(body: SubmitRenewalRequest): Promise<SubmitRenewalResult> {
  try {
    const response = await scopedHttp.put<SubmitRenewalResult>(
      `${BASE}/renewal`,
      {
        leavers: body.leavers.map((l) => ({ student_id: l.student_id, status: l.status })),
        extra_seats: body.extra_seats,
        expected_version: body.expected_version,
      },
      withInstitutionAuth(),
    );
    return response.data;
  } catch (err) {
    return fail(err);
  }
}

const institutionApi = {
  listMemberships,
  createInstitutionSession,
  listDepartments,
  createDepartment,
  listBatches,
  createBatch,
  listSections,
  createSection,
  createMember,
  listStudents,
  getMyStudentProfile,
  getInstitutionContext,
  listMembers,
  issueInvite,
  revokeInvites,
  claimWithInviteCode,
  getStudent,
  createStudent,
  assignStudentsToFaculty,
  recordProgress,
  listStudentProgress,
  getRenewal,
  submitRenewal,
};

export default institutionApi;
