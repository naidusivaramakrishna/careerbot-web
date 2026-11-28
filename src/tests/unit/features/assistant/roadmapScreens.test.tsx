/**
 * The roadmap's remaining screen details: the features carousel (PART 7), the solid "Raise a ticket"
 * button and the form that opens by itself (S5/S7), the six code boxes (S7), "For you" and the
 * greeting by name (S3), Close and Minimize (S2), History inside the chat (S14), the phone's back
 * gesture (S13), "Thanks, <name>" after signing in (S11) and "Talk to support" beside the reasons (S6).
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import ChatShell from '@/modules/b2c/assistant/ChatShell';
import AssistantWidget from '@/modules/b2c/assistant/AssistantWidget';
import { POPULAR_QUESTIONS, lastAtsScore } from '@/modules/b2c/assistant/HomeExtras';
import { NUDGE_DELAY_MS, NUDGE_TEXT } from '@/modules/b2c/assistant/useNudge';
import { saveResume } from '@/modules/b2c/assistant/resume';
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
const getDashboardSummary = vi.fn();
vi.mock('@/modules/b2c/dashboard/dashboardApi', () => ({ getDashboardSummary: (...a: unknown[]) => getDashboardSummary(...a) }));
vi.mock('@/modules/foundation/http/http', () => ({ httpClient: { get: () => Promise.reject(new Error('not under test')), post: vi.fn() } }));
const getChatSessionHistory = vi.fn();
const getChatSession = vi.fn();
const sendTicketOtp = vi.fn();
const verifyTicketOtp = vi.fn();
const escalateToSupport = vi.fn();
vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  getChatSessionHistory: (...a: unknown[]) => getChatSessionHistory(...a),
  getChatSession: (...a: unknown[]) => getChatSession(...a),
  sendTicketOtp: (...a: unknown[]) => sendTicketOtp(...a),
  verifyTicketOtp: (...a: unknown[]) => verifyTicketOtp(...a),
  escalateToSupport: (...a: unknown[]) => escalateToSupport(...a),
  uploadTicketAttachment: vi.fn(),
}));
let pathname = '/';
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => pathname }));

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

const HOME = reply({
  text: 'Welcome back.',
  buttons: [
    { id: 'account', label: 'My account & billing', style: 'card' },
    { id: 'support', label: 'Talk to support', style: 'card' },
  ],
});

const click = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

const show = async (first: TurnResponse, props: Partial<React.ComponentProps<typeof ChatShell>> = {}) => {
  const onNavigate = vi.fn();
  postTurn.mockResolvedValueOnce(first);
  await act(async () => {
    render(<ChatShell onNavigate={onNavigate} {...props} />);
  });
  return onNavigate;
};

beforeEach(() => {
  signedIn = false;
  pathname = '/';
  sessionStorage.clear();
  [postTurn, getProfile, getDashboardSummary, getChatSessionHistory, getChatSession, sendTicketOtp, verifyTicketOtp, escalateToSupport]
    .forEach((f) => f.mockReset());
  postTurn.mockResolvedValue(HOME);
  getProfile.mockResolvedValue({ email: 'priya@example.com', full_name: 'Priya Sharma' });
  getDashboardSummary.mockRejectedValue(new Error('none'));
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, '');
});

describe('PART 7 features carousel', () => {
  const FEATURES = reply({
    text: 'Here is what CareerBOT can do for you.',
    features: [
      {
        id: 'ats', title: 'ATS score', text: 'Upload your resume and get a score.', citations: ['features_products.resume_parser'],
        source: 'Features help - Resume',
        actions: [
          { type: 'deep_link', id: 'try_ats', label: 'Try it', url: '/ats' },
          { type: 'deep_link', id: 'signup_ats', label: 'Sign up free', url: '/login' },
        ],
      },
    ],
  });

  it('shows each feature as a card with its line, source, "Try it" and "Sign up free"', async () => {
    const onNavigate = await show(FEATURES);
    const card = within(screen.getByRole('list', { name: 'CareerBOT features' })).getByRole('listitem');
    expect(card).toHaveTextContent('Upload your resume and get a score.');
    expect(card).toHaveTextContent('Source: Features help - Resume');
    await click('Try it: ATS score');
    await click('Sign up free: ATS score');
    expect(onNavigate.mock.calls.map((c) => c[0])).toEqual(['/ats', '/login']);
  });
});

describe('S5 the solid button', () => {
  const buttons = (primaryFirst: boolean) => {
    const raise = { id: 'ticket.start', label: 'Raise a ticket', style: 'primary' as const };
    const chip = { id: 'main_menu', label: 'Main menu', style: 'chip' as const };
    return primaryFirst ? [raise, chip] : [chip, raise];
  };

  it.each([true, false])('keeps the order the server chose (first: %s)', async (first) => {
    await show(reply({ buttons: buttons(first) }));
    const labels = within(screen.getByRole('group', { name: 'Suggested replies' })).getAllByRole('button').map((b) => b.textContent);
    expect(labels).toEqual(first ? ['Raise a ticket', 'Main menu'] : ['Main menu', 'Raise a ticket']);
  });
});

describe('S7 the form opens in the chat', () => {
  const SUPPORT = reply({
    text: 'Our support team works through support tickets.',
    actions: [{ type: 'ticket_form', id: 't', category: 'login_access', prefill: 'My password reset email never arrives.', open: true }],
  });

  it('opens by itself, once: Back returns to the chat and it does not reopen', async () => {
    await show(SUPPORT);
    expect(await screen.findByLabelText('What happened')).toHaveValue('My password reset email never arrives.');
    await click('Back');
    expect(screen.queryByLabelText('What happened')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Type your question')).toBeInTheDocument();
  });

  it('shows the code as six boxes over one field, and passes the last answer to support', async () => {
    signedIn = false;
    sendTicketOtp.mockResolvedValue({ success: true });
    verifyTicketOtp.mockResolvedValue({ verified: true, token: 'tok' });
    escalateToSupport.mockResolvedValue({ ticket_id: 'CB-1' });
    await show(reply({
      actions: [{
        type: 'ticket_form', id: 't', category: 'login_access', prefill: 'My password reset email never arrives.', open: true,
        last_answer: 'Check your spam folder.',
      }],
    }));
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Priya' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'priya@example.com' } });
    fireEvent.change(screen.getByLabelText('I am a'), { target: { value: 'student' } });
    await click('Send code');
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '12345' } });
    expect(screen.getAllByTestId('otp-box').map((b) => b.textContent)).toEqual(['1', '2', '3', '4', '5', '']);
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '123456' } });
    await click('Verify and submit');
    expect(escalateToSupport.mock.calls[0][0].issue_details.chatbot_answer).toBe('Check your spam folder.');
  });
});

describe('S3 signed in', () => {
  it('greets by name instead of the general greeting, and offers the last ATS score', async () => {
    signedIn = true;
    getDashboardSummary.mockResolvedValue({
      recent_activity: [
        { id: '1', feature: 'ats_scan', timestamp: '2026-11-01T10:00:00Z', result_summary: 'ATS Score: 48' },
        { id: '2', feature: 'ats_scan', timestamp: '2026-11-20T10:00:00Z', result_summary: 'ATS Score: 61' },
      ],
    });
    await show(HOME, { signedIn: true });
    expect(await screen.findByText('Hi Priya.')).toBeInTheDocument();
    expect(screen.queryByText('Welcome back.')).not.toBeInTheDocument();
    await click('Improve my ATS score 61');
    expect(postTurn.mock.calls.at(-1)![0]).toMatchObject({ text: 'How can I improve my ATS score?' });
  });

  it('offers nothing without a score', () => {
    expect(lastAtsScore([])).toBeNull();
    expect(lastAtsScore(undefined)).toBeNull();
  });
});

describe('S2 header and popular chips', () => {
  it('asks the three questions the wireframe shows', () => {
    expect(POPULAR_QUESTIONS).toEqual(['Is it free?', 'ATS score?', 'How do mock interviews work?']);
  });

  it('has both Minimize and Close, and either one keeps the conversation', async () => {
    postTurn.mockResolvedValue(HOME);
    render(<AssistantWidget />);
    await click('Open CareerBOT assistant');
    await click('Close chat');
    await click('Open CareerBOT assistant');
    await click('Minimize chat');
    await click('Open CareerBOT assistant');
    expect(screen.getByText('Welcome back.')).toBeInTheDocument();
    expect(postTurn).toHaveBeenCalledTimes(1);
  });

  it.each(['/', '/ats', '/jobs', '/builder', '/communication'])('nudges a guest on %s after 20 seconds', async (page) => {
    vi.useFakeTimers();
    pathname = page;
    render(<AssistantWidget />);
    await act(async () => {
      vi.advanceTimersByTime(NUDGE_DELAY_MS);
    });
    expect(screen.getByRole('status')).toHaveTextContent(NUDGE_TEXT);
  });
});

describe('S14 history in the chat', () => {
  it('lists earlier conversations without the deleted ones, opens one, and starts a new chat', async () => {
    signedIn = true;
    getChatSessionHistory.mockResolvedValue({
      sessions: [
        { session_id: 'a', title: 'Cancel subscription', status: 'active', updated_at: '2026-11-20T10:00:00Z' },
        { session_id: 'b', title: 'Deleted one', status: 'closed', updated_at: '2026-11-19T10:00:00Z' },
      ],
    });
    getChatSession.mockResolvedValue({ messages: [{ message_id: '1', role: 'user', content: 'How do I cancel?' }] });
    await show(HOME, { onOpenHistory: vi.fn() });
    await click('Your conversations');
    expect(screen.queryByText('Deleted one')).not.toBeInTheDocument();
    await click(/Cancel subscription.*20 Nov/);
    expect(await screen.findByText('How do I cancel?')).toBeInTheDocument();
    await click('Back');
    await click('New chat');
    expect(postTurn.mock.calls.at(-1)![0].session_id).toBeUndefined();
    expect(screen.queryByText('Your conversations', { selector: 'h3' })).not.toBeInTheDocument();
  });
});

describe('S13 back gesture on a phone', () => {
  const phone = (matches: boolean) => {
    window.matchMedia = vi.fn().mockReturnValue({ matches }) as unknown as typeof window.matchMedia;
  };
  const back = async () => {
    await act(async () => {
      window.history.replaceState(null, '');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
  };

  it('goes from the ticket form to the chat first, then minimizes', async () => {
    phone(true);
    postTurn.mockResolvedValue(reply({ actions: [{ type: 'ticket_form', id: 't', category: 'login_access', open: true }] }));
    render(<AssistantWidget />);
    await click('Open CareerBOT assistant');
    await screen.findByLabelText('What happened');
    await back();
    expect(screen.queryByLabelText('What happened')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await back();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('adds no history entry on a wide screen', async () => {
    phone(false);
    const push = vi.spyOn(window.history, 'pushState');
    render(<AssistantWidget />);
    await click('Open CareerBOT assistant');
    expect(push).not.toHaveBeenCalled();
    push.mockRestore();
  });
});

describe('S11 after signing in', () => {
  it('thanks the person by name before answering the waiting question', async () => {
    signedIn = true;
    saveResume({ question: 'What is my last payment?', transcript: [{ role: 'user', text: 'What is my last payment?' }] });
    await show(reply({ text: 'Your last payment...' }));
    expect(await screen.findByText('Thanks, Priya.')).toBeInTheDocument();
    expect(postTurn.mock.calls[0][0]).toMatchObject({ text: 'What is my last payment?' });
  });
});

describe('S6 not helpful', () => {
  it('offers "Talk to support" beside the reasons', async () => {
    await show(reply({ messages: [{ id: 'm1_0', text: 'An answer.', citations: ['x.y'] }] }));
    await click('No, this was not helpful');
    expect(screen.getByRole('button', { name: "Didn't answer my question" })).toBeInTheDocument();
    await click('Talk to support');
    expect(postTurn.mock.calls.at(-1)![0]).toMatchObject({ text: 'Talk to support' });
  });
});
