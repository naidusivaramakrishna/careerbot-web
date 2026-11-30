/**
 * College provisioning, from the admin console.
 *
 * These routes authenticate as an ADMIN -- admin_service's login, its cookies,
 * its permissions -- NOT as a college member. That is the whole point of the
 * cutover: provisioning used to run on an ordinary user token plus a row in a
 * `platform_operators` collection that nothing in the product could write to,
 * so a college could be created but the person who creates colleges could only
 * be made by editing the database.
 *
 * Deliberately NOT part of institutionApi.ts. That client refuses to call
 * anything without a college session token, which is correct for it and wrong
 * here -- an admin has no college.
 */
import { httpClient } from '@/modules/foundation/http/http';
import type { RenewalRequestStatus, RenewalRequestView } from '@/modules/college/institution/types/institution';

const BASE = '/admin/institutions';

/**
 * WHETHER THE PAYMENT IS WORKING. Not what the college is buying -- that is
 * CollegeTier, and the two are deliberately separate fields on the server.
 * A trial college can also be paused, and a paid college can be expired.
 * Merging them loses the difference between "they have not bought this yet"
 * and "their card failed", which need different words and a different person
 * to chase.
 */
export type SubscriptionStatus = 'active' | 'grace' | 'paused' | 'expired';

/**
 * WHAT THE COLLEGE IS BUYING.
 *
 * `free` never appears in a stored row: a college is on the free tier because
 * its 14-day trial ran out, which the server derives on every read rather
 * than waiting for a job to rewrite the row. So the value here can say `free`
 * while the database still says `trial`, and this is the one to render.
 */
export type CollegeTier = 'trial' | 'paid' | 'free';

/** One college in the list. An allow-list on the server, not the stored row:
 *  credit balance, feature flags and internal timestamps are not sent. */
export interface CollegeSummary {
  id: string;
  name: string;
  subscription_status: SubscriptionStatus;
  /** The EFFECTIVE tier, derived server-side. Render this one. */
  tier?: CollegeTier;
  /** What the row literally says. Debugging only -- never the badge. */
  stored_tier?: 'trial' | 'paid' | null;
  trial_ends_at?: string | null;
  /** When a paid college's period ends. `null` / absent: no end date. */
  paid_until?: string | null;
  /**
   * The payment state RIGHT NOW. Differs from `subscription_status` (the
   * stored value) once a paid period has passed: grace for a few days, then
   * expired. Show this one as the college's status.
   */
  effective_subscription_status?: SubscriptionStatus | null;
  /**
   * Whole days left, rounded up so a trial with four hours on it reads "1
   * day" rather than "0". `null` -- NOT 0 -- for anyone not on a running
   * trial, so a paying customer is never shown a countdown.
   */
  trial_days_remaining?: number | null;
  /** How many students the college has. A count, never a roster. */
  students?: number;
  /**
   * The first live officer's label. MAY BE NULL ON A STAFFED COLLEGE:
   * display_name is optional on a membership, so use has_officer to decide
   * whether anybody runs the college and this only to name them.
   */
  officer?: string | null;
  /** Whether any live placement officer exists. The operational signal. */
  has_officer?: boolean;
  created_at?: string;
}

export interface CollegePage {
  items: CollegeSummary[];
  total: number;
  skip: number;
  limit: number;
}

/** A placement officer. IDs only -- the server deliberately joins nothing from
 *  the global user account, so there is no name or email to render here. */
export interface CollegeOfficer {
  id: string;
  account_id: string;
  display_name?: string | null;
  created_at?: string;
}

export interface CollegeDetail extends CollegeSummary {
  disabled_features: string[];
  cpos: CollegeOfficer[];
  /** Copied on the renewal emails. Optional; null when not set. */
  principal_email?: string | null;
}

export interface CreateCollegeRequest {
  id: string;
  name: string;
  subscription_status?: SubscriptionStatus;
  /** Only trial or paid: `free` is not storable. Defaults to trial server-side. */
  tier?: 'trial' | 'paid';
  /** Months a PAID college has paid for. Omit for no end date. Paid only. */
  paid_months?: number;
}

export interface MarkPaidResult {
  id: string;
  tier: 'paid';
  /** false when it was already paid. NOT a failure -- see markCollegePaid. */
  changed: boolean;
  previous_tier?: string;
  trial_ended_at?: string | null;
  paid_until?: string | null;
}

