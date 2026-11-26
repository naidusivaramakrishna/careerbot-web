import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import './chatAppSuiteSetup';

/**
 * Chatbot Phase 0 (web): guided guest buttons and suggestion chips are never
 * refused, the guest "yes" carries the bot's last message, an explicit ticket
 * request continues on the ticket page, and "Is there anything else?" only
 * follows a real answer ("I'm all set" offers Start over).
 *
 * Unlike guidedConversationFlow.test.tsx these tests do NOT mock chatbotAuth:
 * the real classifier decides, which is exactly what hid the refused buttons.
 */

Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;

vi.mock('@/api/userApi', () => ({
  getProfile: vi.fn().mockResolvedValue({ email: 'alice@example.com', full_name: 'Alice' }),
}));

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

const sendChatMessage = vi.fn();
vi.mock('@/api/chatbotApi', () => ({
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

import ChatApp, { buildRelatedQuestionMap, chooseRelatedQuestions } from '@/app/(ai)/chatbot/_components/ChatApp';
import { MENUS, type GuidedTopicKey } from '@/app/(ai)/chatbot/_components/wireframeMenus';
import { classifyQuery, canGuestAnswer, getAuthRequiredMessage } from '@/api/chatbotAuth';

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

describe('0.1b suggestion chips', () => {
  it('a guest is never offered a server suggestion the browser would refuse', () => {
    const fromServer = ['How do I upgrade my plan?', 'How do I verify my email?', 'How much does it cost?'];
    expect(chooseRelatedQuestions(fromServer, 'subscription_plans', 'q', [], false)).toEqual(['How much does it cost?']);
    expect(chooseRelatedQuestions(fromServer, 'subscription_plans', 'q', [], true)).toEqual(fromServer);
  });

  it('falls back to the guest-safe local chips when every server suggestion is refused', () => {
    const chips = chooseRelatedQuestions(['How do I upgrade my plan?'], 'subscription_plans', 'q', [], false);
    expect(chips.length).toBeGreaterThan(0);
    for (const chip of chips) {
      expect(canGuestAnswer(classifyQuery(chip.replace(/^[^\p{L}\p{N}]+/u, '')))).toBe(true);
    }
  });

  it('no chip offered to a guest is one the guest would be refused', () => {
    const refused: string[] = [];
    for (const [category, chips] of Object.entries(buildRelatedQuestionMap(false))) {
      for (const chip of chips) {
        const question = chip.replace(/^[^\p{L}\p{N}]+/u, '').trim();
        if (!canGuestAnswer(classifyQuery(question))) refused.push(`${category}: ${question}`);
      }
    }
    expect(refused).toEqual([]);
  });

  it('signed-in suggestions are unchanged (they may be about the user\'s own account)', () => {
    const signedIn = Object.values(buildRelatedQuestionMap(true)).flat();
    expect(signedIn.some((q) => /\bmy\b/i.test(q))).toBe(true);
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
