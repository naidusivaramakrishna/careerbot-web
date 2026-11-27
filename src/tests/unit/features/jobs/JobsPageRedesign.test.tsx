import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import '@testing-library/jest-dom';

// Real-component coverage for the Jobs page redesign (PR #512): the All Filters
// drawer trigger, the grouped tabs, Top picks' empty action, Trending Skills'
// "View All Skills" and Nancy's no-job picker.

const mockGetTrendingSkills = vi.fn();
const mockChatAboutJob = vi.fn();

vi.mock('@/modules/b2c/dashboard/insightsApi', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getTrendingSkills: (...args: any[]) => mockGetTrendingSkills(...args),
}));
vi.mock('@/modules/b2c/jobs/jobsApi', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  chatAboutJob: (...args: any[]) => mockChatAboutJob(...args),
}));
vi.mock('@/modules/b2c/jobs/chat/NancyGuideModal', () => ({ default: () => null }));

import JobsFilterSidebar from '@/app/(jobs)/jobslogin/_components/JobsFilterSidebar';
import JobsTabs from '@/app/(jobs)/jobslogin/_components/JobsTabs';
import TopPickCard from '@/app/(jobs)/jobslogin/_components/sidebar/TopPickCard';
import TrendingSkillsCard from '@/app/(jobs)/jobslogin/_components/sidebar/TrendingSkillsCard';
import NancyChat from '@/app/(jobs)/jobslogin/_components/chat/NancyChat';
import * as filterConstants from '@/app/(jobs)/jobslogin/_components/filters/filterConstants';

afterEach(() => {
  cleanup();
});

function renderSidebar(openAllFiltersRequest?: number) {
  return render(
    <JobsFilterSidebar
      selectedFilters={[]}
      onFilterToggle={vi.fn()}
      onFilterChange={vi.fn()}
      jobs={[]}
      openAllFiltersRequest={openAllFiltersRequest}
    />,
  );
}

const drawerIsOpen = () => screen.queryAllByLabelText('Close filters').length > 0;