export interface RenewCollegeResult {
  id: string;
  paid_until: string;
  previous_paid_until: string | null;
  months: number;
  changed: boolean;
}

/** What the API refused, in a form a screen can act on. */
export class AdminInstitutionError extends Error {
  readonly status: number;
  readonly reason: string;

  constructor(status: number, reason: string, message: string) {
    super(message);
    this.name = 'AdminInstitutionError';
    this.status = status;
    this.reason = reason;
  }

  /** A taken slug, or an officer appointed twice. Neither is a permission
   *  problem, and telling somebody 403 when the answer is "pick another name"
   *  sends them to ask for access they already have. */
  get isConflict(): boolean {
    return this.status === 409;
  }

  /** Not signed in as an admin, or lacking the permission. The console cannot
   *  tell those apart from here, and should not guess. */
  get isForbidden(): boolean {
    return this.status === 401 || this.status === 403;
  }
}

function toError(err: unknown): AdminInstitutionError {
  const res = (err as { response?: { status?: number; data?: unknown } })?.response;
  const status = res?.status ?? 0;
  // The app's global handler reshapes every HTTPException, so the machine
  // readable reason is at error.details.reason -- not where FastAPI put it.
  const data = res?.data as
    | { error?: { message?: string; details?: { reason?: string } } }
    | undefined;
  return new AdminInstitutionError(
    status,
    data?.error?.details?.reason ?? 'UNKNOWN',
    data?.error?.message ?? 'That did not work. Please try again.',
  );
}

export interface CollegeOverviewAttention {
  trial_ending_soon: number;
  without_officer: number;
  paused: number;
  grace: number;
}

export interface CollegeOverview {
  colleges: number;
  students: number;
  by_status: Record<string, number>;
  on_trial: number;
  active: number;
  paused: number;
  grace: number;
  expired: number;
  needs_attention: CollegeOverviewAttention;
  trial_warning_days: number;
}

/**
 * Counts across every college, and what needs attention.
 *
 * COUNTS ONLY. `students` is a total, never a roster: a platform actor reads
 * no student row without an explicit support grant, so the server returns
 * numbers and there is nothing here that could render a person.
 *
 * Nothing on this response is money. That is the point of the endpoint -- the
 * college estate can be handed to one person while revenue stays with the
 * founder, and a screen that quietly grew a rupee figure would undo it.
 */
export interface OfficerCandidate {
  account_id: string;
  email: string;
  full_name: string | null;
  is_verified: boolean;
  status: string;
  created_at?: string | null;
  /** False while the account is unverified — appointing would be refused. */
  can_hold_role: boolean;
}

export interface OfficerLookupResult {
  found: boolean;
  account: OfficerCandidate | null;
}

/**
 * Resolve one email address to the account that would be appointed.
 *
 * EXACT MATCH, NOT A SEARCH. The caller already knows the address — they were
 * told it. There is no prefix matching here, so this cannot be walked to
 * enumerate accounts, which is why it needs only the appoint permission and
 * not the far larger one that reads the user directory.
 */
export async function lookupOfficer(email: string): Promise<OfficerLookupResult> {
  try {
    const { data } = await httpClient.get<OfficerLookupResult>(
      `${BASE}/officer-lookup`, { params: { email } });
    return data;
  } catch (err) {
    throw toError(err);
  }
}

export interface SubscriptionResult {
  id: string;
  subscription_status: string;
  previous_status?: string;
  changed: boolean;
}

/** Suspend a college or put it back. Only paused <-> active. */
export async function setCollegePaused(
  collegeId: string, paused: boolean,
): Promise<SubscriptionResult> {
  try {
    const { data } = await httpClient.post<SubscriptionResult>(
      `${BASE}/${encodeURIComponent(collegeId)}/subscription`, { paused });
    return data;
  } catch (err) {
    throw toError(err);
  }
}

export interface SetStatusResult {
  id: string;
  subscription_status: SubscriptionStatus;
  previous_status?: SubscriptionStatus;
  /** false when it already had that status. NOT a failure. */
  changed: boolean;
  /** What the college is NOW. Differs from the stored status when a paid
   *  period has passed (grace / expired follow from the date). */
  effective_subscription_status?: SubscriptionStatus | null;
}

