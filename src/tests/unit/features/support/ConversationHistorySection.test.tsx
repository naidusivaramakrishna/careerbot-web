/**
 * Chat History section of the user dashboard (Support Center view): the header
 * with its count badge and New Chat action, filters and sorting, the
 * conversation rows, the in-page conversation view, the delete confirmation,
 * the empty/error states, and that the existing behaviour (search, Load more)
 * still works.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import '@testing-library/jest-dom';

const mockToast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock('sonner', () => ({ toast: mockToast }));

const mockGetChatSessionHistory = vi.fn();
const mockDeleteChatSession = vi.fn();
const mockGetChatSession = vi.fn();
vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  getChatSessionHistory: (...args: unknown[]) => mockGetChatSessionHistory(...args),
  deleteChatSession: (...args: unknown[]) => mockDeleteChatSession(...args),
  getChatSession: (...args: unknown[]) => mockGetChatSession(...args),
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

const heading = () => screen.findByRole('heading', { name: 'Chat History' });
const rowOf = (title: string) => screen.getByText(title).closest('li') as HTMLElement;

const detailOf = (overrides: Partial<Record<string, unknown>> = {}) => ({
  ...session(),
  messages: [
    { message_id: 'm1', role: 'user', content: 'How do I reset my password?', timestamp: '2026-10-10T12:00:00Z' },
    { message_id: 'm2', role: 'assistant', content: 'Open **Forgot password** on the [login page](action:login).', timestamp: '2026-10-10T12:00:05Z' },
    { message_id: 'm3', role: 'user', content: 'Thanks', timestamp: '2026-10-10T12:01:00Z' },
  ],
  ...overrides,
});

// The delete confirmation is an in-page dialog now (it replaced window.confirm).
const confirmRemoval = async () => {
  const dialog = await screen.findByRole('alertdialog');
  await act(async () => {
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
  });
};

let originalLocation: Location;

beforeEach(() => {
  mockGetChatSessionHistory.mockReset();
  mockDeleteChatSession.mockReset().mockResolvedValue(undefined);
  mockGetChatSession.mockReset();
  Object.values(mockToast).forEach((fn) => fn.mockReset());
  originalLocation = window.location;
  Object.defineProperty(window, 'location', { configurable: true, value: { href: '' } });
});

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

describe('header', () => {
  it('shows the title, the description, a count of the open conversations, and the New Chat action', async () => {
    history([session({ session_id: 'a', title: 'First' }), session({ session_id: 'b', title: 'Second' })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();

    expect(screen.getByText('View and manage your previous conversations.')).toBeInTheDocument();
    expect(screen.getByLabelText('2 conversations')).toHaveTextContent('2');
    fireEvent.click(screen.getByRole('button', { name: /New Chat/ }));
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
    // date and time, once in the right-hand column, once in the small-screen line under the preview
    expect(row.getAllByText(/Oct 12, 2026, \d{1,2}:\d{2} [AP]M/).length).toBeGreaterThan(0);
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

  it('open the conversation in place on click, on Enter and on Space, and the whole row is the target', async () => {
    history([session({ session_id: 'sess/9' })]);
    mockGetChatSession.mockResolvedValue(detailOf({ session_id: 'sess/9' }));
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    const row = rowOf('How do I reset my password?');
    expect(row).toHaveAttribute('tabIndex', '0');

    fireEvent.click(screen.getByText('You can reset it from the login page.'));
    expect(await screen.findByRole('button', { name: 'Back to Chat History' })).toBeInTheDocument();
    expect(mockGetChatSession).toHaveBeenCalledWith('sess/9');
    expect(window.location.href).toBe('');                       // opening reads it here, it does not leave the page

    fireEvent.click(screen.getByRole('button', { name: 'Back to Chat History' }));
    fireEvent.keyDown(rowOf('How do I reset my password?'), { key: 'Enter' });
    expect(await screen.findByRole('button', { name: 'Back to Chat History' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back to Chat History' }));
    fireEvent.keyDown(rowOf('How do I reset my password?'), { key: ' ' });
    expect(await screen.findByRole('button', { name: 'Back to Chat History' })).toBeInTheDocument();
  });

  it('has an explicit Open button too', async () => {
    history([session({ session_id: 'a', title: 'Billing question' })]);
    mockGetChatSession.mockResolvedValue(detailOf({ session_id: 'a', title: 'Billing question' }));
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    fireEvent.click(screen.getByRole('button', { name: 'Open conversation: Billing question' }));
    expect(await screen.findByRole('button', { name: 'Back to Chat History' })).toBeInTheDocument();
  });

  it('remove a conversation after confirming, without opening it, and lower the count', async () => {
    history([session({ session_id: 'a', title: 'Keep me' }), session({ session_id: 'b', title: 'Remove me' })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();

    fireEvent.click(within(rowOf('Remove me')).getByRole('button', { name: 'Remove from history' }));
    expect(mockDeleteChatSession).not.toHaveBeenCalled();         // asks first
    await confirmRemoval();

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
    expect(mockGetChatSession).not.toHaveBeenCalled();           // the row did not open
  });
});

describe('Load more after a delete', () => {
  it('asks for the next page by what was fetched, not by the shrunken local list', async () => {
    mockGetChatSessionHistory.mockResolvedValueOnce({
      total: 22, skip: 0, limit: 20,
      sessions: Array.from({ length: 20 }, (_, i) => session({ session_id: `s-${i}`, title: `Conversation ${i}` })),
    });
    render(<ConversationHistorySection searchQuery="" />);
    await screen.findByText('Conversation 0');

    fireEvent.click(within(rowOf('Conversation 0')).getByText('', { selector: 'button[aria-label="Remove from history"]' }));
    await confirmRemoval();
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

describe('delete confirmation dialog', () => {
  it('Cancel (and Escape) keep the conversation and delete nothing', async () => {
    history([session({ session_id: 'a', title: 'Keep me' })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();

    fireEvent.click(screen.getByRole('button', { name: 'Remove from history' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove from history' }));
    fireEvent.keyDown(await screen.findByRole('alertdialog'), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    expect(mockDeleteChatSession).not.toHaveBeenCalled();
    expect(screen.getByText('Keep me')).toBeInTheDocument();
  });

  it('names the conversation being removed', async () => {
    history([session({ title: 'Billing question' })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    fireEvent.click(screen.getByRole('button', { name: 'Remove from history' }));
    expect(within(await screen.findByRole('alertdialog')).getByText(/Billing question/)).toBeInTheDocument();
  });

  it('keeps the row and shows an error toast if the delete fails', async () => {
    mockDeleteChatSession.mockRejectedValue(new Error('Server said no'));
    history([session({ title: 'Stays' })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    fireEvent.click(screen.getByRole('button', { name: 'Remove from history' }));
    await confirmRemoval();
    await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Server said no'));
    expect(screen.getByText('Stays')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('filters and sorting', () => {
  const NOW = new Date('2026-10-20T15:00:00Z');
  const iso = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    history([
      session({ session_id: 'old', title: 'Old chat', updated_at: iso(30) }),
      session({ session_id: 'today', title: 'Today chat', updated_at: iso(0.01) }),
      session({ session_id: 'week', title: 'Week chat', updated_at: iso(4) }),
    ]);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const titles = () => Array.from(document.querySelectorAll('li p.truncate.font-semibold')).map((e) => e.textContent);
  const pick = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('lists every conversation, newest first, by default', async () => {
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    expect(titles()).toEqual(['Today chat', 'Week chat', 'Old chat']);
    expect(screen.getByRole('button', { name: 'All Conversations' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('Today, Recent and Older each show the right conversations', async () => {
    render(<ConversationHistorySection searchQuery="" />);
    await heading();

    pick('Today');
    expect(titles()).toEqual(['Today chat']);
    pick('Recent');
    expect(titles()).toEqual(['Today chat', 'Week chat']);
    pick('Older');
    expect(titles()).toEqual(['Old chat']);
    pick('All Conversations');
    expect(titles()).toHaveLength(3);
  });

  it('Oldest First reverses the order', async () => {
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    fireEvent.change(screen.getByLabelText('Sort conversations'), { target: { value: 'oldest' } });
    expect(titles()).toEqual(['Old chat', 'Week chat', 'Today chat']);
  });

  it('filters combine with the search', async () => {
    render(<ConversationHistorySection searchQuery="chat" />);
    await heading();
    pick('Older');
    expect(titles()).toEqual(['Old chat']);
  });

  it('Clear filters appears only when something is applied, and resets filter, sort and the search box', async () => {
    const onClearSearch = vi.fn();
    render(<ConversationHistorySection searchQuery="" onClearSearch={onClearSearch} />);
    await heading();
    expect(screen.queryByRole('button', { name: /Clear filters/ })).not.toBeInTheDocument();

    pick('Older');
    fireEvent.change(screen.getByLabelText('Sort conversations'), { target: { value: 'oldest' } });
    fireEvent.click(screen.getByRole('button', { name: /Clear filters/ }));

    expect(screen.getByRole('button', { name: 'All Conversations' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Sort conversations')).toHaveValue('newest');
    expect(onClearSearch).toHaveBeenCalled();
    expect(titles()).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /Clear filters/ })).not.toBeInTheDocument();
  });

  it('a filter with no matches says so and offers Clear filters', async () => {
    history([session({ session_id: 'old', title: 'Old chat', updated_at: iso(30) })]);
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    pick('Today');
    expect(screen.getByRole('heading', { name: 'No conversations match this filter' })).toBeInTheDocument();
    const clears = screen.getAllByRole('button', { name: /Clear filters/ });
    fireEvent.click(clears[clears.length - 1]);
    expect(screen.getByText('Old chat')).toBeInTheDocument();
  });

  it('the filter bar is not shown when there is nothing to filter', async () => {
    history([]);
    render(<ConversationHistorySection searchQuery="" />);
    await screen.findByRole('heading', { name: 'No conversations yet' });
    expect(screen.queryByRole('group', { name: 'Filter conversations' })).not.toBeInTheDocument();
  });
});

describe('conversation view', () => {
  const open = async (overrides: Partial<Record<string, unknown>> = {}) => {
    history([session({ session_id: 'sess-1' })]);
    mockGetChatSession.mockResolvedValue(detailOf(overrides));
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    fireEvent.click(screen.getByText('You can reset it from the login page.'));
    await screen.findByRole('list', { name: 'Conversation messages' });
  };

  it('shows every message in its original order, with a timestamp each', async () => {
    await open();
    const items = within(screen.getByRole('list', { name: 'Conversation messages' })).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('How do I reset my password?');
    expect(items[1]).toHaveTextContent('Open Forgot password on the login page.');
    expect(items[2]).toHaveTextContent('Thanks');
    items.forEach((item) => expect(item).toHaveTextContent(/Oct 10, 2026, \d{1,2}:\d{2} [AP]M/));
  });

  it('tells who said what, and renders markdown as plain readable text', async () => {
    await open();
    const items = within(screen.getByRole('list', { name: 'Conversation messages' })).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('You,');
    expect(items[1]).toHaveTextContent('CareerBot,');
    expect(items[1].querySelector('strong')).toHaveTextContent('Forgot password');
    expect(items[1]).not.toHaveTextContent('**');
    expect(items[1]).not.toHaveTextContent('action:login');
    expect(items[1].querySelector('a')).toBeNull();
  });

  it('shows the title, status and dates in the header', async () => {
    await open();
    expect(screen.getByRole('heading', { name: 'How do I reset my password?' })).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText(/Started Oct 10, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Last activity Oct 12, 2026/)).toBeInTheDocument();
  });

  it('Continue conversation hands off to the chat with that session', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Continue conversation' }));
    expect(window.location.href).toBe('/dashboard?chat_session=sess-1');
  });

  it('Back returns to the list', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Chat History' }));
    expect(await screen.findByRole('heading', { name: 'Chat History' })).toBeInTheDocument();
    expect(screen.getByText('How do I reset my password?')).toBeInTheDocument();
  });

  it('deleting from the conversation view asks first, then returns to the list without it', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Remove from history' }));
    await confirmRemoval();
    await waitFor(() => expect(mockDeleteChatSession).toHaveBeenCalledWith('sess-1'));
    expect(await screen.findByRole('heading', { name: 'No conversations yet' })).toBeInTheDocument();
  });

  it('shows a loading state, then an error with Try again if it cannot be loaded', async () => {
    history([session({ session_id: 'sess-1' })]);
    mockGetChatSession.mockRejectedValueOnce(new Error('Could not load that one'));
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    fireEvent.click(screen.getByText('You can reset it from the login page.'));

    expect(await screen.findByText('Could not load that one')).toBeInTheDocument();
    mockGetChatSession.mockResolvedValueOnce(detailOf());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('list', { name: 'Conversation messages' })).toBeInTheDocument();
  });

  it('says so when a conversation has no messages', async () => {
    history([session({ session_id: 'sess-1' })]);
    mockGetChatSession.mockResolvedValue(detailOf({ messages: [] }));
    render(<ConversationHistorySection searchQuery="" />);
    await heading();
    fireEvent.click(screen.getByText('You can reset it from the login page.'));
    expect(await screen.findByText('This conversation has no messages.')).toBeInTheDocument();
  });
});

describe('loading and error states of the list', () => {
  it('shows a loading state while the history is fetched', async () => {
    let resolve: (v: unknown) => void = () => {};
    mockGetChatSessionHistory.mockReturnValue(new Promise((r) => { resolve = r; }));
    render(<ConversationHistorySection searchQuery="" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading conversations');
    await act(async () => {
      resolve({ total: 0, skip: 0, limit: 20, sessions: [] });
    });
    expect(await screen.findByRole('heading', { name: 'No conversations yet' })).toBeInTheDocument();
  });

  it('offers Try again after a failure, and loads the list on retry', async () => {
    mockGetChatSessionHistory.mockRejectedValueOnce(new Error('Backend is unreachable'));
    render(<ConversationHistorySection searchQuery="" />);
    expect(await screen.findByText('Backend is unreachable')).toBeInTheDocument();

    history([session({ title: 'Back again' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Back again')).toBeInTheDocument();
  });
});
