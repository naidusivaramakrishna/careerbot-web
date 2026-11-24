import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, renderHook, act } from '@testing-library/react'

const api = vi.hoisted(() => ({
  listAdminNotifications: vi.fn(),
  markAdminNotificationRead: vi.fn(),
  markAllAdminNotificationsRead: vi.fn(),
}))
const router = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock('@/modules/b2c/admin/api/adminNotificationsApi', () => api)
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/modules/foundation/logger/logger', () => ({ logger: { error: vi.fn(), info: vi.fn() }, default: { error: vi.fn(), info: vi.fn() } }))

import AdminNotificationBell from './AdminNotificationBell'
import { useAdminNotifications, NOTIFICATION_POLL_MS } from '../_hooks/useAdminNotifications'

const note = (id: string, over: Record<string, unknown> = {}) => ({
  id, type: 'ticket_assigned', category: 'support', title: 'Ticket assigned to you',
  body: 'A new support ticket has been assigned to you.',
  action_url: `/admin/dashboard/tickets?ticket=${id}`,
  metadata: { ticket_id: id, subject: 'Cannot pay', priority: 'urgent', assigned_by: 'Boss' },
  timestamp: new Date().toISOString(), read: false, ...over,
})
const list = (items: ReturnType<typeof note>[], unread = items.filter((n) => !n.read).length) => ({
  items, unread_count: unread, page: 1, limit: 20, total_items: items.length, total_pages: 1,
})

beforeEach(() => {
  vi.clearAllMocks()
  // The bell is off until careerbot-api ships /admin/api/v1/notifications; these tests cover it switched on
  vi.stubEnv('NEXT_PUBLIC_ADMIN_NOTIFICATIONS', 'true')
  api.markAdminNotificationRead.mockResolvedValue(1)
  api.markAllAdminNotificationsRead.mockResolvedValue(0)
})
afterEach(() => { vi.unstubAllEnvs() })

// Why some tests below wait on text and query inside a container: a ByRole query with a name
// reads the style of each candidate (and of its contents when the name comes from its text), and
// jsdom resolves inherited properties through all the ancestors. jsdom 23.2 matches its whole
// default stylesheet for each element not yet in its style cache (about 50-150 ms apiece on the
// CI host), and changes to the rendered DOM empty that cache. Polling the bell by role while the
// list loads, or naming every notification row, took these tests past 5 s on the loaded runner.

const notFound = () => Object.assign(new Error('HTTP 404'), { response: { status: 404 } })

