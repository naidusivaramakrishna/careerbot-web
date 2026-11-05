import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import Home from '@/app/page';

// Next hands out the same searchParams object until the URL changes, so the mock does too.
const { nav } = vi.hoisted(() => ({ nav: { search: '', cache: new Map<string, URLSearchParams>() } }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => {
    if (!nav.cache.has(nav.search)) nav.cache.set(nav.search, new URLSearchParams(nav.search));
    return nav.cache.get(nav.search)!;
  },
}));

vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({ setActiveTenant: vi.fn() }),
}));

vi.mock('@/components/SignUpModal', () => ({
  default: ({ open, initialFormType, redirectTo }: { open: boolean; initialFormType: string; redirectTo?: string }) =>
    open ? (
      <div role="dialog" aria-label="Sign in modal">
        <p>Form: {initialFormType}</p>
        <p>Redirect: {redirectTo ?? 'none'}</p>
      </div>
    ) : null,
}));

// The page sections are not under test; only the shell around them is.
vi.mock('@/app/(landing)/_components/LandingNavbar', () => ({ default: () => <header>Landing header</header> }));
vi.mock('@/app/(landing)/_components/LandingFooter', () => ({ default: () => <footer>Landing footer</footer> }));
vi.mock('@/app/(landing)/_components/HeroSection', () => ({ default: () => null }));
vi.mock('@/app/(landing)/_components/ProblemStatement', () => ({ default: () => null }));
vi.mock('@/app/(landing)/_components/FeaturesSection', () => ({
  default: () => null,
  CareerPromoSection: () => null,
  MockTestSection: () => null,
}));
vi.mock('@/app/(landing)/_components/HowItWorks', () => ({ default: () => null }));
vi.mock('@/app/(landing)/_components/UserSegments', () => ({ default: () => null }));
vi.mock('@/app/(landing)/_components/Testimonials', () => ({ default: () => null }));
vi.mock('@/app/(landing)/_components/PricingTeaser', () => ({ default: () => null }));
vi.mock('@/app/(landing)/_components/FAQSection', () => ({ default: () => null }));
vi.mock('@/app/(landing)/_components/FinalCTASection', () => ({ default: () => null }));

describe('Home (/) sign-in hand-off from the route guard', () => {
  beforeEach(() => {
    nav.search = '';
    window.history.replaceState({}, '', '/');
  });

  it('opens sign-in when the page is loaded with ?showLogin=true&next=…', async () => {
    nav.search = 'showLogin=true&next=%2Fprep%2Ftechnical';
    window.history.replaceState({}, '', `/?${nav.search}`);

    render(<Home />);

    const dialog = await screen.findByRole('dialog', { name: 'Sign in modal' });
    expect(dialog).toHaveTextContent('Form: signin');
    expect(dialog).toHaveTextContent('Redirect: /prep/technical');
    expect(window.location.search).toBe('');
  });

  it('opens sign-in when a logged-out visitor already on / clicks a protected link (same-page navigation, no remount)', async () => {
    const { rerender } = render(<Home />);
    expect(screen.queryByRole('dialog', { name: 'Sign in modal' })).not.toBeInTheDocument();

    // The route guard answers the click with a redirect to this URL; Next swaps the search params in place.
    nav.search = 'showLogin=true&next=%2Fprep%2Ftechnical';
    window.history.replaceState({}, '', `/?${nav.search}`);
    await act(async () => {
      rerender(<Home />);
    });

    const dialog = await screen.findByRole('dialog', { name: 'Sign in modal' });
    expect(dialog).toHaveTextContent('Form: signin');
    expect(dialog).toHaveTextContent('Redirect: /prep/technical');
    expect(window.location.search).toBe('');
  });

  it('does not open anything on a plain visit', () => {
    render(<Home />);

    expect(screen.queryByRole('dialog', { name: 'Sign in modal' })).not.toBeInTheDocument();
  });
});