describe('JobsFilterSidebar — the search card\'s "Filters" request', () => {
  it('opens the drawer for each new request', () => {
    const { rerender } = renderSidebar(0);
    expect(drawerIsOpen()).toBe(false);

    rerender(
      <JobsFilterSidebar selectedFilters={[]} onFilterToggle={vi.fn()} onFilterChange={vi.fn()} jobs={[]} openAllFiltersRequest={1} />,
    );
    expect(drawerIsOpen()).toBe(true);
  });

  // The review's repro: Filters -> close -> open a job (the sidebar unmounts)
  // -> Back (it mounts again with the same non-zero count). The drawer must
  // stay closed.
  it('does not reopen the drawer when it mounts again with an old request', () => {
    const first = renderSidebar(1);
    expect(drawerIsOpen()).toBe(false);
    first.unmount();

    renderSidebar(3);
    expect(drawerIsOpen()).toBe(false);
  });

  // Confirm after a salary Apply in the drawer calls onFilterChange; it used
  // not to be passed to the drawer, so Confirm threw and the drawer stayed open.
  it('applies a drawer salary on Confirm and closes the drawer', () => {
    const onFilterToggle = vi.fn();
    const onFilterChange = vi.fn();
    const { rerender } = render(
      <JobsFilterSidebar selectedFilters={[]} onFilterToggle={onFilterToggle} onFilterChange={onFilterChange} jobs={[]} openAllFiltersRequest={0} />,
    );
    rerender(
      <JobsFilterSidebar selectedFilters={[]} onFilterToggle={onFilterToggle} onFilterChange={onFilterChange} jobs={[]} openAllFiltersRequest={1} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Compensation/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(onFilterToggle).toHaveBeenCalledWith('salary:2 LPA+');
    expect(onFilterChange).toHaveBeenCalledWith({ salary_min: 200000, salary_max: undefined });
    expect(drawerIsOpen()).toBe(false);
  });

  it('opens again on the next request after a remount', () => {
    const { rerender } = renderSidebar(2);
    expect(drawerIsOpen()).toBe(false);
    rerender(
      <JobsFilterSidebar selectedFilters={[]} onFilterToggle={vi.fn()} onFilterChange={vi.fn()} jobs={[]} openAllFiltersRequest={3} />,
    );
    expect(drawerIsOpen()).toBe(true);
  });
});

// jsdom does no layout or cascade, so the CSS checks read the stylesheet itself, with comments removed,
// whitespace collapsed and declaration order free (selectors and at-rule headers are matched as written).
const css = () =>
  readFileSync(path.resolve(process.cwd(), 'src/app/(jobs)/jobslogin/jobs-premium.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ');
// Declarations of every rule for `selector` inside `scope` (the top level when scope is null).
const declarations = (source: string, scope: string | null, selector: string) => {
  let text = source;
  if (scope) {
    const at = source.indexOf(`${scope} {`);
    if (at < 0) return [];
    let depth = 0;
    let i = source.indexOf('{', at);
    const from = i + 1;
    for (; i < source.length; i += 1) {
      if (source[i] === '{') depth += 1;
      if (source[i] === '}' && --depth === 0) break;
    }
    text = source.slice(from, i);
  } else {
    text = source.replace(/@[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  }
  const out: string[] = [];
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').map((x) => x.trim()).includes(selector)) {
      out.push(...m[2].split(';').map((d) => d.trim()).filter(Boolean));
    }
  }
  return out;
};
// Where every rule whose selector list includes `selector` starts, at any nesting depth.
const ruleStarts = (source: string, selector: string) =>
  [...source.matchAll(/[^{}]+\{/g)]
    .filter((m) => m[0].slice(0, -1).split(',').map((x) => x.trim()).includes(selector))
    .map((m) => m.index as number);

describe('jobs-premium.css — phone layout of the filter row', () => {
  // A media query adds no specificity, so the phone-only "wrap" rule only wins
  // when it comes after the general "nowrap" rule for the same selector.
  it('puts the 480px wrap rule after the general nowrap rule', () => {
    const source = css();
    const nowrapAt = source.search(/\.jobs-premium-theme \.jobs-filter-row \{[^}]*flex-wrap: nowrap/);
    const wrapAt = source.search(/@media \(max-width: 480px\) \{ \.jobs-premium-theme \.jobs-filter-row \{[^}]*flex-wrap: wrap;/);
    expect(nowrapAt).toBeGreaterThanOrEqual(0);
    expect(wrapAt).toBeGreaterThan(nowrapAt);
  });
});

describe('JobsFilterSidebar — dropdowns of the right-hand pills', () => {
  // The pills share the row's width, so Location and Date Posted sit at its
  // right edge; their dropdowns open towards the left (jobs-premium.css).
  it('marks the Location and Date Posted dropdowns to open from the right edge', () => {
    renderSidebar(0);
    fireEvent.click(screen.getByRole('button', { name: /Location/ }));
    expect(document.querySelector('.jobs-filter-dropdown-end')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Date Posted/ }));
    expect(document.querySelector('.jobs-filter-dropdown-end')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Job Type/ }));
    expect(document.querySelector('.jobs-filter-dropdown-end')).toBeNull();

    // Exactly these two (any order): a later `left: 0` for the same selector would undo the right anchor.
    expect(declarations(css(), '@media (min-width: 481px)', '.jobs-premium-theme .jobs-filter-row .jobs-filter-dropdown-end').sort())
      .toEqual(['left: auto', 'right: 0']);
  });
});

// A narrow row (phones wrap it; the sidebar can narrow it) puts pills near the panel's right edge, so a
// pill-anchored dropdown (up to 18rem wide) would overflow the panel. There every dropdown is anchored
// to the row instead and takes the row's width. jsdom does no layout or cascade, so the rules are read
// from the stylesheet (comments and whitespace normalised, declaration order free) and each dropdown is
// checked for the class they target.
describe('JobsFilterSidebar — dropdowns of a narrow row stay inside the panel', () => {
  it('anchors the dropdowns to the row and fits them to its width when the row is narrow', () => {
    const source = css();
    expect(declarations(source, null, '.jobs-premium-theme .jobs-filter-row')).toContain('position: relative');
    const narrow = '@container (max-width: 560px)';
    expect(declarations(source, narrow, '.jobs-premium-theme .jobs-filter-row > *')).toContain('position: static');
    expect(declarations(source, narrow, '.jobs-premium-theme .jobs-filter-row .jobs-filter-dropdown')).toEqual(
      expect.arrayContaining(['left: 0', 'right: 0', 'width: auto', 'max-width: 100%']),
    );
    // Same specificity as the wide-screen right-edge rule, so it must come after every rule for that
    // selector to win (wherever that rule sits: in the 481px block or any later block).
    const rightEdge = ruleStarts(source, '.jobs-premium-theme .jobs-filter-row .jobs-filter-dropdown-end');
    expect(rightEdge.length).toBeGreaterThan(0);
    const narrowBlock = source.indexOf(`${narrow} {`);
    const narrowRule = ruleStarts(source, '.jobs-premium-theme .jobs-filter-row .jobs-filter-dropdown').find((at) => at > narrowBlock);
    expect(narrowBlock).toBeGreaterThanOrEqual(0);
    expect(narrowRule).toBeGreaterThan(Math.max(...rightEdge));
  });

  it('gives every pill dropdown the class the phone rule targets', () => {
    renderSidebar(0);
    for (const name of [/Job Type/, /Experience/, /Salary/, /Location/, /Date Posted/]) {
      fireEvent.click(screen.getByRole('button', { name }));
      const open = document.querySelectorAll('.jobs-filter-row > * > .absolute.top-full');
      expect(open.length).toBe(1);
      expect(open[0]).toHaveClass('jobs-filter-dropdown');
      fireEvent.click(screen.getByRole('button', { name }));
    }
  });
});