/**
 * Set an existing college to ANY status: active, grace, paused or expired.
 *
 * THE BILLING ROUTE. setCollegePaused is limited to paused <-> active and
 * cannot reach grace or expired, nor leave expired. This one needs the billing
 * permission, so a 403 here means "not allowed to change billing state", not
 * "not signed in".
 */
export async function setCollegeStatus(
  collegeId: string, status: SubscriptionStatus,
): Promise<SetStatusResult> {
  try {
    const { data } = await httpClient.put<SetStatusResult>(
      `${BASE}/${encodeURIComponent(collegeId)}/subscription-status`, { status });
    return data;
  } catch (err) {
    throw toError(err);
  }
}

export async function getCollegeOverview(): Promise<CollegeOverview> {
  try {
    const { data } = await httpClient.get<CollegeOverview>(`${BASE}/overview`);
    return data;
  } catch (err) {
    throw toError(err);
  }
}

export async function listColleges(
  params: { skip?: number; limit?: number } = {},
): Promise<CollegePage> {
  try {
    const { data } = await httpClient.get<CollegePage>(BASE, { params });
    return data;
  } catch (err) {
    throw toError(err);
  }
}

export async function getCollege(id: string): Promise<CollegeDetail> {
  try {
    const { data } = await httpClient.get<CollegeDetail>(
      `${BASE}/${encodeURIComponent(id)}`);
    return data;
  } catch (err) {
    throw toError(err);
  }
}

export async function createCollege(
  body: CreateCollegeRequest,
): Promise<CollegeSummary> {
  try {
    const { data } = await httpClient.post<CollegeSummary>(BASE, body);
    return data;
  } catch (err) {
    throw toError(err);
  }
}

export interface RenameCollegeResult {
  id: string;
  name: string;
  previous_name: string;
  changed: boolean;
}

/** Correct a college's display name. The id never changes. */
export async function renameCollege(
  collegeId: string, name: string,
): Promise<RenameCollegeResult> {
  try {
    const { data } = await httpClient.put<RenameCollegeResult>(
      `${BASE}/${encodeURIComponent(collegeId)}`, { name });
    return data;
  } catch (err) {
    throw toError(err);
  }
}

/**
 * Appoint a placement officer by their internal account id.
 *
 * Kept for the case where somebody genuinely has one, but no human obtains an
 * id this way -- there is no lookup by email anywhere. appointOfficerByCode is
 * the path the console uses.
 */
export async function appointOfficer(
  collegeId: string,
  body: { account_id: string; display_name?: string | null },
): Promise<CollegeOfficer> {
  try {
    const { data } = await httpClient.post<CollegeOfficer>(
      `${BASE}/${encodeURIComponent(collegeId)}/cpo`, body);
    return data;
  } catch (err) {
    throw toError(err);
  }
}

/**
 * Appoint the person who read you a pairing code.
 *
 * They generated it while signed in, so it proves which account is theirs. It
 * authorises nothing on its own -- this call is the appointment, and the
 * response names the account so the console can show who was just given a
 * college.
 */
export async function appointOfficerByCode(
  collegeId: string,
  body: { code: string; display_name?: string | null },
): Promise<CollegeOfficer> {
  try {
    const { data } = await httpClient.post<CollegeOfficer>(
      `${BASE}/${encodeURIComponent(collegeId)}/cpo/pair`, body);
    return data;
  } catch (err) {
    throw toError(err);
  }
}

/**
 * Record that a college has paid, ending its trial.
 *
 * The only way out of a trial: nothing else in the product changes a tier, so
 * without this every college created reaches the free tier after fourteen days
 * and stays there.
 *
 * THE ONLY THING IT CAN BE TOLD IS A PERIOD (`paidMonths`), never a tier -- which
 * is what stops it being asked for "trial" and minting a second fourteen-day
 * trial for a college that has already had one. Omitted: paid with no end date.
 * To ADD time to a college that is already paid, use renewCollege.
 *
 * SAFE TO CALL TWICE. The second call returns 200 with changed:false rather
 * than a conflict, so a double click or a retry after a timeout is not an
 * error a screen has to explain. Treating it as one would have the operator
 * press the button again.
 */
export async function markCollegePaid(
  collegeId: string, paidMonths?: number,
): Promise<MarkPaidResult> {
  try {
    const { data } = await httpClient.post<MarkPaidResult>(
      `${BASE}/${encodeURIComponent(collegeId)}/mark-paid`,
      paidMonths ? { paid_months: paidMonths } : undefined);
    return data;
  } catch (err) {
    throw toError(err);
  }
}

