"use client"

import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { StaffMember } from '../../api/adminTicketApi'
import { roleLabel } from './staffUtils'

interface StaffPickerProps {
  staff: StaffMember[]
  /** Selected staff email, or '' */
  value: string
  onChange: (email: string) => void
  disabled?: boolean
  id?: string
}

/** Searchable staff selector: filter by name, email or role; shows each person's open-ticket count. */
const StaffPicker: React.FC<StaffPickerProps> = ({ staff, value, onChange, disabled, id }) => {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)

  const selected = staff.find((s) => s.email === value)

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return staff
    return staff.filter((s) =>
      [s.full_name, s.email, s.role, roleLabel(s.role)].some((f) => (f ?? '').toLowerCase().includes(q))
    )
  }, [staff, query])

  useEffect(() => setActive(0), [query, open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const choose = (s: StaffMember) => {
    onChange(s.email)
    setOpen(false)
    setQuery('')
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(i + 1, Math.max(matches.length - 1, 0)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && open && matches[active]) {
      e.preventDefault()
      choose(matches[active])
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation() // do not also close the drawer
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={disabled}
          placeholder="Search staff by name, email or role"
          value={open ? query : selected ? (selected.full_name || selected.email) : ''}
          onFocus={() => setOpen(true)}
          // A new search drops the earlier pick, so Assign never submits someone no longer shown
          onChange={(e) => { setQuery(e.target.value); setOpen(true); if (value) onChange('') }}
          onKeyDown={onKeyDown}
          className="w-full pl-3 pr-9 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
        />
        <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 w-full max-h-60 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg"
        >
          {matches.length === 0 ? (
            <li className="px-3 py-3 text-sm text-gray-500">{staff.length === 0 ? 'No staff available' : 'No staff match your search'}</li>
          ) : (
            matches.map((s, i) => (
              <li
                key={s.email}
                role="option"
                aria-selected={s.email === value}
                onMouseDown={(e) => { e.preventDefault(); choose(s) }}
                onMouseEnter={() => setActive(i)}
                className={`px-3 py-2 cursor-pointer ${i === active ? 'bg-blue-50' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-gray-900 truncate">{s.full_name || s.email}</span>
                  <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600 whitespace-nowrap">{roleLabel(s.role)}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
                  <span className="truncate">{s.email}</span>
                  {typeof s.open_tickets === 'number' && (
                    <span className="whitespace-nowrap">{s.open_tickets} open {s.open_tickets === 1 ? 'ticket' : 'tickets'}</span>
                  )}
                </div>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}

export default StaffPicker
