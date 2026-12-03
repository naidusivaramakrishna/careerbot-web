/**
 * More of the v2 wireframes: the proactive nudge (S1), popular questions (S2), the signed-in plan
 * strip (S3), carrying on without signing in (S11), slow and offline replies (S12), copying an
 * answer and making the panel larger.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';

Element.prototype.scrollIntoView = vi.fn();

const postTurn = vi.fn();
vi.mock('@/modules/b2c/assistant/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/modules/b2c/assistant/api')>();
  return { ...original, postTurn: (...a: unknown[]) => postTurn(...a), postFeedback: vi.fn().mockResolvedValue(true) };
});

let signedIn = false;
vi.mock('@/modules/foundation/session/chatbotAuth', () => ({ isUserAuthenticated: () => signedIn }));
const getProfile = vi.fn();
vi.mock('@/modules/candidate-features/profile/userApi', () => ({ getProfile: (...a: unknown[]) => getProfile(...a) }));
const getCreditsBalance = vi.fn();
vi.mock('@/modules/b2c/billing/creditsApi', () => ({ getCreditsBalance: (...a: unknown[]) => getCreditsBalance(...a) }));
vi.mock('@/modules/b2c/dashboard/dashboardApi', () => ({ getDashboardSummary: () => Promise.reject(new Error('not under test')) }));
let pathname = '/pricing';
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => pathname }));

import { AssistantApiError } from '@/modules/b2c/assistant/api';
import ChatShell from '@/modules/b2c/assistant/ChatShell';
import AssistantWidget from '@/modules/b2c/assistant/AssistantWidget';
import { POPULAR_QUESTIONS, planSummary } from '@/modules/b2c/assistant/HomeExtras';
import { SLOW_REPLY_MS } from '@/modules/b2c/assistant/MessageList';
import { NUDGE_DELAY_MS } from '@/modules/b2c/assistant/useNudge';
import type { TurnResponse } from '@/modules/b2c/assistant/types';

const reply = (over: Partial<TurnResponse> = {}): TurnResponse => ({
  session_id: 'session-0001',
  request_id: 'req',
  messages: [{ id: 'm1_0', text: 'Hello', citations: [] }],
  buttons: [],
  actions: [],
  requires_login: false,
  ...over,
});

const HOME = reply({
  messages: [{ id: 'm1_0', text: 'What brings you here?', citations: [] }],
  buttons: [
    { id: 'account', label: 'My account & billing', style: 'card' },
    { id: 'support', label: 'Talk to support', style: 'card' },
  ],
});

const BALANCE = { credits_remaining: 42, credits_total: 500, plan_id: 'pro', plan_name: 'Pro', plan_expires_at: '2026-12-05T12:00:00Z' };

const click = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

const renderShell = async (props: Partial<React.ComponentProps<typeof ChatShell>> = {}) => {
  render(<ChatShell onNavigate={vi.fn()} onOpenTicket={vi.fn()} {...props} />);
  await screen.findByText('What brings you here?');
};

beforeEach(() => {
  signedIn = false;
  pathname = '/pricing';
  sessionStorage.clear();
  postTurn.mockReset().mockResolvedValue(HOME);
  getProfile.mockReset().mockResolvedValue({ email: 'priya@example.com', full_name: 'Priya Sharma' });
  getCreditsBalance.mockReset().mockResolvedValue(BALANCE);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('S1 proactive nudge', () => {
  const advance = async (ms: number) => {
    await act(async () => {
      vi.advanceTimersByTime(ms);
    });
  };

  it('waits 20 seconds on the landing page, then shows the message and an unread dot', async () => {
    vi.useFakeTimers();
    pathname = '/';
    render(<AssistantWidget />);
    await advance(NUDGE_DELAY_MS - 1);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await advance(1);
    expect(screen.getByRole('status')).toHaveTextContent('Need help choosing a plan? Ask me.');
    expect(screen.getByTestId('nudge-unread')).toBeInTheDocument();
    expect(postTurn).not.toHaveBeenCalled();
  });

  it('shows at once on the pricing page, and only once per visit', async () => {
    vi.useFakeTimers();
    pathname = '/payments';
    const first = render(<AssistantWidget />);
    await advance(0);
    expect(screen.getByRole('status')).toHaveTextContent('Need help choosing a plan? Ask me.');
    first.unmount();

    render(<AssistantWidget />);
    await advance(NUDGE_DELAY_MS);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('dismissing removes the message and the dot', async () => {
    vi.useFakeTimers();
    pathname = '/payments';
    render(<AssistantWidget />);
    await advance(0);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByTestId('nudge-unread')).not.toBeInTheDocument();
  });

  it('is never shown to a signed-in person, on other pages, or after the chat was opened', async () => {
    vi.useFakeTimers();
    signedIn = true;
    pathname = '/payments';
    const first = render(<AssistantWidget />);
    await advance(NUDGE_DELAY_MS);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    first.unmount();

    signedIn = false;
    pathname = '/dashboard';
    const second = render(<AssistantWidget />);
    await advance(NUDGE_DELAY_MS);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    second.unmount();

    pathname = '/';
    render(<AssistantWidget />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Open CareerBOT assistant' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Minimize chat' }));
    });
    await advance(NUDGE_DELAY_MS);
    expect(screen.queryByText(/Ask me\./)).not.toBeInTheDocument();
  });
});

describe('S2 popular questions', () => {
  it('a guest can ask one from the home screen', async () => {
    await renderShell({ signedIn: false });
    postTurn.mockResolvedValueOnce(reply({ messages: [{ id: 'm2_0', text: 'Free is free.', citations: [] }] }));
    await click(POPULAR_QUESTIONS[0]);
    expect(postTurn.mock.calls.at(-1)![0]).toMatchObject({ text: POPULAR_QUESTIONS[0] });
    expect(screen.queryByRole('group', { name: 'Popular questions' })).not.toBeInTheDocument();
  });

  it('fetches nothing personal for a guest', async () => {
    await renderShell({ signedIn: false });
    expect(getProfile).not.toHaveBeenCalled();
    expect(getCreditsBalance).not.toHaveBeenCalled();
  });
});

describe('S3 signed-in home', () => {
  it('greets by first name and shows the plan, then opens the account choice', async () => {
    await renderShell({ signedIn: true });
    expect(await screen.findByText('Hi Priya.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Popular questions' })).not.toBeInTheDocument();
    await click(/Pro plan · 42 credits · valid till 5 Dec/);
    expect(postTurn.mock.calls.at(-1)![0]).toMatchObject({ button_id: 'account' });
  });

  it('each lookup fails on its own, silently', async () => {
    getCreditsBalance.mockRejectedValue(new Error('down'));
    await renderShell({ signedIn: true });
    expect(await screen.findByText('Hi Priya.')).toBeInTheDocument();
    expect(screen.queryByText(/credits/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('leaves the expiry out for a plan that has none', () => {
    expect(planSummary({ ...BALANCE, plan_name: 'Free', credits_remaining: 0, plan_expires_at: null })).toBe('Free plan · 0 credits');
  });
});

describe('S11 sign-in needed', () => {
  it('"Ask something else" returns to the input and keeps the conversation', async () => {
    await renderShell();
    postTurn.mockResolvedValueOnce(
      reply({
        messages: [{ id: 'm2_0', text: 'Please sign in to see your payments.', citations: [] }],
        actions: [{ type: 'deep_link', id: 'sign_in', label: 'Sign in', url: '/login' }],
        requires_login: true,
      }),
    );
    await click('My account & billing');
    await click('Ask something else');
    expect(screen.getByLabelText('Type your question')).toHaveFocus();
    expect(screen.getByText('Please sign in to see your payments.')).toBeInTheDocument();
    expect(postTurn).toHaveBeenCalledTimes(2);
  });

  it('is not offered under an ordinary reply', async () => {
    await renderShell();
    expect(screen.queryByRole('button', { name: 'Ask something else' })).not.toBeInTheDocument();
  });
});

describe('S12 slow and offline', () => {
  it('says so when a reply is slow', async () => {
    await renderShell();
    vi.useFakeTimers();
    postTurn.mockReturnValueOnce(new Promise<TurnResponse>(() => {}));
    await click('Talk to support');
    await act(async () => {
      vi.advanceTimersByTime(SLOW_REPLY_MS);
    });
    expect(screen.getByText('This is taking longer than usual.')).toBeInTheDocument();
  });

  it('sends the saved message again, with the same id, when the connection returns', async () => {
    await renderShell();
    postTurn.mockRejectedValueOnce(new AssistantApiError('offline', 'offline')).mockResolvedValueOnce(
      reply({ messages: [{ id: 'm2_0', text: 'Back online', citations: [] }] }),
    );
    await click('Talk to support');
    const failedId = postTurn.mock.calls.at(-1)![0].request_id;
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(postTurn.mock.calls.at(-1)![0].request_id).toBe(failedId);
    expect(await screen.findByText('Back online')).toBeInTheDocument();
  });

  it('does not resend after another kind of failure', async () => {
    await renderShell();
    postTurn.mockRejectedValueOnce(new AssistantApiError('unknown', 'x'));
    await click('Talk to support');
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(postTurn).toHaveBeenCalledTimes(2);
  });
});

describe('answers and panel', () => {
  it('copies an answer, and offers no copy under a menu', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await renderShell();
    expect(screen.queryByRole('button', { name: 'Copy answer' })).not.toBeInTheDocument();
    postTurn.mockResolvedValueOnce(
      reply({ messages: [{ id: 'm2_0', text: 'Use Forgot Password.', citations: ['login_support.password_forgot_or_change'] }] }),
    );
    await click('Talk to support');
    await click('Copy answer');
    expect(writeText).toHaveBeenCalledWith('Use Forgot Password.');
    expect(screen.getByRole('button', { name: 'Answer copied' })).toBeInTheDocument();
  });

  it('the panel can be made larger and smaller again', async () => {
    render(<AssistantWidget />);
    await click('Open CareerBOT assistant');
    expect(screen.getByRole('dialog').className).toContain('sm:w-[380px]');
    await click('Expand chat');
    expect(screen.getByRole('dialog').className).toContain('sm:w-[560px]');
    await click('Shrink chat');
    expect(screen.getByRole('dialog').className).toContain('sm:w-[380px]');
  });

  it('says that it is an automated assistant', async () => {
    await renderShell();
    expect(screen.getByText('Automated assistant')).toBeInTheDocument();
  });
});
