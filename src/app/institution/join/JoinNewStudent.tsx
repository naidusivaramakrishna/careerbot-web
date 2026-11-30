'use client';

import React, { useEffect, useState } from 'react';
import { GraduationCap, Loader2 } from 'lucide-react';

import { Button } from '@/modules/foundation/ui/Button';
import SignUpModal from '@/modules/foundation/session-ui/SignUpModal';
import { claimWithInviteCode, InstitutionApiError } from '@/modules/college/institution/api/institutionApi';
import { getCollegeBranding } from '@/modules/college/institution/public/api/institutionPublicApi';
import { TextField } from '@/modules/college/app-shell/_components/FormField';
import { Body, Caption, PageTitle } from '@/modules/foundation/ui/Typography';
import { ClaimError, Frame } from './_parts';

type AuthMode = 'signup' | 'signin';

/**
 * The invite page for a student who is NOT signed in -- usually someone
 * opening the invite email with no CareerBOT account yet.
 *
 * Code first, then the account: the student types the code from the email,
 * then creates their account with their own email and password (or signs in
 * to one they already have), and the code is claimed straight after. The
 * college login page still has no sign-up; this page is the only place it is
 * offered, next to the code, which is what makes the account the college's.
 *
 * NOTHING HERE TRUSTS THE CODE BEFORE THE SERVER DOES. Creating the account
 * is the ordinary sign-up (the same as on the main site, with email
 * verification); joining the college is still POST /institution/claim, which
 * needs that signed-in account and a valid code, and refuses everything else
 * identically.
 *
 * No Google/LinkedIn buttons: social sign-in returns to the main site, and the
 * college address never sees those cookies.
 */
export default function JoinNewStudent() {
  const [college, setCollege] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  // Set once the account step has finished: from then on the student is
  // signed in, and a refused code is retried directly, without the modal.
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<InstitutionApiError | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getCollegeBranding().then((c) => { if (live && c) setCollege(c.name); });
    return () => { live = false; };
  }, []);

  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await claimWithInviteCode(code.trim());
      setDone(result.institution_name);
      // A full load, not router.push: the college area resolves the new
      // membership on mount, and this page rendered without its provider.
      window.setTimeout(() => { window.location.href = '/institution'; }, 1200);
    } catch (err) {
      // claimWithInviteCode already maps HTTP and network failures; anything
      // else is unexpected, and must still say something rather than nothing.
      setError(err instanceof InstitutionApiError
        ? err
        : new InstitutionApiError({ reason: 'UNKNOWN' }));
    } finally {
      setBusy(false);
    }
  };

  const afterAccount = () => {
    setSignedIn(true);
    void claim();
  };

  if (done) {
    return (
      <Frame>
        <div className="text-center">
          <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef4ff]">
            <GraduationCap className="h-5 w-5 text-[#2557a7]" aria-hidden />
          </span>
          <PageTitle className="mt-3">You are in</PageTitle>
          <Body className="mt-1">
            Your account is now linked to {done}. Taking you there…
          </Body>
        </div>
      </Frame>
    );
  }

  const hasCode = Boolean(code.trim());

  return (
    <Frame>
      <div className="text-center">
        <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef4ff]">
          <GraduationCap className="h-5 w-5 text-[#2557a7]" aria-hidden />
        </span>
        <PageTitle className="mt-3">{college ? `Join ${college}` : 'Join your college'}</PageTitle>
        <Body className="mt-1">
          {signedIn
            ? 'Your account is ready. Check the code from your invite email and try again.'
            : 'Enter the invite code from your email, then create your account with your own password.'}
        </Body>
      </div>

      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (busy || !hasCode) return;
          if (signedIn) void claim();
          else setAuthMode('signup');
        }}
      >
        <TextField
          label="Invite code"
          required
          value={code}
          disabled={busy}
          hint="Looks like ABCDE-12345. Upper or lower case is fine."
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCode(e.target.value)}
        />

        {error ? <ClaimError error={error} /> : null}

        <Button type="submit" className="mt-4 w-full" disabled={busy || !hasCode}>
          {busy ? (
            <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> Checking…</>
          ) : signedIn ? 'Join college' : 'Create my account'}
        </Button>
      </form>

      {!signedIn && (
        <button
          type="button"
          className="mt-3 w-full text-center text-sm font-medium text-[#2557a7] hover:underline disabled:opacity-50"
          disabled={busy || !hasCode}
          onClick={() => setAuthMode('signin')}
        >
          I already have a CareerBOT account — sign in
        </button>
      )}

      <Caption className="mt-4 text-center">
        No code? Ask your placement office — they can issue one.
      </Caption>

      <SignUpModal
        open={authMode !== null}
        onClose={() => setAuthMode(null)}
        initialFormType={authMode ?? 'signup'}
        hideSocial
        onSuccess={afterAccount}
      />
    </Frame>
  );
}
