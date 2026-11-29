import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
// Shared ChatApp suite setup (fast text queries, 300 s test hang guard): see the file.
import './chatAppSuiteSetup';

/**
 * The signed-in screens in today's widget: the last ATS score (S3), the source line and billing button
 * under an answer (S4), "Something wrong with this?" under live account data, "Thanks, <name>." after
 * signing in (S11), the back gesture (S13), History inside the widget (S14) and the transcript as a log.
 */

Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;

vi.mock('@/modules/foundation/session/chatbotAuth', () => ({
  isUserAuthenticated: () => true,
  classifyQuery: () => 'PUBLIC',
  canGuestAnswer: () => true,
  getAuthRequiredMessage: () => 'Please sign in.',
}));
const getProfile = vi.fn();
vi.mock('@/modules/candidate-features/profile/userApi', () => ({ getProfile: (...a: unknown[]) => getProfile(...a) }));
const getDashboardSummary = vi.fn();
vi.mock('@/modules/b2c/dashboard/dashboardApi', () => ({ getDashboardSummary: (...a: unknown[]) => getDashboardSummary(...a) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const sendSessionMessage = vi.fn();
const getChatSessionHistory = vi.fn();
vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  sendChatMessage: vi.fn(),
  escalateToSupport: vi.fn(),
  getSupportTickets: () => Promise.resolve({ tickets: [] }),
  cancelTicket: vi.fn(),
  sendTicketOtp: vi.fn(),
  verifyTicketOtp: vi.fn(),
  uploadTicketAttachment: vi.fn(),
  createChatSession: () => Promise.resolve({ session_id: 'backend-1' }),
  sendSessionMessage: (...a: unknown[]) => sendSessionMessage(...a),
  deleteChatSession: vi.fn(),
  getChatSessionHistory: (...a: unknown[]) => getChatSessionHistory(...a),
  getChatSession: vi.fn(),
}));

import ChatApp from '@/modules/b2c/support-chat/components/ChatApp';
import { saveResume } from '@/modules/b2c/assistant/resume';

const answer = (content: string, category: string, extra: Record<string, unknown> = {}) => ({
  message_id: 'm', session_id: 'backend-1', content, timestamp: '2026-01-01T00:00:00Z',
  role: 'assistant', category, confidence: 0.9, requires_escalation: false, ...extra,
});

const click = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

const openWidget = async () => {
  render(<ChatApp />);
  await act(async () => {
    fireEvent.click(screen.getByTitle('Chatbot Support'));
  });
  await screen.findByText(/^Hi Priya\./);
};

const ask = async (card: string, choice: string) => {
  await click(card);
  await screen.findByRole('button', { name: choice }, { timeout: 5000 });
  await click(choice);
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  getProfile.mockReset().mockResolvedValue({ email: 'priya@example.com', full_name: 'Priya Sharma' });
  getDashboardSummary.mockReset().mockResolvedValue({
    plan: { plan_name: 'Pro', credits_remaining: 42 },
    best_scores: { ats_score: 88 },
    recent_activity: [{ id: '1', feature: 'ats_scan', timestamp: '2026-11-20T10:00:00Z', result_summary: 'ATS Score: 61' }],
  });
  sendSessionMessage.mockReset().mockResolvedValue(answer('An answer.', 'smart_match'));
  getChatSessionHistory.mockReset().mockResolvedValue({
    total: 1, skip: 0, limit: 20,
    sessions: [{ session_id: 'a', title: 'Cancel subscription', status: 'active', updated_at: '2026-11-20T10:00:00Z' }],
  });
});

afterEach(() => {
  window.history.replaceState(null, '');
});

describe('S3', () => {
  it('"For you" uses the last resume score, not the best one', async () => {
    await openWidget();
    expect(await screen.findByRole('button', { name: 'Improve my ATS score 61' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Improve my ATS score 88' })).not.toBeInTheDocument();
  });
});

describe('S4 and the account follow-up', () => {
  it('live account data offers billing settings and "Something wrong with this?"', async () => {
    sendSessionMessage.mockResolvedValue(answer('Available Credits: 42', 'account_credits'));
    await openWidget();
    await ask('My account & billing', 'Credits');
    expect(await screen.findByText('Available Credits: 42')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open billing settings' })).toHaveAttribute('href', '/settings/subscription');
    await click('Something wrong with this?');
    expect(await screen.findByRole('button', { name: 'Credits not added' }, { timeout: 5000 })).toBeInTheDocument();
  });

  it('a help answer names its source and has no billing button', async () => {
    sendSessionMessage.mockResolvedValue(
      answer('Smart Match ranks jobs.', 'smart_match', { source: 'Features help - Smart Match' }),
    );
    await openWidget();
    await ask('Help me with my career', 'Job matches');
    expect(await screen.findByText('Source: Features help - Smart Match')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open billing settings' })).not.toBeInTheDocument();
  });
});

describe('S11', () => {
  it('thanks the person by name before answering the question that was waiting', async () => {
    saveResume({ question: 'What is my last payment?', transcript: [{ role: 'bot', text: 'Please sign in.' }] });
    sendSessionMessage.mockResolvedValue(answer('Your last payment.', 'account_payment_history'));
    render(<ChatApp />);
    expect(await screen.findByText('Thanks, Priya.', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(await screen.findByText('Your last payment.', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(sendSessionMessage).toHaveBeenCalledTimes(1);
  });
});

describe('S14 and S13', () => {
  it('History opens inside the widget and New chat leaves it', async () => {
    await openWidget();
    await click('History');
    expect(await screen.findByRole('button', { name: /Cancel subscription/ })).toBeInTheDocument();
    await click('New chat');
    expect(screen.queryByRole('button', { name: /Cancel subscription/ })).not.toBeInTheDocument();
  });

  it('on a phone, back leaves History first', async () => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(),
    }) as unknown as typeof window.matchMedia;
    await openWidget();
    await click('History');
    await screen.findByRole('button', { name: /Cancel subscription/ });
    await act(async () => {
      window.history.replaceState(null, '');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.queryByRole('button', { name: /Cancel subscription/ })).not.toBeInTheDocument();
    expect(screen.getByRole('log', { name: 'Conversation' })).toBeVisible();
  });
});

describe('a ticket draft after signing in', () => {
  it('reopens the form filled in, without sending anything to the bot', async () => {
    saveResume({
      question: 'Talk to support',
      transcript: [{ role: 'bot', text: 'Please sign in.' }],
      ticketDraft: { category: 'general', description: 'My report will not download at all.', answer: '' },
    });
    render(<ChatApp />);
    expect(await screen.findByLabelText('What happened', {}, { timeout: 10000 }))
      .toHaveValue('My report will not download at all.');
    expect(sendSessionMessage).not.toHaveBeenCalled();
  });
});
