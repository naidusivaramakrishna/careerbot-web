// Own 2D interviewer avatar (beta): tester list parsing for /api/avatar/eligibility.
// Kept out of route.ts because Next.js route files may only export route handlers and config.
export function testerIdsFromEnv(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}
