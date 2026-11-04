'use client';

import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import SignUpModal from '@/components/SignUpModal';
import { useTenant } from '@/contexts/TenantContext';
import { sanitizeAuthRedirect } from '@/lib/authRedirect';
import LandingNavbar from './LandingNavbar';
import LandingFooter from './LandingFooter';

// Opens the sign-in popup whenever the URL says `?showLogin=true&next=/some/page` -- on first load AND when the app
// navigates here from a click. The route guard sends logged-out visitors of a protected page to exactly this URL; on the
// landing page that is a same-page navigation, so reading the query only on mount left such links doing nothing.
function ShowLoginWatcher({ onShowLogin }: { onShowLogin: (next: string | null) => void }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const onShowLoginRef = useRef(onShowLogin);
  onShowLoginRef.current = onShowLogin;

  useEffect(() => {
    if (searchParams.get('showLogin') !== 'true') return;
    if (searchParams.get('verified') === 'true') {
      sessionStorage.setItem('emailVerified', 'true');
    }
    onShowLoginRef.current(searchParams.get('next'));
    // Clean URL after opening modal
    window.history.replaceState({}, '', pathname || '/');
  }, [searchParams, pathname]);

  return null;
}

export interface LandingActions {
  /** Sign-in prompt for an action that needs an account; the visitor lands on `next` after logging in. */
  onRequireLogin: (next: string) => void;
  /** Opens the sign-up form. */
  onOpenSignup: () => void;
}

// Everything the pre-login pages share: the header, the sign-in / sign-up popup (with the `?showLogin` hand-off from the
// route guard) and the footer. The page body is passed in and receives the actions it needs to ask for login.
export default function LandingShell({ children }: { children: (actions: LandingActions) => ReactNode }) {
  const [showModal, setShowModal] = useState(false);
  const [initialFormType, setInitialFormType] = useState<'signup' | 'signin'>('signup');
  const [authRedirectTo, setAuthRedirectTo] = useState<string | undefined>();
  const { setActiveTenant } = useTenant();

  const openSignup = () => {
    setInitialFormType('signup');
    setShowModal(true);
  };

  const openSignin = () => {
    setInitialFormType('signin');
    setShowModal(true);
  };

  // Sign-in prompt for an action that needs an account: after logging in the user lands on `next`.
  const openSigninThenGo = (next: string) => {
    setAuthRedirectTo(sanitizeAuthRedirect(next));
    openSignin();
  };

  // Opens sign-in for a protected page the visitor asked for; they land on `next` after logging in.
  const showLoginFor = (next: string | null) => {
    setAuthRedirectTo(sanitizeAuthRedirect(next));
    // Delay slightly to ensure state updates properly
    setTimeout(() => {
      openSignin();
    }, 0);
  };

  useEffect(() => {
    // Handle URL parameters on initial mount
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);

      const tenantId = params.get('tenant_id');
      if (tenantId) {
        setActiveTenant(tenantId);
      }
    }

    const handleOpenLogin = () => openSignin();
    window.addEventListener('openLoginModal', handleOpenLogin);
    return () => window.removeEventListener('openLoginModal', handleOpenLogin);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {/* Enable smooth scrolling for anchor links */}
      <style>{`html { scroll-behavior: smooth; }`}</style>

      <Suspense fallback={null}>
        <ShowLoginWatcher onShowLogin={showLoginFor} />
      </Suspense>

      <main>
        <LandingNavbar
          onOpenSignup={() => {
            setAuthRedirectTo(undefined);
            openSignup();
          }}
          onOpenSignin={() => {
            setAuthRedirectTo(undefined);
            openSignin();
          }}
        />
        {children({
          onRequireLogin: openSigninThenGo,
          onOpenSignup: () => {
            setAuthRedirectTo(undefined);
            openSignup();
          },
        })}
        <LandingFooter />
      </main>

      <SignUpModal
        open={showModal}
        onClose={() => setShowModal(false)}
        initialFormType={initialFormType}
        redirectTo={authRedirectTo}
      />
    </>
  );
}
