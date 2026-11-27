/**
 * Closed-list copy for the institution platform.
 *
 * Single source of truth for every string the user reads. Components branch on
 * the canonical `reason`, never on backend free text — same discipline as
 * `coverLetterMessages.ts`.
 *
 * Copy rules applied here: written from the user's side, says what happened and
 * what to do next, no apologies, no jargon, no "records" / "entities".
 */
import type {
  ActivityType,
  InstitutionRole,
  ProgressStatus,
  RenewalLeaverStatus,
  RenewalRequestStatus,
  RenewalUnavailableReason,
  StudentStatus,
} from '../types/institution';

// ── failure reasons ───────────────────────────────────────────
/**
 * `details.reason` values the API sends on the error envelope, plus the two
 * transport-level classifications the client adds itself (`network`,
 * `unknown`) so every failure lands on exactly one branch.
 */
export type InstitutionErrorReason =
  | 'FORBIDDEN'
  | 'COLLEGE_PAUSED'
  | 'SUBSCRIPTION_EXPIRED'
  | 'TRIAL_ENDED'
  | 'FEATURE_NOT_ENTITLED'
  | 'NO_SEATS_LEFT'
  | 'INVALID_REQUEST'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INVALID_TOKEN'
  // Seat renewal (PUT /institution/renewal).
  | 'RENEWAL_VERSION_CONFLICT'
  | 'RENEWAL_ALREADY_CONFIRMED'
  | 'RENEWAL_WINDOW_CLOSED'
  | 'RENEWAL_NOT_AVAILABLE'
  | 'RENEWAL_PRICE_NOT_SET'
  | 'RENEWAL_LEAVER_INVALID'
  | 'NETWORK'
  | 'UNKNOWN';

/**
 * The three read-only states are deliberately NOT collapsed: a paused college
 * is recoverable by the placement officer, an expired one needs the college
 * administration to renew, and a college whose free trial ended is activated by
 * CareerBOT. Different action, different person, different copy.
 */
export const ERROR_MESSAGES: Record<InstitutionErrorReason, string> = {
  FORBIDDEN: 'You do not have access to this.',
  COLLEGE_PAUSED:
    'Your college subscription is paused. You can still view everything, but changes cannot be saved.',
  SUBSCRIPTION_EXPIRED:
    'Your college subscription has expired. You can still view everything, but changes cannot be saved.',
  TRIAL_ENDED:
    "Your college's free trial has ended. You can still view everything, but changes cannot be saved.",
  FEATURE_NOT_ENTITLED: 'This is switched off for your college.',
  // Shown with the server's own sentence when there is one (see ErrorNotice):
  // it says WHICH case -- every seat in use, the seat year ended, the college
  // being moved onto seats right now, or the seat year not set up. Each needs a
  // different action, so this fallback (no server sentence) claims none of them.
  NO_SEATS_LEFT:
    'Your college has no free seat right now, so this student cannot be added.',
  INVALID_REQUEST: 'Check the highlighted field and try again.',
  NOT_FOUND: 'That student is no longer in your college.',
  // Shown with the server's own sentence when there is one (see ErrorNotice):
  // the useful part is WHAT collided, e.g. that this person already holds the role.
  CONFLICT: 'That already exists. Check what is already set up and try again.',
  // The COLLEGE session, not the login: the user is still signed in. Saying
  // "sign in again" sent people through logout/login that could not fix it.
  INVALID_TOKEN: 'Your college session ended. Select your college again to continue.',
  // The renewal page reloads on the first three, so each says what the
  // person now sees and what to do with it.
  RENEWAL_VERSION_CONFLICT:
    'Your renewal was changed somewhere else, perhaps in another tab. Your latest request is loaded below. Check it and submit again.',
  RENEWAL_ALREADY_CONFIRMED:
    'CareerBOT has already confirmed the payment for this renewal, so it can no longer be changed.',
  RENEWAL_WINDOW_CLOSED: 'Renewal is not open right now, so this could not be sent.',
  RENEWAL_NOT_AVAILABLE: 'Seat renewal is not available for your college.',
  RENEWAL_PRICE_NOT_SET:
    'The price per seat for your college has not been set yet. Contact CareerBOT and try again once it is set.',
  RENEWAL_LEAVER_INVALID:
    'One of the students you marked as leaving is no longer enrolled. The latest list is loaded below. Check it and submit again.',
  NETWORK: 'Could not reach the server. Check your connection and try again.',
  UNKNOWN: 'Something went wrong. Try again in a moment.',
};

