/**
 * The v2 wireframe screens on the shared ChatShell: home cards and chips (S2/S3), the source line
 * (S4), feedback leading to support (S6), History (S14), support in one tap, closing that keeps the
 * conversation (S13), and starting over when the account changes.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import '@testing-library/jest-dom';

const postTurn = vi.fn();
const postFeedback = vi.fn();
vi.mock('@/modules/b2c/assistant/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/modules/b2c/assistant/api')>();
  return { ...original, postTurn: (...a: unknown[]) => postTurn(...a), postFeedback: (...a: unknown[]) => postFeedback(...a) };
});

let signedIn = false;
vi.mock('@/modules/foundation/session/chatbotAuth', () => ({ isUserAuthenticated: () => signedIn }));
const getProfile = vi.fn();
vi.mock('@/modules/candidate-features/profile/userApi', () => ({ getProfile: (...a: unknown[]) => getProfile(...a) }));
// the signed-in home also reads the plan; wireframeExtras.test.tsx covers what it shows
vi.mock('@/modules/b2c/billing/creditsApi', () => ({ getCreditsBalance: () => Promise.reject(new Error('not under test')) }));
vi.mock('@/modules/b2c/dashboard/dashboardApi', () => ({ getDashboardSummary: () => Promise.reject(new Error('not under test')) }));
vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  getChatSessionHistory: () => Promise.resolve({ total: 0, skip: 0, limit: 20, sessions: [] }),
  getChatSession: () => Promise.reject(new Error('not under test')),
}));
const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/pricing' }));

import ChatShell from '@/modules/b2c/assistant/ChatShell';
import AssistantWidget from '@/modules/b2c/assistant/AssistantWidget';
import { announceAccountChanged } from '@/modules/foundation/session/accountChange';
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
  messages: [{ id: 'm1_0', text: "Hi, I'm CareerBOT. What brings you here?", citations: [] }],
  buttons: [
    { id: 'features', label: 'What can CareerBOT do?', style: 'card' },
    { id: 'pricing', label: 'Plans & pricing', style: 'card' },
    { id: 'billing.menu', label: 'Billing options', style: 'chip' },
  ],
});

const ANSWER = reply({
  messages: [{ id: 'm2_0', text: 'Use Forgot Password on the sign-in page.', citations: ['login_support.password_forgot_or_change'], source: 'Login help - Password' }],
  buttons: [{ id: 'main_menu', label: 'Main menu' }],
});

const click = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

const renderShell = async (props: Partial<React.ComponentProps<typeof ChatShell>> = {}) => {
  render(<ChatShell onNavigate={vi.fn()} onOpenTicket={vi.fn()} {...props} />);
  await screen.findByText(/What brings you here/);
};

beforeEach(() => {
  signedIn = false;
  localStorage.clear();
  postTurn.mockReset().mockResolvedValue(HOME);
  postFeedback.mockReset().mockResolvedValue(true);
  getProfile.mockReset().mockResolvedValue({ email: 'alice@example.com' });
  push.mockReset();
});

describe('S2/S3 home', () => {
  it('shows the main choices as cards and the rest as chips, in one labelled group', async () => {
    await renderShell();
    const group = screen.getByRole('group', { name: 'Suggested replies' });
    expect(within(group).getAllByRole('button')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'What can CareerBOT do?' }).className).toContain('w-full');
    expect(screen.getByRole('button', { name: 'Billing options' }).className).toContain('rounded-full');
  });

  it('asks "Ask anything..." in the input', async () => {
    await renderShell();
    expect(screen.getByPlaceholderText('Ask anything...')).toBeInTheDocument();
  });
});

describe('S4 answer', () => {
  it('shows the source under a reviewed answer, and none under a menu', async () => {
    postTurn.mockResolvedValueOnce(HOME).mockResolvedValueOnce(ANSWER);
    await renderShell();
    expect(screen.queryByText(/^Source:/)).not.toBeInTheDocument();
    await click('Plans & pricing');
    expect(await screen.findByText('Source: Login help - Password')).toBeInTheDocument();
  });
});

describe('S6 not helpful', () => {
  it('after the reason it offers "Talk to support", which asks the server', async () => {
    postTurn.mockResolvedValueOnce(HOME).mockResolvedValueOnce(ANSWER);
    await renderShell();
    await click('Plans & pricing');
    await screen.findByText(/Use Forgot Password/);
    await click('No, this was not helpful');
    await click('Wrong info');
    postTurn.mockResolvedValueOnce(reply({ messages: [{ id: 'm3_0', text: 'Our team works through tickets.', citations: [] }] }));
    await click('Talk to support');
    expect(postTurn.mock.calls.at(-1)![0]).toMatchObject({ text: 'Talk to support' });
  });

  it('a thumbs-up does not push people to support', async () => {
    postTurn.mockResolvedValueOnce(HOME).mockResolvedValueOnce(ANSWER);
    await renderShell();
    await click('Plans & pricing');
    await screen.findByText(/Use Forgot Password/);
    await click('Yes, this was helpful');
    expect(screen.queryByRole('button', { name: 'Talk to support' })).not.toBeInTheDocument();
  });
});

describe('support and history', () => {
  it('support is one tap away on every screen', async () => {
    await renderShell();
    await click('Get support');
    expect(postTurn.mock.calls.at(-1)![0]).toMatchObject({ text: 'Talk to support' });
  });

  it('History appears only when the host offers it', async () => {
    await renderShell();
    expect(screen.queryByRole('button', { name: 'Your conversations' })).not.toBeInTheDocument();
  });

  it('History opens the previous conversations', async () => {
    const onOpenHistory = vi.fn();
    await renderShell({ onOpenHistory });
    await click('Your conversations');
    expect(await screen.findByText('No earlier conversations yet.')).toBeInTheDocument();
    await click('Open the full history page');
    expect(onOpenHistory).toHaveBeenCalled();
  });
});

describe('the floating widget', () => {
  const openWidget = async () => {
    await click('Open CareerBOT assistant');
    await screen.findByText(/What brings you here|Use Forgot Password/);
  };

  it('asks the server nothing until it is opened', () => {
    render(<AssistantWidget />);
    expect(postTurn).not.toHaveBeenCalled();
    expect(getProfile).not.toHaveBeenCalled();
  });

  it('closing minimizes: reopening shows the same conversation without a new turn', async () => {
    postTurn.mockResolvedValueOnce(HOME).mockResolvedValueOnce(ANSWER);
    render(<AssistantWidget />);
    await openWidget();
    await click('Plans & pricing');
    await screen.findByText(/Use Forgot Password/);

    await click('Minimize chat');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open CareerBOT assistant' })).toHaveFocus();

    await click('Open CareerBOT assistant');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Use Forgot Password/)).toBeInTheDocument();
    expect(postTurn).toHaveBeenCalledTimes(2);
  });

  it('Escape also minimizes', async () => {
    render(<AssistantWidget />);
    await openWidget();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('never looks up a profile for a guest', async () => {
    render(<AssistantWidget />);
    await openWidget();
    expect(getProfile).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Your conversations' })).not.toBeInTheDocument();
  });

  it('a signed-in person can open their conversations', async () => {
    signedIn = true;
    render(<AssistantWidget />);
    await openWidget();
    await click('Your conversations');
    expect(push).not.toHaveBeenCalled(); // the list opens inside the chat
    await click('Open the full history page');
    expect(push).toHaveBeenCalledWith('/dashboard/support-history');
  });

  it('an account change throws the kept conversation away', async () => {
    postTurn.mockResolvedValueOnce(HOME).mockResolvedValueOnce(ANSWER).mockResolvedValue(HOME);
    render(<AssistantWidget />);
    await openWidget();
    await click('Plans & pricing');
    await screen.findByText(/Use Forgot Password/);
    await click('Minimize chat');

    await act(async () => {
      announceAccountChanged();
    });
    await click('Open CareerBOT assistant');
    await screen.findByText(/What brings you here/);
    expect(screen.queryByText(/Use Forgot Password/)).not.toBeInTheDocument();
    expect(postTurn.mock.calls.at(-1)![0].session_id).toBeUndefined();
  });

  it('another account signing in from another tab also starts over', async () => {
    signedIn = true;
    postTurn.mockResolvedValueOnce(HOME).mockResolvedValueOnce(ANSWER).mockResolvedValue(HOME);
    render(<AssistantWidget />);
    await openWidget();
    await click('Plans & pricing');
    await screen.findByText(/Use Forgot Password/);

    getProfile.mockResolvedValue({ email: 'bob@example.com' });
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'user_email' }));
    });
    await screen.findByText(/What brings you here/);
    expect(screen.queryByText(/Use Forgot Password/)).not.toBeInTheDocument();
  });

  it('a routine token refresh for the same person keeps the conversation', async () => {
    signedIn = true;
    postTurn.mockResolvedValueOnce(HOME).mockResolvedValueOnce(ANSWER);
    render(<AssistantWidget />);
    await openWidget();
    await click('Plans & pricing');
    await screen.findByText(/Use Forgot Password/);
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'token_last_refreshed_at' }));
    });
    expect(screen.getByText(/Use Forgot Password/)).toBeInTheDocument();
    expect(postTurn).toHaveBeenCalledTimes(2);
  });
});
