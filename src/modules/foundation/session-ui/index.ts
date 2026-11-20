// Front door of foundation/session-ui (Stage 3 P2a-4 S4a, AB#3174): the React /
// Next parts of the web session adapter (tenant context, current-user hook,
// email form hook, password requirements). Kept apart from foundation/session
// so the http client, which imports that front door, does not load React code.
// Design: web session adapter design (refactor workspace, not in this repo),
// section 2.3b; summary in PR #416 (AB#3174).
export * from './TenantContext';
export * from './useCurrentUserId';
export * from './useEmailForm';
export * from './PasswordRequirements';
// AB#3489: the b2c/jobs /jobs landing (home/JobsHomePage.tsx) reaches its sign-up modal and auth hook here.
export { useAuth } from './useAuth';
export { default as SignUpModal } from './SignUpModal';
