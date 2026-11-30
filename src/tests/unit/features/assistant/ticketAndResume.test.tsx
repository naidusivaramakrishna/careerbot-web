import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ChatShell from '@/modules/b2c/assistant/ChatShell';
import AssistantWidget from '@/modules/b2c/assistant/AssistantWidget';
import { GUEST_LIMIT_NOTE, subjectFrom } from '@/modules/b2c/assistant/TicketPanel';
import { RESUME_KEY, RESUME_TTL_MS, hasResume, saveResume, takeResume } from '@/modules/b2c/assistant/resume';
import type { TurnResponse } from '@/modules/b2c/assistant/types';

const postTurn = vi.fn();
vi.mock('@/modules/b2c/assistant/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/b2c/assistant/api')>();
  return { ...actual, postTurn: (...a: unknown[]) => postTurn(...a), postFeedback: () => Promise.resolve(true) };
});
let signedIn = false;
vi.mock('@/modules/foundation/session/chatbotAuth', () => ({ isUserAuthenticated: () => signedIn }));
const getProfile = vi.fn();
vi.mock('@/modules/candidate-features/profile/userApi', () => ({ getProfile: (...a: unknown[]) => getProfile(...a) }));
vi.mock('@/modules/b2c/billing/creditsApi', () => ({ getCreditsBalance: () => Promise.reject(new Error('not under test')) }));
const httpGet = vi.fn();
vi.mock('@/modules/foundation/http/http', () => {
  const httpClient = { get: (...a: unknown[]) => httpGet(...a), post: vi.fn() };
  return { httpClient, default: httpClient };
});
const sendTicketOtp = vi.fn();
const verifyTicketOtp = vi.fn();
const escalateToSupport = vi.fn();
const uploadTicketAttachment = vi.fn();
vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  sendTicketOtp: (...a: unknown[]) => sendTicketOtp(...a),
  verifyTicketOtp: (...a: unknown[]) => verifyTicketOtp(...a),
  escalateToSupport: (...a: unknown[]) => escalateToSupport(...a),
  uploadTicketAttachment: (...a: unknown[]) => uploadTicketAttachment(...a),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/jobs' }));

let seq = 0;
const reply = (over: Partial<TurnResponse> & { text?: string } = {}): TurnResponse => ({
  session_id: 'session-123456',
  request_id: 'r-1',
  messages: [{ id: `m${++seq}`, text: over.text ?? 'Hello.', citations: [] }],
  buttons: [],
  actions: [],
  requires_login: false,
  ...over,
});

const TICKET_OFFER = reply({
  text: 'Sure.',
  actions: [{ type: 'ticket_form', id: 't', category: 'login_access', prefill: 'I cannot get into my account since Monday.' }],
});

const click = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const openForm = async (props: Partial<React.ComponentProps<typeof ChatShell>> = {}) => {
  const onNavigate = vi.fn();
  postTurn.mockResolvedValueOnce(TICKET_OFFER);
  await act(async () => {
    render(<ChatShell onNavigate={onNavigate} {...props} />);
  });
  await click('Open the ticket form');
  await screen.findByLabelText('What happened');
  return onNavigate;
};

beforeEach(() => {
  signedIn = false;
  sessionStorage.clear();
  [postTurn, getProfile, httpGet, sendTicketOtp, verifyTicketOtp, escalateToSupport, uploadTicketAttachment].forEach((f) => f.mockReset());
  getProfile.mockResolvedValue({ email: 'priya@example.com', full_name: 'Priya S' });
  sendTicketOtp.mockResolvedValue({ success: true, message: 'sent' });
  verifyTicketOtp.mockResolvedValue({ success: true, verified: true, message: 'ok', token: 'tok-1' });
  escalateToSupport.mockResolvedValue({ success: true, ticket_id: 'CB-10423', status: 'open', message: 'ok' });
});

