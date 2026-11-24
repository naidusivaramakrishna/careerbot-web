import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import ResumeBuilderPage from '@/app/(resume)/builder/page';
import { isAuthenticated } from '@/modules/foundation/auth/doors/isAuthenticated';

const { mockPush } = vi.hoisted(() => ({ mockPush: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/builder',
  useSearchParams: () => new URLSearchParams(),
}));

// "Signed in?" is answered by isAuthenticated (a silent GET /auth/profile); skipAuthRedirect keeps a 401 from
// redirecting away, which is what lets a signed-out click open the sign-in popup instead.
vi.mock('@/modules/foundation/auth/doors/isAuthenticated', () => ({
  isAuthenticated: vi.fn(),
}));

vi.mock('@/modules/foundation/session-ui/doors/TenantContext', () => ({
  useTenant: () => ({ setActiveTenant: vi.fn() }),
}));

vi.mock('@/modules/foundation/session-ui/doors/SignUpModal', () => ({
  default: ({
    open,
    onClose,
    initialFormType,
    redirectTo,
  }: {
    open: boolean;
    onClose: () => void;
    initialFormType: string;
    redirectTo?: string;
  }) =>
    open ? (
      <div role="dialog" aria-label="Sign in modal">
        <p>Form: {initialFormType}</p>
        <p>Redirect: {redirectTo ?? 'none'}</p>
        <button onClick={onClose}>Close sign in</button>
      </div>
    ) : null,
}));

vi.mock('@/modules/b2c/marketing/landing/LandingNavbar', () => ({
  default: ({ onOpenSignin }: { onOpenSignin?: () => void }) => (
    <header>
      <button onClick={onOpenSignin}>Sign In</button>
    </header>
  ),
}));

vi.mock('@/modules/b2c/marketing/landing/LandingFooter', () => ({
  default: () => <footer>Landing footer</footer>,
}));

// The carousel loads real templates from the API; it has its own behavior and is not under test here.
vi.mock('@/modules/b2c/marketing/landing/TemplateShowcase', () => ({
  default: () => <section>Template showcase</section>,
}));

const mockIsAuthenticated = vi.mocked(isAuthenticated);

describe('Resume Builder home page (/builder)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAuthenticated.mockResolvedValue(true);
  });

  it('renders the resume landing sections, header and footer', () => {
    render(<ResumeBuilderPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Build a resume that gets you noticed' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your Resume, Your Way' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Everything you need to build a better resume' })).toBeInTheDocument();
    expect(screen.getByText('Template showcase')).toBeInTheDocument();
    expect(screen.getByText('Landing footer')).toBeInTheDocument();
  });

  it('opens and closes the sign-in modal from the header', () => {
    render(<ResumeBuilderPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(screen.getByRole('dialog', { name: 'Sign in modal' })).toHaveTextContent('Form: signin');

    fireEvent.click(screen.getByRole('button', { name: 'Close sign in' }));

    expect(screen.queryByRole('dialog', { name: 'Sign in modal' })).not.toBeInTheDocument();
  });

  it.each(['Build Your Resume', 'Build from scratch'])('"%s" goes to /builder/start when signed in', async (label) => {
    render(<ResumeBuilderPage />);

    fireEvent.click(screen.getAllByRole('button', { name: label })[0]);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/builder/start');
    });
    expect(mockIsAuthenticated).toHaveBeenCalledWith({ skipAuthRedirect: true });
  });

  it.each(['Build Your Resume', 'Build from scratch'])('"%s" asks for sign-in first when signed out, then returns to /builder/start', async (label) => {
    mockIsAuthenticated.mockResolvedValue(false);
    render(<ResumeBuilderPage />);

    fireEvent.click(screen.getAllByRole('button', { name: label })[0]);

    const dialog = await screen.findByRole('dialog', { name: 'Sign in modal' });
    expect(dialog).toHaveTextContent('Form: signin');
    expect(dialog).toHaveTextContent('Redirect: /builder/start');
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('sends "Upload Resume" to the ATS page', () => {
    render(<ResumeBuilderPage />);

    expect(screen.getByRole('link', { name: /Upload Resume/ })).toHaveAttribute('href', '/ats');
  });

  // next.config.ts sets images.unoptimized, so each landing image is downloaded exactly as committed: the file
  // size is what the visitor pays, and the hero is the first (priority) download on the page.
  it('only loads landing images that exist and are under 500 KB, the hero included', () => {
    const MAX_BYTES = 500 * 1024;
    const { container } = render(<ResumeBuilderPage />);
    const publicPath = (img: Element) => {
      const src = img.getAttribute('src') ?? '';
      const optimized = /^\/_next\/image\?url=([^&]+)/.exec(src);
      return optimized ? decodeURIComponent(optimized[1]) : src;
    };

    const hero = screen.getByAltText(/CareerBOT resume editor/);
    expect(publicPath(hero)).toMatch(/^\/assets\/landing\/images\//);

    const srcs = Array.from(container.querySelectorAll('img'))
      .map(publicPath)
      .filter((src) => src.startsWith('/assets/landing/images/'));
    expect(srcs.length).toBeGreaterThanOrEqual(5);
    const tooBig = srcs
      .map((src) => ({ src, bytes: fs.statSync(path.join(process.cwd(), 'public', src)).size }))
      .filter(({ bytes }) => bytes > MAX_BYTES);
    expect(tooBig).toEqual([]);
  });

  it('marks the usage numbers as illustrative, not as measured facts', () => {
    render(<ResumeBuilderPage />);

    const section = screen.getByRole('heading', { name: 'Trusted by Job Seekers Worldwide' }).closest('section')!;
    const stats = section.querySelector('dl')!;
    expect(stats).toHaveTextContent('10K+');
    // Right under the numbers, so it reads with them in both the mobile and the desktop layout.
    expect(stats.nextElementSibling?.textContent).toBe('Figures shown are illustrative.');
  });
});
