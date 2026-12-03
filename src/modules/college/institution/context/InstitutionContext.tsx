'use client';

/**
 * Institution session context.
 *
 * Owns the three things every college screen needs:
 *   1. the user's memberships (`[]` = ordinary jobseeker, a normal answer),
 *   2. the active college + the token minted for it,
 *   3. whether the college is currently read-only.
 *
 * Follows the shape of `TenantContext` — provider + a `useX()` that throws
 * outside it.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createInstitutionSession,
  InstitutionApiError,
  listMemberships,
  getInstitutionContext,
  onInstitutionReadOnly,
  onInstitutionSessionStale,
} from '../api/institutionApi';
import {
  clearInstitutionSession,
  getInstitutionSession,
  setInstitutionSession,
  type StoredInstitutionSession,
} from '../lib/institutionSession';
import { primeCollegeMemberships } from '../hooks/useCollegeMembership';
import { can, type InstitutionCapability } from '../lib/institutionPermissions';
import type {
  InstitutionContext as InstitutionContextInfo,
  InstitutionMembership,
  InstitutionRole,
} from '../types/institution';
import { TRIAL_ENDING_WARN_DAYS, type ReadOnlyReason } from '../lib/institutionMessages';

const STALE_RECOVERY_WINDOW_MS = 30_000;
/** GET /context is re-read on focus / visibility at most this often... */
export const CONTEXT_REFRESH_MIN_GAP_MS = 60_000;
/** ...and on this interval while the tab is visible. */
export const CONTEXT_REFRESH_INTERVAL_MS = 15 * 60_000;

export type { ReadOnlyReason };

/**
 * Which read-only state GET /context describes, or null when writable.
 *
 * A trial that ended unpaid also reports subscription_status "expired", but
 * its effective tier is "free". Those two cases need different people (CareerBOT
 * activates a trial; the college administration renews a subscription), so
 * expired + free is TRIAL_ENDED and only expired + anything else is
 * SUBSCRIPTION_EXPIRED. A missing tier (older server) keeps the old answer.
 */
export function readOnlyReasonFromContext(
  ctx: Pick<InstitutionContextInfo, 'writable' | 'subscription_status' | 'tier'>,
): ReadOnlyReason | null {
  if (ctx.writable) return null;
  if (ctx.subscription_status === 'expired') {
    return ctx.tier === 'free' ? 'TRIAL_ENDED' : 'SUBSCRIPTION_EXPIRED';
  }
  return 'COLLEGE_PAUSED';
}

/**
 * Days left in a running free trial when the trial-ending warning should show
 * (TRIAL_ENDING_WARN_DAYS or fewer), else null.
 *
 * Null for a paid college, for any tier but "trial" (an ended trial is "free"
 * and gets the read-only banner instead), for a college that is not writable
 * (the read-only banner covers it), and for a missing or non-numeric count
 * (an older server): no countdown is ever invented.
 */
export function trialEndingDaysFromContext(
  ctx: Pick<InstitutionContextInfo, 'writable' | 'tier' | 'trial_days_remaining'>,
): number | null {
  if (!ctx.writable || ctx.tier !== 'trial') return null;
  const days = ctx.trial_days_remaining;
  if (typeof days !== 'number' || !Number.isFinite(days) || days < 0) return null;
  return days <= TRIAL_ENDING_WARN_DAYS ? Math.floor(days) : null;
}

interface InstitutionContextValue {
  /** All memberships for the signed-in account. `[]` means "not a college user". */
  memberships: InstitutionMembership[];
  /** True while memberships are being fetched for the first time. */
  isLoadingMemberships: boolean;
  /** Failure of the memberships call itself (not "no memberships"). */
  membershipsError: InstitutionApiError | null;

  /** The active college session, or null before one is picked. */
  session: StoredInstitutionSession | null;
  activeMembership: InstitutionMembership | null;
  /** True while a POST /session exchange is in flight. */
  isSwitching: boolean;
  switchError: InstitutionApiError | null;

  /** Non-null when the college is readable but not writable. */
  readOnlyReason: ReadOnlyReason | null;
  /** Days left in the free trial when it ends within a week, else null
   *  (trialEndingDaysFromContext). Advisory, read once per college. */
  trialDaysRemaining: number | null;

  role: InstitutionRole | null;
  /** Role capability check, mirroring the server policy gate. */
  allows: (capability: InstitutionCapability) => boolean;
  /** Capability AND not read-only — the check a write control should use. */
  canWrite: (capability: InstitutionCapability) => boolean;

  selectMembership: (membershipId: string) => Promise<void>;
  leaveInstitution: () => void;
  refreshMemberships: () => Promise<void>;
}

const InstitutionContext = createContext<InstitutionContextValue | null>(null);

