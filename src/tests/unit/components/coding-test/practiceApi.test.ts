/**
 * PR #744: the Coding Practice api functions put route values (language, problem slug) into the request path. Each goes through the
 * shared encodePathSegment guard, so a value with '/', '?', '#' or '..' cannot change which endpoint the authenticated GET reaches.
 * A value that is only '.', '..' or empty survives encodeURIComponent unchanged and the URL parser would resolve it to another
 * endpoint, so it is refused with a CodingTestApiError before any request is sent.
 * fetchTopicQuestions maps the backend's user_status to the question status the pages show.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));
vi.mock('@/modules/foundation/http/doors/http', () => ({ httpClient: { get: getMock } }));

import {
  CodingTestApiError,
  fetchAdvancedPracticeProblem,
  fetchLanguageHome,
  fetchLanguageTopics,
  fetchTopicQuestions,
} from '@/modules/assessment-runner/coding/api';
import type { CodingTestLanguage } from '@/modules/assessment-runner/coding/types';

beforeEach(() => {
  getMock.mockReset();
  getMock.mockResolvedValue({ data: {} });
});

describe('Coding Practice api paths (PR #744)', () => {
  it('encodes the advanced problem slug; the next request with a plain slug is unchanged', async () => {
    await fetchAdvancedPracticeProblem('../../admin/users?x=1#y');
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(getMock.mock.calls[0][0]).toBe('/coding-test/advanced-practice/problems/..%2F..%2Fadmin%2Fusers%3Fx%3D1%23y');
    expect(getMock.mock.calls[0][1].headers).toEqual({ 'X-Skip-Login-Redirect': 'true' });

    await fetchAdvancedPracticeProblem('two-sum');
    expect(getMock.mock.calls[1][0]).toBe('/coding-test/advanced-practice/problems/two-sum');
  });

  it('encodes the language in the language home and topics paths', async () => {
    const odd = 'py/../admin' as CodingTestLanguage;
    await fetchLanguageHome(odd);
    await fetchLanguageTopics(odd);
    expect(getMock.mock.calls.map((c) => c[0])).toEqual([
      '/coding-test/languages/py%2F..%2Fadmin',
      '/coding-test/languages/py%2F..%2Fadmin/topics',
    ]);
    // control: an ordinary language
    await fetchLanguageHome('python');
    expect(getMock.mock.calls[2][0]).toBe('/coding-test/languages/python');
  });

  // Every function that puts a route value into the request path, called with that value.
  const pathCalls: Array<[string, (value: string) => Promise<unknown>, (encoded: string) => string]> = [
    ['fetchAdvancedPracticeProblem', (v) => fetchAdvancedPracticeProblem(v), (e) => `/coding-test/advanced-practice/problems/${e}`],
    ['fetchLanguageHome', (v) => fetchLanguageHome(v as CodingTestLanguage), (e) => `/coding-test/languages/${e}`],
    ['fetchLanguageTopics', (v) => fetchLanguageTopics(v as CodingTestLanguage), (e) => `/coding-test/languages/${e}/topics`],
  ];

  it.each(pathCalls)('%s refuses a dot-only, empty or unencodable path value without a request; the next call is unchanged', async (_name, call, path) => {
    for (const bad of ['.', '..', '', '\uD800']) {
      const err = await call(bad).then(() => 'resolved', (e: unknown) => e);
      // the request: none is sent
      expect(getMock).not.toHaveBeenCalled();
      // what the caller sees: the module's error with a clear message
      expect(err).toBeInstanceOf(CodingTestApiError);
      expect((err as CodingTestApiError).message).toMatch(/Invalid .* in the request path/);
    }
    // the next call with an ordinary value is sent as before
    await call('python');
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(getMock.mock.calls[0][0]).toBe(path('python'));
  });

  it.each(pathCalls)('%s keeps "/", "?", "#" and dots inside one encoded path segment', async (_name, call, path) => {
    await call('a/b?c#d');
    await call('...');
    await call('.hidden');
    expect(getMock.mock.calls.map((c) => c[0])).toEqual([path('a%2Fb%3Fc%23d'), path('...'), path('.hidden')]);
  });

  it('fetchTopicQuestions maps user_status and drops the "all" difficulty filter', async () => {
    getMock.mockResolvedValueOnce({
      data: {
        problems: [
          { slug: 'a', title: 'A', difficulty: 'easy', user_status: 'accepted' },
          { slug: 'b', title: 'B', difficulty: 'medium', user_status: 'attempted' },
          { slug: 'c', title: 'C', difficulty: 'hard', user_status: null },
        ],
        total: 3, page: 1, page_size: 8, has_next: false, has_previous: false,
      },
    });
    const page = await fetchTopicQuestions('python', 'arrays', 'all');
    expect(getMock.mock.calls[0][1].params).toEqual({ language: 'python', tag: 'arrays', page: 1, page_size: 8 });
    expect(page.items.map((q) => q.status)).toEqual(['solved', 'attempted', 'not_started']);
    expect(page).toMatchObject({ total: 3, page: 1, pageSize: 8, hasNext: false, hasPrevious: false });
  });
});
