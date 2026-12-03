/**
 * PR #745 browse screens: All Topics (category tabs, sort, links), Language Home (topic links, Start Practice), the topic route
 * (which topic names it serves), the shared placeholder CTA, and the banner image every screen uses.
 * - A canonical topic links to /coding-test/lang/<language>/<topic>, whose page serves the canonical topic names only
 *   (languageConfig.ts); a legacy tag from the API links to the problem list filtered by that tag, never to that 404 page.
 * - A destination that is not confirmed yet is plain text (no href="#" link, no console output).
 */
import { readFileSync } from 'fs';
import path from 'path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { LanguageHomeResponse, TopicsWithProgressResponse } from '@/modules/assessment-runner/coding/types';

// These render whole pages; give them room on a busy CI host.
configure({ asyncUtilTimeout: 10000 });
vi.setConfig({ testTimeout: 120000 });

const { push, api } = vi.hoisted(() => ({
  push: vi.fn(),
  api: {
    fetchLanguageTopics: vi.fn(),
    fetchLanguageHome: vi.fn(),
    fetchTopicQuestions: vi.fn(),
    fetchDifficultyCount: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/coding-test/lang/python',
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
}));
vi.mock('@/modules/assessment-runner/coding/api', () => api);

import TopicsCatalogue from '@/app/coding-test/lang/[language]/topics/TopicsCatalogue';
import LanguageHome from '@/app/coding-test/lang/[language]/LanguageHome';
import TopicQuestionsPage from '@/app/coding-test/lang/[language]/[topic]/page';
import PracticePlaceholderLink from '@/app/coding-test/_components/PracticePlaceholderLink';
import { getLanguageConfig } from '@/modules/assessment-runner/coding/languageConfig';

const python = getLanguageConfig('python')!;

const LANGUAGE_HOME: LanguageHomeResponse = {
  language: 'python', display_name: 'Python', total_problems: 40, total_topics: 3, streak_days: 1, completion_pct: 10,
  problems_solved: 4,
  top_topics: [
    { name: 'Arrays', problem_count: 12, completion_pct: 20 },
    { name: 'Legacy Puzzles', problem_count: 3, completion_pct: 0 },
  ],
  continue_practice: [
    { slug: 'two-sum', title: 'Two Sum', difficulty: 'easy', tag: 'Arrays', last_run_at: '2026-12-01T10:00:00Z', status: 'attempted' },
    { slug: 'odd.one', title: 'Odd One', difficulty: 'medium', tag: 'Legacy Puzzles', last_run_at: '2026-12-01T09:00:00Z', status: 'accepted' },
  ],
};

const TOPICS: TopicsWithProgressResponse = {
  language: 'python',
  summary: { total_topics: 2, completed: 0, in_progress: 1, not_started: 1 },
  topics: [
    { name: 'Math / Number Theory', category: 'Basics', problem_count: 5, completed_count: 1, completion_pct: 20, status: 'in_progress' },
    { name: 'Legacy Puzzles', category: 'Other', problem_count: 3, completed_count: 0, completion_pct: 0, status: 'not_started' },
  ],
  total: 2,
};

beforeEach(() => {
  push.mockReset();
  api.fetchLanguageHome.mockReset().mockResolvedValue(LANGUAGE_HOME);
  api.fetchLanguageTopics.mockReset().mockResolvedValue(TOPICS);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('All Topics (TopicsCatalogue)', () => {
  it('reads the category from the URL, sends it with the request and marks its tab', async () => {
    render(<TopicsCatalogue config={python} query={{ category: 'algorithms', sort: 'alphabetical', page: '2' }} />);
    await screen.findByText('Math / Number Theory');
    expect(api.fetchLanguageTopics).toHaveBeenCalledWith('python', 'algorithms', 'alphabetical', 2, 20, expect.any(AbortSignal));
    const tabs = screen.getByRole('group', { name: 'Filter by topic category' });
    expect(within(tabs).getByRole('button', { name: /^Algorithms/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(tabs).getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'false');
    for (const label of ['Basics', 'Data Structures', 'Advanced', 'Company']) {
      expect(within(tabs).getByRole('button', { name: new RegExp(`^${label}`) })).toBeInTheDocument();
    }
  });

  it('a tab click goes to page 1 of that category with the sort kept; a sort change keeps the category', async () => {
    render(<TopicsCatalogue config={python} query={{ category: 'algorithms', sort: 'alphabetical', page: '3' }} />);
    await screen.findByText('Math / Number Theory');
    fireEvent.click(screen.getByRole('button', { name: /^Data Structures/ }));
    expect(push).toHaveBeenLastCalledWith('/coding-test/lang/python/topics?sort=alphabetical&category=data_structures', { scroll: false });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'completion_desc' } });
    expect(push).toHaveBeenLastCalledWith('/coding-test/lang/python/topics?sort=completion_desc&category=algorithms', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: /^All/ }));
    expect(push).toHaveBeenLastCalledWith('/coding-test/lang/python/topics?sort=alphabetical', { scroll: false });
  });

  it('an unknown category in the URL falls back to All (other state)', async () => {
    render(<TopicsCatalogue config={python} query={{ category: 'bogus' }} />);
    await screen.findByText('Math / Number Theory');
    expect(api.fetchLanguageTopics).toHaveBeenCalledWith('python', 'all', 'popular', 1, 20, expect.any(AbortSignal));
    expect(screen.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('links a canonical topic to its page and a legacy tag to the problem list filtered by that tag', async () => {
    render(<TopicsCatalogue config={python} query={{}} />);
    const canonical = (await screen.findByText('Math / Number Theory')).closest('a');
    expect(canonical).toHaveAttribute('href', '/coding-test/lang/python/Math%20%2F%20Number%20Theory');
    expect(screen.getByText('Legacy Puzzles').closest('a')).toHaveAttribute('href', '/coding-test/problems?language=python&tag=Legacy%20Puzzles');
  });

  it('names the listed category and its count in the list heading', async () => {
    render(<TopicsCatalogue config={python} query={{ category: 'basics' }} />);
    expect(await screen.findByText('Basics Topics (2)')).toBeInTheDocument();
  });

  it('Start Practice opens the problem list for this language', async () => {
    render(<TopicsCatalogue config={python} query={{}} />);
    expect(await screen.findByRole('link', { name: /Start Practice/ })).toHaveAttribute('href', '/coding-test/problems?language=python');
  });
});

describe('Language Home', () => {
  it('links a canonical top topic to its page and a legacy one to the filtered problem list; Start Practice opens the problem list', async () => {
    render(<LanguageHome config={python} />);
    expect(await screen.findByRole('link', { name: 'Arrays' })).toHaveAttribute('href', '/coding-test/lang/python/Arrays');
    const topics = screen.getByRole('heading', { name: 'Practice by Topic' }).closest('section') as HTMLElement;
    expect(within(topics).getByRole('link', { name: 'Legacy Puzzles' })).toHaveAttribute('href', '/coding-test/problems?language=python&tag=Legacy%20Puzzles');
    expect(screen.getByRole('link', { name: /Start Practice/ })).toHaveAttribute('href', '/coding-test/problems?language=python');
    const learningPath = screen.getByText(/View Learning Path/);
    expect(learningPath.closest('a')).toBeNull();
    expect(api.fetchLanguageHome).toHaveBeenCalledWith('python', expect.any(AbortSignal));
  });

  it('Continue opens a canonical topic problem on the topic route and a legacy-tag problem in the legacy workspace', async () => {
    render(<LanguageHome config={python} />);
    expect(await screen.findByRole('link', { name: 'Continue Two Sum' })).toHaveAttribute('href', '/coding-test/lang/python/Arrays/two-sum');
    expect(screen.getByRole('link', { name: 'Continue Odd One' })).toHaveAttribute('href', '/coding-test/odd.one?language=python');
  });
});

describe('topic route (/coding-test/lang/[language]/[topic])', () => {
  const open = (topic: string, language = 'python') =>
    TopicQuestionsPage({ params: Promise.resolve({ language, topic }), searchParams: Promise.resolve({}) });

  it('serves a canonical topic from its encoded segment (control)', async () => {
    const page = await open('Variables%20%26%20Data%20Types');
    expect(page.props).toMatchObject({ topicName: 'Variables & Data Types', config: python });
  });

  it('answers 404 for a malformed segment, a legacy tag and an unknown language, never a 500', async () => {
    await expect(open('%E0%A4%A')).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(open('%')).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(open('Legacy%20Puzzles')).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(open('Arrays', 'cobol')).rejects.toThrow('NEXT_NOT_FOUND');
  });
});

describe('shared pieces', () => {
  it('PracticePlaceholderLink is plain text: not a link, not focusable, nothing logged on click', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<PracticePlaceholderLink className="cta">How It Works</PracticePlaceholderLink>);
    const text = screen.getByText('How It Works');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(text).not.toHaveAttribute('href');
    expect(text).not.toHaveAttribute('tabindex');
    expect(text).toHaveAttribute('aria-disabled', 'true');
    expect(text).toHaveClass('cta');
    expect(text).toHaveTextContent('How It Works (coming soon)');
    fireEvent.click(text);
    expect(warn).not.toHaveBeenCalled();
  });

  it('the banner image every Coding Practice screen requests is in public/ and is a WebP file', () => {
    const file = readFileSync(path.join(process.cwd(), 'public/assets/header/coding-practice-banner.webp'));
    expect(file.subarray(0, 4).toString('latin1')).toBe('RIFF');
    expect(file.subarray(8, 12).toString('latin1')).toBe('WEBP');
    expect(file.length).toBeGreaterThan(1000);
  });
});
