'use client';

import React from 'react';

import Header from '@/app/_wiring/CollegeHeader';
import { InstitutionApiError } from '@/modules/college/institution/api/institutionApi';
import { Alert, AlertDescription } from '@/modules/foundation/ui/Alert';
import { CLAIM_REFUSAL_MESSAGES } from '@/modules/college/institution/lib/institutionMessages';
import { ErrorNotice } from '@/modules/college/institution/_components/ErrorNotice';

/** A college-state refusal gets its own sentence; everything else stays on
 *  the shared notice (the uniform refusal for a bad code). Branches on the
 *  canonical reason only, never on the server's message. */
export function ClaimError({ error }: { error: InstitutionApiError }) {
  const collegeRefusal = CLAIM_REFUSAL_MESSAGES[error.reason];
  if (!collegeRefusal) return <ErrorNotice error={error} className="mt-4" />;
  return (
    <Alert variant="warning" className="mt-4" role="alert">
      <AlertDescription>
        <span className="block text-[13px] font-medium leading-5">{collegeRefusal}</span>
      </AlertDescription>
    </Alert>
  );
}

/** Deliberately the same shell the gate's own screens use.
 *
 *  This page is reached from those screens -- a student clicks "I have an
 *  invite code" on "No college account here" -- so arriving somewhere with no
 *  header and a differently sized card reads as leaving the product. It also
 *  needs min-h-screen rather than a fraction of it: 70vh left a band of raw
 *  page background below the tinted area, which looks like a rendering fault
 *  rather than a design.
 */
export function Frame({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <div
        className="flex min-h-screen items-start justify-center px-4 pb-10 pt-20"
        style={{ backgroundColor: '#eef2fb' }}
      >
        <div className="w-full max-w-[520px] rounded-xl border border-[#e2e8f0] bg-white p-6">
          {children}
        </div>
      </div>
    </>
  );
}
