/**
 * PR #746 workspaces: the Learning Path PracticeWorkspace (/coding-test/lang/<language>/<topic>/<slug>) and the
 * AdvancedWorkspace (/coding-test/advanced/<topic>/<slug>), through the real runApi / api with the HTTP client mocked.
 * - Run / Submit that cannot reach the server shows the error (a lost connection is not a cancellation), and the next
 *   action still works; a second trigger while one is in flight sends nothing.
 * - Leaving the page cancels the in-flight request or poll.
 * - An accepted submit sends no other request (no discarded "revalidation" GETs).
 * - A problem outside the routed language / topic is "Problem not found"; a malformed or unknown topic is a 404.
 * - Advanced MCQ: the answer is sent as a program printing the chosen option's number (how the judge checks an MCQ),
 *   and the MCQ uses the whole width. Switching language clears the previous language's result.
 */
import { AxiosError, CanceledError } from 'axios';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { CodingProblemDetail } from '@/modules/assessment-runner/coding/types';

configure({ asyncUtilTimeout: 10000 });
vi.setConfig({ testTimeout: 120000 });

const { getMock, postMock } = vi.hoisted(() => ({ getMock: vi.fn(), postMock: vi.fn() }));
vi.mock('@/modules/foundation/http/doors/http', () => ({ httpClient: { get: getMock, post: postMock } }));
vi.mock('@/modules/foundation/session-ui/useCurrentUserId', () => ({
  useCurrentUserId: () => ({ userId: 'u1', isLoading: false, error: null }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/coding-test',
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
}));
// The Monaco editor: a textarea, plus a key that fires Ctrl+Enter twice in one tick (before React re-renders).
vi.mock('next/dynamic', () => ({
  default: () => (props: { value: string; onChange: (v: string) => void; onCtrlEnter?: () => void }) => (
    <div>
      <textarea aria-label="code" value={props.value} onChange={(e) => props.onChange(e.target.value)} />
      <button type="button" onClick={() => { props.onCtrlEnter?.(); props.onCtrlEnter?.(); }}>ctrl-enter twice</button>
    </div>
  ),
}));

import PracticeWorkspace from '@/app/coding-test/lang/[language]/[topic]/[slug]/PracticeWorkspace';
import ProblemWorkspacePage from '@/app/coding-test/lang/[language]/[topic]/[slug]/page';
import AdvancedWorkspace from '@/app/coding-test/advanced/[topic]/[slug]/AdvancedWorkspace';
import AdvancedProblemPage from '@/app/coding-test/advanced/[topic]/[slug]/page';
import AdvancedTopicPage from '@/app/coding-test/advanced/[topic]/page';
import AdvancedQuestions from '@/app/coding-test/advanced/[topic]/AdvancedQuestions';
import { getLanguageConfig } from '@/modules/assessment-runner/coding/languageConfig';

const python = getLanguageConfig('python')!;

const problem = (extra: Partial<CodingProblemDetail> = {}): CodingProblemDetail => ({
  slug: 'two-sum', title: 'Two Sum', difficulty: 'easy', tag: 'Arrays', statement: 'Add them.',
  examples: [{ input: '1 2', output: '3' }], constraints: [],
  starter_code: { python: 'print()', java: '', cpp: '', c: '' },
  expected_time_complexity: 'O(1)', expected_space_complexity: 'O(1)',
  practice_track: 'learning_path', owning_language: 'python', question_type: 'coding', options: null,
  ...extra,
});

const ACCEPTED = { verdict: 'accepted', passed: 1, total: 1, results: [{ index: 0, passed: true, status: 'passed', stdout: '3', expected_output: '3' }] };
const networkError = () => new AxiosError('Network Error', 'ERR_NETWORK');
const NETWORK_MESSAGE = /Could not reach the server/;

// A request that stays in flight until answered, and fails like axios when its signal aborts.
function pending() {
  let resolve!: (v: unknown) => void;
  let signal: AbortSignal | undefined;
  const impl = (_url: string, _body: unknown, config?: { signal?: AbortSignal }) => new Promise((res, rej) => {
    resolve = res;
    signal = config?.signal;
    signal?.addEventListener('abort', () => rej(new CanceledError()), { once: true });
  });
  return { impl, resolve: (v: unknown) => resolve(v), signal: () => signal };
}

function serveLearningPathProblem(p: CodingProblemDetail) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ status: 200, ok: true, json: async () => p })));
}

