import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import Home from '@/app/page';
import { isAuthenticated } from '@/modules/foundation/auth/doors/isAuthenticated';

const { mockPush } = vi.hoisted(() => ({ mockPush: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/modules/foundation/auth/doors/isAuthenticated', () => ({
  isAuthenticated: vi.fn(),
}));

vi.mock('@/modules/foundation/session-ui/doors/TenantContext', () => ({
  useTenant: () => ({ setActiveTenant: vi.fn() }),
}));

vi.mock('@/modules/foundation/session-ui/doors/SignUpModal', () => ({
  default: ({
    open,
    initialFormType,
    redirectTo,
  }: {
    open: boolean;
    initialFormType: string;
    redirectTo?: string;
  }) =>
    open ? (
      <div role="dialog" aria-label="Sign in modal">
        <p>Form: {initialFormType}</p>
        <p>Redirect: {redirectTo ?? 'none'}</p>
      </div>
    ) : null,
}));

vi.mock('@/modules/b2c/marketing/landing/LandingNavbar', () => ({
  default: () => <header>Landing header</header>,
}));

vi.mock('@/modules/b2c/marketing/landing/LandingFooter', () => ({
  default: () => <footer>Landing footer</footer>,
}));

// The carousel loads real templates from the API; it has its own behavior and is not under test here.
vi.mock('@/modules/b2c/marketing/landing/TemplateShowcase', () => ({
  default: () => <section>Template showcase</section>,
}));

const mockIsAuthenticated = vi.mocked(isAuthenticated);

// The page is large, so look links and buttons up by their text instead of with getByRole (which is very slow in jsdom).
const textOf = (el: Element) => el.textContent?.replace(/\s+/g, ' ').trim();
const linkHref = (container: HTMLElement, name: string) =>
  Array.from(container.querySelectorAll('a')).find((a) => textOf(a) === name)?.getAttribute('href');
const buttons = (container: HTMLElement, name: string) =>
  Array.from(container.querySelectorAll('button')).filter((b) => textOf(b) === name);

describe('Main landing page (/)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAuthenticated.mockResolvedValue(true);
  });

  it('shows the platform hero and one section for each header menu', () => {
    const { container } = render(<Home />);

    expect(container.querySelector('h1')).toHaveTextContent('Everything you need to land your next job');
    const headings = Array.from(container.querySelectorAll('h2')).map((h) => textOf(h));
    expect(headings).toEqual(
      expect.arrayContaining([
        'Build a resume that passes the ATS',
        'Practice interviews with an AI interviewer',
        'Get exam-ready with timed mock tests',
        'Sharpen your coding, one problem at a time',
        'Write a cover letter that fits the job',
        'Find roles that match your skills',
        'Frequently asked questions',
      ]),
    );
    expect(screen.getByText('Template showcase')).toBeInTheDocument();
    expect(screen.getByText('Landing header')).toBeInTheDocument();
    expect(screen.getByText('Landing footer')).toBeInTheDocument();
  });

  it('points every button and chip at the right feature page', () => {
    const { container } = render(<Home />);

    const expected: Array<[string, string]> = [
      // main actions
      ['Scan My Resume', '/ats'],
      ['Start Mock Interview', '/mock-interview'],
      ['Take a Mock Test', '/mock-test'],
      ['Start Coding', '/coding-test/problems?language=python'],
      ['Write a Cover Letter', '/cover-letter/new'],
      ['Search Jobs', '/jobs'],
      ['Find My Matches', '/jobmatch'],
      // resume tools
      ['Resume Builder', '/builder'],
      ['Resume Enhancer', '/ats'],
      ['ATS Scanner', '/ats'],
      ['Templates', '/browse-templates'],
      // mock interview
      ['Technical', '/prep/technical'],
      ['Managerial', '/prep/managerial'],
      ['HR', '/prep/hr'],
      ['Technical + Coding', '/mock-interview'],
      ['Notes', '/prep/notes'],
      // mock test
      ['Arithmetic', '/mock-test/browse'],
      ['Aptitude', '/mock-test/browse'],
      ['Communication', '/communication'],
      ['Reasoning', '/mock-test/browse'],
      // coding practice
      ['Python', '/coding-test/problems?language=python'],
      ['Java', '/coding-test/problems?language=java'],
      ['C', '/coding-test/problems?language=c'],
      ['C++', '/coding-test/problems?language=cpp'],
      // cover letter and jobs
      ['AI Cover Letter Writer', '/cover-letter/new'],
      ['Cover Letter Templates', '/cover-letter#templates'],
      ['Job Search', '/jobs'],
      ['Job Match', '/jobmatch'],
    ];
    for (const [name, href] of expected) {
      expect(linkHref(container, name), name).toBe(href);
    }
  });

  it('opens the sign-up form from "Get Started Free"', () => {
    const { container } = render(<Home />);

    fireEvent.click(buttons(container, 'Get Started Free')[0]);

    expect(screen.getByRole('dialog', { name: 'Sign in modal' })).toHaveTextContent('Form: signup');
  });

  it('"Build Your Resume" asks for sign-in first when signed out, then returns to /builder/start', async () => {
    mockIsAuthenticated.mockResolvedValue(false);
    const { container } = render(<Home />);

    fireEvent.click(buttons(container, 'Build Your Resume')[0]);

    const dialog = await screen.findByRole('dialog', { name: 'Sign in modal' });
    expect(dialog).toHaveTextContent('Form: signin');
    expect(dialog).toHaveTextContent('Redirect: /builder/start');
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('"Build Your Resume" goes straight to /builder/start when signed in', async () => {
    const { container } = render(<Home />);

    fireEvent.click(buttons(container, 'Build Your Resume')[0]);

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/start'));
  });

  it('marks the hero usage numbers as illustrative, not as measured facts', () => {
    const { container } = render(<Home />);

    const stats = container.querySelector('h1')!.parentElement!.querySelector('dl')!;
    expect(stats).toHaveTextContent('10K+');
    const note = Array.from(container.querySelectorAll('p')).find((p) => textOf(p) === 'Figures shown are illustrative.');
    expect(note).toBeDefined();
    expect(note!.previousElementSibling).toBe(stats);
  });
});
