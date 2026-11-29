import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import AssignSection from './AssignSection'
import { describeActivity, staffName, roleLabel } from '@/modules/b2c/admin/tickets/_components/staffUtils'

const staff = [
  { id: '1', email: 'alice@example.com', full_name: 'Alice Smith', role: 'support', open_tickets: 3 },
  { id: '2', email: 'bob@example.com', full_name: 'Bob Jones', role: 'admin', open_tickets: 1 },
  { id: '3', email: 'carol@example.com', full_name: 'Carol', role: 'super_admin', open_tickets: 0 },
]

const setup = (props: Partial<React.ComponentProps<typeof AssignSection>> = {}) => {
  const onAssign = vi.fn().mockResolvedValue(true)
  render(
    <AssignSection
      ticketId="CB-00001" status="open" staff={staff} busy={false} onAssign={onAssign}
      currentAdmin={{ email: 'bob@example.com', role: 'admin' }} {...props}
    />
  )
  return onAssign
}
const open = () => fireEvent.focus(screen.getByRole('combobox'))
const choose = (name: RegExp) => fireEvent.mouseDown(screen.getByRole('option', { name }))

describe('staff picker', () => {
  it('lists real staff with role and open-ticket counts', () => {
    setup()
    open()
    const alice = screen.getByRole('option', { name: /Alice Smith/ })
    expect(within(alice).getByText('Support')).toBeInTheDocument()
    expect(within(alice).getByText('3 open tickets')).toBeInTheDocument()
    expect(within(screen.getByRole('option', { name: /Bob Jones/ })).getByText('1 open ticket')).toBeInTheDocument()
  })

  it('hides the workload count when /staff does not send it (careerbot-api has no open_tickets yet)', () => {
    setup({ staff: staff.map((s) => ({ id: s.id, email: s.email, full_name: s.full_name, role: s.role })) })
    open()
    expect(screen.getAllByRole('option')).toHaveLength(3)
    expect(screen.queryByText(/open ticket/)).not.toBeInTheDocument()
  })

  it.each([['smith', 'Alice Smith'], ['carol@', 'Carol'], ['super admin', 'Carol'], ['support', 'Alice Smith']])(
    'searches by name, email and role (%s)', (query, expected) => {
      setup()
      fireEvent.change(screen.getByRole('combobox'), { target: { value: query } })
      const options = screen.getAllByRole('option')
      expect(options).toHaveLength(1)
      expect(options[0]).toHaveTextContent(expected)
    })

  it('says so when nothing matches', () => {
    setup()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zzz' } })
    expect(screen.getByText('No staff match your search')).toBeInTheDocument()
  })

  it('says so when there is no staff at all', () => {
    setup({ staff: [] })
    open()
    expect(screen.getByText('No staff available')).toBeInTheDocument()
  })

  it('typing a new search drops the earlier pick, so Assign cannot submit someone no longer shown', async () => {
    const onAssign = setup()
    open(); choose(/Alice/)
    expect(screen.getByRole('button', { name: 'Assign' })).toBeEnabled()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bob' } })
    expect(screen.getByRole('button', { name: 'Assign' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }))
    expect(onAssign).not.toHaveBeenCalled()
    choose(/Bob/) // choosing again works
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(onAssign).toHaveBeenCalledWith(expect.objectContaining({ assignee: 'bob@example.com' })))
  })

  it('can be driven from the keyboard', () => {
    const onAssign = setup()
    fireEvent.focus(screen.getByRole('combobox'))
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })
    expect(screen.getByRole('combobox')).toHaveValue('Bob Jones')
    expect(onAssign).not.toHaveBeenCalled() // choosing is not saving
  })
})

