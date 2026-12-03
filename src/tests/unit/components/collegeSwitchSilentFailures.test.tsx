/**
 * ADO 2951 review r3 (ai-review P2 on 528bdeac, shepherd round 3).
 *
 * A college request that completes after the user switched college, role or
 * account is cancelled by the transport (institutionApi sendWithCollegeRenewal):
 * its answer belongs to the session they left. For a WRITE the server may well
 * have applied it, so a screen that writes its own failure copy ("Could not
 * save that", "Your choice has not changed") must stay silent for a cancelled
 * error instead of telling the user it was not saved. ErrorNotice / FormError
 * already render nothing for it. A real failure still shows its copy (controls).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

const completeTask = vi.fn();
const setTasks = vi.fn();
const downloadRosterCsv = vi.fn();
const setMyLeaderboardConsent = vi.fn();
const getMyStudentProfile = vi.fn();
vi.mock('@/modules/college/institution/api/institutionApi', async (importActual) => ({
  InstitutionApiError: (await importActual<typeof import('@/modules/college/institution/api/institutionApi')>()).InstitutionApiError,
  completeTask: (...a: unknown[]) => completeTask(...a),
  setTasks: (...a: unknown[]) => setTasks(...a),
  downloadRosterCsv: (...a: unknown[]) => downloadRosterCsv(...a),
  setMyLeaderboardConsent: (...a: unknown[]) => setMyLeaderboardConsent(...a),
  getMyStudentProfile: (...a: unknown[]) => getMyStudentProfile(...a),
}));

import { InstitutionApiError } from '@/modules/college/institution/api/institutionApi';
import { isCancelledRequest } from '@/modules/college/institution/lib/institutionMessages';
import { MyTasksCard } from '@/modules/college/institution/tasks/_components/MyTasksCard';
import { SetTaskForm } from '@/modules/college/institution/tasks/_components/SetTaskForm';
import { DownloadRosterButton } from '@/modules/college/institution/students/_components/DownloadRosterButton';
import { LeaderboardConsentToggle } from '@/modules/college/institution/progress/_components/LeaderboardConsentToggle';
import type { StudentTask } from '@/modules/college/institution/types/institution';

/** What the transport throws for a completion after a session switch. */
const cancelled = () => new InstitutionApiError({
  reason: 'INVALID_TOKEN',
  message: 'This request was for a college you are no longer in.',
  cancelled: true,
});
const realFailure = () => new InstitutionApiError({ reason: 'NETWORK' });

const task: StudentTask = {
  id: 't1', student_id: 's1', title: 'Finish the mock test', details: null,
  due_at: null, status: 'pending', completed_at: null, set_by: 'f1',
};

beforeEach(() => {
  completeTask.mockReset();
  setTasks.mockReset();
  downloadRosterCsv.mockReset();
  setMyLeaderboardConsent.mockReset();
  getMyStudentProfile.mockReset();
});

describe('isCancelledRequest', () => {
  it('is true only for a cancelled college error', () => {
    expect(isCancelledRequest(cancelled())).toBe(true);
    expect(isCancelledRequest(realFailure())).toBe(false);
    expect(isCancelledRequest(new Error('x'))).toBe(false);
    expect(isCancelledRequest(null)).toBe(false);
    expect(isCancelledRequest(undefined)).toBe(false);
  });
});