/** The way forward from INVALID_TOKEN, as a button (AB#2951): the copy alone
 *  told people to select their college but offered nothing to select with. */
export const SESSION_ENDED_ACTION = 'Select my college again';

/**
 * The LOGIN ended, not just the college session: the memberships read or the
 * college session exchange -- both on the login cookie -- were refused even
 * after http.ts tried to refresh it. Selecting the college again cannot fix
 * that, so this one does say sign in.
 */
export const SIGNED_OUT_MESSAGE = 'Your sign-in has expired. Sign in again to continue.';
export const SIGNED_OUT_ACTION = 'Sign in again';

/**
 * The next step after a NO_SEATS_LEFT refusal. Seats are added and renewed by
 * CareerBOT for now (online purchase comes later), so the placement officer is
 * told who to ask. Shown under EVERY seat sentence (all in use / year ended /
 * being moved onto seats / year not set up), so it must be true for all four:
 * it does not say "add" (wrong for a lapsed year) and is conditional (the
 * "try again in a few minutes" case needs no one).
 */
export const NO_SEATS_HINT =
  'Your CareerBOT account manager adds and renews seats; contact them if you need more.';

/** The reasons that mean "readable but not writable". */
export type ReadOnlyReason = 'COLLEGE_PAUSED' | 'SUBSCRIPTION_EXPIRED' | 'TRIAL_ENDED';

const READ_ONLY_REASONS: readonly InstitutionErrorReason[] = [
  'COLLEGE_PAUSED',
  'SUBSCRIPTION_EXPIRED',
  'TRIAL_ENDED',
];

/** Single check for "this refusal means the college is read-only". */
export function isReadOnlyReason(reason: InstitutionErrorReason): reason is ReadOnlyReason {
  return READ_ONLY_REASONS.includes(reason);
}

/** Longer banner copy for the read-only states, incl. who to contact. */
export const READ_ONLY_BANNER: Record<ReadOnlyReason, { title: string; body: string }> = {
  COLLEGE_PAUSED: {
    title: 'Read-only — your college subscription is paused',
    body: 'Everything is still visible. New entries and edits cannot be saved until the subscription resumes. Your placement officer can restart it.',
  },
  SUBSCRIPTION_EXPIRED: {
    title: 'Read-only — your college subscription has expired',
    body: 'Everything is still visible. New entries and edits cannot be saved until the subscription is renewed. Your college administration handles the renewal.',
  },
  // Activated by CareerBOT, not by anyone at the college -- so the body names
  // the account manager rather than the placement officer or administration.
  TRIAL_ENDED: {
    title: "Read-only — your college's free trial has ended",
    body: 'Everything is still visible. Nothing new can be saved until your college is activated. CareerBOT activates it; contact your CareerBOT account manager.',
  },
};

/**
 * The trial-ending warning (T13), shown to the placement officer while the
 * college is still on its free trial and writable. Activation is done by
 * CareerBOT, so -- like TRIAL_ENDED -- it names the account manager.
 *
 * ALIGNED WITH THE EMAILS. The emails go 7, 3 and 1 days before the trial's
 * LAST DAY and count calendar days ("ends on 20 November (in 7 days)"). The
 * banner only has GET /context `trial_days_remaining`, the remaining TIME
 * rounded UP -- which on an email morning is the email's number or one more
 * (a trial runs to the end of its last day). So the thresholds are one above
 * the email days: the banner appears from the 7-day email (count <= 8) and
 * turns stronger from the 1-day email (count <= 2). And the copy says
 * "within N days": the count is an upper bound on the time left, so it is
 * true on every morning and never contradicts the email ("within 8 days"
 * beside "in 7 days").
 */
export const TRIAL_ENDING_WARN_DAYS = 8;
export const TRIAL_ENDING_URGENT_DAYS = 2;

export function trialEndingBanner(daysLeft: number): { title: string; body: string } {
  const title =
    daysLeft <= 0
      ? 'Your free trial ends today.'
      : `Your free trial ends within ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}.`;
  return {
    title,
    body: 'After that your college becomes read-only until it is activated — contact your CareerBOT account manager.',
  };
}

