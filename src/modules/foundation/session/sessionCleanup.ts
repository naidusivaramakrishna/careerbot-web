/**
 * Session cleanup hooks (Stage 3 P2a-4 S4b, AB#3186; owner option (a),
 * WEB_SESSION_ADAPTER_DESIGN.md 2.6).
 *
 * authApi's signIn/signOut used to call feature cleanup functions directly
 * (jobs: clear the shared saved/applied lists; college: clear the college
 * session token). Those features now register here and authApi runs the slot
 * at the very same line, so the order of every step is unchanged.
 *
 * Slots are POSITIONAL (where in signIn/signOut they run), not feature names.
 * Registrants of a slot run in registration order, synchronously, without
 * try/catch - an error propagates out of signIn/signOut exactly as the direct
 * call did. A slot with no registrant THROWS (fail closed): a missing
 * registration must never silently skip cleanup and leak one account's data to
 * the next. The registrations are wired by the composition root
 * src/lib/sessionCleanupRegistrations.ts, loaded through foundation/session-root
 * by the foundation/auth sessionAuth door (the one path that hands out
 * signIn/signOut, AB#3870) and by useTokenRefresh on every route (AB#4003).
 */

export const SESSION_CLEANUP_SLOTS = {
  signInBeforeAccountChanged: 'signIn:beforeAccountChanged',
  signOutAfterPendingVerification: 'signOut:afterPendingVerification',
  signOutBeforeAccountChanged: 'signOut:beforeAccountChanged',
} as const;

export type SessionCleanupSlot = (typeof SESSION_CLEANUP_SLOTS)[keyof typeof SESSION_CLEANUP_SLOTS];

const registry = new Map<SessionCleanupSlot, Map<string, () => void>>();

/** Register (or, for the same key, replace) a cleanup function for a slot. */
export function registerSessionCleanup(slot: SessionCleanupSlot, key: string, fn: () => void): void {
  let fns = registry.get(slot);
  if (!fns) {
    fns = new Map();
    registry.set(slot, fns);
  }
  fns.set(key, fn);
}

/** Run every cleanup registered for the slot, in registration order. Throws if none is registered. */
export function runSessionCleanup(slot: SessionCleanupSlot): void {
  const fns = registry.get(slot);
  if (!fns || fns.size === 0) {
    throw new Error(
      `[session] no cleanup registered for "${slot}" - take signIn/signOut from foundation/auth/doors/sessionAuth (it loads foundation/session-root, which wires the registrations)`,
    );
  }
  fns.forEach((fn) => fn());
}

/** The keys registered for a slot (for tests and diagnostics). */
export function registeredSessionCleanups(slot: SessionCleanupSlot): string[] {
  return [...(registry.get(slot)?.keys() ?? [])];
}
