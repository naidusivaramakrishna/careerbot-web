// @refactor-door AB#3825: delete with the old bridge src/types/authTypes.ts in Stage 5
// Type-only split door of foundation/session (final pass A): the auth form types (the leaf has no runtime code), so importers load nothing.
export type { ErrorState, FormType, LoadingState, LoginForm, SignUpForm, ValidationError } from '../authTypes';