/** Tooltip on a control that is visible but disabled by the read-only state. */
export const READ_ONLY_CONTROL_HINT: Record<ReadOnlyReason, string> = {
  COLLEGE_PAUSED: 'Paused subscription — changes cannot be saved right now.',
  SUBSCRIPTION_EXPIRED: 'Expired subscription — changes cannot be saved right now.',
  TRIAL_ENDED: 'Trial ended — changes cannot be saved right now.',
};

/**
 * Invite-code claim refusals that are NOT about the code.
 *
 * A wrong / expired / used code gets the uniform refusal (see the join page);
 * this is only for a valid code at a college that cannot take new students
 * yet. The read-only ERROR_MESSAGES copy ("you can still view everything") is
 * wrong here: the person is not in the college yet, so there is nothing to view.
 */
export const CLAIM_REFUSAL_MESSAGES: Partial<Record<InstitutionErrorReason, string>> = {
  TRIAL_ENDED:
    "This college's free trial has ended, so new students cannot join yet. Try again after the college is activated.",
};

// ── labels ────────────────────────────────────────────────────
export const ROLE_LABELS: Record<InstitutionRole, string> = {
  cpo: 'Placement Officer',
  hod: 'Head of Department',
  faculty: 'Faculty',
  student: 'Student',
};

/** One line describing what this role sees — shown in the college switcher. */
export const ROLE_SCOPE_HINT: Record<InstitutionRole, string> = {
  cpo: 'Whole college',
  hod: 'Your department',
  faculty: 'Your assigned students',
  student: 'Your own record',
};

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  mock_test: 'Mock Test',
  coding_test: 'Coding Test',
  mock_interview: 'Mock Interview',
  english_assessment: 'English Assessment',
  resume_ats: 'Resume ATS Scan',
};

export const PROGRESS_STATUS_LABELS: Record<ProgressStatus, string> = {
  completed: 'Completed',
  in_progress: 'In progress',
  not_started: 'Not started',
};

export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  enrolled: 'Enrolled',
  graduated: 'Graduated',
  withdrawn: 'Withdrawn',
  suspended: 'Suspended',
};

