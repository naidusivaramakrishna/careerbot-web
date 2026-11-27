// Front door of college/institution (AB#3871). Publishes the institution contract TYPES only (erased at build, so an importer loads no
// code). The API client, session storage, context, hooks and UI are reached through the one-leaf split doors in doors/ (or by relative
// path inside the module), so importing this file never pulls the college API client or React UI into a page.
export type * from './types/institution';
