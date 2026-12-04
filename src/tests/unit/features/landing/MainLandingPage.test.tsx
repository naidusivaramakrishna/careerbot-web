import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
  default: ({ open, initialFormType, redirectTo }: { open: boolean; initialFormType: string; redirectTo?: string }) =>
    open ? <div role="dialog" aria-label="Authentication modal">Form: {initialFormType}; Redirect: {redirectTo ?? 'none'}</div> : null,
}));

vi.mock('@/modules/b2c/marketing/landing/LandingNavbar', () => ({
  default: () => <header>Landing header</header>,
}));

vi.mock('@/modules/b2c/marketing/landing/LandingFooter', () => ({
  default: () => <footer>Landing footer</footer>,
}));

const mockIsAuthenticated = vi.mocked(isAuthenticated);

beforeAll(() => {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  vi.stubGlobal('ResizeObserver', ResizeObserverMock);
});

describe('Main landing page (/)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsAuthenticated.mockResolvedValue(true);
  });

  it('renders the rebuilt homepage sections inside the shared landing chrome', () => {
    render(<Home />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Everything You Need to Build Your Career with Confidence.');
    expect(screen.getByRole('heading', { name: 'Your Complete Career Growth Hub' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Explore CareerBOT Features' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Frequently Asked Questions' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your Next Career Move Starts Here.' })).toBeInTheDocument();
    expect(screen.getByText('Landing header')).toBeInTheDocument();
    expect(screen.getByText('Landing footer')).toBeInTheDocument();
  });

  it('opens sign-up from Get Started Free', () => {
    render(<Home />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Get Started Free' })[0]);

    expect(screen.getByRole('dialog', { name: 'Authentication modal' })).toHaveTextContent('Form: signup');
  });

  it('shows one feature panel at a time and switches panels with the feature tabs', async () => {
    render(<Home />);

    const atsTab = screen.getByRole('tab', { name: 'ATS Scan' });
    fireEvent.click(atsTab);

    expect(atsTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    const visiblePanel = screen.getByRole('tabpanel');
    const selectedTab = screen.getByRole('tab', { selected: true });
    expect(selectedTab).toHaveAttribute('aria-controls', visiblePanel.id);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'See How Your Resume Scores with ATS' })).toBeInTheDocument());
  });

  it('keeps the latest tab selected when tabs are activated rapidly', async () => {
    render(<Home />);

    fireEvent.click(screen.getByRole('tab', { name: 'ATS Scan' }));
    const jobMatchTab = screen.getByRole('tab', { name: 'Job Match' });
    fireEvent.click(jobMatchTab);

    expect(jobMatchTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'feature-jobmatch-tab');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Match Your Resume to the Job' })).toBeInTheDocument());
  });

  it('supports Arrow, Home, and End tab navigation with wrapping', () => {
    render(<Home />);

    const resumeTab = screen.getByRole('tab', { name: 'Resume Builder' });
    const atsTab = screen.getByRole('tab', { name: 'ATS Scan' });
    const interviewTab = screen.getByRole('tab', { name: 'Mock Interview' });
    resumeTab.focus();

    fireEvent.keyDown(resumeTab, { key: 'ArrowLeft' });
    expect(interviewTab).toHaveFocus();
    expect(interviewTab).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(interviewTab, { key: 'ArrowRight' });
    expect(resumeTab).toHaveFocus();
    expect(resumeTab).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(resumeTab, { key: 'End' });
    expect(interviewTab).toHaveFocus();
    fireEvent.keyDown(interviewTab, { key: 'Home' });
    expect(resumeTab).toHaveFocus();
    expect(atsTab).toHaveAttribute('aria-selected', 'false');
  });

  it('keeps homepage CTA routes and template fallback behavior intact', async () => {
    render(<Home />);

    expect(screen.getByRole('link', { name: 'Explore Features' })).toHaveAttribute('href', '#features');
    expect(screen.getByRole('link', { name: 'Start Building' })).toHaveAttribute('href', '/builder/start');
    expect(screen.getByRole('link', { name: 'Resume Builder' })).toHaveAttribute('href', '/builder');
    expect(screen.getByRole('link', { name: 'Job Match' })).toHaveAttribute('href', '/jobmatch');
    expect(screen.getByRole('link', { name: 'Aptitude' })).toHaveAttribute('href', '/mock-test/custom?category=aptitude');

    const templateImage = screen.getByAltText('Software Engineering resume template');
    fireEvent.error(templateImage);
    expect((templateImage as HTMLImageElement).src).toContain('/assets/templates/software_engineering.png');

    fireEvent.click(screen.getByRole('button', { name: 'Show Finance template' }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Start Building' })).toHaveFocus());
  });

  it('keeps one FAQ answer exposed while hiding collapsed answers from assistive technology', () => {
    render(<Home />);

    const firstQuestion = screen.getByRole('button', { name: 'What is CareerBOT?' });
    const secondQuestion = screen.getByRole('button', { name: 'How does CareerBOT help job seekers?' });
    const firstAnswer = screen.getByText(/CareerBOT is an AI-powered career platform/).parentElement;
    const secondAnswer = screen.getByText(/CareerBOT helps you build and improve your resume/).parentElement;
    expect(firstQuestion).toHaveAttribute('aria-expanded', 'true');
    expect(firstAnswer).toHaveAttribute('aria-hidden', 'false');
    expect(secondAnswer).toHaveAttribute('aria-hidden', 'true');

    fireEvent.click(secondQuestion);
    expect(firstQuestion).toHaveAttribute('aria-expanded', 'false');
    expect(secondQuestion).toHaveAttribute('aria-expanded', 'true');
    expect(firstAnswer).toHaveAttribute('aria-hidden', 'true');
    expect(secondAnswer).toHaveAttribute('aria-hidden', 'false');
  });

  it('sends signed-out users to sign-in and signed-in users to the dashboard from Start Your Journey', async () => {
    mockIsAuthenticated.mockResolvedValue(false);
    const { rerender } = render(<Home />);

    fireEvent.click(screen.getByRole('button', { name: 'Start Your Journey' }));
    const dialog = await screen.findByRole('dialog', { name: 'Authentication modal' });
    expect(dialog).toHaveTextContent('Form: signin; Redirect: /dashboard');
    expect(mockPush).not.toHaveBeenCalled();

    mockIsAuthenticated.mockResolvedValue(true);
    rerender(<Home />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Your Journey' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard'));
  });

  it('labels homepage numbers and scenarios as illustrative', () => {
    render(<Home />);

    expect(screen.getByText('Figures shown are illustrative.')).toBeInTheDocument();
    expect(screen.getByText('Illustrative scenarios showing how CareerBOT can support a career journey.')).toBeInTheDocument();
  });
});