describe('S7 ticket form inside the chat (guest)', () => {
  it('opens pre-filled, states the guest limit before any code is sent, and offers only login topics', async () => {
    await openForm();
    expect(screen.getByLabelText('What happened')).toHaveValue('I cannot get into my account since Monday.');
    expect(screen.getByText(new RegExp(GUEST_LIMIT_NOTE))).toBeInTheDocument();
    const topics = Array.from((screen.getByLabelText('Topic') as HTMLSelectElement).options).map((o) => o.textContent);
    expect(topics).toEqual(['Choose a topic', 'Login Issues', 'Account / Organization']);
    expect(sendTicketOtp).not.toHaveBeenCalled();
    expect(getProfile).not.toHaveBeenCalled();
  });

  it('will not send a code until the details are complete', async () => {
    await openForm();
    await click('Send code');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your name.');
    expect(sendTicketOtp).not.toHaveBeenCalled();
  });

  it('verifies the email, creates the ticket and shows the confirmation card (S8)', async () => {
    await openForm();
    type('Name', 'Priya');
    type('Email', 'priya@example.com');
    type('I am a', 'student');
    await click('Send code');
    expect(sendTicketOtp).toHaveBeenCalledWith({ email: 'priya@example.com' });
    expect(screen.getByRole('button', { name: 'Resend code' })).toBeDisabled();
    type('Verification code', '123456');
    await click('Verify and submit');
    await screen.findByText('Ticket #CB-10423 created');
    expect(escalateToSupport).toHaveBeenCalledWith(
      expect.objectContaining({
        issue_category: 'login-issues',
        authenticated: false,
        contact_email: 'priya@example.com',
        issue_details: expect.objectContaining({ verification_token: 'tok-1', user_type: 'student' }),
      }),
    );
    // no response time is invented, and a guest has no ticket list to open
    expect(screen.getByText('We reply by email.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View my tickets' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open the ticket form' })).toBeNull();
    postTurn.mockResolvedValueOnce(reply({ text: 'Home again.' }));
    await click('Main menu');
    expect(postTurn).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'Main menu' }));
  });

  it('keeps the verified email when the submit fails, so no second code is needed', async () => {
    escalateToSupport.mockRejectedValueOnce(new Error('Request failed with status code 500'));
    await openForm();
    type('Name', 'Priya');
    type('Email', 'priya@example.com');
    type('I am a', 'student');
    await click('Send code');
    type('Verification code', '123456');
    await click('Verify and submit');
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't create the ticket.");
    expect(screen.getByRole('alert')).not.toHaveTextContent('500');
    await click('Submit ticket');
    await screen.findByText('Ticket #CB-10423 created');
    expect(verifyTicketOtp).toHaveBeenCalledTimes(1);
  });

  it('goes back to the same conversation', async () => {
    await openForm();
    await click('Back');
    expect(screen.getByRole('button', { name: 'Open the ticket form' })).toBeVisible();
    expect(postTurn).toHaveBeenCalledTimes(1);
  });
});

describe('S7 ticket form inside the chat (signed in)', () => {
  it('submits without a code and links to the ticket list', async () => {
    signedIn = true;
    escalateToSupport.mockResolvedValue({ success: true, ticket_id: 'x', ticket_number: 'CB-7', status: 'open', message: 'ok', expected_response_time: '2 days' });
    const onNavigate = await openForm();
    expect(screen.queryByLabelText('Email')).toBeNull();
    await click('Submit ticket');
    await screen.findByText('Ticket #CB-7 created');
    expect(screen.getByText('We reply by email. Expected response: 2 days.')).toBeInTheDocument();
    expect(sendTicketOtp).not.toHaveBeenCalled();
    await click('View my tickets');
    expect(onNavigate).toHaveBeenCalledWith('/dashboard/support-history?tab=tickets');
  });

  it('does not file the ticket if the account changed while the form was open', async () => {
    signedIn = true;
    getProfile.mockResolvedValueOnce({ email: 'priya@example.com' }).mockResolvedValue({ email: 'other@example.com' });
    await openForm();
    await click('Submit ticket');
    expect(screen.getByRole('alert')).toHaveTextContent('Your account changed');
    expect(escalateToSupport).not.toHaveBeenCalled();
  });
});

