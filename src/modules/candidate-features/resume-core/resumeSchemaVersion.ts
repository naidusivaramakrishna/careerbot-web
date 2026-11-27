// Supported resume-parser schema versions on the request - must
// match `_SUPPORTED_RESUME_SCHEMA_VERSIONS` in the api-side schema.
// Moved here from b2c/cover-letter/types/coverLetter.ts (type only, same union); that file re-exports it.
export type ResumeSchemaVersion = "2.0" | "2.1" | "2.5";
