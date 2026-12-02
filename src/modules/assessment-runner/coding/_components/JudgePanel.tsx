'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, CheckCircle2, ChevronDown, ChevronRight,
  Clock, FlaskConical, Lock, Loader2, Play, RotateCw, XCircle,
} from 'lucide-react';

import type { JudgeResponse, JudgeTestCaseResult, JudgeStatus, JudgeVerdict } from '../types';

/* ── per-status config ── */
const STATUS_CFG: Record<JudgeStatus, { color: string; label: string }> = {
  passed:                { color: 'text-emerald-600', label: 'Passed'       },
  wrong_answer:          { color: 'text-rose-500',    label: 'Wrong Answer' },
  runtime_error:         { color: 'text-amber-500',   label: 'Runtime Error'},
  time_limit_exceeded:   { color: 'text-orange-500',  label: 'TLE'         },
  memory_limit_exceeded: { color: 'text-red-500',     label: 'MLE'         },
};

/* ── verdict → heading for non-standard outcomes ── */
const VERDICT_HEADING: Partial<Record<JudgeVerdict, string>> = {
  compile_error:         'Compilation Error',
  time_limit_compile:    'Compile Time Limit Exceeded',
  execution_unavailable: 'Execution Unavailable',
  no_test_cases:         'No Test Cases Found',
  runtime_error:         'Runtime Error',
  time_limit_exceeded:   'Time Limit Exceeded',
  memory_limit_exceeded: 'Memory Limit Exceeded',
};

function timeAgo(date: Date) {
  const secs = Math.floor((Date.now() - date.getTime()) / 1000);
  if (secs < 5)  return 'Just now';
  if (secs < 60) return `${secs}s ago`;
  return `${Math.floor(secs / 60)}m ago`;
}

