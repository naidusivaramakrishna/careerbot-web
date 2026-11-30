"use client"

import React, { useEffect, useState } from 'react'
import { StaffMember } from '@/modules/b2c/admin/api/adminTicketApi'
import StaffPicker from '@/modules/b2c/admin/tickets/_components/StaffPicker'
import { staffName } from '@/modules/b2c/admin/tickets/_components/staffUtils'

export interface AssignRequest {
  assignee: string
  note?: string
  moveToInProgress: boolean
}

interface AssignSectionProps {
  ticketId: string
  assignedTo?: string | null
  status: string
  staff: StaffMember[]
  staffError?: string | null
  currentAdmin?: { email: string; role: string } | null
  busy: boolean
  /** Resolves true when the assignment was saved (the form then resets) */
  onAssign: (req: AssignRequest) => Promise<boolean>
}

const btnClass =
  'px-3 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap'
const ghostBtn =
  'px-3 py-2 rounded-lg text-sm font-medium border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap'

// Statuses an assignment can move to In Progress; finished tickets are never reopened by assigning
export const MOVABLE = new Set(['open', 'waiting_user'])

const AssignSection: React.FC<AssignSectionProps> = ({ ticketId, assignedTo, status, staff, staffError, currentAdmin, busy, onAssign }) => {
  const [selected, setSelected] = useState('')
  const [note, setNote] = useState('')
  // Default on only for an Open ticket; for "Waiting for User" the admin must choose it
  const [moveToProgress, setMoveToProgress] = useState(status === 'open')
  const [confirming, setConfirming] = useState<AssignRequest | null>(null)
  // The status changes after a save (or the ticket is reloaded): re-derive the default
  useEffect(() => setMoveToProgress(status === 'open'), [status])

  const me = currentAdmin?.email?.trim().toLowerCase() ?? ''
  // Fail closed: until the signed-in role is known (still loading, or the lookup
  // failed) nothing can be assigned, so a support user never sees the full list.
  const roleKnown = !!currentAdmin
  const canAssignOthers = roleKnown && (currentAdmin?.role ?? '').toLowerCase() !== 'support'
  const selectable = canAssignOthers ? staff : staff.filter((s) => s.email.toLowerCase() === me)
  const meInStaff = !!me && staff.some((s) => s.email.toLowerCase() === me)

  const isReassign = !!assignedTo
  const currentName = staffName(staff, assignedTo)
  const movable = MOVABLE.has(status)
  const lockedForSupport = !canAssignOthers && isReassign && (assignedTo ?? '').toLowerCase() !== me

  const request = (assignee: string): AssignRequest => ({
    assignee,
    note: note.trim() || undefined,
    moveToInProgress: movable && moveToProgress,
  })

  const submit = async (req: AssignRequest) => {
    const ok = await onAssign(req)
    if (ok) {
      setSelected('')
      setNote('')
    }
    setConfirming(null)
  }

  const start = (assignee: string) => {
    const req = request(assignee)
    if (isReassign) setConfirming(req) // reassignment always asks first
    else void submit(req)
  }

  const nothingToDo = !selected || selected.toLowerCase() === (assignedTo ?? '').toLowerCase()

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-gray-500">Assigned to</p>
        <p className={`text-sm font-medium ${assignedTo ? 'text-gray-900' : 'text-gray-400'}`}>{currentName}</p>
      </div>

      {!roleKnown ? (
        <p className="text-xs text-gray-500">Assigning is available once your account has loaded. Reload the page if this stays.</p>
      ) : lockedForSupport ? (
        <p className="text-xs text-gray-500">This ticket is assigned to {currentName}. Ask an admin to reassign it.</p>
      ) : (
        <>
          <div className="flex gap-2">
            <div className="flex-1 min-w-0">
              <label className="sr-only" htmlFor="td-assignee">{isReassign ? 'Reassign to' : 'Assign to'}</label>
              <StaffPicker id="td-assignee" staff={selectable} value={selected} onChange={setSelected} disabled={busy} />
            </div>
            {meInStaff && (assignedTo ?? '').toLowerCase() !== me && (
              <button type="button" className={ghostBtn} disabled={busy} onClick={() => start(currentAdmin!.email.trim().toLowerCase())}>
                Assign to me
              </button>
            )}
          </div>

          <label className="block text-xs text-gray-500" htmlFor="td-assign-note">Assignment note (optional, internal)</label>
          <textarea
            id="td-assign-note"
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={busy}
            placeholder="Anything the assignee should know..."
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
          />

          {movable && (
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={moveToProgress} onChange={(e) => setMoveToProgress(e.target.checked)} disabled={busy} />
              Move to In Progress
              <span className="text-xs text-gray-400">({status === 'open' ? 'Open' : 'Waiting for User'} → In Progress)</span>
            </label>
          )}

          <div className="flex justify-end">
            <button type="button" className={btnClass} disabled={busy || nothingToDo} onClick={() => start(selected)}>
              {busy ? 'Saving...' : isReassign ? 'Reassign' : 'Assign'}
            </button>
          </div>
        </>
      )}

      {staffError && <p className="text-xs text-red-600">{staffError}</p>}

      {confirming && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Confirm reassignment">
          <div className="absolute inset-0 bg-black/40" onClick={() => !busy && setConfirming(null)} />
          <div className="relative w-full max-w-sm bg-white rounded-xl shadow-xl p-5 space-y-3">
            <h4 className="text-base font-semibold text-gray-900">Reassign {ticketId}?</h4>
            <p className="text-sm text-gray-700">
              From <strong>{currentName}</strong> to <strong>{staffName(staff, confirming.assignee)}</strong>.
              {' '}{currentName} will no longer own this ticket.
            </p>
            {confirming.moveToInProgress && (
              <p className="text-sm text-gray-700">Status will change to <strong>In Progress</strong>.</p>
            )}
            {confirming.note && <p className="text-xs text-gray-500">Note: {confirming.note}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className={ghostBtn} disabled={busy} onClick={() => setConfirming(null)}>Cancel</button>
              <button type="button" className={btnClass} disabled={busy} onClick={() => void submit(confirming)}>
                {busy ? 'Saving...' : 'Confirm reassignment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AssignSection
