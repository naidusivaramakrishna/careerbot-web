import { CODING_TEST_API } from './config/codingTest';
import { httpClient } from '@/modules/foundation/http/doors/http';
import type {
  AdvancedPracticeProblem,
  AdvancedPracticeProblemsResponse,
  AdvancedPracticeTopicsResponse,
  CodingProblemDetail,
  CodingProblemListFilters,
  CodingProblemListResponse,
  CodingTestLanguage,
  DashboardResponse,
  LanguageHomeResponse,
  PaginatedQuestions,
  TopicCategory,
  TopicsWithProgressResponse,
} from './types';
import { encodePathSegment } from './pathSegment';

class CodingTestApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'CodingTestApiError';
    this.status = status;
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new CodingTestApiError(
      'Unable to reach the coding-test service. Is the API running?',
    );
  }

  if (res.status === 404) {
    throw new CodingTestApiError('Not found', 404);
  }
  if (!res.ok) {
    // Keep what the server said. It answers a suspended coding test with
    // 503 and a plain explanation ("Coding test is temporarily suspended"),
    // and discarding that for "Request failed (503)" is what turned a clearly
    // stated outage into a blank page with the word "null" on it.
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.error?.message ?? body?.detail ?? '';
    } catch {
      /* non-JSON body: fall back to the status alone */
    }
    throw new CodingTestApiError(
      detail || `Request failed (${res.status})`,
      res.status,
    );
  }

  try {
    return (await res.json()) as T;
  } catch {
    throw new CodingTestApiError('Received an invalid response from the server.');
  }
}

export async function fetchProblems(
  filters: CodingProblemListFilters = {},
  signal?: AbortSignal,
): Promise<CodingProblemListResponse> {
  const params = new URLSearchParams();
  if (filters.language) params.set('language', filters.language);
  if (filters.difficulty) params.set('difficulty', filters.difficulty);
  if (filters.tag) params.set('tag', filters.tag);

  const qs = params.toString();
  const url = qs ? `${CODING_TEST_API.problems}?${qs}` : CODING_TEST_API.problems;
  return getJson<CodingProblemListResponse>(url, signal);
}

export async function fetchProblem(
  slug: string,
  signal?: AbortSignal,
): Promise<CodingProblemDetail> {
  return getJson<CodingProblemDetail>(CODING_TEST_API.problem(slug), signal);
}

export async function fetchTopics(signal?: AbortSignal): Promise<TopicCategory[]> {
  return getJson<TopicCategory[]>(CODING_TEST_API.topics, signal);
}

export { CodingTestApiError };

const PRACTICE_API = '/coding-test';
const PRACTICE_AUTH = { 'X-Skip-Login-Redirect': 'true' };
const pathSegment = (value: string, what: string) =>
  encodePathSegment(value, what, (message) => new CodingTestApiError(message));

export async function fetchDashboard(signal?: AbortSignal): Promise<DashboardResponse> {
  const { data } = await httpClient.get<DashboardResponse>(`${PRACTICE_API}/dashboard`, {
    headers: PRACTICE_AUTH,
    signal,
  });
  return data;
}

export async function fetchLanguageHome(
  language: CodingTestLanguage,
  signal?: AbortSignal,
): Promise<LanguageHomeResponse> {
  const { data } = await httpClient.get<LanguageHomeResponse>(`${PRACTICE_API}/languages/${pathSegment(language, 'language')}`, {
    headers: PRACTICE_AUTH,
    signal,
  });
  return data;
}

export type TopicCategoryFilter = 'all' | 'basics' | 'data_structures' | 'algorithms' | 'advanced' | 'company';
export type TopicSort = 'popular' | 'alphabetical' | 'completion_asc' | 'completion_desc';

export async function fetchLanguageTopics(
  language: CodingTestLanguage,
  category: TopicCategoryFilter = 'all',
  sort: TopicSort = 'popular',
  page = 1,
  pageSize = 20,
  signal?: AbortSignal,
): Promise<TopicsWithProgressResponse> {
  const { data } = await httpClient.get<TopicsWithProgressResponse>(`${PRACTICE_API}/languages/${pathSegment(language, 'language')}/topics`, {
    headers: PRACTICE_AUTH,
    params: { category, sort, page, page_size: pageSize },
    signal,
  });
  return data;
}

interface AnnotatedPaginatedResponse {
  problems: Array<{
    slug: string;
    title: string;
    difficulty: 'easy' | 'medium' | 'hard';
    user_status: 'attempted' | 'accepted' | null;
  }>;
  total: number;
  page: number;
  page_size: number;
  has_next: boolean;
  has_previous: boolean;
}

export async function fetchTopicQuestions(
  language: string,
  tag: string,
  difficulty?: string,
  page = 1,
  pageSize = 8,
  signal?: AbortSignal,
): Promise<PaginatedQuestions> {
  const params: Record<string, string | number> = { language, tag, page, page_size: pageSize };
  if (difficulty && difficulty !== 'all') params.difficulty = difficulty;
  const { data } = await httpClient.get<AnnotatedPaginatedResponse>(
    '/coding-test/problems/annotated',
    { headers: PRACTICE_AUTH, params, signal },
  );
  return {
    items: data.problems.map((p) => ({
      id: p.slug,
      slug: p.slug,
      title: p.title,
      difficulty: p.difficulty,
      status: p.user_status === 'accepted' ? 'solved'
        : p.user_status === 'attempted' ? 'attempted'
        : 'not_started',
    })),
    total: data.total,
    page: data.page,
    pageSize: data.page_size,
    hasNext: data.has_next,
    hasPrevious: data.has_previous,
  };
}

export async function fetchDifficultyCount(
  language: string,
  tag: string,
  difficulty: 'easy' | 'medium' | 'hard',
  signal?: AbortSignal,
): Promise<number> {
  const { data } = await httpClient.get<AnnotatedPaginatedResponse>(
    '/coding-test/problems/annotated',
    { headers: PRACTICE_AUTH, params: { language, tag, difficulty, page: 1, page_size: 8 }, signal },
  );
  return data.total;
}

// ---- Advanced Practice API --------------------------------------------------

export async function fetchAdvancedPracticeTopics(
  signal?: AbortSignal,
): Promise<AdvancedPracticeTopicsResponse> {
  const { data } = await httpClient.get<AdvancedPracticeTopicsResponse>(
    `${PRACTICE_API}/advanced-practice/topics`,
    { headers: PRACTICE_AUTH, signal },
  );
  return data;
}

export async function fetchAdvancedPracticeProblems(
  topic?: string,
  difficulty?: string,
  page = 1,
  pageSize = 20,
  signal?: AbortSignal,
): Promise<AdvancedPracticeProblemsResponse> {
  const params: Record<string, string | number> = { page, page_size: pageSize };
  if (topic) params.topic = topic;
  if (difficulty && difficulty !== 'all') params.difficulty = difficulty;
  const { data } = await httpClient.get<AdvancedPracticeProblemsResponse>(
    `${PRACTICE_API}/advanced-practice/problems`,
    { headers: PRACTICE_AUTH, params, signal },
  );
  return data;
}

export async function fetchAdvancedPracticeProblem(
  slug: string,
  signal?: AbortSignal,
): Promise<CodingProblemDetail> {
  const { data } = await httpClient.get<CodingProblemDetail>(
    `${PRACTICE_API}/advanced-practice/problems/${pathSegment(slug, 'problem slug')}`,
    { headers: PRACTICE_AUTH, signal },
  );
  return data;
}

export type { AdvancedPracticeProblem };
