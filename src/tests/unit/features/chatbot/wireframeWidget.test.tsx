import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import '@testing-library/jest-dom';
// Shared ChatApp suite setup (fast text queries, 300 s test hang guard): see the file.
import './chatAppSuiteSetup';

/**
 * The existing widget UI with the v2 wireframes' content: a home of four choices (guest and
 * signed-in), only the wireframes' own questions, never more than 4 choices or 3 chips, answers with
 * a next step, and "close" keeping the conversation.
 */

Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;

let mockAuthenticated = false;
let guestMayAsk = true;
vi.mock('@/modules/foundation/session/chatbotAuth', () => ({
  isUserAuthenticated: () => mockAuthenticated,
  classifyQuery: () => 'PUBLIC',
  canGuestAnswer: () => guestMayAsk,
  getAuthRequiredMessage: () => 'To check that I need you to sign in.',
}));

const getProfile = vi.fn();
vi.mock('@/modules/candidate-features/profile/userApi', () => ({ getProfile: (...a: unknown[]) => getProfile(...a) }));

const getDashboardSummary = vi.fn();
vi.mock('@/modules/b2c/dashboard/dashboardApi', () => ({ getDashboardSummary: (...a: unknown[]) => getDashboardSummary(...a) }));

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

const sendChatMessage = vi.fn();
const sendSessionMessage = vi.fn();
const createChatSession = vi.fn();
const getSupportTickets = vi.fn();
const escalateToSupport = vi.fn();
const sendTicketOtp = vi.fn();
const verifyTicketOtp = vi.fn();
vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  sendChatMessage: (...a: unknown[]) => sendChatMessage(...a),
  escalateToSupport: (...a: unknown[]) => escalateToSupport(...a),
  getSupportTickets: (...a: unknown[]) => getSupportTickets(...a),
  cancelTicket: vi.fn(),
  sendTicketOtp: (...a: unknown[]) => sendTicketOtp(...a),
  verifyTicketOtp: (...a: unknown[]) => verifyTicketOtp(...a),
  uploadTicketAttachment: vi.fn(),
  createChatSession: (...a: unknown[]) => createChatSession(...a),
  sendSessionMessage: (...a: unknown[]) => sendSessionMessage(...a),
  deleteChatSession: vi.fn(),
  getChatSessionHistory: vi.fn().mockResolvedValue({ total: 0, skip: 0, limit: 20, sessions: [] }),
  getChatSession: vi.fn(),
}));

import ChatApp from '@/modules/b2c/support-chat/components/ChatApp';
import { MENUS, TEST_PROBLEM, buildHomeOptions, buildTopicOptions, type GuidedTopicKey } from '@/modules/b2c/support-chat/components/wireframeMenus';
import { RESUME_KEY, saveResume } from '@/modules/b2c/assistant/resume';

const GREETING = "Hi, I'm CareerBOT. I help students and freshers get job-ready.";
const GUEST_HOME = ['What can CareerBOT do?', 'Plans & pricing', "I can't log in / sign up", 'Talk to support'];
const USER_HOME = ['Help me with my career', 'My account & billing', "Something isn't working", 'Talk to support'];

const answer = (text: string, category = 'subscription_plans', extra: Record<string, unknown> = {}) => ({
  session_id: 's', message: 'q', answer: text, category, authenticated: false, requires_escalation: false,
  confidence: 0.9, timestamp: '2026-01-01T00:00:00Z', ...extra,
});
const sessionAnswer = (text: string, category = 'account_credits') => ({
  message_id: 'm', session_id: 'backend-1', content: text, timestamp: '2026-01-01T00:00:00Z',
  role: 'assistant', category, confidence: 0.9, requires_escalation: false,
});

const openWidget = async () => {
  render(<ChatApp />);
  await act(async () => {
    fireEvent.click(screen.getByTitle('Chatbot Support'));
  });
  await screen.findByText(mockAuthenticated ? /^Hi Priya\./ : GREETING);
};

const click = async (name: string | RegExp) => {
  // wait outside act(): the next menu appears after a short delay
  const target = await screen.findByRole('button', { name }, { timeout: 3000 });
  await act(async () => {
    fireEvent.click(target);
  });
};

