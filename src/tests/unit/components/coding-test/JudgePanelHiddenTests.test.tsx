/**
 * ADO 3222 - after Submit the panel said "7 of 7 tests passed" but listed only
 * Test Case 1-3. The backend runs the hidden cases too and, under the default
 * aggregate_only disclosure policy, leaves them out of `results` on purpose.
 * The panel must account for them as hidden, and must never show anything
 * about them beyond the count.
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import JudgePanel from '@/modules/assessment-runner/coding/_components/JudgePanel';
import type { JudgeResponse, JudgeTestCaseResult } from '@/modules/assessment-runner/coding/types';

function sample(index: number, passed = true): JudgeTestCaseResult {
  return {
    index,
    passed,
    status: passed ? 'passed' : 'wrong_answer',
    stdout: passed ? `out-${index}` : 'wrong',
    expected_output: `out-${index}`,
    stderr: '',
    wall_time_ms: 12,
  };
}

function hiddenRow(index: number, passed: boolean): JudgeTestCaseResult {
  // Shape the API returns for a hidden case: no stdout, expected or stderr.
  return {
    index, passed, status: passed ? 'passed' : 'wrong_answer',
    stdout: null, expected_output: null, stderr: null, wall_time_ms: null,
  } as unknown as JudgeTestCaseResult;
}

function judge(overrides: Partial<JudgeResponse>): JudgeResponse {
  return { verdict: 'accepted', passed: 7, total: 7, results: [sample(0), sample(1), sample(2)], ...overrides };
}

describe('JudgePanel hidden test cases (ADO 3222)', () => {
  it('explains the tests that are not listed as hidden test cases that passed', () => {
    render(<JudgePanel result={judge({})} mode="submit" />);

    expect(screen.getByText('7 of 7 tests passed')).toBeInTheDocument();
    expect(screen.getAllByText(/^Test Case \d$/)).toHaveLength(3);
    expect(screen.getByText('3 sample tests shown')).toBeInTheDocument();
    expect(screen.getByText('4 hidden test cases passed')).toBeInTheDocument();
  });

  it('reports how many hidden cases failed without exposing them', () => {
    // 3 samples passed, 2 of 4 hidden passed -> 5 of 7 overall.
    render(<JudgePanel result={judge({ verdict: 'wrong_answer', passed: 5 })} mode="submit" />);

    expect(screen.getByText('2 of 4 hidden test cases passed')).toBeInTheDocument();
    // Still only the three sample rows; no row, input or output for a hidden case.
    expect(screen.getAllByText(/^Test Case \d$/)).toHaveLength(3);
    expect(screen.queryByText(/Test Case [4-7]/)).not.toBeInTheDocument();
  });

  it('subtracts failed sample cases before counting hidden passes', () => {
    // 2 of 3 samples passed, all 4 hidden passed -> 6 of 7 overall.
    const results = [sample(0), sample(1, false), sample(2)];
    render(<JudgePanel result={judge({ verdict: 'wrong_answer', passed: 6, results })} mode="submit" />);

    expect(screen.getByText('4 hidden test cases passed')).toBeInTheDocument();
  });

  it('uses the singular for one hidden test case', () => {
    render(<JudgePanel result={judge({ passed: 4, total: 4 })} mode="submit" />);

    expect(screen.getByText('1 hidden test case passed')).toBeInTheDocument();
  });

  it('shows no hidden summary when every case is listed', () => {
    render(<JudgePanel result={judge({ passed: 3, total: 3 })} mode="submit" />);

    expect(screen.queryByText(/hidden test case/)).not.toBeInTheDocument();
  });

  it('folds hidden rows returned under pass_fail_per_case into the count, never a row', () => {
    // pass_fail_per_case: the API returns hidden cases with stdout and
    // expected_output nulled (careerbot-api comparator). 3 samples + 4 hidden.
    const results = [
      sample(0), sample(1), sample(2),
      ...[3, 4, 5, 6].map((i) => hiddenRow(i, i !== 6)),
    ];
    render(<JudgePanel result={judge({ verdict: 'wrong_answer', passed: 6, results })} mode="submit" />);

    expect(screen.getAllByText(/^Test Case \d$/)).toHaveLength(3);
    expect(screen.getByText('3 sample tests shown')).toBeInTheDocument();
    expect(screen.getByText('3 of 4 hidden test cases passed')).toBeInTheDocument();
    expect(screen.queryByText('(empty)')).not.toBeInTheDocument();
  });

  it('reports hidden counts, not "not run", when execution was unavailable', () => {
    const results = [sample(0, false), ...[1, 2].map((i) => hiddenRow(i, false))];
    render(
      <JudgePanel
        result={judge({ verdict: 'execution_unavailable', passed: 0, total: 3, results })}
        mode="submit"
      />,
    );

    expect(screen.getAllByText(/^Test Case \d$/)).toHaveLength(1);
    expect(screen.getByText('0 of 2 hidden test cases passed')).toBeInTheDocument();
  });

  it('counts only hidden cases on a compile error, never the sample rows', () => {
    // Shape careerbot-api returns for compile_error under aggregate_only:
    // judge_service runs every case, comparator keeps the sample rows (stdout
    // is a string) and the hidden ones are filtered out of results.
    const compileRow = (index: number): JudgeTestCaseResult => ({
      index, passed: false, status: 'compile_error' as unknown as JudgeTestCaseResult['status'],
      stdout: '', expected_output: `out-${index}`, stderr: 'SyntaxError', wall_time_ms: 0,
    });
    render(
      <JudgePanel
        result={judge({ verdict: 'compile_error', passed: 0, total: 7, results: [0, 1, 2].map(compileRow) })}
        mode="submit"
      />,
    );

    expect(screen.getAllByText(/^Test Case \d$/)).toHaveLength(3);
    expect(screen.getByText('0 of 4 hidden test cases passed')).toBeInTheDocument();
    expect(screen.queryByText(/not run/)).not.toBeInTheDocument();
  });

  it('keeps the hidden pass count when execution became unavailable part-way', () => {
    // 1 sample passed, 1 hidden passed, 1 hidden unavailable -> 2 of 3.
    const results = [sample(0), hiddenRow(1, true), hiddenRow(2, false)];
    render(
      <JudgePanel
        result={judge({ verdict: 'execution_unavailable', passed: 2, total: 3, results })}
        mode="submit"
      />,
    );

    expect(screen.getByText('1 of 2 hidden test cases passed')).toBeInTheDocument();
  });

  it('shows only the hidden count when every case is hidden', () => {
    render(<JudgePanel result={judge({ passed: 4, total: 4, results: [] })} mode="submit" />);

    expect(screen.getByText('4 hidden test cases passed')).toBeInTheDocument();
    expect(screen.queryByText(/^Test Case/)).not.toBeInTheDocument();
  });

  it('does not call a problem with no test cases "hidden"', () => {
    render(<JudgePanel result={judge({ verdict: 'no_test_cases', passed: 0, total: 0, results: [] })} mode="submit" />);

    expect(screen.queryByText(/hidden test case/)).not.toBeInTheDocument();
    expect(screen.getByText('No test case details available.')).toBeInTheDocument();
  });

  it('does not invent hidden cases for a Run, which only executes the samples', () => {
    render(<JudgePanel result={judge({})} mode="run" />);

    expect(screen.queryByText(/hidden test cases? passed/)).not.toBeInTheDocument();
  });
});
