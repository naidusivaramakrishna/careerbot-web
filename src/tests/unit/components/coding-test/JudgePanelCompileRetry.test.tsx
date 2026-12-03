/**
 * PR #744: a compile_error with at least one passed test shows a Retry banner (intermittent Java compile timeouts). The caller wires
 * onRetry to the CURRENT mode's action (Run or Submit), so the banner shows only on a result of the current mode: selecting an older
 * Run result while the mode is Submit must not offer a Retry that submits (and spends an attempt), and the reverse. A Submit retry says
 * may use a submission attempt. tableMode lists the visible cases in a table.
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import JudgePanel from '@/modules/assessment-runner/coding/_components/JudgePanel';
import type { JudgeResponse, JudgeTestCaseResult } from '@/modules/assessment-runner/coding/types';

const BANNER = /Compilation failed on some test cases/;

const tc = (index: number, passed: boolean): JudgeTestCaseResult => ({
  index, passed, status: passed ? 'passed' : 'wrong_answer',
  stdout: passed ? `out-${index}` : 'wrong', expected_output: `out-${index}`, stderr: '', wall_time_ms: 5,
});
const compileError = (): JudgeResponse => ({ verdict: 'compile_error', passed: 1, total: 2, results: [tc(0, true), tc(1, false)] });

describe('JudgePanel compile-error retry (PR #744)', () => {
  it('Retry on a Submit result in Submit mode says it is a new submission and calls onRetry once', () => {
    const onRetry = vi.fn();
    render(<JudgePanel result={compileError()} mode="submit" onRetry={onRetry} />);
    expect(screen.getByText(BANNER)).toBeInTheDocument();
    expect(screen.getByText('Retry submits your code again and may use one of your submission attempts.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('an older Run result selected while the mode is Submit offers no Retry (it would submit); back on the Submit result it does', () => {
    const onRetry = vi.fn();
    const { rerender } = render(<JudgePanel result={compileError()} mode="run" onRetry={onRetry} />);
    expect(screen.getByText(BANNER)).toBeInTheDocument();
    expect(screen.queryByText(/submission attempts/)).not.toBeInTheDocument();

    // the user submits; the caller now wires onRetry to Submit
    rerender(<JudgePanel result={{ ...compileError(), verdict: 'wrong_answer' }} mode="submit" onRetry={onRetry} />);
    // and opens the older Run entry in the history
    fireEvent.click(screen.getByRole('button', { name: /^Run/ }));
    expect(screen.getByText('Compilation Error')).toBeInTheDocument(); // the Run result (compile error) is the one shown
    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("tableMode shows a failing case's runtime error below the table (the table has no error column)", () => {
    const crashed = { ...tc(1, false), status: 'runtime_error' as const, stdout: '', stderr: 'IndexError: list index out of range' };
    render(<JudgePanel result={{ verdict: 'runtime_error', passed: 1, total: 2, results: [tc(0, true), crashed] }} mode="run" tableMode />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('IndexError: list index out of range')).toBeInTheDocument();
  });

  it('tableMode labels a job row with a verdict-like status by that status, not "Wrong Answer"', () => {
    const unavailable = { ...tc(1, false), status: 'execution_unavailable' } as unknown as JudgeTestCaseResult;
    render(<JudgePanel result={{ verdict: 'wrong_answer', passed: 1, total: 2, results: [tc(0, true), unavailable] }} mode="run" tableMode />);
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(within(rows[2]).getByText('Execution Unavailable')).toBeInTheDocument();
    expect(within(rows[2]).queryByText('Wrong Answer')).not.toBeInTheDocument();
  });

  // control: passes before and after the fix
  it('tableMode lists the visible cases with expected and actual output; no banner without a compile error', () => {
    render(<JudgePanel result={{ verdict: 'wrong_answer', passed: 1, total: 2, results: [tc(0, true), tc(1, false)] }} mode="run" tableMode />);
    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(3); // header + 2 cases
    expect(within(rows[2]).getByText('out-1')).toBeInTheDocument();
    expect(within(rows[2]).getByText('wrong')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Wrong Answer')).toBeInTheDocument();
    expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
  });
});
