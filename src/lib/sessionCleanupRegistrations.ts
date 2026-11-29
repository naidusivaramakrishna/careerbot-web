/**
 * Composition root for the session cleanup hooks (Stage 3 P2a-4 S4b, AB#3186;
 * WEB_SESSION_ADAPTER_DESIGN.md 2.6). Imported for its side effect by
 * foundation/session-root, which the sessionAuth door and useTokenRefresh load
 * first, so these registrations exist before signIn/signOut can
 * run. Each slot reproduces the exact place where authApi called the feature
 * function directly before the move:
 *   signIn  : clearInstitutionSession()          before announceAccountChanged()
 *   signOut : clearUnscopedJobTrackingData()     after clearPendingVerification()
 *   signOut : clearInstitutionSession()          before announceAccountChanged()
 * The wrappers call the imported functions at call time, like the direct calls.
 * Moves to the app shell (b2c/app-shell) when that exists - owner review.
 */
import { registerSessionCleanup, SESSION_CLEANUP_SLOTS } from '@/modules/foundation/session';
import { clearUnscopedJobTrackingData } from '@/modules/b2c/jobs/jobTracking';
import { clearInstitutionSession } from '@/modules/college/institution/lib/institutionSession';

registerSessionCleanup(SESSION_CLEANUP_SLOTS.signInBeforeAccountChanged, 'college:institution-session', () => clearInstitutionSession());
registerSessionCleanup(SESSION_CLEANUP_SLOTS.signOutAfterPendingVerification, 'jobs:unscoped-job-tracking', () => clearUnscopedJobTrackingData());
registerSessionCleanup(SESSION_CLEANUP_SLOTS.signOutBeforeAccountChanged, 'college:institution-session', () => clearInstitutionSession());