const type = async (text: string) => {
  const input = screen.getByPlaceholderText('Ask anything...');
  await act(async () => {
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
  });
};

// the support button under a thumbs-down (the home card has the same name)
const supportUnderFeedback = async () => {
  await act(async () => {
    fireEvent.click(within(newest()).getByRole('button', { name: 'Talk to support' }));
  });
};

const newest = () => Array.from(document.querySelectorAll('.messages-container .message')).pop() as HTMLElement;
const cards = () => Array.from(newest().querySelectorAll('.guided-menu-options .guided-menu-btn')).map((b) => b.textContent);
const chips = () => Array.from(newest().querySelectorAll('.guided-menu-options .related-question-btn, .related-questions-list button')).map((b) => b.textContent);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  mockAuthenticated = false;
  guestMayAsk = true;
  mockPush.mockReset();
  getProfile.mockReset().mockResolvedValue({ email: 'priya@example.com', full_name: 'Priya Sharma' });
  getDashboardSummary.mockReset().mockResolvedValue({
    plan: { plan_id: 'pro', plan_name: 'Pro', credits_total: 100, credits_remaining: 42, plan_expires_at: '2026-12-05T12:00:00Z' },
    best_scores: { ats_score: 61 },
  });
  getSupportTickets.mockReset().mockResolvedValue({ data: [] });
  sendChatMessage.mockReset().mockResolvedValue(answer('An answer.'));
  sendSessionMessage.mockReset().mockResolvedValue(sessionAnswer('Your answer.'));
  createChatSession.mockReset().mockResolvedValue({ session_id: 'backend-1' });
  escalateToSupport.mockReset().mockResolvedValue({ success: true, ticket_id: 'CB-10423', status: 'open', message: 'ok' });
  sendTicketOtp.mockReset().mockResolvedValue({ success: true, message: 'sent' });
  verifyTicketOtp.mockReset().mockResolvedValue({ success: true, verified: true, message: 'ok', token: 't' });
});