// Product note: the page no longer offers Work Model or Education filters (developer's design in #512).
describe('Jobs page — Work Model and Education filters are gone', () => {
  it('offers neither as a pill or a drawer section', () => {
    const { rerender } = renderSidebar(0);
    expect(screen.queryByRole('button', { name: /Work Model/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Education/ })).not.toBeInTheDocument();
    rerender(
      <JobsFilterSidebar selectedFilters={[]} onFilterToggle={vi.fn()} onFilterChange={vi.fn()} jobs={[]} openAllFiltersRequest={1} />,
    );
    expect(drawerIsOpen()).toBe(true);
    expect(screen.queryByText('Work Model')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Education/ })).not.toBeInTheDocument();
  });

  it('leaves no orphaned Work Model option list behind', () => {
    expect('WORK_MODELS' in filterConstants).toBe(false);
  });
});

describe('JobsTabs — grouped tabs', () => {
  it('marks the active tab and lets the group scroll sideways on narrow screens', () => {
    const onTabChange = vi.fn();
    render(<JobsTabs activeTab="saved" onTabChange={onTabChange} matchedCount={4} savedCount={2} appliedCount={0} />);
    const group = screen.getByRole('group', { name: 'Job lists' });
    expect(group).toHaveClass('max-w-full', 'overflow-x-auto');

    expect(within(group).getByRole('button', { name: /Saved/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(group).getByRole('button', { name: /Applied/ }));
    expect(onTabChange).toHaveBeenCalledWith('applied');
  });
});

describe('TopPickCard — empty state and header link', () => {
  it('shows the empty action link when there are no picks', () => {
    render(
      <TopPickCard
        jobs={[]}
        emptyMessage="Add your skills in Profile to get personalised picks."
        emptyAction={{ label: 'Add Skills from Profile', href: '/profile' }}
      />,
    );
    expect(screen.getByText('Add your skills in Profile to get personalised picks.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Add Skills from Profile/ })).toHaveAttribute('href', '/profile');
  });

  it('has no empty action without one, and the header chevron calls onViewAll', () => {
    const onViewAll = vi.fn();
    render(<TopPickCard jobs={[]} onViewAll={onViewAll} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show all recommendations' }));
    expect(onViewAll).toHaveBeenCalledTimes(1);
  });
});

describe('TrendingSkillsCard — "View All Skills"', () => {
  beforeEach(() => {
    mockGetTrendingSkills.mockReset();
  });

  const skills = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ skill: `Skill ${i + 1}`, demand_pct: 50 - i }));

  it('shows the first 6 and expands to all, then collapses', async () => {
    mockGetTrendingSkills.mockResolvedValue({ category: null, skills: skills(8), jobs_analyzed: 10, period: 'last_7_days' });
    render(<TrendingSkillsCard />);
    expect(await screen.findByText('Skill 6')).toBeInTheDocument();
    expect(screen.queryByText('Skill 7')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /View All Skills/ }));
    expect(screen.getByText('Skill 8')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Show Less/ })).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Show Less/ }));
    expect(screen.queryByText('Skill 7')).not.toBeInTheDocument();
  });

  it('has no expand button when 6 or fewer skills come back', async () => {
    mockGetTrendingSkills.mockResolvedValue({ category: null, skills: skills(6), jobs_analyzed: 10, period: 'last_7_days' });
    render(<TrendingSkillsCard />);
    expect(await screen.findByText('Skill 6')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /View All Skills/ })).not.toBeInTheDocument();
  });
});