describe('S3 open tickets on the signed-in home', () => {
  const HOME = reply({
    text: 'Welcome back.',
    buttons: [{ id: 'support', label: 'Talk to support', style: 'card' }],
  });

  it('notes how many are open', async () => {
    signedIn = true;
    httpGet.mockResolvedValue({ data: { tickets: [{ status: 'open' }, { status: 'closed' }] } });
    postTurn.mockResolvedValueOnce(HOME);
    await act(async () => {
      render(<ChatShell onNavigate={vi.fn()} signedIn />);
    });
    expect(await screen.findByText('1 open ticket')).toBeInTheDocument();
  });

  it('asks nothing for a guest', async () => {
    postTurn.mockResolvedValueOnce(HOME);
    await act(async () => {
      render(<ChatShell onNavigate={vi.fn()} signedIn={false} />);
    });
    expect(httpGet).not.toHaveBeenCalled();
  });
});

describe('S11 carrying on after sign-in', () => {
  it('keeps the waiting question when a guest chooses to sign in', async () => {
    const onNavigate = vi.fn();
    postTurn.mockResolvedValueOnce(reply({ text: 'Hi.' }));
    await act(async () => {
      render(<ChatShell onNavigate={onNavigate} />);
    });
    postTurn.mockResolvedValueOnce(
      reply({ text: 'Please sign in.', requires_login: true, actions: [{ type: 'deep_link', id: 'sign_in', label: 'Sign in', url: '/login' }] }),
    );
    type('Type your question', 'What is my payment status?');
    await click('Send');
    await click('Sign in');
    expect(onNavigate).toHaveBeenCalledWith('/login');
    expect(takeResume()).toMatchObject({ question: 'What is my payment status?' });
  });

  it('re-opens the widget signed in, shows the earlier chat and asks the question again, once', async () => {
    signedIn = true;
    saveResume({ question: 'What is my payment status?', transcript: [{ role: 'bot', text: 'Please sign in.' }] });
    postTurn.mockResolvedValue(reply({ text: 'Your last payment succeeded.' }));
    render(<AssistantWidget />);
    await screen.findByText('Your last payment succeeded.');
    expect(screen.getByText('Please sign in.')).toBeInTheDocument();
    expect(postTurn).toHaveBeenCalledTimes(1);
    expect(postTurn).toHaveBeenCalledWith(expect.objectContaining({ text: 'What is my payment status?' }));
    expect(hasResume()).toBe(false);
  });

  it('never hands a stored question to a guest', async () => {
    saveResume({ question: 'What is my payment status?', transcript: [] });
    render(<AssistantWidget />);
    await new Promise((resolve) => setTimeout(resolve, 80));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open CareerBOT assistant' })).toBeInTheDocument());
    expect(postTurn).not.toHaveBeenCalled();
  });

  it('forgets a question that waited too long or was damaged', () => {
    saveResume({ question: 'old', transcript: [] }, 1000);
    expect(takeResume(1000 + RESUME_TTL_MS + 1)).toBeNull();
    sessionStorage.setItem(RESUME_KEY, '{broken');
    expect(takeResume()).toBeNull();
  });
});

describe('the ticket subject', () => {
  it('is the first sentence of what happened', () => {
    expect(subjectFrom('The coding test would not start. I tried twice.')).toBe('The coding test would not start.');
  });
});

describe('a ticket draft waiting for sign-in', () => {
  it('is handed back once, with the question', () => {
    const ticketDraft = { category: 'general' as const, description: 'My report will not download.', answer: 'Try again.' };
    saveResume({ question: 'Talk to support', transcript: [], ticketDraft });
    expect(takeResume()).toEqual({ question: 'Talk to support', transcript: [], ticketDraft });
    expect(takeResume()).toBeNull();
  });

  it('is dropped if damaged, keeping the question', () => {
    sessionStorage.setItem(
      RESUME_KEY,
      JSON.stringify({ question: 'Talk to support', transcript: [], ticketDraft: { category: 'other' }, savedAt: Date.now() }),
    );
    expect(takeResume()).toEqual({ question: 'Talk to support', transcript: [] });
  });
});