describe('assigning', () => {
  it('assigns an unassigned ticket straight away (no confirmation) with the note', async () => {
    const onAssign = setup()
    open(); choose(/Alice/)
    fireEvent.change(screen.getByLabelText(/Assignment note/), { target: { value: ' please check payments ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(onAssign).toHaveBeenCalledWith({ assignee: 'alice@example.com', note: 'please check payments', moveToInProgress: true }))
    expect(screen.queryByRole('dialog', { name: 'Confirm reassignment' })).not.toBeInTheDocument()
  })

  it('shows the planned status change before saving and respects unchecking it', async () => {
    const onAssign = setup()
    expect(screen.getByText(/Open → In Progress/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Move to In Progress/)).toBeChecked()
    open(); choose(/Alice/)
    fireEvent.click(screen.getByLabelText(/Move to In Progress/))
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(onAssign).toHaveBeenCalledWith({ assignee: 'alice@example.com', note: undefined, moveToInProgress: false }))
  })

  it('is unchecked by default for Waiting for User', () => {
    setup({ status: 'waiting_user' })
    expect(screen.getByLabelText(/Move to In Progress/)).not.toBeChecked()
  })

  it.each(['resolved', 'closed', 'cancelled', 'in_progress'])('never offers moving a %s ticket', (status) => {
    setup({ status })
    expect(screen.queryByLabelText(/Move to In Progress/)).not.toBeInTheDocument()
  })

  it('Assign to me assigns the signed-in admin', async () => {
    const onAssign = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Assign to me' }))
    await waitFor(() => expect(onAssign).toHaveBeenCalledWith({ assignee: 'bob@example.com', note: undefined, moveToInProgress: true }))
  })

  it('hides Assign to me when the ticket is already mine, and does nothing for the current assignee', () => {
    setup({ assignedTo: 'bob@example.com' })
    expect(screen.queryByRole('button', { name: 'Assign to me' })).not.toBeInTheDocument()
    open(); choose(/Bob/)
    expect(screen.getByRole('button', { name: 'Reassign' })).toBeDisabled()
  })

  it('disables everything while a save is running, so it cannot be submitted twice', () => {
    setup({ busy: true })
    expect(screen.getByRole('combobox')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Assign to me' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Saving/ })).toBeDisabled()
  })
})

describe('reassigning', () => {
  it('asks first, showing who loses and who gets the ticket, and saves nothing on Cancel', async () => {
    const onAssign = setup({ assignedTo: 'alice@example.com' })
    expect(screen.getByText('Alice Smith')).toBeInTheDocument() // current assignee, by name
    open(); choose(/Carol/)
    fireEvent.click(screen.getByRole('button', { name: 'Reassign' }))

    const dialog = screen.getByRole('dialog', { name: 'Confirm reassignment' })
    expect(dialog).toHaveTextContent('Reassign CB-00001')
    expect(dialog).toHaveTextContent('From Alice Smith to Carol')
    expect(dialog).toHaveTextContent('Status will change to In Progress')
    expect(onAssign).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog', { name: 'Confirm reassignment' })).not.toBeInTheDocument()
    expect(onAssign).not.toHaveBeenCalled()
  })

  it('saves only after Confirm', async () => {
    const onAssign = setup({ assignedTo: 'alice@example.com' })
    open(); choose(/Carol/)
    fireEvent.click(screen.getByRole('button', { name: 'Reassign' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm reassignment' }))
    await waitFor(() => expect(onAssign).toHaveBeenCalledWith({ assignee: 'carol@example.com', note: undefined, moveToInProgress: true }))
  })

  it('Assign to me on someone else\'s ticket also asks first', () => {
    const onAssign = setup({ assignedTo: 'alice@example.com' })
    fireEvent.click(screen.getByRole('button', { name: 'Assign to me' }))
    expect(screen.getByRole('dialog', { name: 'Confirm reassignment' })).toHaveTextContent('From Alice Smith to Bob Jones')
    expect(onAssign).not.toHaveBeenCalled()
  })
})

describe('support role limits (UI only: careerbot-api does not enforce them yet)', () => {
  const support = { email: 'alice@example.com', role: 'support' }

  it('can only pick themselves', () => {
    setup({ currentAdmin: support })
    open()
    expect(screen.getAllByRole('option')).toHaveLength(1)
    expect(screen.getByRole('option')).toHaveTextContent('Alice Smith')
  })

  it('cannot take a ticket that is already assigned to someone else', () => {
    setup({ currentAdmin: support, assignedTo: 'bob@example.com' })
    expect(screen.getByText(/Ask an admin to reassign it/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Assign to me' })).not.toBeInTheDocument()
  })

  it.each([null, undefined])('offers no assignment while the signed-in role is unknown (%s), failing closed', (currentAdmin) => {
    const onAssign = setup({ currentAdmin })
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Assign/ })).not.toBeInTheDocument()
    expect(screen.getByText(/once your account has loaded/)).toBeInTheDocument()
    expect(screen.getByText('Unassigned')).toBeInTheDocument() // the current assignee is still shown
    expect(onAssign).not.toHaveBeenCalled()
  })
})

describe('staff helpers', () => {
  it('shows names, falls back to the email for people no longer in the list, and Unassigned for none', () => {
    expect(staffName(staff, 'ALICE@example.com')).toBe('Alice Smith')
    expect(staffName(staff, 'gone@example.com')).toBe('gone@example.com')
    expect(staffName(staff, null)).toBe('Unassigned')
    expect(roleLabel('super_admin')).toBe('Super Admin')
  })

  it('describes assignment vs reassignment differently', () => {
    const nameOf = (e?: string | null) => staffName(staff, e)
    const base = { timestamp: 't', action: 'assigned', field: 'assigned_to', changed_by: 'x' }
    expect(describeActivity({ ...base, old_value: undefined, new_value: 'bob@example.com' }, nameOf)).toBe('Assigned to Bob Jones')
    expect(describeActivity({ ...base, old_value: 'alice@example.com', new_value: 'bob@example.com' }, nameOf)).toBe('Reassigned from Alice Smith to Bob Jones')
    expect(describeActivity({ timestamp: 't', action: 'some_new_action' }, nameOf)).toBe('Some new action')
  })

  it('keeps the escalation target and the status a ticket was resolved or closed from', () => {
    const nameOf = (e?: string | null) => staffName(staff, e)
    expect(describeActivity({ timestamp: 't', action: 'escalated', field: 'escalation', new_value: 'technical_team' }, nameOf)).toBe('Escalated to technical team')
    expect(describeActivity({ timestamp: 't', action: 'escalated' }, nameOf)).toBe('Escalated the ticket')
    expect(describeActivity({ timestamp: 't', action: 'resolved', field: 'status', old_value: 'in_progress', new_value: 'resolved' }, nameOf)).toBe('Resolved the ticket (was In Progress)')
    expect(describeActivity({ timestamp: 't', action: 'closed', field: 'status', old_value: 'open', new_value: 'closed' }, nameOf)).toBe('Closed the ticket (was Open)')
    expect(describeActivity({ timestamp: 't', action: 'closed' }, nameOf)).toBe('Closed the ticket')
  })
})
