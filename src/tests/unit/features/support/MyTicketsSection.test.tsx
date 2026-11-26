/**
 * My Tickets section of the user dashboard: summary cards that filter, the
 * filter bar, pagination, and the View Details dialog (progress timeline and
 * support conversation), all driven by the existing ticket APIs.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const mockGetSupportTickets = vi.fn();
const mockGetTicketDetails = vi.fn();
vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  getSupportTickets: (...args: unknown[]) => mockGetSupportTickets(...args),
  getTicketDetails: (...args: unknown[]) => mockGetTicketDetails(...args),
  cancelTicket: vi.fn(),
  openOrDownloadTicketAttachment: vi.fn(),
}));

import MyTicketsSection from '@/app/(user)/dashboard/support-history/_components/MyTicketsSection';

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();

const ticket = (overrides: Partial<Record<string, unknown>> = {}) => ({
  ticket_id: 'CB-00001',
  subject: 'Resume not downloading',
  description: 'The download button does nothing.',
  affected_feature: 'resume_builder',
  status: 'open',
  priority: 'normal',
  user_email: 'alice@example.com',
  created_at: daysAgo(1),
  updated_at: daysAgo(1),
  attachments: [],
  ...overrides,
});

const listOf = (tickets: unknown[]) =>
  mockGetSupportTickets.mockResolvedValue({ data: tickets, page: 1, limit: 50, total_records: tickets.length, total_pages: 1 });

const card = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label}\\s*\\d+$`) });
const table = () => screen.findByRole('table');
// jsdom applies no breakpoints, so the table row and the mobile card both render a button; use the table's
const viewDetails = (id: string) => screen.getAllByRole('button', { name: `View details for ${id}` })[0];
const status = () => screen.getByLabelText('Filter tickets by status') as HTMLSelectElement;

beforeEach(() => {
  mockGetSupportTickets.mockReset();
  mockGetTicketDetails.mockReset();
});

describe('summary cards', () => {
  it('filter the table to their status, show it as pressed, and undo on a second click', async () => {
    listOf([
      ticket({ ticket_id: 'CB-1', subject: 'Open one', status: 'open' }),
      ticket({ ticket_id: 'CB-2', subject: 'Working one', status: 'in_progress' }),
      ticket({ ticket_id: 'CB-3', subject: 'Done one', status: 'resolved' }),
    ]);
    render(<MyTicketsSection searchQuery="" />);
    const t = await table();

    fireEvent.click(card('In Progress'));
    expect(card('In Progress')).toHaveAttribute('aria-pressed', 'true');
    expect(status().value).toBe('in_progress');
    expect(within(t).getByText('Working one')).toBeInTheDocument();
    expect(within(t).queryByText('Open one')).not.toBeInTheDocument();

    fireEvent.click(card('In Progress'));
    expect(card('In Progress')).toHaveAttribute('aria-pressed', 'false');
    expect(within(t).getByText('Open one')).toBeInTheDocument();
  });

  it('Total Tickets clears a status filter', async () => {
    listOf([ticket({ ticket_id: 'CB-1', subject: 'Open one' }), ticket({ ticket_id: 'CB-2', subject: 'Done one', status: 'resolved' })]);
    render(<MyTicketsSection searchQuery="" />);
    const t = await table();
    fireEvent.click(card('Resolved'));
    expect(within(t).queryByText('Open one')).not.toBeInTheDocument();
    fireEvent.click(card('Total Tickets'));
    expect(status().value).toBe('all');
    expect(within(t).getByText('Open one')).toBeInTheDocument();
  });

  it('highlight the selected card, starting with Total Tickets, and move the highlight with the selection', async () => {
    listOf([ticket({ ticket_id: 'CB-1' }), ticket({ ticket_id: 'CB-2', status: 'in_progress' })]);
    render(<MyTicketsSection searchQuery="" />);
    await table();
    // the exact class: every card also has a focus-visible:ring-2 class
    const highlighted = (el: HTMLElement) => el.className.split(/\s+/).includes('ring-2');

    expect(card('Total Tickets')).toHaveAttribute('aria-pressed', 'true');
    expect(highlighted(card('Total Tickets'))).toBe(true);
    expect(highlighted(card('Open'))).toBe(false);

    fireEvent.click(card('Open'));
    expect(card('Open')).toHaveAttribute('aria-pressed', 'true');
    expect(highlighted(card('Open'))).toBe(true);
    expect(card('Total Tickets')).toHaveAttribute('aria-pressed', 'false');
    expect(highlighted(card('Total Tickets'))).toBe(false);

    // The dropdown drives the same selection
    fireEvent.change(status(), { target: { value: 'in_progress' } });
    expect(highlighted(card('In Progress'))).toBe(true);
    expect(highlighted(card('Open'))).toBe(false);
  });

  it('have no arrow icon', async () => {
    listOf([ticket()]);
    render(<MyTicketsSection searchQuery="" />);
    await table();
    for (const label of ['Total Tickets', 'Open', 'In Progress', 'Resolved']) {
      // the only icon is the round status icon on the left
      expect(card(label).querySelectorAll('svg')).toHaveLength(1);
    }
  });

  it('keep counting every ticket while the table is filtered', async () => {
    listOf([ticket({ ticket_id: 'CB-1' }), ticket({ ticket_id: 'CB-2', status: 'resolved' })]);
    render(<MyTicketsSection searchQuery="CB-2" />);
    await table();
    expect(card('Total Tickets')).toHaveTextContent(/2$/);
  });
});

describe('filter bar', () => {
  it('filters by priority', async () => {
    listOf([
      ticket({ ticket_id: 'CB-1', subject: 'Urgent one', priority: 'urgent' }),
      ticket({ ticket_id: 'CB-2', subject: 'Normal one', priority: 'normal' }),
    ]);
    render(<MyTicketsSection searchQuery="" />);
    const t = await table();
    fireEvent.change(screen.getByLabelText('Filter tickets by priority'), { target: { value: 'urgent' } });
    expect(within(t).getByText('Urgent one')).toBeInTheDocument();
    expect(within(t).queryByText('Normal one')).not.toBeInTheDocument();
  });

  it('offers only the categories the user actually has tickets in, and filters by one', async () => {
    listOf([
      ticket({ ticket_id: 'CB-1', subject: 'Resume one', affected_feature: 'resume_builder' }),
      ticket({ ticket_id: 'CB-2', subject: 'Payment one', affected_feature: 'payments' }),
      ticket({ ticket_id: 'CB-3', subject: 'Resume two', affected_feature: 'resume_builder' }),
    ]);
    render(<MyTicketsSection searchQuery="" />);
    const t = await table();
    const select = screen.getByLabelText('Filter tickets by category') as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['all', 'payments', 'resume_builder']);

    fireEvent.change(select, { target: { value: 'payments' } });
    expect(within(t).getByText('Payment one')).toBeInTheDocument();
    expect(within(t).queryByText('Resume one')).not.toBeInTheDocument();
  });

  it('filters by when the ticket was created', async () => {
    listOf([
      ticket({ ticket_id: 'CB-1', subject: 'Recent one', created_at: daysAgo(2) }),
      ticket({ ticket_id: 'CB-2', subject: 'Month old one', created_at: daysAgo(20) }),
      ticket({ ticket_id: 'CB-3', subject: 'Ancient one', created_at: daysAgo(200) }),
    ]);
    render(<MyTicketsSection searchQuery="" />);
    const t = await table();
    const range = screen.getByLabelText('Filter tickets by date range');

    fireEvent.change(range, { target: { value: '7' } });
    expect(within(t).getByText('Recent one')).toBeInTheDocument();
    expect(within(t).queryByText('Month old one')).not.toBeInTheDocument();

    fireEvent.change(range, { target: { value: '30' } });
    expect(within(t).getByText('Month old one')).toBeInTheDocument();
    expect(within(t).queryByText('Ancient one')).not.toBeInTheDocument();
  });

  it('combines filters, and Clear Filters resets them and the search', async () => {
    listOf([
      ticket({ ticket_id: 'CB-1', subject: 'Match', priority: 'urgent', status: 'open' }),
      ticket({ ticket_id: 'CB-2', subject: 'Other', priority: 'normal', status: 'open' }),
    ]);
    const onClearSearch = vi.fn();
    render(<MyTicketsSection searchQuery="" onClearSearch={onClearSearch} />);
    const t = await table();
    const clear = screen.getByRole('button', { name: /Clear Filters/ });
    expect(clear).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Filter tickets by priority'), { target: { value: 'urgent' } });
    fireEvent.change(status(), { target: { value: 'open' } });
    expect(within(t).queryByText('Other')).not.toBeInTheDocument();
    expect(clear).toBeEnabled();

    fireEvent.click(clear);
    expect(status().value).toBe('all');
    expect((screen.getByLabelText('Filter tickets by priority') as HTMLSelectElement).value).toBe('all');
    expect(within(t).getByText('Other')).toBeInTheDocument();
    expect(onClearSearch).toHaveBeenCalled();
  });

  it('enables Clear Filters when only a search is active', async () => {
    listOf([ticket()]);
    render(<MyTicketsSection searchQuery="resume" />);
    await table();
    expect(screen.getByRole('button', { name: /Clear Filters/ })).toBeEnabled();
  });

  it('says nothing matches, offering Clear Filters, instead of an empty table', async () => {
    listOf([ticket({ priority: 'normal' })]);
    render(<MyTicketsSection searchQuery="" />);
    await table();
    fireEvent.change(screen.getByLabelText('Filter tickets by priority'), { target: { value: 'urgent' } });
    expect(screen.getByText('No tickets match your search/filter')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the no-tickets message for an account with none', async () => {
    listOf([]);
    render(<MyTicketsSection searchQuery="" />);
    expect(await screen.findByText('No tickets yet')).toBeInTheDocument();
  });
});

describe('pagination', () => {
  const twelve = () =>
    Array.from({ length: 12 }, (_, i) => ticket({ ticket_id: `CB-${String(i + 1).padStart(5, '0')}`, subject: `Subject ${i + 1}` }));

  it('shows 10 per page with a range summary, and moves between pages', async () => {
    listOf(twelve());
    render(<MyTicketsSection searchQuery="" />);
    const t = await table();
    expect(screen.getByText('Showing 1–10 of 12 tickets')).toBeInTheDocument();
    expect(within(t).getByText('Subject 10')).toBeInTheDocument();
    expect(within(t).queryByText('Subject 11')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Showing 11–12 of 12 tickets')).toBeInTheDocument();
    expect(within(t).getByText('Subject 11')).toBeInTheDocument();
    expect(within(t).queryByText('Subject 1')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Page 1' }));
    expect(screen.getByText('Showing 1–10 of 12 tickets')).toBeInTheDocument();
  });

  it('a larger page size shows everything on one page and hides the page buttons', async () => {
    listOf(twelve());
    render(<MyTicketsSection searchQuery="" />);
    await table();
    fireEvent.change(screen.getByLabelText('Tickets per page'), { target: { value: '20' } });
    expect(screen.getByText('Showing 1–12 of 12 tickets')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument();
  });

  it('returns to page 1 when a filter changes, instead of landing on a page that no longer exists', async () => {
    listOf(twelve());
    render(<MyTicketsSection searchQuery="" />);
    await table();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Showing 11–12 of 12 tickets')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter tickets by priority'), { target: { value: 'normal' } });
    expect(screen.getByText('Showing 1–10 of 12 tickets')).toBeInTheDocument();
  });

  it('says "1 ticket" for a single result', async () => {
    listOf([ticket()]);
    render(<MyTicketsSection searchQuery="" />);
    await table();
    expect(screen.getByText('Showing 1–1 of 1 ticket')).toBeInTheDocument();
  });
});

describe('View Details', () => {
  it('opens the ticket from its button -- once, even though the row is clickable too', async () => {
    listOf([ticket({ ticket_id: 'CB-1' })]);
    mockGetTicketDetails.mockResolvedValue(ticket({ ticket_id: 'CB-1' }));
    render(<MyTicketsSection searchQuery="" />);
    await table();

    fireEvent.click(viewDetails('CB-1'));
    expect(await screen.findByRole('dialog')).toHaveAccessibleName('Ticket CB-1');
    expect(mockGetTicketDetails).toHaveBeenCalledTimes(1);
    expect(mockGetTicketDetails).toHaveBeenCalledWith('CB-1');
  });
});

describe('ticket details -- progress and conversation', () => {
  const open = async (detail: Record<string, unknown>) => {
    listOf([ticket({ ticket_id: 'CB-1' })]);
    mockGetTicketDetails.mockResolvedValue(ticket({ ticket_id: 'CB-1', ...detail }));
    render(<MyTicketsSection searchQuery="" />);
    await table();
    fireEvent.click(viewDetails('CB-1'));
    return within(await screen.findByRole('dialog'));
  };

  it('shows the progress timeline with the current step marked', async () => {
    const dialog = await open({ status: 'in_progress' });
    const steps = await dialog.findByRole('list', { name: 'Ticket progress' });
    const items = within(steps).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Ticket submitted'),
      expect.stringContaining('Support is working on it'),
      expect.stringContaining('Resolved'),
    ]);
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[0]).not.toHaveAttribute('aria-current');
  });

  it('shows the real resolved time and never a made-up time for the skipped step', async () => {
    const dialog = await open({ status: 'resolved', resolved_at: '2026-11-03T12:00:00Z' });
    const items = within(await dialog.findByRole('list', { name: 'Ticket progress' })).getAllByRole('listitem');
    expect(items[2]).toHaveTextContent(/Nov 3, 2026/);
    expect(items[1]).toHaveTextContent(/^Support is working on it$/);
  });

  it('shows a cancelled ticket as cancelled', async () => {
    const dialog = await open({ status: 'cancelled' });
    const items = within(await dialog.findByRole('list', { name: 'Ticket progress' })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveTextContent('Ticket cancelled');
  });

  it('shows support replies and your own, oldest first, without exposing a staff login or internal notes', async () => {
    const dialog = await open({
      status: 'in_progress',
      replies: [
        { message: 'We are looking into it.', author: 'agent.rao@careerbot.test', created_at: '2026-11-02T12:00:00Z', internal: false },
        { message: 'INTERNAL: customer is on a trial', author: 'agent.rao@careerbot.test', created_at: '2026-11-02T12:30:00Z', internal: true },
        { message: 'Thanks, it still fails.', author: 'customer', created_at: '2026-11-03T12:00:00Z', internal: false },
      ],
    });
    const conversation = within(await dialog.findByRole('region', { name: 'Conversation' }));
    const messages = conversation.getAllByRole('listitem');
    expect(messages).toHaveLength(2);
    expect(messages[0]).toHaveTextContent('Support Team');
    expect(messages[0]).toHaveTextContent('We are looking into it.');
    expect(messages[1]).toHaveTextContent('You');
    expect(messages[1]).toHaveTextContent('Thanks, it still fails.');
    expect(screen.queryByText(/INTERNAL/)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('agent.rao@careerbot.test');
  });

  it('renders a reply as text, never as markup', async () => {
    const dialog = await open({ replies: [{ message: '<img src=x onerror=alert(1)>', author: 'staff@x.com', created_at: '2026-11-02T12:00:00Z' }] });
    const conversation = await dialog.findByRole('region', { name: 'Conversation' });
    expect(conversation.querySelector('img')).toBeNull();
    expect(conversation).toHaveTextContent('<img src=x onerror=alert(1)>');
  });

  it('says there are no replies yet when support has not responded', async () => {
    const dialog = await open({ replies: [] });
    expect(await dialog.findByText(/No replies from our support team yet/)).toBeInTheDocument();
  });

  it('copes with a ticket that has no replies field at all', async () => {
    const dialog = await open({});
    await waitFor(() => expect(dialog.getByText(/No replies from our support team yet/)).toBeInTheDocument());
  });
});