export interface SetPaidUntilResult {
  id: string;
  paid_until: string;
  previous_paid_until: string | null;
  /** false when that was already the end date. NOT a failure. */
  changed: boolean;
}

/**
 * CORRECT a paid college's period by setting the END DATE outright
 * (`paidUntil` is a plain YYYY-MM-DD: the last day covered).
 *
 * renewCollege ADDS time, so it cannot fix a mistake (3 years entered for 3
 * months). This SETS the date, so it can shorten a period as well as extend
 * it. The server refuses a date in the past and one more than ten years ahead.
 */
export async function setCollegePaidUntil(
  collegeId: string, paidUntil: string,
): Promise<SetPaidUntilResult> {
  try {
    const { data } = await httpClient.put<SetPaidUntilResult>(
      `${BASE}/${encodeURIComponent(collegeId)}/paid-until`,
      { paid_until: paidUntil });
    return data;
  } catch (err) {
    throw toError(err);
  }
}

/**
 * Add `months` to a PAID college's period. NOT idempotent, on purpose: each
 * call is a payment that arrived. A college that lapsed (grace or expired) is
 * back to normal the moment this succeeds.
 */
export async function renewCollege(
  collegeId: string, months: number,
): Promise<RenewCollegeResult> {
  try {
    const { data } = await httpClient.post<RenewCollegeResult>(
      `${BASE}/${encodeURIComponent(collegeId)}/renew`, { months });
    return data;
  } catch (err) {
    throw toError(err);
  }
}

/** Every feature name a college's deny-list may legitimately contain.
 *
 *  MIRRORS THE SERVER'S known_features(). Held here so the screen can offer
 *  checkboxes rather than a free-text field -- the list is matched EXACTLY, so
 *  a typed "mock-test" with a hyphen would disable nothing while looking like
 *  it worked. The server refuses unknown names anyway; this stops the operator
 *  ever being in a position to type one. */
export const KNOWN_FEATURES = [
  'mock_test',
  'coding_test',
  'mock_interview',
  'english_assessment',
  'resume_tools',
  'job_matching',
  'rankings',
] as const;

export interface FeaturesResult {
  id: string;
  disabled_features: string[];
  previous_disabled_features: string[];
  changed: boolean;
}

/**
 * Replace which features are switched OFF for a college.
 *
 * THE WHOLE LIST, EVERY TIME -- a PUT, not a patch. A partial update to a
 * deny-list means the result depends on what was already stored, so two
 * operators editing the same college produce a list neither of them chose.
 *
 * `expected` is what the caller believed was stored, and it is the defence
 * against a LOST UPDATE -- which on a deny-list is a privilege GRANT, not a
 * lost edit. Both operators load []; A saves ["rankings"]; B, from a screen
 * loaded before that, saves ["coding_test"] and silently re-enables rankings
 * for a college somebody had just switched it off for. With `expected` the
 * stale write is refused with a 409 instead of winning.
 */
export async function setCollegeFeatures(
  collegeId: string,
  disabled: string[],
  expected: string[],
): Promise<FeaturesResult> {
  try {
    const { data } = await httpClient.put<FeaturesResult>(
      `${BASE}/${encodeURIComponent(collegeId)}/features`,
      { disabled_features: disabled, expected_disabled_features: expected },
    );
    return data;
  } catch (err) {
    throw toError(err);
  }
}

export async function revokeOfficer(
  collegeId: string,
  membershipId: string,
): Promise<void> {
  try {
    await httpClient.post(
      `${BASE}/${encodeURIComponent(collegeId)}/cpo/` +
      `${encodeURIComponent(membershipId)}/revoke`);
  } catch (err) {
    throw toError(err);
  }
}

// ── seat renewal (billing permission) ─────────────────────────
/** The full stored request, as the admin sees it. */
export interface AdminRenewalRequest extends RenewalRequestView {
  institution_id: string;
  submitted_by: string;
  confirmed_by?: string | null;
  confirmed_by_role?: string | null;
  statuses_applied_at?: string | null;
  applied_entry_id?: string | null;
  /** Idempotency keys the apply passed to new_seat_year. Not rendered. */
  rollover_keys: string[];
  superseded_by_entry_id?: string | null;
  superseded_at?: string | null;
}