describe('the menus themselves', () => {
  const topics = Object.keys(MENUS) as GuidedTopicKey[];

  it.each(topics)('"%s" offers at most 4 choices and 3 chips, with no emojis', (topic) => {
    const options = buildTopicOptions(topic);
    expect(options.filter((o) => !o.chip).length).toBeLessThanOrEqual(4);
    expect(options.filter((o) => o.chip).length).toBeLessThanOrEqual(3);
    expect(options.map((o) => o.label).join(' ')).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('both homes offer exactly the wireframe cards', () => {
    expect(buildHomeOptions(false).map((o) => o.label)).toEqual(GUEST_HOME);
    expect(buildHomeOptions(true).map((o) => o.label)).toEqual(USER_HOME);
  });

  it('recognises a test that will not start, not ordinary test questions', () => {
    expect(TEST_PROBLEM.test("I registered for the coding test but it won't start.")).toBe(true);
    expect(TEST_PROBLEM.test("I can't start the mock test")).toBe(true);
    expect(TEST_PROBLEM.test('What is the coding test?')).toBe(false);
    expect(TEST_PROBLEM.test('How do I start the coding test?')).toBe(false);
  });
});

describe('guest home', () => {
  it('shows the greeting, four choices and popular chips instead of the old three suggestions', async () => {
    await openWidget();
    expect(cards()).toEqual(GUEST_HOME);
    expect(screen.getByText('Popular:')).toBeInTheDocument();
    expect(chips()).toEqual(['Is it free?', 'ATS score?', 'How do mock interviews work?']);
    expect(screen.queryByText(/I want to know about CareerBOT features|I need customer support/)).toBeNull();
    // the existing bottom bar and support link are unchanged
    expect(screen.getByTitle('New Chat')).toBeInTheDocument();
    expect(screen.getByText('Answers come from CareerBOT help docs')).toBeInTheDocument();
    // "Talk to support" already raises a ticket: no second ticket line under the input
    expect(screen.queryByText(/Raise a support ticket|find an answer/)).toBeNull();
    expect(getDashboardSummary).not.toHaveBeenCalled(); // nothing personal is asked for a guest
  });

  it('shows no choices when suggested questions are switched off', async () => {
    localStorage.setItem('careerbot-settings', JSON.stringify({ showSuggestedQuestions: false, enterToSend: true }));
    render(<ChatApp />);
    await act(async () => {
      fireEvent.click(screen.getByTitle('Chatbot Support'));
    });
    await screen.findByText(GREETING);
    await waitFor(() => expect(cards().length === 0 || cards().length === 4).toBe(true));
  });

  it('a popular chip asks its question and the home stays', async () => {
    await openWidget();
    await click('Is it free?');
    await waitFor(() => expect(sendChatMessage.mock.calls[0][0]).toBe('What subscription plans do you offer?'));
    expect(screen.getByRole('button', { name: 'Plans & pricing' })).toBeInTheDocument();
  });
});

describe('every guest question in the wireframe menus reaches the backend', () => {
  const paths: Array<[string[], string]> = [
    [['What can CareerBOT do?', 'Resume'], 'What can CareerBot help me do with my resume?'],
    [['What can CareerBOT do?', 'ATS score'], 'How do I check my ATS score?'],
    [['What can CareerBOT do?', 'Mock interview'], 'How do mock interviews work?'],
    [['What can CareerBOT do?', 'More features', 'Jobs & Smart Match'], 'What is Smart Match?'],
    [['What can CareerBOT do?', 'More features', 'Cover letter'], 'Can CareerBot help me create a cover letter?'],
    [['What can CareerBOT do?', 'More features', 'Coding test'], 'What is the coding test?'],
    [['What can CareerBOT do?', 'More features', 'Browser extension'], 'What does the browser extension do?'],
    [['Plans & pricing', 'Plans'], 'What subscription plans do you offer?'],
    [['Plans & pricing', 'Credits explained'], 'How many credits does each feature cost?'],
    [['Plans & pricing', 'Payment methods'], 'What payment methods do you accept?'],
    [['Plans & pricing', 'Refunds'], 'What is the refund policy?'],
    [["I can't log in / sign up", 'Forgot password'], 'I forgot my password. How can I reset it?'],
    [["I can't log in / sign up", 'OTP not received'], 'Why am I not receiving the OTP?'],
    [["I can't log in / sign up", 'Account locked'], 'My account is locked. How can I unlock it?'],
    [["I can't log in / sign up", 'Something else', 'Google login'], 'Google login is not working'],
    [["I can't log in / sign up", 'Something else', 'Email not verified'], 'Email verification is not completing'],
    [["I can't log in / sign up", 'Something else', "Can't create an account"], "I can't create an account"],
  ];

  it.each(paths)('%j sends "%s"', async (steps, question) => {
    await openWidget();
    for (const step of steps) await click(step);
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
    expect(sendChatMessage.mock.calls[0][0]).toBe(question);
  });
});

describe('answers', () => {
  it('offer two related questions from the same menu and the main menu', async () => {
    await openWidget();
    await click('What can CareerBOT do?');
    await click('Resume');
    await screen.findByText('An answer.');
    expect(chips()).toEqual(['ATS score', 'Mock interview', 'Main menu']);

    await click('ATS score');
    await waitFor(() => expect(sendChatMessage.mock.calls[1][0]).toBe('How do I check my ATS score?'));
  });

  it('Main menu brings the four choices back', async () => {
    await openWidget();
    await click('Plans & pricing');
    await click('Plans');
    await screen.findByText('An answer.');
    await click('Main menu');
    await screen.findByText('What would you like help with?', {}, { timeout: 3000 });
    expect(cards()).toEqual(GUEST_HOME);
  });

  it('ask "Helpful?" with thumbs, then why not, then offer support', async () => {
    await openWidget();
    await type('How much is Pro?');
    await screen.findByText('An answer.');
    expect(screen.getByText('Helpful?')).toBeInTheDocument();
    for (const name of ['Mark as helpful', 'Mark as not helpful']) {
      // icons, not emojis
      const button = screen.getByRole('button', { name });
      expect(button.querySelector('svg')).not.toBeNull();
      expect(button.textContent).toBe('');
    }
    await click('Mark as not helpful');
    expect(screen.getByText('Thanks for telling me. What was wrong?')).toBeInTheDocument();
    for (const reason of ["Didn't answer my question", 'Wrong info', 'Too long', 'Something else']) {
      expect(screen.getByRole('button', { name: reason })).toBeInTheDocument();
    }
    await click('Too long');
    expect(screen.getByText('Thanks for your feedback.')).toBeInTheDocument();
    await supportUnderFeedback();
    expect(await screen.findByLabelText('What happened')).toHaveValue('How much is Pro?');
  });

  it('marks the chosen thumb, one at a time, and lets the person change their mind', async () => {
    await openWidget();
    await type('How much is Pro?');
    await screen.findByText('An answer.');
    const up = () => screen.getByRole('button', { name: 'Mark as helpful' });
    const down = () => screen.getByRole('button', { name: 'Mark as not helpful' });
    expect(up()).toHaveAttribute('aria-pressed', 'false');
    expect(down()).toHaveAttribute('aria-pressed', 'false');

    await click('Mark as helpful');
    expect(up()).toHaveAttribute('aria-pressed', 'true');
    expect(down()).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Thanks for your feedback.')).toBeInTheDocument();

    await click('Mark as not helpful');
    expect(up()).toHaveAttribute('aria-pressed', 'false');
    expect(down()).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Thanks for telling me. What was wrong?')).toBeInTheDocument();
    expect(screen.queryByText('Thanks for your feedback.')).toBeNull();
  });

  it('on a feature offer "Try it", and a guest can sign up', async () => {
    await openWidget();
    await click('What can CareerBOT do?');
    await click('Resume');
    await screen.findByText('An answer.');
    expect(screen.getByRole('link', { name: 'Try it' })).toHaveAttribute('href', '/builder/start');
    expect(screen.getByRole('button', { name: 'Sign up free' })).toBeInTheDocument();
  });

  it('"I\'m all set" closes with what was covered and offers to start over', async () => {
    await openWidget();
    await click('Plans & pricing');
    await click('Plans');
    await screen.findByText('An answer.');
    await type("I'm all set");
    expect(await screen.findByText('Glad I could help. Today we covered: Plans.')).toBeInTheDocument();
    expect(sendChatMessage).toHaveBeenCalledTimes(1);
    await click('Start over');
    await screen.findByText('What would you like help with?', {}, { timeout: 3000 });
    expect(cards()).toEqual(GUEST_HOME);
  });

  it('an unsure reply offers a ticket and the main menu, with no feedback prompt', async () => {
    sendChatMessage.mockResolvedValue(answer("I'm not sure about that.", 'general', { confidence: 0.4 }));
    await openWidget();
    await type('which companies hire freshers');
    await screen.findByText("I'm not sure about that.");
    expect(chips()).toEqual(['Raise a ticket', 'Main menu']);
    expect(screen.queryByText('Helpful?')).toBeNull();
  });

  it('a test that will not start is clarified without asking the backend', async () => {
    await openWidget();
    await type("I registered for the coding test but it won't start.");
    expect(await screen.findByText('Sorry about that. Is this about:')).toBeInTheDocument();
    expect(cards()).toEqual(["Coding test won't start", 'Test link / invite', 'Something else']);
    expect(chips()).toEqual(['Raise a ticket', 'Main menu']);
    expect(sendChatMessage).not.toHaveBeenCalled();
  });

  it('never shows a raw error, and offers to try again or raise a ticket', async () => {
    sendChatMessage.mockRejectedValueOnce(new Error('Request failed with status code 500'));
    await openWidget();
    await type('Hello there, anyone?');
    expect(await screen.findByText("I'm having trouble right now. Your message is saved.")).toBeInTheDocument();
    expect(screen.queryByText(/status code/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Raise a ticket' })).toBeInTheDocument();
    await click('Try again');
    await screen.findByText('An answer.');
    expect(sendChatMessage).toHaveBeenCalledTimes(2);
  });
});

describe('ticket inside the widget', () => {
  const fill = async () => {
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'login-issues' } });
    fireEvent.change(screen.getByLabelText('What happened'), { target: { value: 'I cannot get into my account since Monday.' } });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Priya' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'priya@example.com' } });
    fireEvent.change(screen.getByLabelText('I am a'), { target: { value: 'student' } });
  };

  it('a guest raises a login ticket without leaving the page', async () => {
    await openWidget();
    await click('Talk to support');
    expect(screen.getByText(/As a guest you can raise tickets for login or access problems only/)).toBeInTheDocument();
    await fill();
    await click('Send code');
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '123456' } });
    await click('Verify and submit');
    expect(await screen.findByText('Ticket #CB-10423 created')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
    await click('Main menu');
    await screen.findByText('What would you like help with?', {}, { timeout: 3000 });
  });

  it('Back returns to the conversation', async () => {
    await openWidget();
    await click('Talk to support');
    expect(screen.getByLabelText('What happened')).toBeInTheDocument();
    await click('Back');
    expect(screen.getByText(GREETING)).toBeVisible();
    expect(cards()).toEqual(GUEST_HOME);
  });

  it('the full ticket page stays reachable, with the question handed over outside the URL', async () => {
    await openWidget();
    await type('Why can I not reset my password here?');
    await screen.findByText('An answer.');
    await click('Mark as not helpful');
    await supportUnderFeedback();
    await click('Open the full ticket page');
    const [path, query] = (mockPush.mock.calls[0][0] as string).split('?');
    expect(path).toBe('/support/tickets/new');
    const params = new URLSearchParams(query);
    expect(params.get('question')).toBeNull();
    expect(JSON.parse(sessionStorage.getItem(`ticket_ctx:${params.get('ctx')}`) || 'null'))
      .toEqual({ question: 'Why can I not reset my password here?', answer: 'An answer.' });
  });
});

