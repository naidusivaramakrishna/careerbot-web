'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

import { AdminInstitutionError, setCollegePrincipalEmail } from '@/api/adminInstitutionsApi';
import { principalEmailMessage } from '@/modules/college/institution/lib/institutionMessages';

/**
 * The principal's email, copied on the renewal emails (the CPO is the
 * recipient). Optional: blank removes it.
 */
export function PrincipalEmailField({
  collegeId,
  value,
  onSaved,
}: {
  collegeId: string;
  value: string | null | undefined;
  onSaved: (next: string | null) => void;
}) {
  const [draft, setDraft] = useState(value ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => { setDraft(value ?? ''); }, [value]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const next = draft.trim() || null;
    try {
      const result = await setCollegePrincipalEmail(collegeId, next);
      onSaved(result.principal_email);
      setNotice(!result.changed
        ? 'No change.'
        : result.principal_email
          ? 'Saved. The principal is copied on renewal emails.'
          : 'Removed. Renewal emails go to the placement officers only.');
    } catch (err) {
      setError(err instanceof AdminInstitutionError
        ? principalEmailMessage(err.reason, err.status)
        : principalEmailMessage('UNKNOWN'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="rounded-xl border border-gray-200 bg-white p-5" noValidate>
      <label className="block text-sm">
        <span className="mb-1 block text-base font-semibold text-gray-900">Principal email</span>
        <span className="mb-2 block text-sm text-gray-600">
          Copied on the renewal reminders sent to the placement officers. Leave blank for none.
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <input
            type="email"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={254}
            placeholder="principal@college.edu"
            aria-label="Principal email"
            className="w-72 max-w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy || draft.trim() === (value ?? '')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2
                       text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Save
          </button>
        </span>
      </label>
      {error ? <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p> : null}
      {notice ? <p role="status" className="mt-2 text-sm text-emerald-700">{notice}</p> : null}
    </form>
  );
}