describe('AdminNotificationBell while the backend has no notifications API', () => {
  it.each(['', 'false', undefined])('renders nothing and never calls the API while the flag is off (%s)', (flag) => {
    if (flag === undefined) delete process.env.NEXT_PUBLIC_ADMIN_NOTIFICATIONS
    else vi.stubEnv('NEXT_PUBLIC_ADMIN_NOTIFICATIONS', flag)
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001')]))
    const { container } = render(<AdminNotificationBell />)
    expect(container).toBeEmptyDOMElement()
    expect(api.listAdminNotifications).not.toHaveBeenCalled()
  })

  it('switched on against a backend without the routes: hides the bell after the first 404', async () => {
    api.listAdminNotifications.mockRejectedValue(notFound())
    const { container } = render(<AdminNotificationBell />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
    expect(api.listAdminNotifications).toHaveBeenCalledTimes(1)
  })
})

describe('AdminNotificationBell', () => {
  it('shows the unread count on the bell', async () => {
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001'), note('CB-00002'), note('CB-00003', { read: true })]))
    render(<AdminNotificationBell />)
    await screen.findByText('2') // the badge: the list has loaded
    expect(screen.getByRole('button', { name: 'Notifications, 2 unread' })).toBeInTheDocument()
  })

  it('shows no badge when everything is read, and caps big numbers', async () => {
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001', { read: true })], 0))
    const { unmount } = render(<AdminNotificationBell />)
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument()
    unmount()
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001')], 150))
    render(<AdminNotificationBell />)
    expect(await screen.findByText('99+')).toBeInTheDocument()
  })

  it('lists the ticket id, subject, priority, assigner and message', async () => {
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001')]))
    render(<AdminNotificationBell />)
    fireEvent.click(await screen.findByRole('button', { name: /Notifications/ }))
    const dialog = screen.getByRole('dialog', { name: 'Notifications' })
    expect(dialog).toHaveTextContent('A new support ticket has been assigned to you.')
    expect(dialog).toHaveTextContent('CB-00001')
    expect(dialog).toHaveTextContent('Cannot pay')
    expect(dialog).toHaveTextContent('urgent')
    expect(dialog).toHaveTextContent('Assigned by Boss')
  })

  it('opens the right ticket and marks that notification read when clicked', async () => {
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001'), note('CB-00002')]))
    render(<AdminNotificationBell />)
    fireEvent.click(await screen.findByRole('button', { name: /Notifications/ }))
    fireEvent.click(screen.getByText('CB-00002').closest('button')!)
    expect(router.push).toHaveBeenCalledWith('/admin/dashboard/tickets?ticket=CB-00002')
    expect(api.markAdminNotificationRead).toHaveBeenCalledWith('CB-00002')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications, 1 unread' })).toBeInTheDocument())
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument() // panel closes
  })

  it('never follows a link that leaves the admin portal', async () => {
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001', { action_url: 'https://evil.example/phish' })]))
    render(<AdminNotificationBell />)
    fireEvent.click(await screen.findByRole('button', { name: /Notifications/ }))
    fireEvent.click(screen.getByText('CB-00001').closest('button')!)
    expect(router.push).not.toHaveBeenCalled()
  })

  it('marks everything read', async () => {
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001'), note('CB-00002')]))
    render(<AdminNotificationBell />)
    // Wait for the loaded count (Mark all is disabled until then), and look for Mark all in the
    // panel header, not among the notification rows
    await screen.findByText('2')
    const bell = screen.getByRole('button', { name: 'Notifications, 2 unread' })
    fireEvent.click(bell)
    const header = () => within(within(screen.getByRole('dialog', { name: 'Notifications' })).getByRole('heading', { name: 'Notifications' }).parentElement!)
    fireEvent.click(header().getByRole('button', { name: 'Mark all as read' }))
    expect(api.markAllAdminNotificationsRead).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(bell).toHaveAccessibleName('Notifications'))
    expect(bell).toBeVisible() // still the rendered, visible bell button
    expect(header().getByRole('button', { name: 'Mark all as read' })).toBeDisabled()
  }, 150_000) // still about 25 jsdom style computations: 1-3 s alone on the CI host, up to 13 s at load 40-60

  it('shows an empty state', async () => {
    api.listAdminNotifications.mockResolvedValue(list([]))
    render(<AdminNotificationBell />)
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications' }))
    expect(await screen.findByText(/No notifications yet/)).toBeInTheDocument()
  })

  it('shows an error with retry when loading fails', async () => {
    api.listAdminNotifications.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(list([note('CB-00001')]))
    render(<AdminNotificationBell />)
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications' }))
    expect(await screen.findByText('Could not load notifications')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('CB-00001')).toBeInTheDocument()
  })

  it('closes on Escape', async () => {
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001')]))
    render(<AdminNotificationBell />)
    fireEvent.click(await screen.findByRole('button', { name: /Notifications/ }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument()
  })
})

describe('useAdminNotifications', () => {
  let tick: () => void
  const realSetInterval = globalThis.setInterval
  beforeEach(() => {
    tick = () => { throw new Error('poll timer was never registered') }
    vi.spyOn(globalThis, 'setInterval').mockImplementation(((fn: () => void, ms?: number, ...rest: unknown[]) => {
      if (ms === NOTIFICATION_POLL_MS) { tick = fn; return 0 as unknown as ReturnType<typeof setInterval> }
      return realSetInterval(fn, ms, ...rest)
    }) as typeof setInterval)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('picks up new notifications on the poll and updates the unread count', async () => {
    api.listAdminNotifications.mockResolvedValueOnce(list([note('CB-00001')])).mockResolvedValue(list([note('CB-00002'), note('CB-00001')]))
    const { result } = renderHook(() => useAdminNotifications())
    await waitFor(() => expect(result.current.unreadCount).toBe(1))
    await act(async () => { tick() })
    await waitFor(() => expect(result.current.unreadCount).toBe(2))
    expect(result.current.notifications.map((n) => n.id)).toEqual(['CB-00002', 'CB-00001'])
  })

  it('does not poll while the tab is hidden, and keeps data when a background poll fails', async () => {
    api.listAdminNotifications.mockResolvedValueOnce(list([note('CB-00001')])).mockRejectedValue(new Error('net'))
    const { result } = renderHook(() => useAdminNotifications())
    await waitFor(() => expect(result.current.unreadCount).toBe(1))

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => { tick() })
    expect(api.listAdminNotifications).toHaveBeenCalledTimes(1)
    visibility.mockReturnValue('visible')
    await act(async () => { tick() })
    visibility.mockRestore()

    expect(api.listAdminNotifications).toHaveBeenCalledTimes(2)
    expect(result.current.notifications).toHaveLength(1) // still shown
    expect(result.current.unreadCount).toBe(1)
  })

  it('does not start a second request while one is in flight', async () => {
    let release!: (v: ReturnType<typeof list>) => void
    api.listAdminNotifications.mockReturnValueOnce(new Promise((r) => { release = r }))
    const { result } = renderHook(() => useAdminNotifications())
    await act(async () => { tick(); tick() })
    expect(api.listAdminNotifications).toHaveBeenCalledTimes(1)
    await act(async () => { release(list([])) })
    await waitFor(() => expect(result.current.loading).toBe(false))
  })

  it('uses the server count after marking one read, and reverts by re-syncing if that fails', async () => {
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001'), note('CB-00002')]))
    const { result } = renderHook(() => useAdminNotifications())
    await waitFor(() => expect(result.current.unreadCount).toBe(2))

    api.markAdminNotificationRead.mockResolvedValueOnce(1)
    await act(async () => { await result.current.markRead('CB-00001') })
    expect(result.current.unreadCount).toBe(1)
    expect(result.current.notifications[0].read).toBe(true)

    api.markAdminNotificationRead.mockRejectedValueOnce(new Error('net'))
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001', { read: true }), note('CB-00002')]))
    await act(async () => { await result.current.markRead('CB-00002') })
    await waitFor(() => expect(result.current.unreadCount).toBe(1)) // the truth from the server, not the guess
    expect(result.current.notifications[1].read).toBe(false)
  })

  it('stops polling after a 404 (no notifications API on this backend)', async () => {
    api.listAdminNotifications.mockRejectedValue(notFound())
    const { result } = renderHook(() => useAdminNotifications())
    await waitFor(() => expect(result.current.available).toBe(false))
    await act(async () => { tick(); tick() })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(api.listAdminNotifications).toHaveBeenCalledTimes(1)
  })

  it('control: other errors keep it available and polling', async () => {
    api.listAdminNotifications.mockRejectedValue(Object.assign(new Error('HTTP 500'), { response: { status: 500 } }))
    const { result } = renderHook(() => useAdminNotifications())
    await waitFor(() => expect(result.current.error).toBe('Could not load notifications'))
    await act(async () => { tick() })
    expect(result.current.available).toBe(true)
    expect(api.listAdminNotifications).toHaveBeenCalledTimes(2)
  })

  it('a poll that was already in flight cannot undo marking a notification read', async () => {
    api.listAdminNotifications.mockResolvedValueOnce(list([note('CB-00001')]))
    const { result } = renderHook(() => useAdminNotifications())
    await waitFor(() => expect(result.current.unreadCount).toBe(1))

    let release!: (v: ReturnType<typeof list>) => void
    api.listAdminNotifications.mockReturnValueOnce(new Promise((r) => { release = r }))
    await act(async () => { tick() }) // the poll reads the list before the click
    api.markAdminNotificationRead.mockResolvedValueOnce(0)
    await act(async () => { await result.current.markRead('CB-00001') })
    await act(async () => { release(list([note('CB-00001')])) }) // stale: still unread
    expect(result.current.notifications[0].read).toBe(true)
    expect(result.current.unreadCount).toBe(0)
  })

  it('a poll that starts while the mark-read request is still running cannot undo it either', async () => {
    api.listAdminNotifications.mockResolvedValueOnce(list([note('CB-00001')]))
    const { result } = renderHook(() => useAdminNotifications())
    await waitFor(() => expect(result.current.unreadCount).toBe(1))

    let saved!: (count: number) => void
    api.markAdminNotificationRead.mockReturnValueOnce(new Promise((r) => { saved = r }))
    let pending!: Promise<void>
    act(() => { pending = result.current.markRead('CB-00001') })
    api.listAdminNotifications.mockResolvedValueOnce(list([note('CB-00001')])) // read before the PATCH landed
    await act(async () => { tick() })
    await act(async () => { saved(0); await pending })
    expect(result.current.notifications[0].read).toBe(true)
    expect(result.current.unreadCount).toBe(0)
  })

  it('a poll that was already in flight cannot undo mark-all-read', async () => {
    api.listAdminNotifications.mockResolvedValueOnce(list([note('CB-00001'), note('CB-00002')]))
    const { result } = renderHook(() => useAdminNotifications())
    await waitFor(() => expect(result.current.unreadCount).toBe(2))

    let release!: (v: ReturnType<typeof list>) => void
    api.listAdminNotifications.mockReturnValueOnce(new Promise((r) => { release = r }))
    await act(async () => { tick() })
    await act(async () => { await result.current.markAllRead() })
    await act(async () => { release(list([note('CB-00001'), note('CB-00002')])) })
    expect(result.current.notifications.every((n) => n.read)).toBe(true)
    expect(result.current.unreadCount).toBe(0)
  })

  it('does not call the server to mark an already-read notification', async () => {
    api.listAdminNotifications.mockResolvedValue(list([note('CB-00001', { read: true })], 0))
    const { result } = renderHook(() => useAdminNotifications())
    await waitFor(() => expect(result.current.notifications).toHaveLength(1))
    await act(async () => { await result.current.markRead('CB-00001') })
    expect(api.markAdminNotificationRead).not.toHaveBeenCalled()
  })
})