export interface CollegeRenewal {
  id: string;
  seat_enforced: boolean;
  seat_period_end: string | null;
  period_ended: boolean;
  /** The college's price per seat NOW (paise). */
  price_per_seat_paise: number | null;
  request: AdminRenewalRequest | null;
  /** Enrolled minus leavers, counted now. null unless status is submitted. */
  continuing_now: number | null;
  /** How many more seats the request would need if confirmed now. null
   *  unless status is submitted. */
  seats_short_now: number | null;
  /** The price changed since the college submitted. null unless submitted. */
  price_changed: boolean | null;
  /** The latest request is superseded (terminal). Always sent. */
  superseded: boolean;
}

export interface RenewalApplyOutcome {
  applied: boolean;
  reason?: string | null;
  new_period_end?: string | null;
  seats_shortfall?: number | null;
}

export interface ConfirmRenewalResult {
  id: string;
  request_id: string;
  version: number;
  status: RenewalRequestStatus;
  for_period_end: string;
  seats_total: number;
  price_per_seat_paise: number;
  amount_paise: number;
  gst_percent: number;
  continuing_at_confirm: number | null;
  confirmed_at: string | null;
  /** true: this reference was already recorded; nothing happened twice. */
  idempotent_replay: boolean;
  /**
   * The apply run by THIS call (only when the year had already ended and the
   * request was confirmed). null does NOT mean "opens later": a replay after
   * the renewal was applied is status `applied` with apply null. Read
   * `status` first (see confirmOutcome).
   */
  apply: RenewalApplyOutcome | null;
}

/** The payment reference doubles as the Idempotency-Key; the server takes 1-128 chars. */
export const PAYMENT_REFERENCE_MAX = 128;

export async function getCollegeRenewal(collegeId: string): Promise<CollegeRenewal> {
  try {
    const { data } = await httpClient.get<CollegeRenewal>(
      `${BASE}/${encodeURIComponent(collegeId)}/renewal`);
    return data;
  } catch (err) {
    throw toError(err);
  }
}

/**
 * Record that the college paid for its renewal.
 *
 * THE PAYMENT REFERENCE IS THE IDEMPOTENCY KEY. The admin types what the bank
 * shows (a UTR, a UPI reference), so pressing Confirm twice, or retrying after
 * a timeout, replays the first result instead of recording a second payment;
 * a different reference on an already confirmed request is refused (409).
 * `expectedVersion` is the request version on screen, so a college resubmit
 * in between is refused rather than confirmed unseen.
 */
export async function confirmCollegeRenewal(
  collegeId: string, expectedVersion: number, paymentReference: string,
): Promise<ConfirmRenewalResult> {
  const key = paymentReference.trim();
  if (!key || key.length > PAYMENT_REFERENCE_MAX) {
    throw new AdminInstitutionError(
      0, 'INVALID_REQUEST', 'Enter the payment reference (1 to 128 characters).');
  }
  try {
    const { data } = await httpClient.post<ConfirmRenewalResult>(
      `${BASE}/${encodeURIComponent(collegeId)}/renewal/confirm`,
      { expected_version: expectedVersion },
      { headers: { 'Idempotency-Key': key } },
    );
    return data;
  } catch (err) {
    throw toError(err);
  }
}

export interface PrincipalEmailResult {
  id: string;
  principal_email: string | null;
  changed: boolean;
}

/** Set (or clear, with null) the principal's email copied on renewal mails. */
export async function setCollegePrincipalEmail(
  collegeId: string, principalEmail: string | null,
): Promise<PrincipalEmailResult> {
  try {
    const { data } = await httpClient.put<PrincipalEmailResult>(
      `${BASE}/${encodeURIComponent(collegeId)}/principal-email`,
      { principal_email: principalEmail });
    return data;
  } catch (err) {
    throw toError(err);
  }
}

/** A college id IS its subdomain slug and IS the tenant key every other
 *  collection is scoped by, so the server validates it strictly. Checking here
 *  too turns a 422 into a message beside the field. */
export function slugProblem(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Give the college a short id.';
  if (v.length > 50) return 'Too long — 50 characters at most.';
  if (!/^[a-z0-9-]+$/.test(v)) {
    return 'Lowercase letters, numbers and hyphens only.';
  }
  return null;
}