describe('a write cancelled by a college switch is not reported as "not saved"', () => {
  const tick = async () => {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /mark .* as done/i }));
    });
  };

  it('student task tick: no "could not save"', async () => {
    completeTask.mockRejectedValueOnce(cancelled());
    render(<MyTasksCard tasks={[task]} />);
    await tick();
    expect(completeTask).toHaveBeenCalledWith('t1');
    expect(screen.queryByText(/could not save/i)).not.toBeInTheDocument();
  });

  it('student task tick: a real failure still says so (control)', async () => {
    completeTask.mockRejectedValueOnce(realFailure());
    render(<MyTasksCard tasks={[task]} />);
    await tick();
    expect(screen.getByText(/could not save/i)).toBeInTheDocument();
  });

  const submitTask = async () => {
    fireEvent.change(screen.getByPlaceholderText('Finish the mock test'), {
      target: { value: 'Read chapter 4' },
    });
    await act(async () => {
      fireEvent.submit(screen.getByPlaceholderText('Finish the mock test').closest('form')!);
    });
  };

  it('set a task: no "could not set the task"', async () => {
    setTasks.mockRejectedValueOnce(cancelled());
    render(<SetTaskForm studentIds={['s1']} />);
    await submitTask();
    expect(setTasks).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/could not set the task/i)).not.toBeInTheDocument();
  });

  it('set a task: a real failure still says so (control)', async () => {
    setTasks.mockRejectedValueOnce(realFailure());
    render(<SetTaskForm studentIds={['s1']} />);
    await submitTask();
    expect(screen.getByText(/could not set the task/i)).toBeInTheDocument();
  });

  const toggle = async () => {
    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: /show my name on the leaderboard/i }));
    });
  };

  it('leaderboard consent: no "your choice has not changed"', async () => {
    setMyLeaderboardConsent.mockRejectedValueOnce(cancelled());
    render(<LeaderboardConsentToggle optIn={false} />);
    await toggle();
    expect(screen.queryByText(/has not changed|could not/i)).not.toBeInTheDocument();
  });

  it('leaderboard consent: a read-back cancelled by the switch says nothing either', async () => {
    // The PUT answered without opt_in, so the profile is read back -- and the
    // user left the college while that read was in flight.
    setMyLeaderboardConsent.mockResolvedValueOnce({ changed: true });
    getMyStudentProfile.mockRejectedValueOnce(cancelled());
    render(<LeaderboardConsentToggle optIn={false} />);
    await toggle();
    expect(getMyStudentProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/has not changed|could not/i)).not.toBeInTheDocument();
  });

  it("leaderboard consent: a save cancelled after the switch ends on the NEW session's value, not the old one", async () => {
    // Codex on f8435fa9: A is off, the student turns it on; they switch to B,
    // where consent is ON, while the save is in flight (the prop changes but
    // the sync effect skips it mid-save); the cancelled save must not put A's
    // "off" back over B's "on".
    let refuse!: (e: unknown) => void;
    setMyLeaderboardConsent.mockReturnValueOnce(new Promise((_res, rej) => { refuse = rej; }));
    const { rerender } = render(<LeaderboardConsentToggle optIn={false} />);
    await toggle();
    rerender(<LeaderboardConsentToggle optIn />);
    await act(async () => { refuse(cancelled()); });
    const sw = screen.getByRole('switch', { name: /show my name on the leaderboard/i });
    expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(sw).toBeEnabled();
    expect(screen.queryByText(/has not changed|could not/i)).not.toBeInTheDocument();
  });

  it('leaderboard consent: a cancelled save with B also OFF ends off (control for the above)', async () => {
    let refuse!: (e: unknown) => void;
    setMyLeaderboardConsent.mockReturnValueOnce(new Promise((_res, rej) => { refuse = rej; }));
    const { rerender } = render(<LeaderboardConsentToggle optIn={false} />);
    await toggle();
    rerender(<LeaderboardConsentToggle optIn={false} />);
    await act(async () => { refuse(cancelled()); });
    expect(screen.getByRole('switch', { name: /show my name on the leaderboard/i }))
      .toHaveAttribute('aria-checked', 'false');
  });

  it('leaderboard consent: a real failure still says so (control)', async () => {
    setMyLeaderboardConsent.mockRejectedValueOnce(realFailure());
    render(<LeaderboardConsentToggle optIn={false} />);
    await toggle();
    expect(screen.getByText(/has not changed/i)).toBeInTheDocument();
  });
});

describe('a read cancelled by a college switch is silent too (sibling)', () => {
  it('roster export: no "could not build the export"', async () => {
    downloadRosterCsv.mockRejectedValueOnce(cancelled());
    render(<DownloadRosterButton />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /export csv/i })); });
    expect(downloadRosterCsv).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/could not build the export/i)).not.toBeInTheDocument();
  });

  it('roster export: a real failure still says so (control)', async () => {
    downloadRosterCsv.mockRejectedValueOnce(realFailure());
    render(<DownloadRosterButton />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /export csv/i })); });
    expect(screen.getByText(/could not build the export/i)).toBeInTheDocument();
  });
});
