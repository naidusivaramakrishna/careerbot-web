import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import './chatAppSuiteSetup';

/**
 * Chatbot Phase 0 (web): guided guest buttons are never
 * refused, the guest "yes" carries the bot's last message, an explicit ticket
 * request continues on the ticket page, and "Is there anything else?" only
 * follows a real answer ("I'm all set" offers Start over).
 *
 * Unlike guidedConversationFlow.test.tsx these tests do NOT mock chatbotAuth:
 * the real classifier decides, which is exactly what hid the refused buttons.
 */

Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;

vi.mock('@/modules/candidate-features/profile/userApi', () => ({
  getProfile: vi.fn().mockResolvedValue({ email: 'alice@example.com', full_name: 'Alice' }),
}));

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

const sendChatMessage = vi.fn();
vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  sendChatMessage: (...args: unknown[]) => sendChatMessage(...args),
  escalateToSupport: vi.fn(),
  getSupportTickets: vi.fn().mockResolvedValue({ data: [] }),
  cancelTicket: vi.fn(),
  sendTicketOtp: vi.fn(),
  verifyTicketOtp: vi.fn(),
  createChatSession: vi.fn(),
  sendSessionMessage: vi.fn(),
  getChatSessionHistory: vi.fn().mockResolvedValue({ total: 0, skip: 0, limit: 20, sessions: [] }),
  getChatSession: vi.fn(),
}));

import ChatApp from '@/modules/b2c/support-chat/components/ChatApp';
import { LOGIN_AREA, MENUS, describesProblem, type GuidedTopicKey } from '@/modules/b2c/support-chat/components/wireframeMenus';
import { classifyQuery, getAuthRequiredMessage } from '@/modules/foundation/session/chatbotAuth';

const reply = (answer: string, extra: Record<string, unknown> = {}) => ({
  message: 'q',
  answer,
  category: 'subscription_plans',
  authenticated: false,
  requires_escalation: false,
  confidence: 0.9,
  timestamp: '2026-01-01T00:00:00Z',
  ...extra,
});

const openWidget = async () => {
  render(<ChatApp />);
  await act(async () => {
    fireEvent.click(screen.getByTitle('Chatbot Support'));
  });
  await screen.findByText(/I help students and freshers|^Hi( \w+)?\./i);
};

const click = async (text: string | RegExp) => {
  // Wait OUTSIDE act(): the guided menus appear after a ~1.2 s timer and React only flushes
  // that state update when no act() scope is holding it back.
  const target = await screen.findByText(text, {}, { timeout: 3000 });
  await act(async () => {
    fireEvent.click(target);
  });
};

const type = async (text: string) => {
  const input = screen.getByPlaceholderText('Ask anything...');
  await act(async () => {
    fireEvent.change(input, { target: { value: text } });
  });
  await act(async () => {
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', charCode: 13 });
  });
};

beforeEach(() => {
  localStorage.clear();
  mockPush.mockReset();
  sendChatMessage.mockReset().mockResolvedValue(reply('An answer.'));
});

// ---------------------------------------------------------------- 0.1 guest access

describe('0.1 every guest guided button reaches the backend (real classifier, no mock)', () => {
  // how a guest gets to each menu from the home screen
  const OPEN: Partial<Record<GuidedTopicKey, string[]>> = {
    features: ['What can CareerBOT do?'],
    'more-features': ['What can CareerBOT do?', 'More features'],
    pricing: ['Plans & pricing'],
    'help-login-account': ["I can't log in / sign up"],
    'login-more': ["I can't log in / sign up", 'Something else'],
  };
  const buttons = (Object.keys(OPEN) as GuidedTopicKey[]).flatMap((topic) =>
    MENUS[topic].options.flatMap((o) => (o.action.kind === 'question' ? [{ topic, label: o.label, question: o.action.question }] : [])),
  );

  it('covers the guest menus', () => {
    expect(buttons.length).toBeGreaterThanOrEqual(15);
  });

  it.each(buttons)('$topic: "$question" is sent, not refused', async ({ topic, label, question }) => {
    await openWidget();
    for (const step of OPEN[topic]!) await click(step);
    await click(label);

    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
    expect(sendChatMessage.mock.calls[0][0]).toBe(question);
    expect(screen.queryByText(getAuthRequiredMessage(classifyQuery(question)))).toBeNull();
  });
});

// ---------------------------------------------------------------- 0.2 conversation turns

