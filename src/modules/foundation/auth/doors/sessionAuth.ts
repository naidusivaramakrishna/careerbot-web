// Composition-root door of foundation/auth for module code (session-ui sign-in / sign-up / OTP / log-out). It is the one path that
// hands out signIn / signOut: it FIRST loads the session cleanup registrations (foundation/session-root, side effect), then hands them out,
// so every importer of signIn / signOut gets the registrations before it can call them. Keep the side-effect import FIRST.
// The other four names are the ones the same importers take with signIn / signOut (one import line each), from the same leaf.
import '@/modules/foundation/session-root';
export { isAuthenticated, resendVerificationEmail, signIn, signOut, signUp, verifyEmail } from '../authApi';
