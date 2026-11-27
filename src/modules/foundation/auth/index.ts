// Front door of foundation/auth (Stage 3 P2a-4 S4b, AB#3186): the auth API
// (moved from src/api/authApi.ts). signIn and signOut are deliberately NOT
// exported here: they run the session cleanup hooks, whose registrations are
// wired by the composition root - the @/api/authApi bridge. Use that path for
// signIn/signOut until the app shell owns the registrations
// (WEB_SESSION_ADAPTER_DESIGN.md 2.6); module code uses doors/sessionAuth.ts
// (AB#3870), which wires them first too.
export {
  isAuthenticated,
  getGoogleLoginUrl,
  getLinkedInLoginUrl,
  signUp,
  resendVerificationEmail,
  verifyEmail,
  requestPasswordReset,
  confirmPasswordReset,
  refreshAccessToken,
} from './authApi';
export type {
  LoginRequest,
  LoginResponse,
  SignUpRequest,
  SignUpResponse,
  ResendEmailRequest,
  ResendEmailResponse,
  VerifyEmailRequest,
  VerifyEmailResponse,
  RequestPasswordResetRequest,
  RequestPasswordResetResponse,
  ConfirmPasswordResetRequest,
  ConfirmPasswordResetResponse,
  TokenRefreshResponse,
} from './authApi';
