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

// `*` on the list = every user with a valid login (staging, owner decision 22 Nov 2026).
// The login itself is still verified; `*` never makes a signed-out visitor eligible.
export function allowAllUsers(testers: Set<string>): boolean {
  return testers.has('*');
}
