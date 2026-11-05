// @refactor-bridge AB#3186: moved to src/modules/foundation/auth/authApi.ts - delete in Stage 5
// OWNER EXCEPTION (composition root, WEB_SESSION_ADAPTER_DESIGN.md 2.6): this bridge first wires the
// session cleanup registrations (jobs + college), so they exist before signIn/signOut can be called.
// Keep the side-effect import FIRST.
import '@/lib/sessionCleanupRegistrations';
export * from '@/modules/foundation/auth/authApi';
