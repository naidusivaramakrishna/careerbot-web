// @refactor-door AB#3825: delete with the old bridge src/api/authApi.ts in Stage 5
// Split door of foundation/auth (final pass A): only the four auth calls the module importers use (session-ui login buttons and
// verification banner, support-chat token refresh), from the leaf that defines them (../authApi). Named exports on purpose: signIn and
// signOut stay off this door, because they run the session cleanup hooks; only the paths that wire those first hand them out (the
// @/api/authApi bridge, WEB_SESSION_ADAPTER_DESIGN.md 2.6, and doors/sessionAuth.ts, AB#3870); none of these four runs them.
export { getGoogleLoginUrl } from '../authApi';
export { getLinkedInLoginUrl } from '../authApi';
export { refreshAccessToken } from '../authApi';
export { resendVerificationEmail } from '../authApi';
