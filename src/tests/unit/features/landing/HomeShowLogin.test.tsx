import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import LandingShell from '@/modules/b2c/marketing/landing/LandingShell';

// Next hands out the same searchParams object until the URL changes, so the mock does too.
const { nav, setActiveTenant } = vi.hoisted(() => ({
  nav: { search: '', cache: new Map<string, URLSearchParams>() },
  setActiveTenant: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => {
    if (!nav.cache.has(nav.search)) nav.cache.set(nav.search, new URLSearchParams(nav.search));
    return nav.cache.get(nav.search)!;
  },
}));

vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({ setActiveTenant }),
}));

vi.mock('@/components/SignUpModal', () => ({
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
        <button onClick={onClose}>Close modal</button>
      </div>
    ) : null,
}));

// The header and footer are not under test; only the shell's sign-in hand-off is.
vi.mock('@/modules/b2c/marketing/landing/LandingNavbar', () => ({
  default: ({ onOpenSignin, onOpenSignup }: { onOpenSignin?: () => void; onOpenSignup?: () => void }) => (
    <header>
      <button onClick={onOpenSignin}>Header sign in</button>
      <button onClick={onOpenSignup}>Header sign up</button>
    </header>
  ),
}));
vi.mock('@/modules/b2c/marketing/landing/LandingFooter', () => ({ default: () => <footer>Landing footer</footer> }));

// `/` and `/builder` both render their page inside this shell.
const Page = () => <LandingShell>{() => <p>Page body</p>}</LandingShell>;

describe('Landing shell: sign-in hand-off from the route guard', () => {
  beforeEach(() => {
    nav.search = '';
    setActiveTenant.mockClear();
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

  it('keeps ?tenant_id= when it arrives together with showLogin, so the tenant is still picked up', async () => {
    nav.search = 'tenant_id=acme&showLogin=true&next=%2Fprep%2Ftechnical';
    window.history.replaceState({}, '', `/?${nav.search}`);

    render(<Page />);

    await screen.findByText('Form: signin');
    expect(setActiveTenant).toHaveBeenCalledWith('acme');
    // Only the sign-in hand-off params are removed from the address bar.
    expect(window.location.search).toBe('?tenant_id=acme');
  });

  it('forgets the page it was sent from: the header Sign In after closing the popup has no redirect', async () => {
    nav.search = 'showLogin=true&next=%2Fprep%2Ftechnical';
    window.history.replaceState({}, '', `/?${nav.search}`);
    render(<Page />);
    expect(await screen.findByText('Redirect: /prep/technical')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Close modal'));
    fireEvent.click(screen.getByText('Header sign in'));

    expect(await screen.findByText('Redirect: none')).toBeInTheDocument();
  });

  it('opens a plain sign-in for the openLoginModal event, without a leftover redirect', async () => {
    nav.search = 'showLogin=true&next=%2Fprep%2Fhr';
    window.history.replaceState({}, '', `/?${nav.search}`);
    render(<Page />);
    await screen.findByText('Redirect: /prep/hr');

    fireEvent.click(screen.getByText('Close modal'));
    act(() => {
      window.dispatchEvent(new Event('openLoginModal'));
    });

    expect(await screen.findByText('Redirect: none')).toBeInTheDocument();
  });
});
