import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { jwtVerify } from 'jose';
import { withApiMetrics } from '@/modules/foundation/tracing/withApiMetrics';
import { allowAllUsers, testerIdsFromEnv } from '@/lib/ownAvatarEligibility';

export const dynamic = 'force-dynamic';

/**
 * Own 2D interviewer avatar (beta): may this user choose it?
 *
 Staff/testers only by default (owner decision 21 Nov 2026); staging may open it to
 * every signed-in user with `*` (owner decision 22 Nov 2026). Users not eligible keep
 * today's Simli avatar and never see the choice. Both settings are server-only (never
 * sent to the browser):
 *   OWN_AVATAR_ENABLED=true            master switch, off unless set
 *   OWN_AVATAR_TESTER_USER_IDS=a,b,c   user ids (the access token's `sub`), or `*` for
 *                                      every user with a valid login
 *
 * Answers:
 *   200 { eligible: true }   valid login, id on the list (or the list is `*`)
 *   200 { eligible: false }  switch off, empty list, or valid login not on the list
 *                            (the client forgets any saved own-avatar choice)
 *   401 { eligible: null }   no / invalid / expired login, or the server cannot verify
 *                            logins (secret unset): "unknown", the client keeps choices
 * Every answer keeps the classic avatar unless eligible is true.
 *
 * Which id: the `sub` of whichever login cookie the page uses, same order as
 * middleware.ts (access_token, then admin_access_token). Normally that is the student
 * account id; if a staff member tests while signed in only as admin, list their admin
 * account id. The list may hold both kinds.
 */
const NOT_ELIGIBLE = { eligible: false } as const;
const UNKNOWN = { eligible: null } as const;
const NO_STORE = { 'Cache-Control': 'no-store' };

async function handleGET() {
  if (process.env.OWN_AVATAR_ENABLED !== 'true') {
    return NextResponse.json(NOT_ELIGIBLE, { headers: NO_STORE });
  }
  const testers = testerIdsFromEnv(process.env.OWN_AVATAR_TESTER_USER_IDS);
  // Same rules as middleware.ts: JWT_SECRET (or its backend name JWT_SECRET_KEY);
  // the user cookie first, then the admin cookie (staff signed in as admin).
  const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_KEY || undefined;
  const jar = await cookies();
  const token = jar.get('access_token')?.value || jar.get('admin_access_token')?.value;
  if (!testers.size) {
    return NextResponse.json(NOT_ELIGIBLE, { headers: NO_STORE });
  }
  if (!secret || !token) {
    return NextResponse.json(UNKNOWN, { status: 401, headers: NO_STORE });
  }
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    const eligible =
      typeof payload.sub === 'string' && (allowAllUsers(testers) || testers.has(payload.sub));
    return NextResponse.json({ eligible }, { headers: NO_STORE });
  } catch {
    // invalid or expired login: unknown, not "not a tester"
    return NextResponse.json(UNKNOWN, { status: 401, headers: NO_STORE });
  }
}

export const GET = withApiMetrics('/api/avatar/eligibility', 'GET', handleGET);