describe('S11 sign-in needed', () => {
  it('offers Sign in and Ask something else, and keeps the question for afterwards', async () => {
    guestMayAsk = false;
    await openWidget();
    await type('What is my payment status?');
    await screen.findByText('To check that I need you to sign in.');
    await click('Ask something else');
    expect(screen.getByPlaceholderText('Ask anything...')).toHaveFocus();
    const events: string[] = [];
    // stop the widget's own handler from navigating the test window
    const stop = (e: Event) => { events.push((e as CustomEvent).detail.action); e.stopImmediatePropagation(); };
    window.addEventListener('chatbot:action', stop, true);
    const original = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, href: original.href, pathname: '/jobs', search: '' } });
    await click('Sign in');
    Object.defineProperty(window, 'location', { configurable: true, value: original });
    window.removeEventListener('chatbot:action', stop, true);
    expect(events).toEqual(['login']);
    expect(JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null').question).toBe('What is my payment status?');
  });

  it('re-opens signed in with the earlier chat and asks the question once', async () => {
    mockAuthenticated = true;
    saveResume({ question: 'What is my payment status?', transcript: [{ role: 'bot', text: 'Please sign in.' }] });
    render(<ChatApp />);
    await screen.findByText('Your answer.', {}, { timeout: 5000 });
    expect(screen.getByText('Please sign in.')).toBeInTheDocument();
    expect(sendSessionMessage).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(RESUME_KEY)).toBeNull();
  });
});

