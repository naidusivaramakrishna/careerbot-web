import React from 'react';
import { cookies } from 'next/headers';

import JoinNewStudent from './JoinNewStudent';
import JoinWithAccount from './JoinWithAccount';

/**
 * Where a student turns a code from their college into an account link.
 *
 * Two versions, picked on the server from the same cookies the layout checks:
 * signed in, the code is claimed for the current account (JoinWithAccount);
 * signed out, the student enters the code and creates their account or signs
 * in on this page, and the code is claimed straight after (JoinNewStudent).
 * The layout renders the signed-out version without the college provider,
 * because there is no account to resolve a membership for yet.
 */
export default async function JoinCollegePage() {
  const cookieStore = await cookies();
  const signedIn = Boolean(cookieStore.get('access_token') || cookieStore.get('refresh_token'));
  return signedIn ? <JoinWithAccount /> : <JoinNewStudent />;
}
