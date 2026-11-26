import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'

const api = vi.hoisted(() => ({
  getTicketDetails: vi.fn(),
  assignTicket: vi.fn(),
  updateTicketStatus: vi.fn(),
  updateTicketPriority: vi.fn(),
  sendTicketReply: vi.fn(),
  resolveTicket: vi.fn(),
  closeTicket: vi.fn(),
  downloadTicketAttachment: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))

vi.mock('sonner', () => ({ toast }))
vi.mock('@/modules/foundation/logger/logger', () => ({ logger: { error: vi.fn(), info: vi.fn() }, default: { error: vi.fn(), info: vi.fn() } }))
vi.mock('@/modules/b2c/admin/api/adminTicketApi', async () => {
  const actual = await vi.importActual<typeof import('@/modules/b2c/admin/api/adminTicketApi')>('@/modules/b2c/admin/api/adminTicketApi').catch(() => ({}))
  return {
    ...actual,
    ...api,
    getApiErrorMessage: (e: { response?: { data?: { detail?: string } } }, fallback: string) =>
      e?.response?.data?.detail ?? fallback,
  }
})

import TicketDetailDrawer from './TicketDetailDrawer'

const staff = [
  { id: '1', email: 'alice@example.com', full_name: 'Alice', role: 'support' },
  { id: '2', email: 'bob@example.com', full_name: 'Bob', role: 'admin' },
]
const ticket = {
  ticket_id: 'CB-00001', subject: 'Cannot pay', description: 'Payment failed', category: 'payments',
  priority: 'normal', status: 'open', requester_name: 'Sam', requester_email: 'sam@example.com',
  requester_type: 'student', assigned_to: undefined, created_at: '2026-10-20T10:00:00Z',
  updated_at: '2026-10-20T10:00:00Z', replies: [], activity_log: [], attachment_count: 0,
}

// The staff picker is a searchable combobox: open it, then choose the person
const pickStaff = (name: string) => {
  fireEvent.focus(screen.getByPlaceholderText(/Search staff/))
  fireEvent.mouseDown(within(screen.getByRole('listbox')).getByRole('option', { name: new RegExp(name) }))
}

// Query inside one drawer section. A ByRole query with a name reads the style of each candidate
// (and of its contents when the name comes from its text), which jsdom resolves through all its
// ancestors; jsdom 23.2 matches its whole default stylesheet for each element not yet in its
// style cache (about 50-150 ms apiece on the CI host), and changes to the rendered DOM empty that
// cache. Naming every button and every <option> of the drawer took the assign tests past their
// timeout on the loaded runner.
const inSection = (title: string) => within(screen.getByText(title, { selector: 'h3' }).closest('section')!)

// The page passes the signed-in admin once getCurrentAdmin resolves; assigning needs it (fails closed without)
const admin = { email: 'bob@example.com', role: 'admin' }

const renderDrawer = (onChanged = vi.fn()) => {
  render(<TicketDetailDrawer ticketId="CB-00001" staff={staff} currentAdmin={admin} onClose={vi.fn()} onChanged={onChanged} />)
  return onChanged
}

describe('TicketDetailDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getTicketDetails.mockResolvedValue({ ...ticket })
    Object.values(api).forEach((fn) => fn !== api.getTicketDetails && fn.mockResolvedValue(undefined))
  })

  it("shows the screenshot the requester uploaded, fetched for this ticket", async () => {
    URL.createObjectURL = vi.fn(() => 'blob:shot')
    URL.revokeObjectURL = vi.fn()
    api.downloadTicketAttachment.mockResolvedValue(new Blob(['x'], { type: 'image/png' }))
    api.getTicketDetails.mockResolvedValue({
      ...ticket, attachment_count: 1,
      attachments: [{ attachment_id: 'a1', filename: 'error.png', content_type: 'image/png', size: 100, scan_clean: true }],
    })
    renderDrawer()
    // Wait for the fetch first: a findBy that misses prints the whole drawer into its error on every try
    await waitFor(() => expect(api.downloadTicketAttachment).toHaveBeenCalledWith('CB-00001', 'a1'), { timeout: 5000 })
    expect(await screen.findByAltText('error.png', {}, { timeout: 5000 })).toHaveAttribute('src', 'blob:shot')
    expect(screen.getByText('Attachments (1)')).toBeInTheDocument()
    expect(api.downloadTicketAttachment).toHaveBeenCalledWith('CB-00001', 'a1')
  }, 150_000) // the first test in this file pays the drawer's first render; its own waits allow 5 s each

  it('loads and shows the ticket', async () => {
    renderDrawer()
    expect(await screen.findByText('Payment failed')).toBeInTheDocument()
    expect(api.getTicketDetails).toHaveBeenCalledWith('CB-00001')
  })

  it('shows an error with retry when loading fails', async () => {
    api.getTicketDetails.mockRejectedValueOnce(new Error('boom'))
    renderDrawer()
    expect(await screen.findByText('Failed to load ticket details')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Retry'))
    expect(await screen.findByText('Payment failed')).toBeInTheDocument()
  })

  it('assigns a staff member, toasts, and asks the page to refresh', async () => {
    const onChanged = renderDrawer()
    await screen.findByText('Payment failed')
    pickStaff('Alice')
    fireEvent.click(inSection('Manage').getByRole('button', { name: 'Assign' }))
    // An Open ticket defaults to "Move to In Progress". The assign API has no status
    // field (it ignored set_status), so the move is a second call to the status endpoint.
    await waitFor(() => expect(api.assignTicket).toHaveBeenCalledWith('CB-00001', 'alice@example.com', { reason: undefined }))
    await waitFor(() => expect(api.updateTicketStatus).toHaveBeenCalledWith('CB-00001', 'in_progress'))
    expect(api.assignTicket.mock.invocationCallOrder[0]).toBeLessThan(api.updateTicketStatus.mock.invocationCallOrder[0])
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ticket assigned'))
    expect(onChanged).toHaveBeenCalledTimes(1)
  }, 450_000) // first role-query test in this file, longest flow: 3-5 s alone, up to 28 s at host load 36-53 and 35 s at 47-60

  it('does not reopen a ticket that someone else resolved while the drawer was open', async () => {
    renderDrawer() // shows the ticket as Open, so "Move to In Progress" is ticked
    await screen.findByText('Payment failed')
    api.getTicketDetails.mockResolvedValue({ ...ticket, status: 'resolved' }) // what the server has now
    pickStaff('Alice')
    fireEvent.click(inSection('Manage').getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('Assigned, but the status was not changed: the ticket is now Resolved'))
    expect(api.assignTicket).toHaveBeenCalledTimes(1)
    expect(api.updateTicketStatus).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  }, 150_000) // pick + assign (+ status) + reload; ~4.5 s alone on a loaded host

  it('counts a ticket that is already In Progress as moved: no second status write, no warning', async () => {
    renderDrawer()
    await screen.findByText('Payment failed')
    api.getTicketDetails.mockResolvedValue({ ...ticket, status: 'in_progress' }) // someone moved it meanwhile
    pickStaff('Alice')
    fireEvent.click(inSection('Manage').getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ticket assigned'))
    expect(api.updateTicketStatus).not.toHaveBeenCalled()
    expect(toast.warning).not.toHaveBeenCalled()
  }, 150_000) // pick + assign (+ status) + reload; ~4.5 s alone on a loaded host

  it('when re-reading the ticket fails after the assignment saved: warns, still refreshes, and resets the form', async () => {
    const onChanged = renderDrawer()
    await screen.findByText('Payment failed')
    api.getTicketDetails
      .mockRejectedValueOnce({ response: { status: 500, data: { detail: 'Failed to retrieve ticket details' } } }) // the re-read
      .mockResolvedValue({ ...ticket, assigned_to: 'alice@example.com' }) // the reload
    pickStaff('Alice')
    fireEvent.change(screen.getByLabelText(/Assignment note/), { target: { value: 'call them' } })
    fireEvent.click(inSection('Manage').getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('Assigned, but the status was not changed: Failed to retrieve ticket details'))
    expect(api.updateTicketStatus).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
    expect(onChanged).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(api.getTicketDetails).toHaveBeenCalledTimes(3)) // first load, re-read, reload
    await waitFor(() => expect(screen.getByLabelText(/Assignment note/)).toHaveValue('')) // assign returned true
  }, 150_000) // pick + assign (+ status) + reload; ~4.5 s alone on a loaded host

  it('does not try to move the status when the assignment itself failed', async () => {
    api.assignTicket.mockRejectedValueOnce({ response: { status: 400, data: { detail: "'alice@example.com' is not an active staff member" } } })
    renderDrawer()
    await screen.findByText('Payment failed')
    pickStaff('Alice')
    fireEvent.click(inSection('Manage').getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("'alice@example.com' is not an active staff member"))
    expect(api.updateTicketStatus).not.toHaveBeenCalled()
  }, 150_000) // pick + assign (+ status) + reload; ~4.5 s alone on a loaded host

  it('does not change the status when "Move to In Progress" is unchecked, and sends the note', async () => {
    renderDrawer()
    await screen.findByText('Payment failed')
    pickStaff('Alice')
    fireEvent.click(screen.getByLabelText(/Move to In Progress/))
    fireEvent.change(screen.getByLabelText(/Assignment note/), { target: { value: '  Customer is waiting  ' } })
    fireEvent.click(inSection('Manage').getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(api.assignTicket).toHaveBeenCalledWith('CB-00001', 'alice@example.com', { reason: 'Customer is waiting' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ticket assigned'))
    expect(api.updateTicketStatus).not.toHaveBeenCalled()
  }, 150_000) // pick + assign (+ status) + reload; ~4.5 s alone on a loaded host

  it('warns, and does not claim success, when the assignment saved but the status did not move', async () => {
    // careerbot-api's assign response: { success, message } and nothing else
    api.assignTicket.mockResolvedValueOnce({ success: true, message: 'Ticket assigned to alice@example.com' })
    api.updateTicketStatus.mockRejectedValueOnce({ response: { status: 500, data: { detail: 'Failed to update ticket status' } } })
    const onChanged = renderDrawer()
    await screen.findByText('Payment failed')
    pickStaff('Alice')
    fireEvent.click(inSection('Manage').getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('Assigned, but the status was not changed: Failed to update ticket status'))
    expect(toast.success).not.toHaveBeenCalled()
    expect(onChanged).toHaveBeenCalledTimes(1) // the assignment did save
    await waitFor(() => expect(screen.getByLabelText(/Assignment note/)).toBeEnabled())
  }, 150_000) // pick + assign (+ status) + reload; ~4.5 s alone on a loaded host

  it('says nothing about notifying the assignee: the API does not report it', async () => {
    api.assignTicket.mockResolvedValueOnce({ success: true, message: 'Ticket assigned to alice@example.com' })
    renderDrawer()
    await screen.findByText('Payment failed')
    pickStaff('Alice')
    fireEvent.click(inSection('Manage').getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ticket assigned'))
    expect(toast.info).not.toHaveBeenCalled()
    expect(toast.warning).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  }, 150_000) // pick + assign (+ status) + reload; ~4.5 s alone on a loaded host

  // NEEDS-BACKEND: careerbot-api does not return notified / notification_created yet.
  // This pins what the drawer does once it does.
  it('once the API reports notification results: tells the admin when the new assignee could not be notified, without calling it a failure', async () => {
    api.assignTicket.mockResolvedValueOnce({
      success: true, message: 'ok', notified: false, notification_created: false,
    })
    renderDrawer()
    await screen.findByText('Payment failed')
    pickStaff('Alice')
    fireEvent.click(inSection('Manage').getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Ticket assigned'))
    expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('could not be notified'))
    expect(toast.error).not.toHaveBeenCalled()
  }, 150_000) // pick + assign (+ status) + reload; ~4.5 s alone on a loaded host

  it('shows the activity timeline in plain words with names, not raw action keys', async () => {
    api.getTicketDetails.mockResolvedValue({
      ...ticket, assigned_to: 'bob@example.com',
      activity_log: [
        { timestamp: '2026-10-20T10:00:00Z', action: 'assigned', field: 'assigned_to', old_value: 'alice@example.com', new_value: 'bob@example.com', changed_by: 'bob@example.com', reason: 'Alice is out' },
        { timestamp: '2026-10-20T10:01:00Z', action: 'status_changed', field: 'status', old_value: 'open', new_value: 'in_progress', changed_by: 'alice@example.com' },
        { timestamp: '2026-10-20T10:02:00Z', action: 'escalated', field: 'escalation', new_value: 'technical_team', changed_by: 'bob@example.com', reason: 'Gateway bug' },
      ],
    })
    renderDrawer()
    expect(await screen.findByText('Reassigned from Alice to Bob')).toBeInTheDocument()
    expect(screen.getByText('Status changed from Open to In Progress')).toBeInTheDocument()
    expect(screen.getByText('Escalated to technical team')).toBeInTheDocument() // develop2 showed the target too
    expect(screen.getByText('Note: Alice is out')).toBeInTheDocument()
    expect(screen.queryByText(/status changed \(/i)).not.toBeInTheDocument()
  })

  it('updates status and priority', async () => {
    const onChanged = renderDrawer()
    await screen.findByText('Payment failed')
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'waiting_user' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Update' })[0])
    await waitFor(() => expect(api.updateTicketStatus).toHaveBeenCalledWith('CB-00001', 'waiting_user'))
    // The status write, its onChanged and the drawer reload must finish (busy
    // cleared) before the priority step; otherwise the controls are still
    // disabled and the reload can reset the picked priority.
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByLabelText('Priority')).not.toBeDisabled())
    fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'urgent' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Update' })[1])
    await waitFor(() => expect(api.updateTicketPriority).toHaveBeenCalledWith('CB-00001', 'urgent'))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2))
  }, 150_000) // two full write + reload cycles; ~2.5-3.7 s alone on a loaded host, over 5 s on CI

  it('does not offer Cancelled as a status', async () => {
    renderDrawer()
    await screen.findByText('Payment failed')
    expect(screen.queryByRole('option', { name: /cancel/i })).toBeNull()
  })

  it('does not offer Resolved or Closed in the status dropdown (they need a summary or reason)', async () => {
    renderDrawer()
    await screen.findByText('Payment failed')
    const options = Array.from((screen.getByLabelText('Status') as HTMLSelectElement).options).map((o) => o.value)
    expect(options).toEqual(['open', 'in_progress', 'waiting_user'])
  })

  it('shows a resolved ticket\'s current status and can still reopen it from the dropdown', async () => {
    api.getTicketDetails.mockResolvedValue({ ...ticket, status: 'resolved' })
    renderDrawer()
    await screen.findByText('Payment failed')
    const select = screen.getByLabelText('Status') as HTMLSelectElement
    expect(select.value).toBe('resolved')
    fireEvent.change(select, { target: { value: 'open' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Update' })[0])
    await waitFor(() => expect(api.updateTicketStatus).toHaveBeenCalledWith('CB-00001', 'open'))
  })

  it.each([
    ['status', async () => {
      fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'in_progress' } })
      fireEvent.click(screen.getAllByRole('button', { name: 'Update' })[0])
    }, () => api.updateTicketStatus],
    ['resolve', async () => {
      fireEvent.change(screen.getByPlaceholderText('Resolution summary'), { target: { value: 'Refunded' } })
      fireEvent.click(screen.getByRole('button', { name: 'Resolve' }))
    }, () => api.resolveTicket],
    ['close', async () => {
      fireEvent.change(screen.getByPlaceholderText('Reason for closing'), { target: { value: 'Duplicate' } })
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    }, () => api.closeTicket],
  ])('on a 409 from %s: shows the server message, reloads the ticket and refreshes the page', async (_name, act, fn) => {
    const detail = "Ticket CB-00001 changed to 'cancelled' in the meantime; reload it and try again"
    fn().mockRejectedValueOnce({ response: { status: 409, data: { detail } } })
    const onChanged = renderDrawer()
    await screen.findByText('Payment failed')
    expect(api.getTicketDetails).toHaveBeenCalledTimes(1)
    api.getTicketDetails.mockResolvedValue({ ...ticket, status: 'cancelled' })
    await act()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(detail))
    await waitFor(() => expect(api.getTicketDetails).toHaveBeenCalledTimes(2))
    await waitFor(() => expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('cancelled'))
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('does not reload on a non-409 failure (control)', async () => {
    api.updateTicketStatus.mockRejectedValueOnce({ response: { status: 500, data: { detail: 'Failed to update ticket status' } } })
    const onChanged = renderDrawer()
    await screen.findByText('Payment failed')
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'in_progress' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Update' })[0])
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Failed to update ticket status'))
    expect(api.getTicketDetails).toHaveBeenCalledTimes(1)
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('shows a reload failure even while the earlier ticket data is still on screen', async () => {
    renderDrawer()
    await screen.findByText('Payment failed')
    api.getTicketDetails.mockRejectedValueOnce(new Error('boom'))
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'in_progress' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Update' })[0])
    expect(await screen.findByText('Failed to load ticket details')).toBeInTheDocument()
    expect(screen.getByText('Payment failed')).toBeInTheDocument()
  })

  it('shows the reason of an activity entry and the captured chatbot answer', async () => {
    api.getTicketDetails.mockResolvedValue({
      ...ticket,
      chatbot_answer: 'Try another card',
      activity_log: [{ timestamp: '2026-10-21T10:00:00Z', action: 'closed', field: 'status', old_value: 'open', new_value: 'closed', changed_by: 'alice@example.com', reason: 'Duplicate of CB-00002' }],
    })
    renderDrawer()
    await screen.findByText('Payment failed')
    expect(screen.getByText(/Duplicate of CB-00002/)).toBeInTheDocument()
    expect(screen.getByText(/Try another card/)).toBeInTheDocument()
  })

  it('shows the server error message and does not refresh when an update fails', async () => {
    api.assignTicket.mockRejectedValueOnce({ response: { data: { detail: "'x' is not an active staff member" } } })
    const onChanged = renderDrawer()
    await screen.findByText('Payment failed')
    pickStaff('Bob')
    fireEvent.click(inSection('Manage').getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("'x' is not an active staff member"))
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('resolves with a summary', async () => {
    const onChanged = renderDrawer()
    await screen.findByText('Payment failed')
    const resolve = screen.getByRole('button', { name: 'Resolve' })
    expect(resolve).toBeDisabled()
    fireEvent.change(screen.getByPlaceholderText('Resolution summary'), { target: { value: 'Refunded' } })
    fireEvent.click(resolve)
    await waitFor(() => expect(api.resolveTicket).toHaveBeenCalledWith('CB-00001', 'Refunded'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })
})