describe('0.2 "yes" and ticket requests', () => {
  const ticketOffer = "Your payment likely failed. If this doesn't resolve it, let me know and I can help you raise a support ticket.";

  it('a guest "yes" sends the bot\'s last message as context', async () => {
    sendChatMessage.mockResolvedValueOnce(reply(ticketOffer, { category: 'payment_failed' }));
    await openWidget();
    await click('Plans & pricing');
    await click('Plans');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
    await screen.findByText(/raise a support ticket/);

    await type('yes');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(2));
    expect(sendChatMessage.mock.calls[1][0]).toBe('yes');
    expect(sendChatMessage.mock.calls[1][2]).toEqual({ last_bot_message: ticketOffer });
  });

  it('a long question carries no context (only short replies need the bot\'s last message)', async () => {
    sendChatMessage.mockResolvedValueOnce(reply(ticketOffer));
    await openWidget();
    await click('Plans & pricing');
    await click('Plans');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));

    await type('How do I download my resume as a PDF file?');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(2));
    expect(sendChatMessage.mock.calls[1][2]).toBeUndefined();
  });

  it('an explicit ticket request opens the ticket form in the widget', async () => {
    await openWidget();
    sendChatMessage.mockResolvedValueOnce(
      reply('Sure. Support requests are handled through support tickets, so I\'ll take you to the ticket page.', {
        category: 'ticket_request',
        requires_escalation: true,
        escalation_reason: 'user_requested_ticket',
      }),
    );
    await type('raise a ticket');

    expect(await screen.findByText('Raise a ticket', { selector: 'h3' }, { timeout: 3000 })).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('an ordinary answer does not navigate anywhere', async () => {
    await openWidget();
    await type('What is the Resume Builder?');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('shows the backend\'s own wording when it is not sure, instead of a fixed "couldn\'t find an answer"', async () => {
    sendChatMessage.mockResolvedValueOnce(
      reply("I'm not sure about that. Could you rephrase it? I can also help you raise a support ticket.", {
        category: 'unknown_login_issue',
        confidence: 0.5,
      }),
    );
    await openWidget();
    await type('which companies hire freshers');
    expect(await screen.findByText(/I'm not sure about that/)).toBeInTheDocument();
    expect(screen.queryByText(/couldn't find an answer to that question in our knowledge base/)).toBeNull();
  });
});

// ---------------------------------------------------------------- P1-4 honest close button

describe('P1-4 the Close button says what it really does', () => {
  it('says the chat is kept (wireframe: close = minimize)', async () => {
    await openWidget();
    const close = document.querySelector('.close-btn-header') as HTMLElement;
    expect(close.getAttribute('title')).toBe('Close (your chat is kept)');
  });
});

// ---------------------------------------------------------------- 0.5 conversation ending

describe('0.5 the chat waits for the user after an answer', () => {
  const askUpgradeQuestion = async () => {
    await openWidget();
    await click('Plans & pricing');
    await click('Plans');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
  };

  const wait = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 1800)));

  it('no "Is there anything else?" and no follow-up buttons follow a real answer', async () => {
    await askUpgradeQuestion();
    await wait();
    expect(screen.queryByText('Is there anything else I can help with?')).toBeNull();
    expect(screen.queryByText('I have more questions')).toBeNull();
    expect(screen.queryByText("I'm all set")).toBeNull();
  });

  it('an answer the bot was not sure about is shown as the bot said it, with no extra message or buttons', async () => {
    sendChatMessage.mockReset().mockResolvedValue(reply("I'm not sure about that.", { confidence: 0.5 }));
    await askUpgradeQuestion();
    await wait();

    expect(screen.getByText(/I'm not sure about that/)).toBeInTheDocument();
    expect(screen.queryByText(/Sorry, I couldn't help with that one/)).toBeNull();
    expect(screen.queryByText('Ask a different question')).toBeNull();
    expect(screen.queryByText('Is there anything else I can help with?')).toBeNull();
    // The ticket route stays reachable.
    expect(screen.getByText('Raise a ticket')).toBeInTheDocument();
  });

  it('a failed request adds no follow-up either', async () => {
    sendChatMessage.mockReset().mockRejectedValue(new Error('Backend is unreachable'));
    await askUpgradeQuestion();
    await wait();
    expect(screen.queryByText('Is there anything else I can help with?')).toBeNull();
    expect(screen.queryByText(/Sorry, I couldn't help with that one/)).toBeNull();
  });
});

// ---------------------------------------------------------------- greetings

describe('a greeting reply is shown as a plain reply', () => {
  it('has no "Was this helpful?" prompt and no suggestions, while a real answer still has the prompt', async () => {
    sendChatMessage.mockReset()
      .mockResolvedValueOnce(reply('Hello! 👋 Welcome to CareerBOT. How can I help you today?', { category: 'greeting' }))
      .mockResolvedValueOnce(reply('You can upgrade under Billing.'));
    await openWidget();

    await type('Hii');
    await screen.findByText(/Welcome to CareerBOT\. How can I help you today/);
    expect(screen.queryByText('Helpful?')).toBeNull();
    expect(screen.queryByText('Related questions:')).toBeNull();

    await type('What is included in the Free Plan?');
    await screen.findByText(/You can upgrade under Billing/);
    expect(screen.getAllByText('Helpful?')).toHaveLength(1);
  });
});

describe('the ticket form keeps the right words', () => {
  const escalation = () =>
    reply('Sure. I\'ll take you to the ticket form.', {
      category: 'ticket_request',
      requires_escalation: true,
      escalation_reason: 'user_requested_ticket',
    });

  it.each([
    'I want to raise a ticket',
    'Can I please talk to a human',
    'yes, please go ahead',
  ])('a request that names no problem ("%s") is filled with the short problem written before it', async (request) => {
    await openWidget();
    await type('which companies hire freshers');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
    await type('report not downloading');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(2));
    sendChatMessage.mockResolvedValueOnce(escalation());
    await type(request);
    expect(await screen.findByLabelText('What happened', {}, { timeout: 5000 })).toHaveValue('report not downloading');
  });

  // the menu's "Talk to support" (no question of its own): the same choice as an explicit request
  const talkToSupportFromHome = async (answers: number) => {
    await waitFor(() => expect(screen.getAllByText('An answer.')).toHaveLength(answers));
    // the home menu's choice (the welcome message keeps it)
    const support = screen.getAllByText('Talk to support')[0];
    await act(async () => {
      fireEvent.click(support);
    });
  };

  it('"Talk to support" from the menu fills the form with the problem, not a later bare request', async () => {
    await openWidget();
    await type('report not downloading');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
    await type('Please raise a ticket for me immediately');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(2));
    await talkToSupportFromHome(2);
    expect(await screen.findByLabelText('What happened')).toHaveValue('report not downloading');
  });

  it('"Talk to support" after a login chip keeps the chip\'s question', async () => {
    await openWidget();
    await click("I can't log in / sign up");
    await click('Account locked');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
    await talkToSupportFromHome(1);
    expect(await screen.findByLabelText('What happened')).toHaveValue('My account is locked. How can I unlock it?');
  });

  it('starts the form empty when nothing written says what is wrong', async () => {
    await openWidget();
    sendChatMessage.mockResolvedValueOnce(escalation());
    await type('I need to talk to a human');
    expect(await screen.findByLabelText('What happened', {}, { timeout: 5000 })).toHaveValue('');
  });

  it.each([
    ["my test won't start", true],
    ["I can't log in", true],
    ['payment failed, raise a ticket', true],
    ['I want to raise a ticket', false],
    ['Talk to support', false],
    ['Please connect me with someone from your support team', false],
    ['yes', false],
    ['I have an issue', false],
    // how soon, who to reach, contractions: still only a request
    ['Please raise a ticket for me immediately', false],
    ['Need help ASAP', false],
    ["Please help, it's urgent", false],
    ["I don't know, just connect me", false],
    ['Can I get assistance from a manager', false],
    ['Please call me back as soon as possible', false],
    ['How do I talk to a human?', false],
    ['Can no one help me?', false],
    ['Please transfer me to an agent', false],
    ['I need immediate help', false],
    ["Please help, that's all", false],
    ["I'll wait, connect me", false],
    ['Can you put me through to an agent?', false],
    ['I need to speak with an advisor', false],
    // request words that together say what is wrong
    ['No one on our team can log on', true],
    ['nobody can log in', true],
    ["I don't get the OTP", true],
    ['The service is out', true],
    ["I don't know my ID", true],
    ["I can't log into my dashboard", true],
    ['Chat support is away', true],
    ['Please log me in', true],
    ['How do I log back in?', true],
  ])('knows whether "%s" says what is wrong', (text, expected) => {
    expect(describesProblem(text)).toBe(expected);
  });

  it.each(['No one on our team can log on', "I can't log into my dashboard", 'I cannot log in'])(
    '"%s" is a login question (the ticket\'s category)',
    (text) => {
      expect(LOGIN_AREA.test(text)).toBe(true);
    },
  );

  it('fills the form with the message that asked for the ticket, not an earlier question', async () => {
    await openWidget();
    await type('How do I download my resume as a PDF file?');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
    sendChatMessage.mockResolvedValueOnce(escalation());
    await type('My OTP email never arrives, please raise a ticket');
    expect(await screen.findByLabelText('What happened', {}, { timeout: 5000 }))
      .toHaveValue('My OTP email never arrives, please raise a ticket');
  });

  it('uses the earlier question when the request itself is short', async () => {
    await openWidget();
    await type('How do I download my resume as a PDF file?');
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1));
    sendChatMessage.mockResolvedValueOnce(escalation());
    await type('raise a ticket');
    expect(await screen.findByLabelText('What happened', {}, { timeout: 5000 }))
      .toHaveValue('How do I download my resume as a PDF file?');
  });

  it('keeps what a guest typed when they choose to sign in', async () => {
    await openWidget();
    sendChatMessage.mockResolvedValueOnce(escalation());
    await type('I cannot sign in to my account since Monday');
    const box = await screen.findByLabelText('What happened', {}, { timeout: 5000 });
    fireEvent.change(box, { target: { value: 'The sign-in code never reaches my inbox.' } });
    await click(/^Sign in$/);
    const stored = JSON.parse(sessionStorage.getItem('careerbot_assistant_resume') || 'null');
    expect(stored.ticketDraft).toMatchObject({ category: 'login_access', description: 'The sign-in code never reaches my inbox.' });
  });
});
