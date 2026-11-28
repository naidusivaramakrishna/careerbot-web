'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { GraduationCap, Loader2 } from 'lucide-react';

import { Button } from '@/modules/foundation/ui/Button';
import { claimWithInviteCode, InstitutionApiError } from '@/modules/college/institution/api/institutionApi';
import { useInstitution } from '@/modules/college/institution/context/InstitutionContext';
import { TextField } from '@/modules/college/app-shell/_components/FormField';
import { Body, Caption, PageTitle } from '@/modules/foundation/ui/Typography';
import { ClaimError, Frame } from './_parts';

/**
 * The invite page for a SIGNED-IN student: turns a code into an account link.
 *
 * NOT BEHIND THE COLLEGE GATE, deliberately. Whoever lands here has no
 * membership yet -- getting one is the entire purpose of the page. Putting it
 * behind the gate would show "you are not part of a college" to exactly the
 * people holding a valid invitation.
 *
 * The refusal is the same for every cause -- wrong, expired, already used,
 * or someone else's. That is the server's design and this page must not
 * embellish it: guessing which one it was is the attack.
 *
 * The one exception is a refusal about the COLLEGE rather than the code (its
 * free trial ended, reason TRIAL_ENDED): that is not a code to guess at, and
 * the person needs to know trying again later will work.
 */
export default function JoinWithAccount() {
  const router = useRouter();
  const { refreshMemberships } = useInstitution();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<InstitutionApiError | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const result = await claimWithInviteCode(code.trim());
      setDone(result.institution_name);
      // The membership list is what the switcher reads, so it has to be
      // refetched before we send them in -- otherwise they arrive at a gate
      // that still believes they belong to nothing.
      await refreshMemberships();
      window.setTimeout(() => router.push('/institution'), 1200);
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

  return (
    <Frame>
      <div className="text-center">
        <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef4ff]">
          <GraduationCap className="h-5 w-5 text-[#2557a7]" aria-hidden />
        </span>
        <PageTitle className="mt-3">Join your college</PageTitle>
        <Body className="mt-1">
          Your placement office gave you a code. Enter it to link this account
          to your college record.
        </Body>
      </div>

      <form onSubmit={submit} className="mt-5">
        <TextField
          label="Invite code"
          required
          value={code}
          disabled={busy}
          hint="Looks like ABCDE-12345. Upper or lower case is fine."
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCode(e.target.value)}
        />

        {error ? <ClaimError error={error} /> : null}

        <Button type="submit" className="mt-4 w-full" disabled={busy || !code.trim()}>
          {busy ? (
            <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> Checking…</>
          ) : (
            'Join college'
          )}
        </Button>
      </form>

      <Caption className="mt-4 text-center">
        No code? Ask your placement office — they can issue one.
      </Caption>
    </Frame>
  );
}
