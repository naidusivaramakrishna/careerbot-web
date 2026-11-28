/**
 * The assistant core (one server-managed conversation for every chat surface) is OFF by default.
 * Read at build time (NEXT_PUBLIC_), like the other feature flags. Turn it on only for a build whose
 * careerbot-api has ASSISTANT_CORE_ENABLED=true; with it off, the existing ChatApp serves everything
 * unchanged (that is the rollback).
 */
export const ASSISTANT_CORE_ENABLED = process.env.NEXT_PUBLIC_ASSISTANT_CORE === 'true';
