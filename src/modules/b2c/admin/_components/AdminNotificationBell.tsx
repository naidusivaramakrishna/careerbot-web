"use client"

import React, { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, Loader2 } from 'lucide-react'
import { adminNotificationsEnabled, useAdminNotifications } from '../_hooks/useAdminNotifications'
import { AdminNotification } from '@/modules/b2c/admin/api/adminNotificationsApi'

const PRIORITY_CLS: Record<string, string> = {
  urgent: 'bg-red-100 text-red-600',
  high: 'bg-red-100 text-red-600',
  normal: 'bg-green-100 text-green-700',
  low: 'bg-gray-100 text-gray-600',
}

// Only follow links that stay inside the admin portal
const safeRoute = (url?: string | null) => (url && url.startsWith('/admin/') ? url : null)

const timeAgo = (iso: string) => {
  const t = new Date(iso).getTime()
  if (isNaN(t)) return ''
  const mins = Math.round((Date.now() - t) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} h ago`
  return new Date(iso).toLocaleDateString()
}

const NotificationRow: React.FC<{ n: AdminNotification; onOpen: (n: AdminNotification) => void }> = ({ n, onOpen }) => {
  const m = n.metadata ?? {}
  const priority = String(m.priority ?? '')
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(n)}
        className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-gray-50 focus:outline-none focus-visible:bg-gray-50 ${n.read ? '' : 'bg-blue-50/60'}`}
      >
        <span aria-hidden className={`mt-1.5 w-2 h-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-blue-600'}`} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-gray-900">{n.title}</span>
            <span className="text-xs text-gray-400 whitespace-nowrap">{timeAgo(n.timestamp)}</span>
          </span>
          <span className="block text-sm text-gray-600">{n.body}</span>
          {m.ticket_id && (
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
              <span className="font-semibold text-gray-700">{String(m.ticket_id)}</span>
              {m.subject && <span className="truncate max-w-[180px]">{String(m.subject)}</span>}
              {priority && (
                <span className={`px-1.5 py-0.5 rounded-full font-medium capitalize ${PRIORITY_CLS[priority] ?? 'bg-gray-100 text-gray-600'}`}>{priority}</span>
              )}
            </span>
          )}
          {m.assigned_by && <span className="block mt-0.5 text-xs text-gray-400">Assigned by {String(m.assigned_by)}</span>}
        </span>
      </button>
    </li>
  )
}

const NotificationBell: React.FC = () => {
  const router = useRouter()
  const { notifications, unreadCount, loading, error, refresh, available, markRead, markAllRead } = useAdminNotifications()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const handleOpenNotification = (n: AdminNotification) => {
    void markRead(n.id)
    const route = safeRoute(n.action_url)
    setOpen(false)
    if (route) router.push(route)
  }

  const badge = unreadCount > 99 ? '99+' : String(unreadCount)

  // The backend has no notifications API: no bell rather than one that never works
  if (!available) return null

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative p-2 rounded-full text-gray-600 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-semibold flex items-center justify-center">
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 mt-2 z-50 w-[380px] max-w-[calc(100vw-1.5rem)] bg-white border border-gray-200 rounded-xl shadow-lg"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900">Notifications</h2>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={unreadCount === 0}
              className="text-xs font-medium text-blue-600 hover:underline disabled:text-gray-400 disabled:no-underline"
            >
              Mark all as read
            </button>
          </div>

          <div className="max-h-[420px] overflow-y-auto">
            {loading ? (
              <div className="p-6 flex items-center justify-center gap-2 text-sm text-gray-500">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading...
              </div>
            ) : error && notifications.length === 0 ? (
              <div className="p-4 flex items-center justify-between gap-3">
                <p className="text-sm text-red-700">{error}</p>
                <button type="button" onClick={() => void refresh()} className="text-sm font-medium text-red-700 underline">Retry</button>
              </div>
            ) : notifications.length === 0 ? (
              <p className="p-6 text-center text-sm text-gray-500">No notifications yet. You will be told here when a ticket is assigned to you.</p>
            ) : (
              <ul className="divide-y divide-gray-50">
                {notifications.map((n) => (
                  <NotificationRow key={n.id} n={n} onOpen={handleOpenNotification} />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// Off until the backend has the notifications API (see adminNotificationsEnabled)
const AdminNotificationBell: React.FC = () => (adminNotificationsEnabled() ? <NotificationBell /> : null)

export default AdminNotificationBell
