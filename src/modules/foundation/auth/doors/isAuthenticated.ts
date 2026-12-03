// Split door of foundation/auth (AB#3639, ai-review P2 on #608): only isAuthenticated, from the leaf that defines it (../authApi).
// Named export on purpose: signIn/signOut stay off this door (they run the session cleanup hooks; only doors/sessionAuth.ts, AB#3870,
// wires those first and hands them out).
export { isAuthenticated } from '../authApi';
