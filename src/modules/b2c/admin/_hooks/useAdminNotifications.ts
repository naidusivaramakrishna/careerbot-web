"use client"

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AdminNotification,
  listAdminNotifications,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from '@/modules/b2c/admin/api/adminNotificationsApi'
import { logger } from '@/modules/foundation/logger/doors/logger'

// How often the list and unread badge re-sync while the tab is visible
export const NOTIFICATION_POLL_MS = 30_000

/**
 * careerbot-api has no /admin/api/v1/notifications routes yet (develop2, 2026-10-31):
 * every call 404s. The bell stays off, and polls nothing, until the backend ships them
 * and the build sets NEXT_PUBLIC_ADMIN_NOTIFICATIONS=true.
 */
export const adminNotificationsEnabled = () => process.env.NEXT_PUBLIC_ADMIN_NOTIFICATIONS === 'true'

interface UseAdminNotificationsReturn {
  notifications: AdminNotification[]
  unreadCount: number
  /** True only for the first load, so background polls do not flash a spinner */
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  /** False once the backend answered 404 (no notifications API there): polling stops */
  available: boolean
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
}

export const useAdminNotifications = (): UseAdminNotificationsReturn => {
  const [notifications, setNotifications] = useState<AdminNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [available, setAvailable] = useState(true)

  // One request at a time, and only the latest response may update state
  const inFlight = useRef(false)
  const seq = useRef(0)
  const missing = useRef(false)

  const refresh = useCallback(async () => {
    if (inFlight.current || missing.current) return
    inFlight.current = true
    const mine = ++seq.current
    try {
      const data = await listAdminNotifications({ page: 1, limit: 20 })
      if (mine !== seq.current) return
      setNotifications(data.items)
      setUnreadCount(data.unread_count)
      setError(null)
    } catch (err) {
      if (mine !== seq.current) return
      if ((err as { response?: { status?: number } })?.response?.status === 404) {
        missing.current = true
        setAvailable(false)
        return
      }
      logger.error('Failed to load notifications:', err)
      // A failed background refresh keeps what is on screen; only say so if there is nothing to show
      setError('Could not load notifications')
    } finally {
      inFlight.current = false
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const tick = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const timer = setInterval(tick, NOTIFICATION_POLL_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [refresh])

  const markRead = useCallback(async (id: string) => {
    const target = notifications.find((n) => n.id === id)
    if (!target || target.read) return
    // Update at once; the server's count replaces the guess, and a failure re-syncs.
    // Bumping seq drops a poll already in flight, which read the list before this change.
    seq.current++
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
    setUnreadCount((c) => Math.max(0, c - 1))
    try {
      const count = await markAdminNotificationRead(id)
      // A poll that started while the request ran read the old state: drop it, keep this read
      seq.current++
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
      setUnreadCount(count)
    } catch (err) {
      logger.error('Failed to mark notification as read:', err)
      inFlight.current = false
      await refresh()
    }
  }, [notifications, refresh])

  const markAllRead = useCallback(async () => {
    if (unreadCount === 0) return
    seq.current++
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
    try {
      const count = await markAllAdminNotificationsRead()
      seq.current++
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
      setUnreadCount(count)
    } catch (err) {
      logger.error('Failed to mark all notifications as read:', err)
      inFlight.current = false
      await refresh()
    }
  }, [unreadCount, refresh])

  return { notifications, unreadCount, loading, error, refresh, available, markRead, markAllRead }
}
