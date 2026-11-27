import { ActivityLogEntry, StaffMember } from '../../api/adminTicketApi'

export const roleLabel = (role?: string) => {
  switch ((role ?? '').toLowerCase()) {
    case 'super_admin': return 'Super Admin'
    case 'admin': return 'Admin'
    case 'support': return 'Support'
    case '': return ''
    default: return role!.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  }
}

/** Display name for an assignee/actor email; falls back to the email, then to "Unassigned". */
export const staffName = (staff: StaffMember[], email?: string | null): string => {
  if (!email) return 'Unassigned'
  const key = email.trim().toLowerCase()
  return staff.find((s) => s.email.toLowerCase() === key)?.full_name || email
}

const STATUS_LABEL: Record<string, string> = {
  open: 'Open', in_progress: 'In Progress', waiting_user: 'Waiting for User',
  resolved: 'Resolved', closed: 'Closed', cancelled: 'Cancelled',
}
const label = (v?: string | null) => (v ? STATUS_LABEL[v] ?? v.replace(/_/g, ' ') : 'none')
export const statusLabel = label

/** A readable sentence for one audit entry, instead of raw action keys. */
export const describeActivity = (a: ActivityLogEntry, nameOf: (email?: string | null) => string): string => {
  switch (a.action) {
    case 'assigned':
      return a.old_value
        ? `Reassigned from ${nameOf(a.old_value)} to ${nameOf(a.new_value)}`
        : `Assigned to ${nameOf(a.new_value)}`
    case 'status_changed':
      return `Status changed from ${label(a.old_value)} to ${label(a.new_value)}`
    case 'priority_changed':
      return `Priority changed from ${label(a.old_value)} to ${label(a.new_value)}`
    case 'reply_sent': return 'Replied to the requester'
    case 'internal_note_added': return 'Added an internal note'
    // The target and the earlier status, as the develop2 timeline showed them
    case 'escalated': return a.new_value ? `Escalated to ${label(a.new_value)}` : 'Escalated the ticket'
    case 'resolved': return a.old_value ? `Resolved the ticket (was ${label(a.old_value)})` : 'Resolved the ticket'
    case 'closed': return a.old_value ? `Closed the ticket (was ${label(a.old_value)})` : 'Closed the ticket'
    default: return a.action.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
  }
}
