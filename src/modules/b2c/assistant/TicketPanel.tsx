'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Paperclip, X } from 'lucide-react';
import { isUserAuthenticated } from '@/modules/foundation/session/doors/chatbotAuth';
import { escalateToSupport, sendTicketOtp, uploadTicketAttachment, verifyTicketOtp } from '@/modules/b2c/support-chat/doors/chatbotApi';
import { getProfile } from '@/modules/candidate-features/profile/doors/userApi';
import {
  MAX_TICKET_ATTACHMENT_BYTES,
  MAX_TICKET_QA_CHARS,
  MAX_TICKET_SUBJECT_CHARS,
  TICKET_CATEGORIES,
} from '@/modules/b2c/support-chat/doors/ticketCategories';
import type { TicketConfirmation } from './types';

/** The only categories the server accepts from a guest (support_tickets_public.py). */
export const GUEST_CATEGORY_IDS = ['login-issues', 'account-organization'];
export const GUEST_LIMIT_NOTE = 'As a guest you can raise tickets for login or access problems only.';
export const OTP_RESEND_SECONDS = 60;
const MIN_DESCRIPTION = 20;

const USER_TYPES = [
  { value: 'student', label: 'Student' },
  { value: 'professional', label: 'Professional' },
  { value: 'organization', label: 'Organization' },
  { value: 'other', label: 'Other' },
];

/** A subject from the first line of what the person wrote (the form asks for one thing, not two). */
export const subjectFrom = (description: string): string => {
  const line = description.trim().split('\n')[0];
  const sentence = line.match(/^.{20,}?[.!?](?=\s|$)/)?.[0] ?? line;
  const subject = sentence.length >= 5 ? sentence : description.trim().replace(/\s+/g, ' ');
  return subject.slice(0, Math.min(160, MAX_TICKET_SUBJECT_CHARS)).trim();
};

const messageOf = (error: unknown, fallback: string): string => {
  const data = (error as { response?: { data?: { detail?: unknown; error?: { message?: unknown } } } })?.response?.data;
  if (typeof data?.error?.message === 'string') return data.error.message;
  if (typeof data?.detail === 'string') return data.detail;
  // never a raw transport error ("Request failed with status code 500")
  const message = error instanceof Error ? error.message : '';
  return message && !/status code|network error/i.test(message) ? message : fallback;
};

type Identity = { kind: 'checking' } | { kind: 'guest' } | { kind: 'user'; email: string };

interface Props {
  /** The server's hint: login_access | general. */
  category: string;
  /** The person's own words, from the chat. */
  prefill: string;
  /** The server's suggested topic (the help page the person was on). */
  topicHint?: string | null;
  /** What the assistant last answered: passed to support so nobody has to repeat themselves. */
  lastAnswer?: string | null;
  onBack: () => void;
  onCreated: (ticket: TicketConfirmation) => void;
  onSignIn: (description: string) => void;
  onFullPage: (signedIn: boolean, description: string) => void;
}