/** Human label for an unrecognised backend value — never render a raw slug. */
export function humanise(value: string): string {
  return value
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function activityLabel(value: string): string {
  return (ACTIVITY_LABELS as Record<string, string>)[value] ?? humanise(value);
}

export function progressStatusLabel(value: string): string {
  return (PROGRESS_STATUS_LABELS as Record<string, string>)[value] ?? humanise(value);
}

export function studentStatusLabel(value: string): string {
  return (STUDENT_STATUS_LABELS as Record<string, string>)[value] ?? humanise(value);
}

/**
 * Whether a roster row has become a student who can sign in.
 *
 * Separate from STUDENT_STATUS_LABELS on purpose: "Enrolled" says the college
 * has them on the roll, not that they ever opened CareerBOT. A staff member
 * chasing sign-ups needs this one.
 */
export const CLAIM_STATUS_LABELS: Record<string, string> = {
  claimed: 'Signed up',
  invited: 'Code sent, not signed up',
  rostered: 'Not invited yet',
};

export function claimStatusLabel(value: string | null | undefined): string {
  if (!value) return CLAIM_STATUS_LABELS.rostered;
  return CLAIM_STATUS_LABELS[value] ?? humanise(value);
}

// ── seat renewal ──────────────────────────────────────────────
/** The two choices for an unticked student. "Left" reads better to a
 *  placement officer than the roster's "Withdrawn"; same status underneath. */
export const RENEWAL_LEAVER_LABELS: Record<RenewalLeaverStatus, string> = {
  graduated: 'Graduated',
  withdrawn: 'Left',
};

/** Why the renewal page has nothing to offer. Keyed on `reason`, never on text. */
export const RENEWAL_UNAVAILABLE_MESSAGES: Record<RenewalUnavailableReason, string> = {
  NOT_ON_SEATS:
    'Your college does not pay per seat, so there is nothing to renew here. Your CareerBOT account manager looks after your subscription.',
  PERIOD_UNREADABLE:
    'Your seat year could not be read, so renewal cannot open. Contact CareerBOT so they can fix it.',
};

export const RENEWAL_UNAVAILABLE_FALLBACK = 'Seat renewal is not available for your college right now.';

export function renewalUnavailableMessage(reason: string | null | undefined): string {
  return (reason && (RENEWAL_UNAVAILABLE_MESSAGES as Record<string, string>)[reason])
    || RENEWAL_UNAVAILABLE_FALLBACK;
}

/** Heading of the request status panel. Dates are filled in by the page. */
export const RENEWAL_STATUS_TITLES: Record<RenewalRequestStatus, string> = {
  submitted: 'Submitted — waiting for payment confirmation',
  confirmed: 'Confirmed — your new seat year opens on {date}',
  statuses_applied: 'Confirmed — your new seat year is being set up',
  applied: 'Applied — renewed until {date}',
  superseded: 'Your seat year was already renewed by another payment — no action needed.',
};

export const RENEWAL_STATUS_BODIES: Record<RenewalRequestStatus, string> = {
  submitted:
    'Pay using the details below. You can still change the list and resubmit until CareerBOT confirms your payment.',
  confirmed:
    'Your payment is recorded. Nothing changes for your students until the current seat year ends.',
  statuses_applied: 'This usually takes a few minutes. Nothing for you to do.',
  applied: 'Your seats for the new year are ready.',
  superseded: 'Contact CareerBOT if this looks wrong.',
};

export function renewalShortfallMessage(seats: number): string {
  return `${seats} more ${seats === 1 ? 'seat' : 'seats'} needed; contact CareerBOT.`;
}

export const RENEWAL_PAYMENT_NOT_CONFIGURED = 'Bank details will be shared by CareerBOT.';

/** What the admin console says when Confirm payment is refused. */
export const RENEWAL_CONFIRM_MESSAGES: Record<string, string> = {
  RENEWAL_ALREADY_CONFIRMED:
    'This renewal is already confirmed with a different payment reference. Reload to see it.',
  RENEWAL_VERSION_CONFLICT:
    'The college changed its request after you opened this page. Reload, check the new numbers, and confirm again.',
  RENEWAL_PAYMENT_REFERENCE_USED:
    'This payment reference has already confirmed another renewal. Check the reference (one bank payment pays for one renewal) and try again.',
  RENEWAL_PRICE_CHANGED:
    'The price per seat changed after the college submitted. Ask the college to resubmit so the amount matches, then confirm.',
  RENEWAL_SEATS_SHORT:
    'The college now has more continuing students than seats in this request. Ask them to resubmit with more seats, then confirm.',
  RENEWAL_NOT_FOUND: 'There is no renewal request to confirm. Reload the page.',
  INVALID_REQUEST: 'Check the payment reference (1 to 128 characters) and try again.',
  FORBIDDEN: 'You need billing permission to confirm payments.',
};

export const RENEWAL_CONFIRM_FALLBACK = 'Could not confirm the payment. Try again in a moment.';

export function renewalConfirmMessage(reason: string, status?: number): string {
  if (RENEWAL_CONFIRM_MESSAGES[reason]) return RENEWAL_CONFIRM_MESSAGES[reason];
  if (status === 401 || status === 403) return RENEWAL_CONFIRM_MESSAGES.FORBIDDEN;
  return RENEWAL_CONFIRM_FALLBACK;
}

/** Principal email save failures (admin console). */
export const PRINCIPAL_EMAIL_MESSAGES: Record<string, string> = {
  INVALID_REQUEST: 'Enter a valid email address, or leave it blank to remove it.',
  FORBIDDEN: 'You do not have permission to change this college.',
};

export function principalEmailMessage(reason: string, status?: number): string {
  if (PRINCIPAL_EMAIL_MESSAGES[reason]) return PRINCIPAL_EMAIL_MESSAGES[reason];
  if (status === 422 || status === 400) return PRINCIPAL_EMAIL_MESSAGES.INVALID_REQUEST;
  if (status === 401 || status === 403) return PRINCIPAL_EMAIL_MESSAGES.FORBIDDEN;
  return 'Could not save the principal email. Try again in a moment.';
}

/**
 * True for a request that belonged to a college session the user has since
 * left (InstitutionApiError.cancelled). Callers that write their OWN failure
 * copy ("Could not save that", "Your choice has not changed") must stay
 * silent for it: it is not a failure of the screen the user is now on, and
 * for a write the server may well have applied it (ADO 2951 review r3,
 * ai-review P2 on 528bdeac). ErrorNotice and FormError already render nothing.
 *
 * Duck-typed rather than `instanceof InstitutionApiError` so it lives here,
 * beside the copy it gates, without importing the API module.
 */
export function isCancelledRequest(err: unknown): boolean {
  return typeof err === 'object' && err !== null
    && (err as { cancelled?: unknown }).cancelled === true;
}
