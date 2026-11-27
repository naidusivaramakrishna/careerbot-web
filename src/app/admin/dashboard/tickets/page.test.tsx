import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

const nav = vi.hoisted(() => ({ ticket: null as string | null, replace: vi.fn() }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.ticket ? { ticket: nav.ticket } : {}),
}))
vi.mock('sonner', () => ({ Toaster: () => null, toast: { error: vi.fn() } }))
vi.mock('../../_hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ hasAccess: true, loading: false, requiredRoles: [] }),
}))
vi.mock('../../_components/LockedPageOverlay', () => ({ LockedPageOverlay: () => null }))
vi.mock('@/modules/foundation/ui/ErrorBoundary', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
vi.mock('@/modules/b2c/admin/api/adminTicketApi', () => ({ exportAdminTickets: vi.fn(), getApiErrorMessage: (_e: unknown, f: string) => f }))
vi.mock('./_hooks/useAdminTickets', () => ({
  useAdminTickets: () => ({
    stats: null, tickets: null, filters: {}, isLoading: false, error: null, statsLoading: false, statsError: null,
    staff: [], staffError: null, currentAdmin: { email: 'me@example.com', role: 'support' },
    refreshStats: vi.fn(), refreshTickets: vi.fn(), setFilters: vi.fn(), clearFilters: vi.fn(),
  }),
}))
vi.mock('@/modules/b2c/admin/tickets/_components/TicketSummaryCards', () => ({ default: () => null }))
vi.mock('@/modules/b2c/admin/tickets/_components/TicketSearchFilters', () => ({ default: () => null }))
vi.mock('@/modules/b2c/admin/tickets/_components/TicketTable', () => ({ default: () => null }))
vi.mock('./_components/TicketDetailDrawer', () => ({
  default: ({ ticketId, currentAdmin, onClose }: { ticketId: string; currentAdmin?: { role: string } | null; onClose: () => void }) => (
    <div data-testid="drawer" data-role={currentAdmin?.role}>
      {ticketId}
      <button onClick={onClose}>close</button>
    </div>
  ),
}))

import TicketManagementPage from './page'

beforeEach(() => {
  nav.ticket = null
  nav.replace.mockClear()
})

describe('ticket page deep link (notification and email links)', () => {
  it('opens the ticket named by ?ticket= and passes the signed-in admin to the drawer', () => {
    nav.ticket = 'CB-00042'
    render(<TicketManagementPage />)
    const drawer = screen.getByTestId('drawer')
    expect(drawer).toHaveTextContent('CB-00042')
    expect(drawer).toHaveAttribute('data-role', 'support')
  })

  it('opens nothing without the parameter', () => {
    render(<TicketManagementPage />)
    expect(screen.queryByTestId('drawer')).not.toBeInTheDocument()
  })

  it.each(['../../etc/passwd', '<script>', 'CB 1', 'x'.repeat(41)])('ignores a malformed ticket id (%s)', (bad) => {
    nav.ticket = bad
    render(<TicketManagementPage />)
    expect(screen.queryByTestId('drawer')).not.toBeInTheDocument()
  })

  it('clears the parameter when the drawer closes, so the same link can be opened again', () => {
    nav.ticket = 'CB-00042'
    render(<TicketManagementPage />)
    fireEvent.click(screen.getByText('close'))
    expect(nav.replace).toHaveBeenCalledWith('/admin/dashboard/tickets')
    expect(screen.queryByTestId('drawer')).not.toBeInTheDocument()
  })
})
