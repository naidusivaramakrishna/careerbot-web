/**
 * Conversation History section of the user dashboard (Support Center view):
 * the header with its count badge and New Conversation action, the
 * conversation rows, the empty state, and that the existing behaviour
 * (open, delete, search, Load more) still works with the redesigned markup.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import '@testing-library/jest-dom';

const mockToast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock('sonner', () => ({ toast: mockToast }));

const mockGetChatSessionHistory = vi.fn();
const mockDeleteChatSession = vi.fn();
vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  getChatSessionHistory: (...args: unknown[]) => mockGetChatSessionHistory(...args),
  deleteChatSession: (...args: unknown[]) => mockDeleteChatSession(...args),
}));

import ConversationHistorySection from '@/modules/b2c/dashboard/components/support-history/ConversationHistorySection';

const session = (overrides: Partial<Record<string, unknown>> = {}) => ({
  session_id: 'sess-1',
  user_id: 'user-1',
  status: 'active',
  created_at: '2026-10-10T12:00:00Z',
  updated_at: '2026-10-12T12:00:00Z',
  title: 'How do I reset my password?',
  preview: 'You can reset it from the login page.',
  message_count: 4,
  ...overrides,
});

const history = (sessions: unknown[], total = sessions.length) =>
  mockGetChatSessionHistory.mockResolvedValue({ total, skip: 0, limit: 20, sessions });

const heading = () => screen.findByRole('heading', { name: 'Conversation History' });
const rowOf = (title: string) => screen.getByText(title).closest('li') as HTMLElement;

let originalLocation: Location;

beforeEach(() => {
  mockGetChatSessionHistory.mockReset();
  mockDeleteChatSession.mockReset().mockResolvedValue(undefined);
  Object.values(mockToast).forEach((fn) => fn.mockReset());
  originalLocation = window.location;
  Object.defineProperty(window, 'location', { configurable: true, value: { href: '' } });
});

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

describe('header', () => {
  it('shows the title, a count of the open conversations, and the New Conversation action', async () => {
    history([session({ session_id: 'a', title: 'First' }), session({ session_id: 'b', title: 'Second' })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();

    expect(screen.getByLabelText('2 conversations')).toHaveTextContent('2');
    fireEvent.click(screen.getByRole('button', { name: /New Conversation/ }));
    expect(window.location.href).toBe('/dashboard?chat=new');
  });

  it('does not count closed conversations, which are hidden from the list', async () => {
    history([session({ session_id: 'a', title: 'Open one' }), session({ session_id: 'b', title: 'Closed one', status: 'closed' })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    expect(screen.getByLabelText('1 conversation')).toHaveTextContent('1');
  });

  it('adds a "+" while older conversations are still to be loaded, so the number is never overstated', async () => {
    history([session({ session_id: 'a', title: 'First' })], 25);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    expect(screen.getByLabelText('1 or more conversations')).toHaveTextContent('1+');
  });

  it('keeps the count when a search narrows the list (it is the history size, not the match count)', async () => {
    history([session({ session_id: 'a', title: 'Billing' }), session({ session_id: 'b', title: 'Login' })]);
    render(<ConversationHistorySection searchQuery="billing" />);
    await heading();
    expect(screen.getByLabelText('2 conversations')).toBeInTheDocument();
    expect(screen.queryByText('Login')).not.toBeInTheDocument();
  });

  it('has no count badge when loading failed', async () => {
    mockGetChatSessionHistory.mockRejectedValue(new Error('Backend is unreachable'));
    render(<ConversationHistorySection searchQuery="" />);
    expect(await screen.findByText('Backend is unreachable')).toBeInTheDocument();
    expect(screen.queryByLabelText(/conversations?$/)).not.toBeInTheDocument();
  });
});

describe('conversation rows', () => {
  it('show the title, preview, date and message count', async () => {
    history([session({ updated_at: '2026-10-12T12:00:00Z', message_count: 4 })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();

    const row = within(rowOf('How do I reset my password?'));
    expect(row.getByText('You can reset it from the login page.')).toBeInTheDocument();
    // once in the right-hand column, once in the small-screen line under the preview
    expect(row.getAllByText(/Oct 12, 2026/).length).toBeGreaterThan(0);
    expect(row.getAllByText(/4 messages/).length).toBeGreaterThan(0);
  });

  it('says "1 message", not "1 messages"', async () => {
    history([session({ message_count: 1 })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    const row = within(rowOf('How do I reset my password?'));
    expect(row.getAllByText(/1 message(?!s)/).length).toBeGreaterThan(0);
    expect(row.queryByText(/1 messages/)).not.toBeInTheDocument();
  });

  it('falls back to the created date when there is no update time', async () => {
    history([session({ updated_at: undefined, created_at: '2026-10-10T12:00:00Z' })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    expect(within(rowOf('How do I reset my password?')).getAllByText(/Oct 10, 2026/).length).toBeGreaterThan(0);
  });

  it('truncate a long title and preview instead of wrapping them, keeping the full text on hover', async () => {
    const title = 'A very long conversation title '.repeat(10).trim();
    const preview = 'A very long message preview '.repeat(20).trim();
    history([session({ title, preview })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();

    const titleEl = screen.getByText(title);
    const previewEl = screen.getByText(preview);
    expect(titleEl).toHaveClass('truncate');
    expect(titleEl).toHaveAttribute('title', title);
    expect(previewEl).toHaveClass('truncate');
    expect(previewEl).toHaveAttribute('title', preview);
  });

  it('open the conversation on click, on Enter and on Space, and the whole row is the target', async () => {
    history([session({ session_id: 'sess/9' })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    const row = rowOf('How do I reset my password?');
    expect(row).toHaveAttribute('tabIndex', '0');

    fireEvent.click(screen.getByText('You can reset it from the login page.'));
    expect(window.location.href).toBe('/dashboard?chat_session=sess%2F9');

    window.location.href = '';
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(window.location.href).toBe('/dashboard?chat_session=sess%2F9');

    window.location.href = '';
    fireEvent.keyDown(row, { key: ' ' });
    expect(window.location.href).toBe('/dashboard?chat_session=sess%2F9');
  });

  it('remove a conversation after confirming, without opening it, and lower the count', async () => {
    history([session({ session_id: 'a', title: 'Keep me' }), session({ session_id: 'b', title: 'Remove me' })]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();

    await act(async () => {
      fireEvent.click(within(rowOf('Remove me')).getByRole('button', { name: 'Remove from history' }));
    });

    await waitFor(() => expect(mockDeleteChatSession).toHaveBeenCalledWith('b'));
    expect(screen.queryByText('Remove me')).not.toBeInTheDocument();
    expect(window.location.href).toBe('');
    expect(screen.getByLabelText('1 conversation')).toBeInTheDocument();
  });

  it('keep the remove button visible at all times, not only on hover', async () => {
    history([session()]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    const button = within(rowOf('How do I reset my password?')).getByRole('button', { name: 'Remove from history' });
    const classes = button.className.split(/\s+/);
    expect(button).toBeVisible();
    expect(classes.filter((c) => /opacity-0|invisible|hidden/.test(c))).toEqual([]);
  });
});

describe('keyboard on the remove button', () => {
  it('Enter and Space on the remove button do not open the conversation', async () => {
    history([session({ session_id: 'a', title: 'Keep me' })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    const button = within(rowOf('Keep me')).getByRole('button', { name: 'Remove from history' });

    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.keyDown(button, { key: ' ' });
    expect(window.location.href).toBe('');
  });
});

describe('Load more after a delete', () => {
  it('asks for the next page by what was fetched, not by the shrunken local list', async () => {
    mockGetChatSessionHistory.mockResolvedValueOnce({
      total: 22, skip: 0, limit: 20,
      sessions: Array.from({ length: 20 }, (_, i) => session({ session_id: `s-${i}`, title: `Conversation ${i}` })),
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<ConversationHistorySection searchQuery="" />);
    await screen.findByText('Conversation 0');

    await act(async () => {
      fireEvent.click(within(rowOf('Conversation 0')).getByText('', { selector: 'button[aria-label="Remove from history"]' }));
    });
    await waitFor(() => expect(mockDeleteChatSession).toHaveBeenCalledWith('s-0'));

    mockGetChatSessionHistory.mockResolvedValueOnce({
      total: 22, skip: 20, limit: 20, sessions: [session({ session_id: 's-20', title: 'Conversation 20' })],
    });
    fireEvent.click(screen.getByText(/Load more \(2 remaining\)/));
    await screen.findByText('Conversation 20');
    expect(mockGetChatSessionHistory).toHaveBeenLastCalledWith(20, 20);
  });
});

describe('empty states', () => {
  it('invites a first conversation, with a Start New Conversation button that opens a new chat', async () => {
    history([]);
    render(<ConversationHistorySection searchQuery="" />);

    expect(await screen.findByRole('heading', { name: 'No conversations yet' })).toBeInTheDocument();
    expect(screen.getByText('Start a conversation with our support assistant to get help.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/conversations?$/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start New Conversation' }));
    expect(window.location.href).toBe('/dashboard?chat=new');
  });

  it('does not offer the first-conversation prompt when a search matches nothing', async () => {
    history([session({ title: 'Billing' })]);
    render(<ConversationHistorySection searchQuery="zzz" />);

    expect(await screen.findByText('No conversations match your search')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start New Conversation' })).not.toBeInTheDocument();
    expect(screen.queryByText('No conversations yet')).not.toBeInTheDocument();
  });

  it('does not offer it either when the only conversations on the page are closed', async () => {
    history([session({ status: 'closed' })], 1);
    render(<ConversationHistorySection searchQuery="" />);

    expect(await screen.findByText('No active conversations on this page')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start New Conversation' })).not.toBeInTheDocument();
  });
});

describe('Load more', () => {
  it('still fetches the next page and lifts the "+" once everything is loaded', async () => {
    mockGetChatSessionHistory.mockResolvedValueOnce({
      total: 21, skip: 0, limit: 20,
      sessions: Array.from({ length: 20 }, (_, i) => session({ session_id: `s-${i}`, title: `Conversation ${i}` })),
    });
    render(<ConversationHistorySection searchQuery="" />);
    await screen.findByText('Conversation 0');
    expect(screen.getByLabelText('20 or more conversations')).toHaveTextContent('20+');

    mockGetChatSessionHistory.mockResolvedValueOnce({
      total: 21, skip: 20, limit: 20, sessions: [session({ session_id: 's-20', title: 'Conversation 20' })],
    });
    // text queries, not role queries: over 20 rows a role query is slow on a loaded host
    fireEvent.click(screen.getByText(/Load more \(1 remaining\)/));

    expect(await screen.findByText('Conversation 20')).toBeInTheDocument();
    expect(mockGetChatSessionHistory).toHaveBeenLastCalledWith(20, 20);
    expect(screen.getByLabelText('21 conversations')).toHaveTextContent(/^21$/);
    expect(screen.queryByText(/Load more/)).not.toBeInTheDocument();
  });
});
