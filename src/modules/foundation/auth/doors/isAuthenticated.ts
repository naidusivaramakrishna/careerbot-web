// Split door of foundation/auth (AB#3639, ai-review P2 on #608): only isAuthenticated, from the leaf that defines it (../authApi).
// Named export on purpose: signIn/signOut stay off every door (session cleanup hooks are wired by the @/api/authApi bridge).
export { isAuthenticated } from '../authApi';
