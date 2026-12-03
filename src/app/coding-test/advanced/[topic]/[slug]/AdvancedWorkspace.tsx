'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ChevronDown, Loader2, Maximize2, Minimize2, Play, RotateCcw, Save as SaveIcon, Send, Trash2 } from 'lucide-react';
import { useCurrentUserId } from '@/modules/foundation/session-ui/useCurrentUserId';
import Breadcrumb from '@/components/coding-test/Breadcrumb';
import JudgePanel from '@/modules/assessment-runner/coding/_components/JudgePanel';
import { WorkspaceSkeleton } from '@/app/coding-test/_components/PracticeLoadingSkeleton';
import type { CodeEditorProps } from '@/modules/assessment-runner/coding/_components/CodeEditor';
import { fetchAdvancedPracticeProblem } from '@/modules/assessment-runner/coding/api';
import { RunApiError, runAsync, submitAsync, pollSubmitResult, jobRecordToJudgeResponse } from '@/modules/assessment-runner/coding/runApi';
import type { CodingProblemDetail, CodingTestLanguage, JudgeResponse } from '@/modules/assessment-runner/coding/types';
import { DIFFICULTY_BADGE, LANGUAGES } from '@/modules/assessment-runner/coding/ui';

const CodeEditor = dynamic<CodeEditorProps>(
  () => import('@/modules/assessment-runner/coding/_components/CodeEditor'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center bg-[#1e1e1e] text-sm text-slate-400">
        Loading editor…
      </div>
    ),
  },
);

type ActionState = 'idle' | 'running' | 'submitting';


const BASE = '/coding-test/advanced';

interface Props {
  topicName: string;
  topicSegment: string;
  slug: string;
}

