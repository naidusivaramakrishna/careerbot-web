'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, GraduationCap, Search } from 'lucide-react';
import { Button } from '@/modules/foundation/ui/doors/Button';
import { RENEWAL_LEAVER_LABELS } from '@/modules/college/institution/doors/institutionMessages';
import { formatCount, type LeaverMap } from '../seatRenewal';
import type { RenewalLeaverStatus, RenewalStudent } from '@/modules/college/institution/doors/types';
import { DataTable, OptionalCell, StackedCell } from '@/modules/college/app-shell/doors/DataTable';
import { Pill } from '@/modules/college/app-shell/doors/StatusPill';
import { FOCUS_RING } from '@/modules/foundation/ui/doors/tokens';

/** Rows per page. A large college has up to 20,000 students; rendering them
 *  all at once makes every tick re-render a huge table. */
export const RENEWAL_PAGE_SIZE = 100;

const ALL = '__all__';

/**
 * The enrolled students, one tick each. Ticked = carries on next year.
 * Unticked students get a Graduated / Left choice.
 *
 * Search, department filter and "leaving only" narrow what is SHOWN; they
 * never change anyone's tick, so a filtered-out student keeps their choice.
 */
export function RenewalStudentTable({
  students,
  leavers,
  editable,
  onToggle,
  onChoose,
}: {
  students: RenewalStudent[];
  leavers: LeaverMap;
  editable: boolean;
  onToggle: (id: string, stays: boolean, suggestedStatus: RenewalLeaverStatus) => void;
  onChoose: (id: string, status: RenewalLeaverStatus) => void;
}) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState(ALL);
  const [leavingOnly, setLeavingOnly] = useState(false);
  const [page, setPage] = useState(0);

  const departments = useMemo(() => {
    const seen = new Map<string, string>();
    students.forEach((s) => {
      const key = s.department_id ?? '';
      if (!seen.has(key)) seen.set(key, s.department_name || s.department_id || 'No department');
    });
    return Array.from(seen.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [students]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      if (department !== ALL && (s.department_id ?? '') !== department) return false;
      if (leavingOnly && !leavers[s.id]) return false;
      if (!q) return true;
      return s.full_name.toLowerCase().includes(q)
        || (s.admission_number ?? '').toLowerCase().includes(q);
    });
  }, [students, department, leavingOnly, leavers, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / RENEWAL_PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const rows = filtered.slice(current * RENEWAL_PAGE_SIZE, (current + 1) * RENEWAL_PAGE_SIZE);

  // Any change to what is shown starts again from the first page.
  const narrow = (fn: () => void) => {
    fn();
    setPage(0);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Search by name or admission number</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94a3b8]" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => narrow(() => setQuery(e.target.value))}
            placeholder="Search by name or admission number"
            className={`w-full rounded-lg border border-[#cbd5e1] bg-white py-2 pl-8 pr-3 text-[13px] ${FOCUS_RING}`}
          />
        </label>
        <label className="text-[13px]">
          <span className="sr-only">Department</span>
          <select
            aria-label="Department"
            value={department}
            onChange={(e) => narrow(() => setDepartment(e.target.value))}
            className={`rounded-lg border border-[#cbd5e1] bg-white px-2.5 py-2 text-[13px] ${FOCUS_RING}`}
          >
            <option value={ALL}>All departments</option>
            {departments.map(([id, name]) => (
              <option key={id || 'none'} value={id}>{name}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[13px] text-[#334155]">
          <input
            type="checkbox"
            checked={leavingOnly}
            onChange={(e) => narrow(() => setLeavingOnly(e.target.checked))}
            className="h-4 w-4"
          />
          Show only students leaving
        </label>
      </div>

      <DataTable<RenewalStudent>
        caption="Enrolled students"
        rows={rows}
        rowKey={(s) => s.id}
        columns={[
          {
            key: 'tick',
            header: 'Carries on',
            width: 'w-[96px]',
            render: (s) => (
              <input
                type="checkbox"
                aria-label={`${s.full_name} carries on next year`}
                checked={!leavers[s.id]}
                disabled={!editable}
                onChange={(e) => onToggle(s.id, e.target.checked, s.suggested_status ?? 'graduated')}
                className="h-4 w-4"
              />
            ),
          },
          {
            key: 'name',
            header: 'Student',
            render: (s) => (
              <StackedCell
                primary={<span className="font-medium text-[#0f172a]">{s.full_name}</span>}
                secondary={s.admission_number ?? 'No admission number'}
              />
            ),
          },
          {
            key: 'department',
            header: 'Department',
            secondary: true,
            render: (s) => <OptionalCell value={s.department_name || s.department_id} />,
          },
          {
            key: 'batch',
            header: 'Batch',
            width: 'w-[80px]',
            render: (s) => <OptionalCell value={s.batch_year} />,
          },
          {
            key: 'notes',
            header: 'Notes',
            render: (s) => (
              <span className="flex flex-wrap gap-1">
                {s.suggested === 'leaving' ? (
                  <Pill label="Passing out" tone="positive" icon={GraduationCap} />
                ) : null}
                {s.note === 'batch_year_missing' ? (
                  <Pill label="Batch year missing" tone="attention" icon={AlertTriangle} />
                ) : null}
                {s.note === 'batch_year_past' ? (
                  <Pill label="Batch year already passed" tone="attention" icon={AlertTriangle} />
                ) : null}
              </span>
            ),
          },
          {
            key: 'leaving',
            header: 'Leaving as',
            width: 'w-[140px]',
            render: (s) => {
              const status = leavers[s.id];
              if (!status) return <span className="text-[#94a3b8]">—</span>;
              return (
                <select
                  aria-label={`${s.full_name} leaving as`}
                  value={status}
                  disabled={!editable}
                  onChange={(e) => onChoose(s.id, e.target.value as RenewalLeaverStatus)}
                  className={`rounded-md border border-[#cbd5e1] bg-white px-2 py-1 text-[13px] ${FOCUS_RING}`}
                >
                  {(Object.keys(RENEWAL_LEAVER_LABELS) as RenewalLeaverStatus[]).map((v) => (
                    <option key={v} value={v}>{RENEWAL_LEAVER_LABELS[v]}</option>
                  ))}
                </select>
              );
            },
          },
        ]}
      />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#64748b]">
        <span>
          {filtered.length === 0
            ? 'No students match.'
            : `Showing ${formatCount(current * RENEWAL_PAGE_SIZE + 1)}–${formatCount(current * RENEWAL_PAGE_SIZE + rows.length)} of ${formatCount(filtered.length)}`}
        </span>
        {pageCount > 1 ? (
          <span className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled={current === 0}
              onClick={() => setPage(current - 1)}>
              Previous
            </Button>
            <span>Page {current + 1} of {pageCount}</span>
            <Button type="button" variant="outline" size="sm" disabled={current >= pageCount - 1}
              onClick={() => setPage(current + 1)}>
              Next
            </Button>
          </span>
        ) : null}
      </div>
    </div>
  );
}