describe('NancyChat — opened without a job', () => {
  const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');

  beforeEach(() => {
    mockChatAboutJob.mockReset();
    mockChatAboutJob.mockResolvedValue({ response: 'You qualify.', session_id: 's1', intent_type: 'free' });
    // jsdom has no scrollIntoView; stub it for these tests and put the original back afterwards.
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    if (originalScrollIntoView) Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView);
    else delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  const send = async (text: string) => {
    fireEvent.change(screen.getByLabelText('Message Nancy'), { target: { value: text } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    });
  };

  it('asks the user to pick a job instead of calling the API or showing an error', async () => {
    render(<NancyChat job={null} jobOptions={[]} onClose={vi.fn()} />);
    await send('Do I qualify?');
    expect(mockChatAboutJob).not.toHaveBeenCalled();
    // Nothing to pick from: the greeting and the reply must not point at a list "below".
    const reply = screen.getByText(/I can help once I know which job you mean/);
    expect(reply).not.toHaveTextContent(/below/i);
    // ...nor at job cards that may not exist (a search with no results): it says what to do once there are.
    expect(reply).toHaveTextContent('When you find a job, tap "Ask Nancy" on its card and ask me again.');
    expect(screen.getByText(/I answer questions about a specific job/)).toHaveTextContent(/when you find one, tap "Ask Nancy" on its card/);
    expect(screen.getByText(/I answer questions about a specific job/)).not.toHaveTextContent(/below/i);
    expect(screen.queryByText('Pick a job to chat about')).not.toBeInTheDocument();
    expect(screen.queryByText(/Sorry, I couldn't process that/)).not.toBeInTheDocument();
    // No job in context: the job-specific quick prompts stay hidden.
    expect(screen.queryByText('Ask Nancy — Free')).not.toBeInTheDocument();
  });

  it('points at the job list below when there is one', async () => {
    render(<NancyChat job={null} jobOptions={[{ id: 'j1', title: 'Software Engineer' }]} onClose={vi.fn()} />);
    expect(screen.getByText(/I answer questions about a specific job/)).toHaveTextContent(/pick one below/);
    expect(screen.getByText('Pick a job to chat about')).toBeInTheDocument();
    await send('Do I qualify?');
    expect(mockChatAboutJob).not.toHaveBeenCalled();
    expect(screen.getByText(/I can help once I know which job you mean/)).toHaveTextContent(/Pick one of the jobs below/);
  });

  it('updates the greeting when the job list arrives after opening', () => {
    const { rerender } = render(<NancyChat job={null} jobOptions={[]} onClose={vi.fn()} />);
    expect(screen.getByText(/I answer questions about a specific job/)).not.toHaveTextContent(/below/i);
    rerender(<NancyChat job={null} jobOptions={[{ id: 'j1', title: 'Software Engineer' }]} onClose={vi.fn()} />);
    expect(screen.getByText(/I answer questions about a specific job/)).toHaveTextContent(/pick one below/);
    expect(screen.getByText('Pick a job to chat about')).toBeInTheDocument();
  });

  it('chats about the job the user picks', async () => {
    render(
      <NancyChat
        job={null}
        jobOptions={[{ id: 'j1', title: 'Software Engineer', company: 'Zepto' }]}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Software Engineer/ }));
    expect(screen.getByText(/Chatting about:/)).toHaveTextContent('Software Engineer');
    expect(screen.getByText('Ask Nancy — Free')).toBeInTheDocument();

    await send('Do I qualify?');
    expect(mockChatAboutJob).toHaveBeenCalledWith('j1', 'Do I qualify?', undefined);
    expect(await screen.findByText('You qualify.')).toBeInTheDocument();
  });

  // The redesign removes no quick prompt: with a job in context all ten "Ask Nancy — Free" prompts show.
  it('offers all ten quick prompts when opened with a job', () => {
    render(<NancyChat job={{ id: 'j9', title: 'Data Analyst' }} jobOptions={[]} onClose={vi.fn()} />);
    const group = screen.getByText('Ask Nancy — Free').parentElement as HTMLElement;
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Do I qualify for this role?',
      'What skills am I missing?',
      'What are the key requirements?',
      'How can I improve my match score?',
      'Is my experience enough?',
      'What education is required?',
      "What's the salary for this role?",
      'Is this remote or onsite?',
      'Tell me about the company',
      'How does this compare to other jobs?',
    ]);
  });

  it('uses the job it was opened with', async () => {
    render(<NancyChat job={{ id: 'j9', title: 'Data Analyst' }} jobOptions={[]} onClose={vi.fn()} />);
    expect(screen.queryByText('Pick a job to chat about')).not.toBeInTheDocument();
    await send('Do I qualify?');
    expect(mockChatAboutJob).toHaveBeenCalledWith('j9', 'Do I qualify?', undefined);
  });
});