function serveAdvancedProblem(p: CodingProblemDetail) {
  getMock.mockImplementation(async (url: string) => {
    if (url.startsWith('/coding-test/advanced-practice/problems/')) return { data: p };
    throw new Error(`unexpected GET ${url}`);
  });
}

const renderPractice = (p = problem(), topic = 'Arrays') => {
  serveLearningPathProblem(p);
  return render(<PracticeWorkspace config={python} topicName={topic} topicSegment={encodeURIComponent(topic)} slug={p.slug} />);
};

const runButton = () => screen.getByRole('button', { name: /^Run$/ });
const submitButton = () => screen.getByRole('button', { name: /Run & Submit/ });
const postsTo = (path: string) => postMock.mock.calls.filter(([url]) => url === path);

beforeEach(() => {
  getMock.mockReset();
  postMock.mockReset();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('PracticeWorkspace (Learning Path)', () => {
  it('control: Run sends the code and shows the result', async () => {
    postMock.mockResolvedValueOnce({ data: ACCEPTED });
    renderPractice();
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'code' })).toHaveValue('print()'));
    fireEvent.click(runButton());
    expect(await screen.findByText('1 of 1 test passed')).toBeVisible();
    expect(postsTo('/coding-test/run-async')).toHaveLength(1);
    expect(postMock.mock.calls[0][1]).toMatchObject({ problem_slug: 'two-sum', language: 'python', code: 'print()' });
  });

  it('Run that cannot reach the server shows the error, and the next Run works', async () => {
    postMock.mockRejectedValueOnce(networkError()).mockResolvedValueOnce({ data: ACCEPTED }).mockRejectedValueOnce(networkError());
    renderPractice();
    fireEvent.click(await screen.findByRole('button', { name: /^Run$/ }));
    expect(await screen.findByText(NETWORK_MESSAGE)).toBeVisible();
    expect(postsTo('/coding-test/run-async')).toHaveLength(1);
    await waitFor(() => expect(runButton()).toBeEnabled());
    fireEvent.click(runButton());
    expect(await screen.findByText('1 of 1 test passed')).toBeVisible();
    expect(postsTo('/coding-test/run-async')).toHaveLength(2);
    // a failure after a result: the error banner (with Retry) shows above the earlier result
    await waitFor(() => expect(runButton()).toBeEnabled());
    fireEvent.click(runButton());
    expect(await screen.findByText(NETWORK_MESSAGE)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('Submit that cannot reach the server shows the error, and the next Submit polls and shows the verdict', async () => {
    postMock.mockRejectedValueOnce(networkError()).mockResolvedValueOnce({ data: { job_id: 'job-1', status: 'queued' } });
    getMock.mockResolvedValue({ data: { job_id: 'job-1', status: 'complete', ...ACCEPTED } });
    renderPractice();
    fireEvent.click(await screen.findByRole('button', { name: /Run & Submit/ }));
    expect(await screen.findByText(NETWORK_MESSAGE)).toBeVisible();
    expect(getMock).not.toHaveBeenCalled();
    await waitFor(() => expect(submitButton()).toBeEnabled());
    fireEvent.click(submitButton());
    expect(await screen.findByText('1 of 1 test passed')).toBeVisible();
    expect(postsTo('/coding-test/submit-async')).toHaveLength(2);
  });

  it('an accepted submit sends no request other than the submit and its poll', async () => {
    postMock.mockResolvedValueOnce({ data: { job_id: 'job-1', status: 'queued' } });
    getMock.mockResolvedValue({ data: { job_id: 'job-1', status: 'complete', ...ACCEPTED } });
    renderPractice();
    fireEvent.click(await screen.findByRole('button', { name: /Run & Submit/ }));
    expect(await screen.findByText('1 of 1 test passed')).toBeVisible();
    await new Promise((r) => setTimeout(r, 100));
    expect(getMock.mock.calls.map(([url]) => url)).toEqual(['/coding-test/submit-result/job-1']);
    expect(postMock).toHaveBeenCalledTimes(1);
  });

  it('a second Run fired before the first re-renders sends nothing, and Run stays disabled until the first answers', async () => {
    const run = pending();
    postMock.mockImplementationOnce(run.impl).mockResolvedValueOnce({ data: ACCEPTED });
    renderPractice();
    fireEvent.click(await screen.findByRole('button', { name: 'ctrl-enter twice' }));
    await waitFor(() => expect(postsTo('/coding-test/run-async')).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(run.signal()?.aborted).toBe(false);
    expect(runButton()).toBeDisabled();
    run.resolve({ data: ACCEPTED });
    expect(await screen.findByText('1 of 1 test passed')).toBeVisible();
    await waitFor(() => expect(runButton()).toBeEnabled());
    fireEvent.click(runButton());
    await waitFor(() => expect(postsTo('/coding-test/run-async')).toHaveLength(2));
  });

  it('leaving the page cancels an in-flight Run and an in-flight submit poll; a new page works', async () => {
    const run = pending();
    postMock.mockImplementationOnce(run.impl);
    const first = renderPractice();
    fireEvent.click(await screen.findByRole('button', { name: /^Run$/ }));
    await waitFor(() => expect(run.signal()).toBeDefined());
    first.unmount();
    expect(run.signal()!.aborted).toBe(true);

    const poll = pending();
    postMock.mockResolvedValueOnce({ data: { job_id: 'job-2', status: 'queued' } });
    getMock.mockImplementationOnce((url: string, config?: { signal?: AbortSignal }) => poll.impl(url, undefined, config));
    const second = renderPractice();
    fireEvent.click(await screen.findByRole('button', { name: /Run & Submit/ }));
    await waitFor(() => expect(poll.signal()).toBeDefined());
    second.unmount();
    expect(poll.signal()!.aborted).toBe(true);

    postMock.mockResolvedValueOnce({ data: ACCEPTED });
    renderPractice();
    fireEvent.click(await screen.findByRole('button', { name: /^Run$/ }));
    expect(await screen.findByText('1 of 1 test passed')).toBeVisible();
  });

  it('a problem owned by another language, or tagged with another topic, is "Problem not found" and cannot be run', async () => {
    renderPractice(problem({ owning_language: 'java' }));
    expect(await screen.findByText('Problem not found.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Run$/ })).toBeNull();
    cleanup();
    renderPractice(problem({ tag: 'Strings' }));
    expect(await screen.findByText('Problem not found.')).toBeInTheDocument();
    expect(postMock).not.toHaveBeenCalled();
  });

  it('control: an Advanced Practice problem with this topic (the topic list includes them) opens in any language', async () => {
    renderPractice(problem({ practice_track: 'advanced_practice', owning_language: null }));
    expect(await screen.findByRole('button', { name: /^Run$/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Two Sum' })).toBeInTheDocument();
  });

  it('an MCQ (the topic list includes them) cannot be answered in this editor: no Run/Submit, a link to its Advanced page', async () => {
    renderPractice(problem({ practice_track: 'advanced_practice', owning_language: null, question_type: 'mcq', options: ['a', 'b'] }));
    expect(await screen.findByText(/multiple-choice question/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Answer it in Advanced Practice' })).toHaveAttribute('href', '/coding-test/advanced/Arrays/two-sum');
    expect(screen.queryByRole('button', { name: /^Run$/ })).toBeNull();
    cleanup();
    renderPractice(problem({ question_type: 'mcq', options: ['a', 'b'] }));
    expect(await screen.findByText(/multiple-choice question/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Answer it in Advanced Practice' })).toBeNull();
    expect(postMock).not.toHaveBeenCalled();
  });

  it('the page 404s for an unknown language, an unknown topic and a malformed topic escape', async () => {
    const page = (language: string, topic: string) =>
      ProblemWorkspacePage({ params: Promise.resolve({ language, topic, slug: 'two-sum' }) });
    await expect(page('ruby', 'Arrays')).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(page('python', 'Not A Topic')).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(page('python', '%')).rejects.toThrow('NEXT_NOT_FOUND');
    const ok = await page('python', 'Variables%20%26%20Data%20Types');
    expect(ok.props).toMatchObject({ topicName: 'Variables & Data Types', topicSegment: 'Variables%20%26%20Data%20Types', slug: 'two-sum' });
    // A topic with a slash links back as one segment, whether the param arrives encoded or decoded.
    for (const topic of ['Math%20%2F%20Number%20Theory', 'Math / Number Theory']) {
      expect((await page('python', topic)).props).toMatchObject({ topicName: 'Math / Number Theory', topicSegment: 'Math%20%2F%20Number%20Theory' });
    }
  });
});

const advanced = (extra: Partial<CodingProblemDetail> = {}) =>
  problem({ practice_track: 'advanced_practice', owning_language: null, tag: 'Graphs', ...extra });

const renderAdvanced = (p = advanced(), topic = 'Graphs') => {
  serveAdvancedProblem(p);
  return render(<AdvancedWorkspace topicName={topic} topicSegment={encodeURIComponent(topic)} slug={p.slug} />);
};

describe('AdvancedWorkspace', () => {
  it('Run and Submit that cannot reach the server show the error; the next Run works', async () => {
    postMock.mockRejectedValueOnce(networkError()).mockRejectedValueOnce(networkError()).mockResolvedValueOnce({ data: ACCEPTED });
    renderAdvanced();
    fireEvent.click(await screen.findByRole('button', { name: /^Run$/ }));
    expect(await screen.findByText(NETWORK_MESSAGE)).toBeVisible();
    await waitFor(() => expect(submitButton()).toBeEnabled());
    fireEvent.click(submitButton());
    await waitFor(() => expect(postsTo('/coding-test/submit-async')).toHaveLength(1));
    await waitFor(() => expect(runButton()).toBeEnabled());
    expect(screen.getByText(NETWORK_MESSAGE)).toBeVisible();
    fireEvent.click(runButton());
    expect(await screen.findByText('1 of 1 test passed')).toBeVisible();
  });

  it('leaving the page cancels an in-flight Run', async () => {
    const run = pending();
    postMock.mockImplementationOnce(run.impl);
    const view = renderAdvanced();
    fireEvent.click(await screen.findByRole('button', { name: /^Run$/ }));
    await waitFor(() => expect(run.signal()).toBeDefined());
    view.unmount();
    expect(run.signal()!.aborted).toBe(true);
  });

  it('the language cannot change during a Run, and a change clears the previous language\'s result', async () => {
    const run = pending();
    postMock.mockImplementationOnce(run.impl).mockResolvedValueOnce({ data: ACCEPTED });
    renderAdvanced();
    fireEvent.click(await screen.findByRole('button', { name: /^Run$/ }));
    const select = screen.getByRole('combobox', { name: 'Select language' });
    await waitFor(() => expect(select).toBeDisabled());
    run.resolve({ data: ACCEPTED });
    expect(await screen.findByText('1 of 1 test passed')).toBeVisible();
    await waitFor(() => expect(select).toBeEnabled());
    fireEvent.change(select, { target: { value: 'java' } });
    await waitFor(() => expect(screen.queryByText('1 of 1 test passed')).toBeNull());
    fireEvent.click(runButton());
    expect(await screen.findByText('1 of 1 test passed')).toBeVisible();
    expect(postMock.mock.calls[1][1]).toMatchObject({ language: 'java' });
  });

  it('a problem tagged with another topic is "Problem not found"', async () => {
    renderAdvanced(advanced({ tag: 'Trees' }));
    expect(await screen.findByText('Problem not found.')).toBeInTheDocument();
  });

  it('MCQ: the answer is a program printing the chosen option number, on the whole width; a failed submit shows its error', async () => {
    const mcq = advanced({ question_type: 'mcq', options: ['O(1)', 'O(n)', 'O(n)'] });
    postMock
      .mockResolvedValueOnce({ data: { job_id: 'job-3', status: 'queued' } })
      .mockRejectedValueOnce(networkError());
    renderAdvanced(mcq);
    const radios = await screen.findAllByRole('radio');
    fireEvent.click(radios[2]);
    expect(radios[2]).toBeChecked();
    expect(radios[1]).not.toBeChecked(); // same text, another option
    getMock.mockResolvedValue({ data: { job_id: 'job-3', status: 'complete', ...ACCEPTED, results: [{ index: 0, passed: true, status: 'passed', stdout: '3' }] } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Answer/ }));
    await waitFor(() => expect(postsTo('/coding-test/submit-async')).toHaveLength(1));
    expect(postMock.mock.calls[0][1]).toEqual({ problem_slug: 'two-sum', language: 'python', code: 'print(3)' });
    expect(await screen.findByText('1 of 1 test passed')).toBeVisible();
    expect(screen.getByRole('region', { name: 'Problem statement' }).className).toMatch(/\bw-full\b/);
    expect(screen.queryByRole('region', { name: 'Code editor' })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: /Submit Answer/ })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /Submit Answer/ }));
    expect(await screen.findByText(NETWORK_MESSAGE)).toBeInTheDocument();
  });

  it('the pages 404 for a malformed topic escape', async () => {
    await expect(AdvancedProblemPage({ params: Promise.resolve({ topic: '%', slug: 'two-sum' }) })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(AdvancedTopicPage({ params: Promise.resolve({ topic: '%' }), searchParams: Promise.resolve({}) }))
      .rejects.toThrow('NEXT_NOT_FOUND');
    const ok = await AdvancedProblemPage({ params: Promise.resolve({ topic: 'Dynamic%20Programming', slug: 'two-sum' }) });
    expect(ok.props).toMatchObject({ topicName: 'Dynamic Programming', topicSegment: 'Dynamic%20Programming', slug: 'two-sum' });
    const slash = await AdvancedProblemPage({ params: Promise.resolve({ topic: 'Hash Map / Hash Table', slug: 'two-sum' }) });
    expect(slash.props).toMatchObject({ topicSegment: 'Hash%20Map%20%2F%20Hash%20Table' });
  });
});

describe('AdvancedQuestions', () => {
  const page = (problems: unknown[]) => ({ data: { problems, total: 40, page: 3, page_size: 20, has_next: false, has_previous: true } });

  it('a page past the last one shows no impossible "Showing" range; a real page shows its range', async () => {
    getMock.mockResolvedValueOnce(page([]));
    render(<AdvancedQuestions topicName="Graphs" query={{ page: '3' }} />);
    expect(await screen.findByText('No questions found for this difficulty.')).toBeInTheDocument();
    expect(getMock.mock.calls[0][1].params).toMatchObject({ topic: 'Graphs', page: 3, page_size: 20 });
    expect(screen.queryByText(/^Showing/)).toBeNull();
    cleanup();
    getMock.mockResolvedValueOnce(page([{ slug: 'bfs', title: 'BFS', difficulty: 'easy', tag: 'Graphs', supported_languages: [], user_status: null }]));
    render(<AdvancedQuestions topicName="Graphs" query={{ page: '2' }} />);
    expect(await screen.findByText('Showing 21–40 of 40 questions')).toBeInTheDocument();
  });
});