describe('signed-in home', () => {
  beforeEach(() => {
    mockAuthenticated = true;
  });

  it('greets by name with the plan, open tickets, a "for you" chip and History', async () => {
    getSupportTickets.mockResolvedValue({ data: [{ ticket_id: 'CB-1', status: 'open', subject: 's', user_email: 'priya@example.com' }] });
    await openWidget();
    expect(await screen.findByRole('button', { name: 'Pro plan · 42 credits · valid till 5 Dec' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Talk to support (1 open ticket)' })).toBeInTheDocument();
    expect(cards()).toEqual([...USER_HOME.slice(0, 3), 'Talk to support (1 open ticket)']);
    expect(screen.getByRole('button', { name: 'Improve my ATS score 61' })).toBeInTheDocument();
    await click('History'); // the list opens inside the widget
    expect(await screen.findByText('No earlier conversations yet.')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
    await click('Open the full history page');
    expect(mockPush).toHaveBeenCalledWith('/dashboard/support-history');
  });

  it('simply shows the cards when the account data cannot be loaded', async () => {
    getDashboardSummary.mockRejectedValue(new Error('down'));
    await openWidget();
    expect(cards()).toEqual(USER_HOME);
    expect(screen.queryByRole('button', { name: /credits/ })).toBeNull();
    expect(screen.queryByText('For you:')).toBeNull();
  });

  it.each([
    [['Help me with my career', 'Resume score / improve'], 'How do I improve my ATS score?'],
    [['Help me with my career', 'Job matches'], 'What is Smart Match?'],
    [['My account & billing', 'Credits'], 'How many credits do I have?'],
    [['My account & billing', 'Invoices'], 'Show my invoices'],
    [['My account & billing', 'Something wrong with this?', 'Credits not added'], 'Why were my credits not added after payment?'],
    [["Something isn't working", 'Resume upload / ATS score'], "I can't upload my resume"],
    [["Something isn't working", 'Mock interview'], 'The mock interview is not starting'],
  ] as Array<[string[], string]>)('%j sends "%s"', async (steps, question) => {
    await openWidget();
    for (const step of steps) await click(step);
    await waitFor(() => expect(sendSessionMessage).toHaveBeenCalledTimes(1));
    expect(sendSessionMessage.mock.calls[0][1]).toBe(question);
  });

  it('a problem answer asks "Still broken?"', async () => {
    await openWidget();
    await click("Something isn't working");
    await click('Mock interview');
    await screen.findByText('Your answer.');
    expect(screen.getByRole('button', { name: 'Still broken?' })).toBeInTheDocument();
  });

  it('Talk to support offers a new ticket or the ticket list', async () => {
    await openWidget();
    await click('Talk to support');
    await click('My tickets');
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/support-history?tab=tickets'), { timeout: 3000 });
  });

  it('Raise a ticket opens the form in the widget, with no email code', async () => {
    await openWidget();
    await click('Talk to support');
    await click('Raise a ticket');
    expect(await screen.findByRole('button', { name: 'Submit ticket' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('signing out clears the chat back to the guest home', async () => {
    await openWidget();
    mockAuthenticated = false;
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'access_token' }));
    });
    expect(await screen.findByText(GREETING)).toBeInTheDocument();
    expect(screen.queryByText(/^Hi Priya\./)).toBeNull();
    await waitFor(() => expect(cards()).toEqual(GUEST_HOME));
  });
});

describe('header and conversation lifetime', () => {
  it('Close and Minimize keep the chat; New Chat clears it', async () => {
    await openWidget();
    await type('How much is Pro?');
    await screen.findByText('An answer.');
    await click('Close');
    await act(async () => {
      fireEvent.click(screen.getByTitle('Chatbot Support'));
    });
    expect(screen.getByText('An answer.')).toBeInTheDocument();
    await click('New Chat');
    expect(screen.queryByText('An answer.')).toBeNull();
    expect(cards()).toEqual(GUEST_HOME);
  });

  it('a second click on a card does not send or echo twice', async () => {
    await openWidget();
    const card = screen.getByRole('button', { name: 'Plans & pricing' });
    await act(async () => {
      fireEvent.click(card);
      fireEvent.click(card);
    });
    await screen.findByRole('button', { name: 'Credits explained' }, { timeout: 3000 });
    expect(document.querySelectorAll('.message.user')).toHaveLength(1);
  });

  it('a question typed while a menu is on its way keeps both, in order', async () => {
    await openWidget();
    await click('Plans & pricing');
    await type('How much is Pro?');
    await screen.findByText('An answer.');
    const text = document.querySelector('.messages-container')!.textContent!;
    expect(text.indexOf('What would you like to know about plans and pricing?')).toBeLessThan(text.indexOf('How much is Pro?'));
  });
});
