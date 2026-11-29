// Split door of foundation/auth (final pass A): only the four auth calls the module importers use (session-ui login buttons and
// verification banner, support-chat token refresh), from the leaf that defines them (../authApi). Named exports on purpose: signIn and
// signOut stay off this door, because they run the session cleanup hooks; only doors/sessionAuth.ts (AB#3870, WEB_SESSION_ADAPTER_DESIGN.md
// 2.6), which wires those first, hands them out; none of these four runs them.
export { getGoogleLoginUrl } from '../authApi';
export { getLinkedInLoginUrl } from '../authApi';
export { refreshAccessToken } from '../authApi';
export { resendVerificationEmail } from '../authApi';