/* ── clean checklist test-case row ── */
function TestCaseRow({
  tc, num,
}: { tc: JudgeTestCaseResult; num: number }) {
  const [open, setOpen] = useState(!tc.passed);
  const cfg = STATUS_CFG[tc.status] ?? STATUS_CFG.wrong_answer;

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
      >
        {/* Status icon */}
        <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
          tc.passed ? 'bg-emerald-100' : 'bg-rose-100'
        }`}>
          {tc.passed
            ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />
            : <XCircle      className="h-4 w-4 text-rose-500"    aria-hidden />}
        </div>

        {/* Label */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-800">Test Case {num}</p>
          {tc.wall_time_ms > 0 && (
            <p className="text-[11px] text-slate-400 mt-px flex items-center gap-1">
              <Clock className="h-3 w-3" aria-hidden />
              {tc.wall_time_ms}ms
            </p>
          )}
        </div>

        {/* Status badge */}
        <span className={`shrink-0 text-xs font-semibold ${cfg.color}`}>{cfg.label}</span>

        {/* Expand chevron */}
        {open
          ? <ChevronDown  className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />}
      </button>

      {/* Expanded details */}
      {open && (
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 space-y-3">
          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Expected</p>
            <pre className="whitespace-pre-wrap rounded bg-white border border-slate-200 px-3 py-2 font-mono text-[12px] leading-5 text-emerald-700">
              {tc.expected_output || '(empty)'}
            </pre>
          </div>
          {!tc.passed && tc.stdout && (
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Your Output</p>
              <pre className="whitespace-pre-wrap rounded bg-white border border-rose-200 px-3 py-2 font-mono text-[12px] leading-5 text-rose-600">{tc.stdout}</pre>
            </div>
          )}
          {!tc.passed && !tc.stdout && tc.message && (
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Hint</p>
              <p className="rounded bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] leading-5 text-amber-800">{tc.message}</p>
            </div>
          )}
          {tc.stderr && (
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Error</p>
              <pre className="whitespace-pre-wrap rounded bg-white border border-amber-200 px-3 py-2 font-mono text-[12px] leading-5 text-amber-700">{tc.stderr}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* A hidden case comes back (pass_fail_per_case policy, or when execution
   was unavailable) with stdout AND expected_output nulled by the API's
   comparator; a visible case always carries a stdout string. */
function isHiddenResult(tc: JudgeTestCaseResult): boolean {
  return tc.stdout == null && tc.expected_output == null;
}

/* ── history entry type (internal) ── */
interface HistoryItem {
  id: number;
  result: JudgeResponse;
  mode: 'run' | 'submit';
  timestamp: Date;
}

/* ── main component ── */
interface JudgePanelProps {
  result: JudgeResponse | null;
  mode: 'run' | 'submit';
  isLoading?: boolean;
  loadingMessage?: string;
  errorMessage?: string;
  errorStatus?: number;
  onRetry?: () => void;
  onFinish?: () => void;
  tableMode?: boolean;
}

function ResultTableRow({ tc }: { tc: JudgeTestCaseResult }) {
  // A job row can carry a verdict-like status (compile_error, execution_unavailable, ...) that is not a JudgeStatus.
  const verdictLabel = VERDICT_HEADING[tc.status as unknown as JudgeVerdict];
  const cfg = STATUS_CFG[tc.status] ?? (verdictLabel ? { color: 'text-amber-600', label: verdictLabel } : STATUS_CFG.wrong_answer);
  const actualOutput = tc.stdout ?? '';
  const noOutputMessage = !tc.passed && !actualOutput && tc.message;
  return (
    <tr className={tc.passed ? '' : 'bg-rose-50'}>
      <td className="px-3 py-2.5 font-mono text-xs text-slate-400">—</td>
      <td className="max-w-[200px] truncate px-3 py-2.5 font-mono text-xs text-emerald-700">
        {tc.expected_output ?? ''}
      </td>
      <td className={`max-w-[200px] px-3 py-2.5 text-xs ${tc.passed ? 'font-mono text-slate-700' : noOutputMessage ? 'italic text-amber-700' : 'truncate font-mono text-rose-600'}`}>
        {noOutputMessage ? tc.message : actualOutput}
      </td>
      <td className="whitespace-nowrap px-3 py-2.5">
        <span className={`text-xs font-semibold ${tc.passed ? 'text-emerald-600' : cfg.color}`}>
          {tc.passed ? 'Passed' : cfg.label}
        </span>
      </td>
    </tr>
  );
}

export default function JudgePanel({
  result, mode, isLoading, loadingMessage, errorMessage, errorStatus, onRetry, onFinish, tableMode,
}: JudgePanelProps) {
  const counterRef = useRef(0);
  const [history,    setHistory]    = useState<HistoryItem[]>([]);
  const [selectedId, setSelectedId] = useState<number>(-1);
  const [, setTick] = useState(0);

  /* accumulate non-null results; latest result = most recent top */
  useEffect(() => {
    if (!result) return;
    const id = ++counterRef.current;
    const item: HistoryItem = { id, result, mode, timestamp: new Date() };
    setHistory((prev) => [item, ...prev]);
    setSelectedId(id);
  }, [result, mode]);

  /* re-render time labels every 15 s */
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 15_000);
    return () => clearInterval(interval);
  }, []);

  const selected = history.find((h) => h.id === selectedId) ?? history[0];

  return (
    <div className="flex h-full overflow-hidden">

      {/* ══ Left sidebar: submission history (always shown) ══ */}
      <div className="flex w-[130px] shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-slate-50 p-2">
        <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">History</p>
        {history.length === 0 && (
          <p className="px-1 text-[11px] text-slate-400">No runs yet</p>
        )}
        {history.map((h) => {
          const isActive = h.id === selectedId;
          const ok = h.result.verdict === 'accepted';
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => setSelectedId(h.id)}
              className={`flex items-center gap-2 rounded-lg px-2 py-2 text-left transition ${
                isActive
                  ? ok ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'bg-rose-50 ring-1 ring-rose-200'
                  : 'hover:bg-slate-100'
              }`}
            >
              <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                ok ? 'bg-emerald-500' : 'bg-rose-500'
              }`}>
                {ok
                  ? <CheckCircle2 className="h-3 w-3 text-white" aria-hidden />
                  : <XCircle      className="h-3 w-3 text-white" aria-hidden />}
              </div>
              <div className="min-w-0">
                <p className={`truncate text-[11px] font-semibold ${
                  isActive
                    ? ok ? 'text-emerald-700' : 'text-rose-600'
                    : 'text-slate-600'
                }`}>
                  {h.mode === 'run' ? 'Run' : 'Submit'}
                </p>
                <p className="text-[10px] text-slate-400">{timeAgo(h.timestamp)}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* ══ Main content ══
          Loading and error states always supersede any prior result so the
          user can always see the spinner / error card after a subsequent run. */}
      <div className="flex flex-1 flex-col overflow-hidden bg-white">
        {isLoading ? (
          /* ── Running spinner ── */
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-400" aria-hidden />
            <p className="text-sm text-slate-400">{loadingMessage ?? 'Running your code…'}</p>
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full w-full animate-pulse rounded-full bg-indigo-500/50" />
            </div>
          </div>
        ) : errorMessage && !selected ? (
          /* ── Full-pane error card (no history to fall back on) ── */
          <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/10">
              <AlertCircle className="h-7 w-7 text-rose-600" aria-hidden />
            </div>
            <div>
              <p className="text-sm font-semibold text-rose-600">
                {errorStatus === 401 ? 'Sign in required' : errorStatus === 408 ? 'Request timed out' : 'Something went wrong'}
              </p>
              <p className="mt-1.5 text-xs leading-5 text-slate-500">{errorMessage}</p>
            </div>
            {errorStatus !== 401 && onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden />
                Try again
              </button>
            )}
          </div>
        ) : !selected ? (
          /* ── Idle / no results yet ── */
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <Play className="h-8 w-8 text-slate-600" aria-hidden />
            <p className="text-sm text-slate-500">
              Click <span className="font-semibold text-emerald-600">Run tests</span> to see results here.
            </p>
          </div>
        ) : (
          /* ── Result view ── */
          (() => {
            const { result: sel, mode: selMode } = selected;
            const accepted = sel.verdict === 'accepted';
            const failed   = sel.total - sel.passed;

            const verdictHeading =
              VERDICT_HEADING[sel.verdict]
                ?? (selMode === 'submit'
                  ? accepted ? 'Submission Passed' : 'Submission Failed'
                  : accepted ? 'All Sample Tests Passed' : 'Some Tests Failed');

            const verdictSub =
              selMode === 'submit'
                ? `Submitted ${timeAgo(selected.timestamp)}`
                : `Run ${timeAgo(selected.timestamp)}`;

            /* Highlight non-pass, non-wrong-answer verdicts distinctly */
            const isDiagnosticVerdict = !!VERDICT_HEADING[sel.verdict];

            /* Submit runs the hidden cases too. The API either leaves them out
               of `results` (aggregate_only, the default) or returns them with
               stdout and expected_output nulled (pass_fail_per_case, and the
               execution-unavailable path). Either way the panel accounts for
               them by COUNT only, so "7 of 7 passed" over 3 listed rows adds
               up (ADO 3222). Nothing else about a hidden case is shown. */
            const shown = sel.results.filter((tc) => !isHiddenResult(tc));
            const hiddenTotal =
              selMode === 'submit' ? Math.max(0, sel.total - shown.length) : 0;
            const shownPassed = shown.filter((tc) => tc.passed).length;
            const hiddenPassed = Math.min(hiddenTotal, Math.max(0, sel.passed - shownPassed));
            const plural = hiddenTotal !== 1 ? 's' : '';
            // Counts only. No "not run" wording: a zero pass count cannot tell
            // "failed" from "never executed" (execution can stop part-way).
            const hiddenLabel = hiddenTotal === 0
              ? ''
              : hiddenPassed === hiddenTotal
              ? `${hiddenTotal} hidden test case${plural} passed`
              : `${hiddenPassed} of ${hiddenTotal} hidden test case${plural} passed`;
            const hiddenOk = hiddenPassed === hiddenTotal;
            const hiddenSummary = hiddenTotal > 0 && (
              <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                  hiddenOk ? 'bg-emerald-100' : 'bg-rose-100'
                }`}>
                  <Lock className={`h-3.5 w-3.5 ${hiddenOk ? 'text-emerald-600' : 'text-rose-500'}`} aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-800">{hiddenLabel}</p>
                  <p className="mt-px text-[11px] text-slate-400">
                    Hidden test inputs and outputs are not shown.
                  </p>
                </div>
              </div>
            );

            return (
              <div className="flex flex-1 flex-col overflow-hidden">
                {/* ── Inline error banner when a new run errored but prior results are browseable ── */}
                {errorMessage && (
                  <div className="flex shrink-0 items-center gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-rose-600">
                        {errorStatus === 401 ? 'Sign in required' : errorStatus === 408 ? 'Request timed out' : 'Something went wrong'}
                      </p>
                      <p className="truncate text-xs text-slate-500">{errorMessage}</p>
                    </div>
                    {errorStatus !== 401 && onRetry && (
                      <button
                        type="button"
                        onClick={onRetry}
                        className="shrink-0 flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                      >
                        <RotateCw className="h-3 w-3" aria-hidden />
                        Retry
                      </button>
                    )}
                  </div>
                )}
                <div className="flex-1 overflow-y-auto p-5">
                  {/* Verdict heading */}
                  <h3 className={`text-xl font-bold ${
                    accepted
                      ? 'text-slate-800'
                      : isDiagnosticVerdict
                      ? 'text-amber-600'
                      : 'text-rose-600'
                  }`}>
                    {verdictHeading}
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-500">{verdictSub}</p>

                  {/* §6.1 Java intermittent compile_error: if compile_error but ≥1 test passed,
                      prompt the user to retry rather than treating it as a hard failure.
                      onRetry repeats the current mode's action, so the banner shows only on a
                      result of that mode: an older Run never triggers a Submit, or the reverse. */}
                  {sel.verdict === 'compile_error' && sel.passed >= 1 && selMode === mode && onRetry && (
                    <div className="mt-3 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
                      <div className="flex-1">
                        <p className="text-xs font-semibold text-amber-800">
                          Compilation failed on some test cases although others passed. This can happen on a first run — try again.
                        </p>
                        {selMode === 'submit' && (
                          <p className="mt-1 text-xs text-amber-700">Retry submits your code again and may use one of your submission attempts.</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={onRetry}
                        className="shrink-0 flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden />
                        Retry
                      </button>
                    </div>
                  )}

                  {/* Score bar — hide for diagnostic verdicts with 0/0 */}
                  {!(isDiagnosticVerdict && sel.total === 0) && (
                    <div className="mt-4">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-500">
                          {sel.passed} of {sel.total} test{sel.total !== 1 ? 's' : ''} passed
                        </span>
                        {failed > 0 && (
                          <span className="font-semibold text-rose-500">{failed} failed</span>
                        )}
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${
                            accepted ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          style={{ width: sel.total > 0 ? `${(sel.passed / sel.total) * 100}%` : '0%' }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Celebratory message */}
                  {accepted && (
                    <p className="mt-4 text-sm leading-6 text-slate-600">
                      Your code passed all our tests.{' '}
                      <span className="font-semibold text-emerald-600">Way to go!</span>
                    </p>
                  )}

                  {/* Test case checklist OR hidden-test summary */}
                  {shown.length === 0 ? (
                    hiddenTotal > 0 ? (
                      <div className="mt-4">{hiddenSummary}</div>
                    ) : (
                      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                        <p className="text-sm text-slate-500">No test case details available.</p>
                      </div>
                    )
                  ) : tableMode ? (
                    (() => {
                      const isCompilerError =
                        sel.verdict === 'compile_error' || sel.verdict === 'time_limit_compile';
                      const compilerStderr = shown.find((tc) => tc.stderr)?.stderr;
                      // A runtime error, TLE or MLE: the table has no error column, so the first failing case's error shows below it.
                      const failedStderr = shown.find((tc) => !tc.passed && tc.stderr)?.stderr;
                      return (
                        <div className="mt-4 space-y-3">
                          {isCompilerError && compilerStderr ? (
                            <div>
                              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                Compiler Output
                              </p>
                              <pre className="whitespace-pre-wrap rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 font-mono text-xs leading-5 text-amber-800">
                                {compilerStderr}
                              </pre>
                            </div>
                          ) : (
                            <div className="overflow-x-auto rounded-lg border border-slate-200">
                              <table className="w-full text-sm">
                                <thead>
                                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                                    <th scope="col" className="px-3 py-2.5">Input</th>
                                    <th scope="col" className="px-3 py-2.5">Expected Output</th>
                                    <th scope="col" className="px-3 py-2.5">Actual Output</th>
                                    <th scope="col" className="px-3 py-2.5">Result</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {shown.map((tc) => (
                                    <ResultTableRow key={tc.index} tc={tc} />
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                          {!(isCompilerError && compilerStderr) && failedStderr && (
                            <div>
                              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">Error</p>
                              <pre className="whitespace-pre-wrap rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 font-mono text-xs leading-5 text-rose-700">
                                {failedStderr}
                              </pre>
                            </div>
                          )}
                          {hiddenSummary}
                        </div>
                      );
                    })()
                  ) : (
                    <div className="mt-4 space-y-2">
                      {hiddenTotal > 0 && (
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          {`${shown.length} sample test${shown.length !== 1 ? 's' : ''} shown`}
                        </p>
                      )}
                      {shown.map((tc, i) => (
                        <TestCaseRow key={tc.index} tc={tc} num={i + 1} />
                      ))}
                      {hiddenSummary}
                    </div>
                  )}

                  {/* Hidden tests nudge (run mode only) */}
                  {selMode === 'run' && (
                    <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-indigo-100 bg-indigo-50 px-4 py-3">
                      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" aria-hidden />
                      <div>
                        <p className="text-[11px] font-semibold text-indigo-700 mb-0.5 flex items-center gap-1">
                          Hidden Test Cases
                          <Lock className="h-2.5 w-2.5 text-indigo-400" aria-hidden />
                        </p>
                        <p className="text-[11px] leading-5 text-indigo-600">
                          Click <span className="font-bold">Submit</span> to run against all hidden test cases and get your final verdict.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* ── Congratulations bar (submit + accepted) ── */}
                {selMode === 'submit' && accepted && (
                  <div className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-white px-5 py-3">
                    <p className="text-sm font-medium text-slate-700">
                      Congratulations, all tests have passed!
                    </p>
                    <button
                      type="button"
                      onClick={onFinish}
                      className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 active:scale-95"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden />
                      Finish lesson
                    </button>
                  </div>
                )}
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
}
