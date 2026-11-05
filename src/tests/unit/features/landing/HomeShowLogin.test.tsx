import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import LandingShell from '@/modules/b2c/marketing/landing/LandingShell';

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

// The header and footer are not under test; only the shell's sign-in hand-off is.
vi.mock('@/modules/b2c/marketing/landing/LandingNavbar', () => ({ default: () => <header>Landing header</header> }));
vi.mock('@/modules/b2c/marketing/landing/LandingFooter', () => ({ default: () => <footer>Landing footer</footer> }));

// `/` and `/builder` both render their page inside this shell.
const Page = () => <LandingShell>{() => <p>Page body</p>}</LandingShell>;

describe('Landing shell: sign-in hand-off from the route guard', () => {
  beforeEach(() => {
    nav.search = '';
    window.history.replaceState({}, '', '/');
  });

  it('opens sign-in when the page is loaded with ?showLogin=true&next=…', async () => {
    nav.search = 'showLogin=true&next=%2Fprep%2Ftechnical';
    window.history.replaceState({}, '', `/?${nav.search}`);

    render(<Page />);

    const dialog = (await screen.findByText('Form: signin')).closest('[role="dialog"]')!;
    expect(dialog).toHaveTextContent('Form: signin');
    expect(dialog).toHaveTextContent('Redirect: /prep/technical');
    expect(window.location.search).toBe('');
  });

  it('opens sign-in when a logged-out visitor already on / clicks a protected link (same-page navigation, no remount)', async () => {
    const { rerender } = render(<Page />);
    expect(screen.queryByText(/^Form: /)).not.toBeInTheDocument();

    // The route guard answers the click with a redirect to this URL; Next swaps the search params in place.
    nav.search = 'showLogin=true&next=%2Fprep%2Ftechnical';
    window.history.replaceState({}, '', `/?${nav.search}`);
    await act(async () => {
      rerender(<Page />);
    });

    const dialog = (await screen.findByText('Form: signin')).closest('[role="dialog"]')!;
    expect(dialog).toHaveTextContent('Form: signin');
    expect(dialog).toHaveTextContent('Redirect: /prep/technical');
    expect(window.location.search).toBe('');
  });

  it('does not open anything on a plain visit', () => {
    render(<Page />);

    expect(screen.queryByText(/^Form: /)).not.toBeInTheDocument();
  });
});