export default function AdvancedWorkspace({ topicName, topicSegment, slug }: Props) {
  const { userId } = useCurrentUserId();

  const [problem, setProblem] = useState<CodingProblemDetail | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'error' | 'notfound' | 'ready'>('loading');
  const [loadError, setLoadError] = useState('');

  const [language, setLanguage] = useState<CodingTestLanguage>('python');

  useEffect(() => {
    const ctrl = new AbortController();
    setLoadState('loading');
    fetchAdvancedPracticeProblem(slug, ctrl.signal)
      .then((p) => {
        // A problem of another topic would show this route's breadcrumb.
        if (p.tag !== topicName) { setLoadState('notfound'); return; }
        setProblem(p); setLoadState('ready');
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // axios errors from httpClient are not DOMException — check message instead
        if (err?.message === 'canceled' || err?.code === 'ERR_CANCELED') return;
        if (err?.status === 404 || err?.response?.status === 404) {
          setLoadState('notfound'); return;
        }
        setLoadError(err instanceof Error ? err.message : 'Something went wrong.');
        setLoadState('error');
      });
    return () => ctrl.abort();
  }, [slug, topicName]);

  const [code, setCode] = useState<Record<CodingTestLanguage, string>>({
    python: '', java: '', cpp: '', c: '',
  });

  useEffect(() => {
    if (!problem) return;
    setCode({
      python: problem.starter_code?.python ?? '',
      java:   problem.starter_code?.java   ?? '',
      cpp:    problem.starter_code?.cpp    ?? '',
      c:      problem.starter_code?.c      ?? '',
    });
  }, [problem]);

  useEffect(() => {
    if (!userId || !problem) return;
    setCode((prev) => ({
      python: localStorage.getItem(`code:${userId}:${problem.slug}:python`) ?? prev.python,
      java:   localStorage.getItem(`code:${userId}:${problem.slug}:java`)   ?? prev.java,
      cpp:    localStorage.getItem(`code:${userId}:${problem.slug}:cpp`)    ?? prev.cpp,
      c:      localStorage.getItem(`code:${userId}:${problem.slug}:c`)      ?? prev.c,
    }));
  }, [userId, problem]);

  const handleCodeChange = useCallback((val: string) => {
    setCode((prev) => ({ ...prev, [language]: val }));
    if (userId && problem) {
      localStorage.setItem(`code:${userId}:${problem.slug}:${language}`, val);
    }
  }, [language, userId, problem]);

  const handleReset = useCallback(() => {
    if (!problem) return;
    const starter = problem.starter_code?.[language] ?? '';
    setCode((prev) => ({ ...prev, [language]: starter }));
    if (userId) {
      localStorage.removeItem(`code:${userId}:${problem.slug}:${language}`);
    }
  }, [problem, language, userId]);

  const handleSave = useCallback(() => {
    if (!userId || !problem) return;
    localStorage.setItem(`code:${userId}:${problem.slug}:${language}`, code[language]);
  }, [userId, problem, language, code]);

  // MCQ selected option (its index: two options may read the same)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const [actionState, setActionState] = useState<ActionState>('idle');
  const [judgeResult, setJudgeResult] = useState<JudgeResponse | null>(null);
  const [judgeMode, setJudgeMode] = useState<'run' | 'submit'>('run');
  const [actionError, setActionError] = useState<{ message: string; status?: number } | null>(null);
  const runAbortRef = useRef<AbortController | null>(null);
  const [activeTab, setActiveTab] = useState<'test-cases' | 'results'>('test-cases');
  const [fullScreen, setFullScreen] = useState(true);
  const [leftTab, setLeftTab] = useState<'problem' | 'solution' | 'discuss'>('problem');

  // Leaving the page cancels the in-flight Run / Submit (and its poll).
  useEffect(() => () => runAbortRef.current?.abort(), []);

  const isMcq = problem?.question_type === 'mcq';

  // The judge checks an MCQ by running the answer and comparing its output with the correct option number (1-based).
  const getSubmitCode = useCallback((): string => {
    if (isMcq) return `print(${(selectedIndex ?? 0) + 1})`;
    return code[language];
  }, [isMcq, selectedIndex, code, language]);

  const handleRun = useCallback(async () => {
    // runAbortRef is set while an action is in flight: a second trigger before the re-render sends nothing.
    if (!problem || actionState !== 'idle' || isMcq || runAbortRef.current) return;
    setFullScreen(false);
    const ctrl = new AbortController();
    runAbortRef.current = ctrl;
    setActionState('running');
    setActiveTab('results');
    setJudgeResult(null);
    setActionError(null);
    setJudgeMode('run');
    try {
      const result = await runAsync(problem.slug, language, code[language], 10000, ctrl.signal);
      setJudgeResult(result);
      setActiveTab('results');
    } catch (err) {
      // Only a cancellation (leaving the page) is silent; a lost connection (also status 0) is shown.
      if (ctrl.signal.aborted) return;
      setActionError({
        message: err instanceof RunApiError ? err.message : 'Failed to run code.',
        status: err instanceof RunApiError ? err.status : undefined,
      });
    } finally {
      if (runAbortRef.current === ctrl) {
        runAbortRef.current = null;
        setActionState('idle');
      }
    }
  }, [problem, actionState, isMcq, language, code]);

  const handleSubmit = useCallback(async () => {
    if (!problem || actionState !== 'idle' || runAbortRef.current) return;
    if (isMcq && selectedIndex === null) return;
    setFullScreen(false);
    const ctrl = new AbortController();
    runAbortRef.current = ctrl;
    setActionState('submitting');
    setActiveTab('results');
    setJudgeResult(null);
    setActionError(null);
    setJudgeMode('submit');
    const submitCode = getSubmitCode();
    try {
      const queued = await submitAsync(problem.slug, isMcq ? 'python' : language, submitCode, ctrl.signal);
      const record = await pollSubmitResult(queued.job_id, ctrl.signal);
      const result = jobRecordToJudgeResponse(record);
      setJudgeResult(result);
      setActiveTab('results');
    } catch (err) {
      // Only a cancellation (leaving the page) is silent; a lost connection (also status 0) is shown.
      if (ctrl.signal.aborted) return;
      setActionError({
        message: err instanceof RunApiError ? err.message : 'Failed to submit solution.',
        status: err instanceof RunApiError ? err.status : undefined,
      });
    } finally {
      if (runAbortRef.current === ctrl) {
        runAbortRef.current = null;
        setActionState('idle');
      }
    }
  }, [problem, actionState, isMcq, selectedIndex, language, getSubmitCode]);

  if (loadState === 'loading') return <WorkspaceSkeleton />;

  if (loadState === 'notfound') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-20">
        <p className="text-lg font-semibold text-slate-700">Problem not found.</p>
        <Link href={`${BASE}/${topicSegment}`} className="text-sm text-indigo-600 hover:underline">
          Back to {topicName}
        </Link>
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-20" role="alert">
        <p className="text-sm text-slate-700">{loadError || 'Something went wrong.'}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-700"
        >
          Try again
        </button>
      </div>
    );
  }

  const breadcrumbItems = [
    { label: 'Home', href: '/dashboard' },
    { label: 'Coding Practice', href: '/coding-test' },
    { label: 'Advanced Practice', href: BASE },
    { label: topicName, href: `${BASE}/${topicSegment}` },
    { label: problem!.title },
  ];

  return (
    <div className="flex overflow-hidden" style={{ height: 'calc(100vh - 56px)' }}>
      {/* Left: problem statement */}
      <section
        className={`flex ${isMcq ? 'w-full' : 'w-1/2 border-r border-slate-200'} flex-col overflow-hidden bg-white`}
        aria-label="Problem statement"
      >
        {/* Left-panel tabs — coding problems only */}
        {!isMcq && (
          <div className="flex shrink-0 border-b border-slate-200 bg-white">
            {(['problem', 'solution', 'discuss'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setLeftTab(tab)}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition capitalize ${
                  leftTab === tab
                    ? 'border-indigo-500 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>
        )}

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto">
          {/* MCQ layout (tabs-less) */}
          {isMcq && (
            <div className="p-6">
              <Breadcrumb items={breadcrumbItems} />

              <div className="mt-4 flex items-start justify-between gap-3">
                <h1 className="text-2xl font-bold leading-tight text-slate-900">{problem!.title}</h1>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${DIFFICULTY_BADGE[problem!.difficulty]}`}>
                  {problem!.difficulty}
                </span>
              </div>
              <p className="mt-1 text-sm font-medium text-slate-500">{problem!.tag}</p>

              <div className="mt-5 whitespace-pre-wrap text-[15px] leading-7 text-slate-700">
                {problem!.statement}
              </div>

              {/* MCQ options in the left panel */}
              {problem!.options && (
                <div className="mt-7">
                  <h2 className="mb-3 text-base font-semibold text-slate-900">Choose your answer</h2>
                  <fieldset>
                    <legend className="sr-only">Answer options</legend>
                    <div className="space-y-2">
                      {problem!.options.map((option, i) => (
                        <label
                          key={i}
                          className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                            selectedIndex === i
                              ? 'border-indigo-500 bg-indigo-50'
                              : 'border-slate-200 bg-white hover:border-indigo-200 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`mcq-${problem!.slug}`}
                            value={i + 1}
                            checked={selectedIndex === i}
                            disabled={actionState !== 'idle'}
                            onChange={() => { setSelectedIndex(i); setJudgeResult(null); setActionError(null); }}
                            className="mt-0.5 accent-indigo-600"
                          />
                          <span className="text-sm text-slate-700">{option}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={selectedIndex === null || actionState !== 'idle'}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {actionState === 'submitting'
                      ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      : <Send className="h-4 w-4" aria-hidden />}
                    Submit Answer
                  </button>
                  {judgeResult && (
                    <div className="mt-4">
                      <JudgePanel
                        result={judgeResult}
                        mode="submit"
                        isLoading={false}
                        errorMessage={actionError?.message}
                        errorStatus={actionError?.status}
                        onRetry={handleSubmit}
                        tableMode
                      />
                    </div>
                  )}
                  {actionError && !judgeResult && (
                    <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                      {actionError.message}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Coding problem layout with tabs */}
          {!isMcq && leftTab === 'problem' && (
            <div className="p-6">
              <Breadcrumb items={breadcrumbItems} />

              <div className="mt-4 flex items-start justify-between gap-3">
                <h1 className="text-2xl font-bold leading-tight text-slate-900">{problem!.title}</h1>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${DIFFICULTY_BADGE[problem!.difficulty]}`}>
                  {problem!.difficulty}
                </span>
              </div>
              <p className="mt-1 text-sm font-medium text-slate-500">{problem!.tag}</p>

              <div className="mt-5 whitespace-pre-wrap text-[15px] leading-7 text-slate-700">
                {problem!.statement}
              </div>

              {problem!.examples.length > 0 && (
                <div className="mt-7">
                  <h2 className="mb-3 text-base font-semibold text-slate-900">Examples</h2>
                  <div className="space-y-3">
                    {problem!.examples.map((ex, i) => (
                      <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <p className="font-mono text-sm leading-6 text-slate-700">
                          <span className="font-semibold text-slate-500">Input:</span>{' '}{ex.input}
                        </p>
                        <p className="mt-1 font-mono text-sm leading-6 text-slate-700">
                          <span className="font-semibold text-slate-500">Output:</span>{' '}{ex.output}
                        </p>
                        {ex.explanation && (
                          <p className="mt-2 text-sm leading-6 text-slate-500">
                            <span className="font-semibold">Explanation:</span>{' '}{ex.explanation}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {problem!.constraints.length > 0 && (
                <div className="mt-7">
                  <h2 className="mb-3 text-base font-semibold text-slate-900">Constraints</h2>
                  <ul className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-4">
                    {problem!.constraints.map((c, i) => (
                      <li key={i} className="flex items-start gap-2 font-mono text-sm text-slate-600">
                        <span className="mt-0.5 text-indigo-400">•</span>
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {!isMcq && leftTab === 'solution' && (
            <div className="p-6 text-sm text-slate-500">Solution will be available after you submit your answer.</div>
          )}

          {!isMcq && leftTab === 'discuss' && (
            <div className="p-6 text-sm text-slate-500">Discussions coming soon.</div>
          )}
        </div>
      </section>

      {/* Right: editor + judge panel (coding only) */}
      {!isMcq && (
        <section className="flex flex-1 flex-col overflow-hidden" aria-label="Code editor">
          {/* Action bar */}
          <div className="flex shrink-0 items-center gap-2 border-b border-slate-700 bg-[#252526] px-4 py-2">
            {/* Language selector */}
            <div className="relative">
              <select
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value as CodingTestLanguage);
                  setJudgeResult(null);
                  setActionError(null);
                }}
                disabled={actionState !== 'idle'}
                aria-label="Select language"
                className="appearance-none rounded bg-slate-700 py-0.5 pl-2 pr-6 text-xs font-medium text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-400"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" aria-hidden />
            </div>

            <span
              title="Coding Practice runs and submissions are free — no credits consumed"
              className="rounded-full bg-emerald-700/20 px-2 py-0.5 text-xs font-semibold text-emerald-400"
            >
              Free
            </span>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset"
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                Reset
              </button>
              <button
                type="button"
                onClick={handleSave}
                aria-label="Save"
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                <SaveIcon className="h-3.5 w-3.5" aria-hidden />
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Clear all code?')) {
                    setCode((prev) => ({ ...prev, [language]: '' }));
                    if (userId && problem) {
                      localStorage.removeItem(`code:${userId}:${problem.slug}:${language}`);
                    }
                  }
                }}
                aria-label="Clear"
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                Clear
              </button>
              <button
                type="button"
                onClick={() => setFullScreen((f) => !f)}
                aria-label={fullScreen ? 'Exit full screen' : 'Full screen'}
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-700 hover:text-white"
              >
                {fullScreen
                  ? <Minimize2 className="h-4 w-4" aria-hidden />
                  : <Maximize2 className="h-4 w-4" aria-hidden />}
              </button>
              <button
                type="button"
                onClick={handleRun}
                disabled={actionState !== 'idle'}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-500 disabled:opacity-50"
              >
                {actionState === 'running'
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  : <Play className="h-3.5 w-3.5" aria-hidden />}
                Run
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={actionState !== 'idle'}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {actionState === 'submitting'
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  : <Send className="h-3.5 w-3.5" aria-hidden />}
                Run & Submit
              </button>
            </div>
          </div>

          {/* Monaco editor */}
          <div className={fullScreen ? 'flex-1 overflow-hidden' : 'h-1/2 overflow-hidden'}>
            <CodeEditor
              language={language}
              value={code[language]}
              onChange={handleCodeChange}
              onCtrlEnter={handleRun}
              onCtrlS={handleSave}
            />
          </div>

          {/* Bottom tabs — hidden in full-screen */}
          {!fullScreen && (
            <div className="flex flex-1 flex-col overflow-hidden border-t border-slate-700">
              <div
                role="tablist"
                aria-label="Bottom panel"
                className="flex shrink-0 bg-[#252526]"
              >
                <button
                  id="tab-test-cases"
                  role="tab"
                  aria-selected={activeTab === 'test-cases'}
                  aria-controls="panel-test-cases"
                  onClick={() => setActiveTab('test-cases')}
                  className={`border-b-2 px-4 py-2 text-xs font-medium transition ${
                    activeTab === 'test-cases'
                      ? 'border-indigo-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Test Cases
                </button>
                <button
                  id="tab-results"
                  role="tab"
                  aria-selected={activeTab === 'results'}
                  aria-controls="panel-results"
                  onClick={() => setActiveTab('results')}
                  className={`border-b-2 px-4 py-2 text-xs font-medium transition ${
                    activeTab === 'results'
                      ? 'border-indigo-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Results
                </button>
              </div>
              <div className="flex-1 overflow-hidden bg-white">
                <div
                  id="panel-test-cases"
                  role="tabpanel"
                  aria-labelledby="tab-test-cases"
                  className="h-full overflow-y-auto p-4"
                  hidden={activeTab !== 'test-cases'}
                >
                  {!problem?.examples.length ? (
                    <p className="text-sm text-slate-500">No visible test cases.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <th scope="col" className="px-3 py-2.5">Input</th>
                            <th scope="col" className="px-3 py-2.5">Expected Output</th>
                          </tr>
                        </thead>
                        <tbody>
                          {problem!.examples.map((ex, i) => (
                            <tr key={i} className="border-b border-slate-100 last:border-0">
                              <td className="px-3 py-2 font-mono text-xs text-slate-700">{ex.input}</td>
                              <td className="px-3 py-2 font-mono text-xs text-emerald-700">{ex.output}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                <div
                  id="panel-results"
                  role="tabpanel"
                  aria-labelledby="tab-results"
                  className="h-full overflow-hidden"
                  hidden={activeTab !== 'results'}
                >
                  <JudgePanel
                    key={language}
                    result={judgeResult}
                    mode={judgeMode}
                    isLoading={actionState !== 'idle'}
                    loadingMessage={actionState === 'running' ? 'Running test cases…' : 'Submitting solution…'}
                    errorMessage={actionError?.message}
                    errorStatus={actionError?.status}
                    onRetry={judgeMode === 'run' ? handleRun : handleSubmit}
                    tableMode
                  />
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
