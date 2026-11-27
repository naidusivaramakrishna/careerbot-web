/**
 * Storage for the active institution session.
 *
 * The consumer app authenticates with httpOnly cookies (see `lib/http.ts`), but
 * POST /institution/session hands the token back IN THE RESPONSE BODY, so the
 * browser has to hold it. It lives in `sessionStorage`, deliberately:
 *
 *   - It is removed EXPLICITLY on sign-out and on sign-in (authApi.ts). It does
 *     NOT die with the consumer session for free: `http.ts` only calls
 *     `sessionStorage.clear()` when a token refresh fails, not on the normal
 *     logout button, so an earlier version of this comment was wrong and the
 *     previous account's college token survived into the next login.
 *     InstitutionContext additionally refuses a stored session whose
 *     membership is not one of the signed-in account's memberships.
 *   - sessionStorage is per-tab, so two tabs can sit in two different colleges
 *     without one silently re-tenanting the other. Cross-tab bleed is exactly
 *     the failure mode that would write a student into the wrong college.
 *
 * A `storage` event is NOT used for this reason. Same-tab listeners get the
 * `institution-session-changed` CustomEvent instead.
 */
import type { InstitutionRole, InstitutionSession } from '../types/institution';

const SESSION_KEY = 'careerbot_institution_session';

/** The stored session plus the membership it was minted from. */
export interface StoredInstitutionSession extends InstitutionSession {
  membership_id: string;
}

export const INSTITUTION_SESSION_EVENT = 'institution-session-changed';

function isRole(value: unknown): value is InstitutionRole {
  return value === 'cpo' || value === 'hod' || value === 'faculty' || value === 'student';
}

/** Parse defensively: a hand-edited or stale entry must not crash the app. */
function parse(raw: string | null): StoredInstitutionSession | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const s = parsed as Record<string, unknown>;
    if (
      typeof s.access_token !== 'string' ||
      typeof s.institution_id !== 'string' ||
      typeof s.membership_id !== 'string' ||
      !isRole(s.role)
    ) {
      return null;
    }
    return {
      access_token: s.access_token,
      token_type: typeof s.token_type === 'string' ? s.token_type : 'bearer',
      institution_id: s.institution_id,
      role: s.role,
      membership_id: s.membership_id,
    };
  } catch {
    return null;
  }
}

export function getInstitutionSession(): StoredInstitutionSession | null {
  if (typeof window === 'undefined') return null;
  return parse(sessionStorage.getItem(SESSION_KEY));
}

export function setInstitutionSession(session: StoredInstitutionSession): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  window.dispatchEvent(new CustomEvent(INSTITUTION_SESSION_EVENT));
}

export function clearInstitutionSession(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new CustomEvent(INSTITUTION_SESSION_EVENT));
}

/**
 * `Authorization` header value for institution requests, or null when there is
 * no active session. The api client refuses to call a scoped route without it
 * rather than falling back to the consumer cookie — a request that silently
 * ran under the wrong identity is worse than a request that failed.
 */
/**
 * Subscribe to college switches.
 *
 * `setInstitutionSession` and `clearInstitutionSession` have always dispatched
 * INSTITUTION_SESSION_EVENT, and until now nothing listened to it. That is what
 * made switching colleges leave the previous college's rows on screen: the new
 * token went out with the next request, but no React state depended on the
 * change, so nothing re-rendered and nothing refetched.
 *
 * Shaped for `useSyncExternalStore`. The snapshot is the institution id — a
 * STRING, deliberately: returning the session object would mint a new
 * reference on every call and spin the store forever.
 */
export function subscribeToInstitutionSession(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(INSTITUTION_SESSION_EVENT, onChange);
  // Another TAB signing out clears the same storage. `storage` does not fire
  // in the tab that made the change, so it complements the custom event
  // rather than duplicating it.
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(INSTITUTION_SESSION_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Active college id, or null. The `useSyncExternalStore` snapshot. */
export function getActiveInstitutionId(): string | null {
  return getInstitutionSession()?.institution_id ?? null;
}

/** Server snapshot: there is no sessionStorage during SSR. */
export function getActiveInstitutionIdServer(): string | null {
  return null;
}

/**
 * WHICH college session is active: institution, membership and role, as one
 * string (a stable `useSyncExternalStore` snapshot), or null. The token is
 * deliberately left out -- a renewed token is the same session -- so this
 * changes on a college, membership or role switch and on nothing else
 * (ADO 2951 review r3).
 */
export function getActiveSessionScope(): string | null {
  const s = getInstitutionSession();
  return s ? `${s.institution_id}\u0000${s.membership_id}\u0000${s.role}` : null;
}

/** Server snapshot: there is no sessionStorage during SSR. */
export function getActiveSessionScopeServer(): string | null {
  return null;
}

export function institutionAuthHeader(): string | null {
  const session = getInstitutionSession();
  if (!session) return null;
  const scheme = session.token_type?.toLowerCase() === 'bearer' ? 'Bearer' : session.token_type;
  return `${scheme || 'Bearer'} ${session.access_token}`;
}
