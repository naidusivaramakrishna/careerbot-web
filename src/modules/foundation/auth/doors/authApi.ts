// @refactor-door AB#3825: delete with the old bridge src/api/authApi.ts in Stage 5
// Split door of foundation/auth (final pass A): only the four auth calls the module importers use (session-ui login buttons and
// verification banner, support-chat token refresh), from the leaf that defines them (../authApi). Named exports on purpose: signIn and
// signOut stay off every door, because they run the session cleanup hooks that the @/api/authApi bridge wires first
// (WEB_SESSION_ADAPTER_DESIGN.md 2.6); none of these four runs them.
export { getGoogleLoginUrl } from '../authApi';
export { getLinkedInLoginUrl } from '../authApi';
export { refreshAccessToken } from '../authApi';
export { resendVerificationEmail } from '../authApi';
