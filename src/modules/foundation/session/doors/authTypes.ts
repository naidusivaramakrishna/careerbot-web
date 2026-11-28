// Type-only split door of foundation/session (final pass A): the auth form types (the leaf has no runtime code), so importers load nothing.
export type { ErrorState, FormType, LoadingState, LoginForm, SignUpForm, ValidationError } from '../authTypes';
