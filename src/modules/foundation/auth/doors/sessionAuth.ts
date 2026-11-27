// @refactor-door AB#3870: delete with the old bridge src/api/authApi.ts in Stage 5
// Composition-root door of foundation/auth for module code (session-ui sign-in / sign-up / OTP / log-out). Like the @/api/authApi
// bridge, it FIRST loads the session cleanup registrations (foundation/session-root, side effect), then hands out signIn / signOut,
// so every importer of signIn / signOut gets the registrations before it can call them. Keep the side-effect import FIRST.
// The other four names are the ones the same importers take with signIn / signOut (one import line each), from the same leaf.
import '@/modules/foundation/session-root';
export { isAuthenticated, resendVerificationEmail, signIn, signOut, signUp, verifyEmail } from '../authApi';
