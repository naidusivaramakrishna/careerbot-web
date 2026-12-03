// Front door of foundation/session-root (AB#3870): the module-side anchor of the session cleanup composition root
// (WEB_SESSION_ADAPTER_DESIGN.md 2.6). Importing it loads src/lib/sessionCleanupRegistrations.ts, which registers the jobs and college
// cleanups that signIn / signOut run through runSessionCleanup (foundation/session/sessionCleanup.ts, fail closed). Side effect only: it
// exports nothing. The registrations file itself stays in the legacy layer (owner standing rule 2026-11-04: a file that imports feature
// code stays and moves later with its feature). This module is NOT finished on purpose: its one legacy import is its only boundary
// finding (pinned shrink-only in src/tests/unit/refactor/authSessionDoorAB3870.test.ts); Stage 5 K-auth (AB#4003) kept it here.
import '@/lib/sessionCleanupRegistrations';