export function InstitutionProvider({ children }: { children: React.ReactNode }) {
  const [memberships, setMemberships] = useState<InstitutionMembership[]>([]);
  const [isLoadingMemberships, setIsLoadingMemberships] = useState(true);
  const [membershipsError, setMembershipsError] = useState<InstitutionApiError | null>(null);

  const [session, setSession] = useState<StoredInstitutionSession | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const [switchError, setSwitchError] = useState<InstitutionApiError | null>(null);
  const [readOnlyReason, setReadOnlyReason] = useState<ReadOnlyReason | null>(null);
  const [trialDaysRemaining, setTrialDaysRemaining] = useState<number | null>(null);

  // Guards against a slow membership fetch resolving after unmount.
  const mountedRef = useRef(true);
  // One stale-session recovery per mount. Without this the clear/re-select
  // cycle repeats indefinitely and the page appears to refresh forever.
  const staleRecoveryAttempted = useRef(false);
  const lastStaleRecoveryAt = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // The session this tab already had (it survives a page reload) is restored by
  // refreshMemberships, and only AFTER it has been checked against the
  // signed-in account's memberships. It is deliberately not read into state
  // here: an unchecked stored session could belong to the previous account.

  const refreshMemberships = useCallback(async () => {
    setIsLoadingMemberships(true);
    setMembershipsError(null);
    try {
      // signedIn: this provider is mounted only behind the college area's
      // server-side sign-in guard, so a lapsed login access token is refreshed
      // here rather than failing the whole area (AB#2951).
      const rows = await listMemberships({ signedIn: true });
      if (!mountedRef.current) return;
      setMemberships(rows);
      // The Header/Sidebar membership cache gets the same answer, so a student
      // who just claimed an invite sees their college nav without a reload.
      primeCollegeMemberships(rows);
      // THE STORED COLLEGE SESSION MUST BELONG TO THIS ACCOUNT. sessionStorage
      // survives logout -> login in the same tab, and the college token in it is
      // sent as Authorization on every college call, so a session left by a
      // previous account would have this one acting as that account. It is only
      // trusted once the signed-in account's own memberships contain the
      // membership it was minted from; otherwise it is dropped, not used.
      const stored = getInstitutionSession();
      if (stored && rows.some((m) => m.membership_id === stored.membership_id)) {
        setSession(stored);
      } else if (stored) {
        clearInstitutionSession();
        setSession(null);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setMemberships([]);
      // Memberships could not be read, so the stored session cannot be
      // checked against this account. Fail closed: an unverifiable college
      // token is not kept (the worst case is picking the college again).
      clearInstitutionSession();
      setSession(null);
      setMembershipsError(
        err instanceof InstitutionApiError
          ? err
          : new InstitutionApiError({ reason: 'UNKNOWN' }),
      );
    } finally {
      if (mountedRef.current) setIsLoadingMemberships(false);
    }
  }, []);

  useEffect(() => {
    void refreshMemberships();
  }, [refreshMemberships]);

  // Latch the state the first time any call reports it and keep the whole area
  // read-only for the rest of the session rather than re-discovering it per
  // screen.
  useEffect(() => onInstitutionReadOnly((reason) => setReadOnlyReason(reason)), []);

  // ASK, rather than waiting to be refused.
  //
  // The listener above only fires when a WRITE is refused. Students have no
  // write actions at all, so a student at a paused college was never told --
  // their screens simply had less on them than they expected. GET /context
  // already returns subscription_status and a plain `writable`, so read it
  // once when a session is established.
  //
  // A failure here is deliberately silent: this is an advisory banner, not a
  // gate. The server still refuses the write, and the listener above still
  // catches it. Turning the whole area read-only because one advisory request
  // failed would be worse than not showing the banner.
  //
  // RE-ASKED WHILE THE TAB STAYS OPEN. A placement officer can keep the area
  // open for days: read once, the trial countdown would go stale (still shown
  // after the college paid, or instead of the read-only banner after the trial
  // ended), and someone who opened it before the last week would never see
  // it. So the context is read again when the tab becomes visible or gains
  // focus (at most once per CONTEXT_REFRESH_MIN_GAP_MS) and every
  // CONTEXT_REFRESH_INTERVAL_MS while the tab is visible. Never two requests
  // at once. A refused stale token on a re-ask goes through the same
  // once-per-window recovery below as any other call.
  const activeInstitutionId = session?.institution_id ?? null;
  useEffect(() => {
    if (!activeInstitutionId) {
      setReadOnlyReason(null);
      setTrialDaysRemaining(null);
      return;
    }
    let alive = true;
    let inFlight = false;
    let lastAskedAt = 0;

    const ask = async () => {
      if (inFlight) return;
      inFlight = true;
      lastAskedAt = Date.now();
      try {
        const ctx = await getInstitutionContext();
        if (!alive || !mountedRef.current) return;
        const reason = readOnlyReasonFromContext(ctx);
        // Unconditionally: a college activated while the tab was open must
        // stop showing as read-only (Codex T13 r2). The context is the
        // current answer; a later refused write republishes read-only.
        setReadOnlyReason(reason);
        setTrialDaysRemaining(reason ? null : trialEndingDaysFromContext(ctx));
      } catch {
        // see above -- advisory only; the last answer stands
      } finally {
        inFlight = false;
      }
    };

    const isVisible = () =>
      typeof document === 'undefined' || document.visibilityState !== 'hidden';
    const askIfDue = () => {
      if (!isVisible()) return;
      if (Date.now() - lastAskedAt < CONTEXT_REFRESH_MIN_GAP_MS) return;
      void ask();
    };

    void ask();
    const timer = setInterval(() => {
      if (isVisible()) void ask();
    }, CONTEXT_REFRESH_INTERVAL_MS);
    window.addEventListener('focus', askIfDue);
    document.addEventListener('visibilitychange', askIfDue);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', askIfDue);
      document.removeEventListener('visibilitychange', askIfDue);
    };
    // Keyed by the college id rather than the session object: re-storing an
    // equal session must not re-ask, and switching colleges must.
  }, [activeInstitutionId]);

  // A stored college token the server will no longer accept must not be kept.
  // Holding it leaves the gate believing a college is selected, so it skips
  // auto-select and every scoped call is refused -- a college name in the
  // sidebar, zeroes in every panel, and no way out from inside the UI.
  //
  // RECOVERY IS ATTEMPTED EXACTLY ONCE. The obvious version of this loops
  // forever: clear the session, the gate re-selects, the same call fails, the
  // handler clears again. If one clean re-selection does not fix it the cause
  // is not a stale token, and retrying cannot help -- so it stops and lets the
  // error surface rather than spinning the page.
  useEffect(
    () =>
      onInstitutionSessionStale(() => {
        if (staleRecoveryAttempted.current) return;
        // AT MOST ONE RECOVERY PER WINDOW, whatever the flag says. A successful
        // re-selection resets the flag (it is a "fresh start"), so if the server
        // mints a token and then refuses it, flag-only guarding would mint,
        // refuse, clear and re-select forever. An expired token hours later is
        // outside the window and recovers normally.
        const now = Date.now();
        if (now - lastStaleRecoveryAt.current < STALE_RECOVERY_WINDOW_MS) return;
        lastStaleRecoveryAt.current = now;
        staleRecoveryAttempted.current = true;
        clearInstitutionSession();
        if (!mountedRef.current) return;
        setSession(null);
        setReadOnlyReason(null);
        setTrialDaysRemaining(null);
        void refreshMemberships();
      }),
    [refreshMemberships],
  );

  const selectMembership = useCallback(
    async (membershipId: string) => {
      setIsSwitching(true);
      setSwitchError(null);
      try {
        const minted = await createInstitutionSession({ membership_id: membershipId });
        const stored: StoredInstitutionSession = { ...minted, membership_id: membershipId };
        setInstitutionSession(stored);
        if (!mountedRef.current) return;
        setSession(stored);
        // Read-only is a property of the college, so clear it when switching.
        setReadOnlyReason(null);
        setTrialDaysRemaining(null);
        // A deliberate switch is a fresh start: allow one recovery again.
        staleRecoveryAttempted.current = false;
      } catch (err) {
        if (!mountedRef.current) return;
        setSwitchError(
          err instanceof InstitutionApiError
            ? err
            : new InstitutionApiError({ reason: 'UNKNOWN' }),
        );
        throw err;
      } finally {
        if (mountedRef.current) setIsSwitching(false);
      }
    },
    [],
  );

  const leaveInstitution = useCallback(() => {
    clearInstitutionSession();
    setSession(null);
    setReadOnlyReason(null);
    setTrialDaysRemaining(null);
    setSwitchError(null);
  }, []);

  const activeMembership = useMemo(
    () => memberships.find((m) => m.membership_id === session?.membership_id) ?? null,
    [memberships, session],
  );

  // Prefer the role in the minted token over the one in the membership list:
  // the token is what the server will actually enforce.
  const role = session?.role ?? activeMembership?.role ?? null;

  const allows = useCallback(
    (capability: InstitutionCapability) => (role ? can(role, capability) : false),
    [role],
  );

  const canWrite = useCallback(
    (capability: InstitutionCapability) => allows(capability) && readOnlyReason === null,
    [allows, readOnlyReason],
  );

  const value = useMemo<InstitutionContextValue>(
    () => ({
      memberships,
      isLoadingMemberships,
      membershipsError,
      session,
      activeMembership,
      isSwitching,
      switchError,
      readOnlyReason,
      trialDaysRemaining,
      role,
      allows,
      canWrite,
      selectMembership,
      leaveInstitution,
      refreshMemberships,
    }),
    [
      memberships,
      isLoadingMemberships,
      membershipsError,
      session,
      activeMembership,
      isSwitching,
      switchError,
      readOnlyReason,
      trialDaysRemaining,
      role,
      allows,
      canWrite,
      selectMembership,
      leaveInstitution,
      refreshMemberships,
    ],
  );

  return <InstitutionContext.Provider value={value}>{children}</InstitutionContext.Provider>;
}

export function useInstitution(): InstitutionContextValue {
  const ctx = useContext(InstitutionContext);
  if (!ctx) throw new Error('useInstitution must be used inside InstitutionProvider');
  return ctx;
}
