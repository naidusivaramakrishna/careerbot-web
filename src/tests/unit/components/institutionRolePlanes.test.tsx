/**
 * P1 is LOCKED: "Each role has its OWN dashboard. Admin, CPO, HOD, Faculty, and
 * College Student never share one screen with role toggles."
 *
 * The CPO and HOD branches used to render ONE component with a `scope` prop.
 * These tests hold the split in place and check that each screen carries the
 * content its own section of the wireframe locks -- 3.2 department comparison
 * for the CPO, 3.3 faculty list for the HOD.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useInstitution: vi.fn(),
  useStudentsPaged: vi.fn(),
  useDepartments: vi.fn(),
  useBatches: vi.fn(),
  useSections: vi.fn(),
  useMembers: vi.fn(),
  useCohortComparison: vi.fn(),
  useLeaderboard: vi.fn(),
  useFacultyReport: vi.fn(),
  useRosterReport: vi.fn(),
  useSeatOverview: vi.fn(),
}));

vi.mock('@/modules/college/institution/context/InstitutionContext', () => ({
  useInstitution: mocks.useInstitution,
}));

vi.mock('@/modules/college/institution/hooks/useInstitutionResource', () => ({
  useStudentsPaged: mocks.useStudentsPaged,
  useDepartments: mocks.useDepartments,
  useBatches: mocks.useBatches,
  useSections: mocks.useSections,
  useMembers: mocks.useMembers,
  useCohortComparison: mocks.useCohortComparison,
  useLeaderboard: mocks.useLeaderboard,
  useFacultyReport: mocks.useFacultyReport,
  useRosterReport: mocks.useRosterReport,
  useSeatOverview: mocks.useSeatOverview,
}));

import { CpoOverview } from '@/modules/college/institution/progress/_components/overview/CpoOverview';
import { HodOverview } from '@/modules/college/institution/progress/_components/overview/HodOverview';

function state<T>(data: T) {
  return { data, isLoading: false, error: null, refetch: vi.fn() };
}

function setup({ role }: { role: 'cpo' | 'hod' }) {
  mocks.useInstitution.mockReturnValue({
    role,
    readOnlyReason: null,
    canWrite: () => true,
    allows: () => true,
    activeMembership: role === 'hod'
      ? { membership_id: 'hm', institution_id: 'i1', institution_name: 'VIT',
          role: 'hod', department_id: 'CSE' }
      : { membership_id: 'cm', institution_id: 'i1', institution_name: 'VIT',
          role: 'cpo', department_id: null },
  });
  mocks.useCohortComparison.mockReturnValue(
    state({
      groups: [
        { group: 'CSE', scored: 12, available: true, average: 54.2, median: 51 },
        { group: 'ECE', scored: 3, available: false, reason: 'cohort_too_small' },
        { group: 'MECH', scored: 20, available: true, average: 61.5, median: 60 },
      ],
    }),
  );
  mocks.useSeatOverview.mockReturnValue(
    state({ on_seats: false,
            students: { total: 0, invited: 0, signed_up: 0, not_invited: 0 } }),
  );
  mocks.useLeaderboard.mockReturnValue(
    state({ available: true, entries: [{ student_id: 's9', name: 'Opted In', readiness: 88 }] }),
  );
  mocks.useFacultyReport.mockReturnValue(
    state({
      items: [
        { membership_id: 'm1', account_id: 'acc-1', display_name: 'A Rao',
          department_id: 'CSE', assigned: 4, scored: 3, avg_readiness: 47.5 },
        { membership_id: 'm2', account_id: 'acc-2', display_name: 'S Khan',
          department_id: 'CSE', assigned: 0, scored: 0, avg_readiness: null },
      ],
      total: 2,
    }),
  );
  mocks.useRosterReport.mockReturnValue(
    state({
      items: [
        { student_id: 's1', full_name: 'R Nair', admission_number: 'A2201',
          college_email: null, department_id: 'CSE', section_id: null,
          batch_year: 2026, status: 'active', claim_status: 'unclaimed',
          readiness: 46.2, activities_scored: 3, activities_total: 5,
          last_activity_at: '2026-10-20T10:00:00+00:00' },
      ],
      total: 1,
    }),
  );
  mocks.useStudentsPaged.mockImplementation((params: { limit?: number }) =>
    // limit:1 calls are COUNT probes (total only); the limit:8/12 call is the list
    params?.limit === 1
      ? state({ items: [], total: 0, skip: 0, limit: 1 })
      : state({
          items: [
            {
              id: 's1', account_id: null, claim_status: 'unclaimed',
              institution_id: 'i1', department_id: 'CSE', full_name: 'R Nair',
              admission_number: 'A2201', college_email: null, batch_year: 2026,
              section_id: null, status: 'active', created_at: '2026-08-01',
            },
          ],
          total: 1, skip: 0, limit: params?.limit ?? 8,
        }),
  );
  mocks.useDepartments.mockReturnValue(
    state([
      { id: 'CSE', institution_id: 'i1', name: 'Computer Science' },
      { id: 'ECE', institution_id: 'i1', name: 'Electronics' },
    ]),
  );
  mocks.useBatches.mockReturnValue(state([{ id: 'b1', institution_id: 'i1', year: 2026 }]));
  mocks.useSections.mockReturnValue(
    state([
      { id: 'sec1', institution_id: 'i1', department_id: 'CSE', batch_id: 'b1', name: 'A' },
      { id: 'sec2', institution_id: 'i1', department_id: 'CSE', batch_id: 'b1', name: 'B' },
      { id: 'sec3', institution_id: 'i1', department_id: 'ECE', batch_id: 'b1', name: 'A' },
    ]),
  );
  mocks.useMembers.mockReturnValue(
    state([
      { membership_id: 'm1', account_id: 'acc-1', institution_id: 'i1', role: 'faculty', department_id: 'CSE', display_name: 'A Rao', active: true },
      { membership_id: 'm2', account_id: 'acc-2', institution_id: 'i1', role: 'faculty', department_id: 'CSE', display_name: 'S Khan', active: true },
      { membership_id: 'm3', account_id: 'acc-3', institution_id: 'i1', role: 'faculty', department_id: 'CSE', display_name: 'Left Last Year', active: false },
    ]),
  );
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('the CPO and HOD have separate screens', () => {
  it('the CPO screen is titled for the college, not the department', async () => {
    setup({ role: 'cpo' });
    render(<CpoOverview />);
    expect(await screen.findByText('College overview')).toBeInTheDocument();
    expect(screen.queryByText('Department overview')).not.toBeInTheDocument();
  });

  it('the HOD screen is titled for the department, not the college', async () => {
    setup({ role: 'hod' });
    render(<HodOverview />);
    expect(await screen.findByText('Department overview')).toBeInTheDocument();
    expect(screen.queryByText('College overview')).not.toBeInTheDocument();
  });

  it('the CPO screen carries the seats card (T14) and the HOD screen does not', async () => {
    setup({ role: 'cpo' });
    mocks.useSeatOverview.mockReturnValue(
      state({ on_seats: true, seat_period_end: '2027-06-30', period_ended: false,
              seats_purchased: 100, seats_used: 100, trial_seats: 0, seats_free: 0,
              students: { total: 100, invited: 10, signed_up: 80, not_invited: 10 } }),
    );
    const cpo = render(<CpoOverview />);
    expect(await screen.findByRole('heading', { name: 'Seats' })).toBeInTheDocument();
    expect(screen.getByText(/No free seats/)).toBeInTheDocument();
    cpo.unmount();

    setup({ role: 'hod' });
    render(<HodOverview />);
    await waitFor(() => expect(screen.getByText('Department overview')).toBeInTheDocument());
    expect(screen.queryByRole('heading', { name: 'Seats' })).not.toBeInTheDocument();
    expect(mocks.useSeatOverview).toHaveBeenCalledTimes(1);
  });

  it('department comparison is on the CPO screen (3.2) and not the HOD screen (3.3)', async () => {
    setup({ role: 'cpo' });
    const cpo = render(<CpoOverview />);
    // Matches twice by design: the section heading and the table's accessible
    // <caption>. Presence is the assertion, not uniqueness.
    await waitFor(() =>
      expect(screen.getAllByText('Department comparison').length).toBeGreaterThan(0),
    );
    cpo.unmount();

    setup({ role: 'hod' });
    render(<HodOverview />);
    await waitFor(() => expect(screen.getByText('Department overview')).toBeInTheDocument());
    expect(screen.queryAllByText('Department comparison')).toHaveLength(0);
  });

  it('the faculty list is on the HOD screen (3.3) and not the CPO screen (3.2)', async () => {
    setup({ role: 'hod' });
    const hod = render(<HodOverview />);
    expect(await screen.findByText('A Rao')).toBeInTheDocument();
    expect(screen.getByText('S Khan')).toBeInTheDocument();
    hod.unmount();

    setup({ role: 'cpo' });
    render(<CpoOverview />);
    await waitFor(() => expect(screen.getByText('College overview')).toBeInTheDocument());
    expect(screen.queryByText('A Rao')).not.toBeInTheDocument();
  });

  it('a faculty member who has left is not counted as teaching staff', async () => {
    setup({ role: 'hod' });
    render(<HodOverview />);
    expect(await screen.findByText('A Rao')).toBeInTheDocument();
    expect(screen.queryByText('Left Last Year')).not.toBeInTheDocument();
  });

  it('section counts per department come from the loaded list, not a request each', async () => {
    setup({ role: 'cpo' });
    render(<CpoOverview />);
    await waitFor(() =>
      expect(screen.getAllByText('Department comparison').length).toBeGreaterThan(0),
    );
    // Three sections across two departments: CSE has 2, ECE has 1. A request
    // per department would have been useSections(departmentId) -- assert every
    // call asked for the whole college instead.
    mocks.useSections.mock.calls.forEach((call) => {
      expect(call[0]).toBeUndefined();
    });
  });

  it('the CPO screen no longer withholds readiness (weights approved 2026-10-26)', async () => {
    setup({ role: 'cpo' });
    render(<CpoOverview />);
    await waitFor(() =>
      expect(screen.getAllByText('Department comparison').length).toBeGreaterThan(0),
    );
    expect(screen.queryByText(/Readiness and rank are not shown/i)).not.toBeInTheDocument();
  });
});

describe('readiness, rank and last activity on staff screens', () => {
  it('the CPO comparison shows each department average and its rank', async () => {
    setup({ role: 'cpo' });
    render(<CpoOverview />);
    expect(await screen.findByText('54.2')).toBeInTheDocument();
    // CSE 54.2 is behind MECH 61.5 -- but MECH is not a department in this
    // college's list, so it cannot take a place: CSE is 1 of 1.
    const cseRow = screen.getByText('Computer Science').closest('tr');
    expect(cseRow).toHaveTextContent('1 of 1');
    // ECE is below the floor: count only, no average, no rank.
    const eceRow = screen.getByText('Electronics').closest('tr');
    expect(eceRow).toHaveTextContent('3 scored, too few to show');
    expect(eceRow).not.toHaveTextContent('of 1');
  });

  it('the CPO sees the top students who opted in', async () => {
    setup({ role: 'cpo' });
    render(<CpoOverview />);
    expect(await screen.findByText('Top students')).toBeInTheDocument();
    expect(screen.getByText('Opted In')).toBeInTheDocument();
  });

  it('the HOD faculty list shows Assigned and Avg readiness from one report', async () => {
    setup({ role: 'hod' });
    render(<HodOverview />);
    const rao = (await screen.findByText('A Rao')).closest('tr');
    expect(rao).toHaveTextContent('4');
    expect(rao).toHaveTextContent('47.5');
    expect(rao).toHaveTextContent('3 of 4 scored');
    const khan = screen.getByText('S Khan').closest('tr');
    expect(khan).toHaveTextContent('No students');
    expect(mocks.useFacultyReport).toHaveBeenCalled();
  });

  it('the HOD sees their own department average and rank among departments', async () => {
    setup({ role: 'hod' });
    render(<HodOverview />);
    expect(await screen.findByText('54.2')).toBeInTheDocument();
    // Ranked against every department with an average: MECH 61.5 is ahead.
    expect(screen.getByText(/Rank 2 of 2 departments/)).toBeInTheDocument();
  });

  it('the HOD student list shows readiness and last activity per student', async () => {
    setup({ role: 'hod' });
    render(<HodOverview />);
    const row = (await screen.findByText('R Nair')).closest('tr');
    expect(row).toHaveTextContent('46.2');
    expect(row).toHaveTextContent('3/5');
    expect(row?.querySelector('time')?.getAttribute('datetime'))
      .toBe('2026-10-20T10:00:00+00:00');
  });
});