const FIELD =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 focus:border-[#2557a7] focus:outline-none focus:ring-2 focus:ring-[#2557a7]/30 sm:text-sm';
const LABEL = 'mb-1 block text-xs font-semibold text-gray-700';
const PRIMARY =
  'w-full rounded-xl bg-[#2557a7] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1f4e98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7] focus-visible:ring-offset-2 disabled:opacity-50';
const LINK =
  'rounded font-semibold text-[#2557a7] underline underline-offset-2 hover:text-[#1f4e98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7] disabled:opacity-50';

/**
 * Raising a ticket without leaving the chat (wireframe S7). Signed-in people submit directly; guests
 * verify their email with a one-time code first, and are told before that step that only login or
 * access problems can be raised. The server enforces both rules -- this form only explains them.
 */
export default function TicketPanel({
  category,
  prefill,
  topicHint,
  lastAnswer,
  onBack,
  onCreated,
  onSignIn,
  onFullPage,
}: Props) {
  const [identity, setIdentity] = useState<Identity>({ kind: 'checking' });
  const [topic, setTopic] = useState(() => {
    if (category === 'login_access') return 'login-issues';
    // a guest's list is filtered below; a hint outside it leaves the choice to them
    return isUserAuthenticated() && TICKET_CATEGORIES.some((c) => c.id === topicHint) ? (topicHint as string) : '';
  });
  const [description, setDescription] = useState(prefill.slice(0, MAX_TICKET_QA_CHARS));
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [userType, setUserType] = useState('');
  const [step, setStep] = useState<'form' | 'code'>('form');
  const [code, setCode] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const uploadedRef = useRef<{ file: File; id: string } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let live = true;
    const resolve = async () => {
      // guests are not looked up; a signed-in marker is only believed once the profile confirms it
      if (!isUserAuthenticated()) return { kind: 'guest' } as const;
      try {
        const profile = await getProfile({ skipAuthRedirect: true });
        return profile?.email ? ({ kind: 'user', email: profile.email } as const) : ({ kind: 'guest' } as const);
      } catch {
        return { kind: 'guest' } as const;
      }
    };
    void resolve().then((who) => live && setIdentity(who));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const guest = identity.kind === 'guest';
  const categories = guest ? TICKET_CATEGORIES.filter((c) => GUEST_CATEGORY_IDS.includes(c.id)) : TICKET_CATEGORIES;

  const validate = (): string => {
    if (!topic) return 'Choose a topic.';
    if (description.trim().length < MIN_DESCRIPTION) return `Describe what happened in at least ${MIN_DESCRIPTION} characters.`;
    if (guest) {
      if (!name.trim()) return 'Enter your name.';
      if (!/\S+@\S+\.\S+/.test(email.trim())) return 'Enter a valid email address.';
      if (!userType) return 'Choose your user type.';
    }
    return '';
  };

  const sendCode = async () => {
    setError('');
    setBusy(true);
    try {
      await sendTicketOtp({ email: email.trim() });
      setCode('');
      setStep('code');
      setCooldown(OTP_RESEND_SECONDS);
    } catch (e) {
      const message = messageOf(e, "We couldn't send the code. Please try again.");
      const wait = message.match(/(\d+)\s*second/);
      if (wait) setCooldown(Number(wait[1]));
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (verificationToken: string | null) => {
    setError('');
    setBusy(true);
    try {
      // The ticket is filed under whoever's session cookie is active: re-check just before sending.
      const accountChanged = async (): Promise<boolean> => {
        if (identity.kind !== 'user') return false;
        const profile = await getProfile({ skipAuthRedirect: true });
        return profile?.email !== identity.email;
      };
      const SWITCHED = 'Your account changed since you opened this form. Go back and open it again.';

      let attachmentId: string | undefined;
      let attachmentFailed = false;
      if (file) {
        if (await accountChanged()) return setError(SWITCHED);
        try {
          if (uploadedRef.current?.file !== file) {
            const uploaded = await uploadTicketAttachment(file);
            uploadedRef.current = { file, id: uploaded.attachment_id };
          }
          attachmentId = uploadedRef.current.id;
        } catch {
          attachmentFailed = true; // a screenshot is optional: it never blocks the ticket
        }
      }
      if (await accountChanged()) return setError(SWITCHED);

      const response = await escalateToSupport({
        issue_category: topic,
        issue_title: subjectFrom(description),
        issue_description: description.trim(),
        authenticated: identity.kind === 'user',
        contact_email: identity.kind === 'user' ? identity.email : email.trim(),
        attachment_ids: attachmentId ? [attachmentId] : undefined,
        issue_details: {
          feature: topic,
          priority: 1,
          requester_name: guest ? name.trim() : undefined,
          requester_email: guest ? email.trim() : undefined,
          user_type: guest ? userType : undefined,
          verification_token: verificationToken || undefined,
          original_question: prefill.slice(0, MAX_TICKET_QA_CHARS) || undefined,
          chatbot_answer: lastAnswer?.slice(0, MAX_TICKET_QA_CHARS) || undefined,
        },
      });
      onCreated({
        number: response.ticket_number || response.ticket_id,
        topic: TICKET_CATEGORIES.find((c) => c.id === topic)?.label || 'Support',
        responseTime: response.expected_response_time || null,
        signedIn: identity.kind === 'user',
        attachmentFailed,
      });
    } catch (e) {
      setError(messageOf(e, "We couldn't create the ticket. Your details are kept, so please try again."));
    } finally {
      setBusy(false);
    }
  };

  const verifyAndSubmit = async () => {
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code from your email.');
    setError('');
    setBusy(true);
    try {
      const result = await verifyTicketOtp({ email: email.trim(), otp: code });
      if (!result.verified) {
        setBusy(false);
        return setError("That code didn't work. Please try again.");
      }
      setToken(result.token || '');
      await submit(result.token || null);
    } catch (e) {
      setBusy(false);
      setError(messageOf(e, 'That code is invalid or has expired.'));
    }
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (step === 'code') {
      // already verified (a failed submit): send again without a new code
      if (token !== null) void submit(token || null);
      else void verifyAndSubmit();
      return;
    }
    const problem = validate();
    if (problem) return setError(problem);
    if (guest) void sendCode();
    else void submit(null);
  };

  const changeEmail = () => {
    setStep('form');
    setToken(null); // a code belongs to the address it was sent to
    setCode('');
    setError('');
  };

  const pickFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    if (picked.size > MAX_TICKET_ATTACHMENT_BYTES) return setError('That file is larger than 5 MB.');
    setError('');
    setFile(picked);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#f7f9fd]">
      <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-3 py-2">
        <button
          type="button"
          onClick={step === 'code' ? changeEmail : onBack}
          className="flex items-center gap-0.5 rounded-md py-1 pr-2 text-xs font-semibold text-[#2557a7] hover:text-[#1f4e98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]"
        >
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          Back
        </button>
        <h3 ref={headingRef} tabIndex={-1} className="text-sm font-bold text-gray-900 focus:outline-none">
          {step === 'code' ? 'Check your email' : 'Raise a ticket'}
        </h3>
      </div>

      {identity.kind === 'checking' ? (
        <p role="status" className="p-4 text-sm text-gray-500">Loading the form...</p>
      ) : (
        <form noValidate onSubmit={onSubmit} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3">
          {step === 'form' ? (
            <>
              {guest && (
                <p className="rounded-lg border border-[#2557a7]/20 bg-[#eef4ff] px-3 py-2 text-xs text-gray-700">
                  {GUEST_LIMIT_NOTE}{' '}
                  <button type="button" onClick={() => onSignIn(description)} className={LINK}>
                    Sign in
                  </button>{' '}
                  for anything else.
                </p>
              )}
              <div>
                <label htmlFor="assistant-ticket-topic" className={LABEL}>Topic</label>
                <select id="assistant-ticket-topic" value={topic} onChange={(e) => setTopic(e.target.value)} className={FIELD}>
                  <option value="">Choose a topic</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="assistant-ticket-description" className={LABEL}>What happened</label>
                <textarea
                  id="assistant-ticket-description"
                  rows={4}
                  maxLength={MAX_TICKET_QA_CHARS}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={FIELD}
                />
              </div>
              <div>
                <span className={LABEL}>Screenshot (optional)</span>
                {file ? (
                  <p className="flex items-center gap-2 text-xs text-gray-700">
                    <span className="min-w-0 truncate">{file.name}</span>
                    <button type="button" onClick={() => setFile(null)} aria-label="Remove the screenshot" className="rounded p-1 text-gray-500 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]">
                      <X aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  </p>
                ) : (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#2557a7] focus-within:ring-2 focus-within:ring-[#2557a7] hover:border-[#2557a7]">
                    <Paperclip aria-hidden="true" className="h-3.5 w-3.5" />
                    Attach
                    <input type="file" accept=".png,.jpg,.jpeg,.pdf" onChange={pickFile} className="sr-only" aria-label="Attach a screenshot" />
                  </label>
                )}
              </div>
              {guest && (
                <>
                  <div>
                    <label htmlFor="assistant-ticket-name" className={LABEL}>Name</label>
                    <input id="assistant-ticket-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
                  </div>
                  <div>
                    <label htmlFor="assistant-ticket-email" className={LABEL}>Email</label>
                    <input id="assistant-ticket-email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setToken(null); }} className={FIELD} />
                  </div>
                  <div>
                    <label htmlFor="assistant-ticket-usertype" className={LABEL}>I am a</label>
                    <select id="assistant-ticket-usertype" value={userType} onChange={(e) => setUserType(e.target.value)} className={FIELD}>
                      <option value="">Choose one</option>
                      {USER_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-gray-700">Enter the 6-digit code we sent to {email.trim()}.</p>
              <div>
                <label htmlFor="assistant-ticket-code" className={LABEL}>Verification code</label>
                {/* six boxes drawn over one real field, so typing, paste and autofill behave normally */}
                <div className="relative flex justify-between gap-1.5">
                  {Array.from({ length: 6 }, (_, i) => (
                    <span
                      key={i}
                      aria-hidden="true"
                      data-testid="otp-box"
                      className={`flex h-11 flex-1 items-center justify-center rounded-lg border bg-white font-mono text-lg text-gray-900 ${
                        i === Math.min(code.length, 5) && token === null ? 'border-[#2557a7]' : 'border-gray-300'
                      } ${token !== null ? 'bg-gray-100' : ''}`}
                    >
                      {code[i] || ''}
                    </span>
                  ))}
                  <input
                    id="assistant-ticket-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    disabled={token !== null}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    className="peer absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0"
                  />
                  <span aria-hidden="true" className="pointer-events-none absolute -inset-1 rounded-xl peer-focus-visible:ring-2 peer-focus-visible:ring-[#2557a7]" />
                </div>
              </div>
              {token === null && (
                <p className="text-xs text-gray-500">
                  <button type="button" onClick={() => void sendCode()} disabled={busy || cooldown > 0} className={LINK}>
                    Resend code
                  </button>
                  {cooldown > 0 && <span> in {cooldown} s</span>}
                </p>
              )}
            </>
          )}

          {error && (
            <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy} className={PRIMARY}>
            {busy ? 'Please wait...' : step === 'code' ? (token !== null ? 'Submit ticket' : 'Verify and submit') : guest ? 'Send code' : 'Submit ticket'}
          </button>
          <p className="text-center text-[11px] text-gray-500">
            <button type="button" onClick={() => onFullPage(identity.kind === 'user', description)} className={LINK}>
              Open the full ticket page
            </button>
          </p>
        </form>
      )}
    </div>
  );
}
