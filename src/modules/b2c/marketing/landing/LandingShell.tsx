'use client';

import { Suspense, useEffect, useState, type ReactNode } from 'react';
import SignUpModal from '@/modules/foundation/session-ui/doors/SignUpModal';
import { useTenant } from '@/modules/foundation/session-ui/doors/TenantContext';
import { sanitizeAuthRedirect } from '@/modules/foundation/session/doors/authRedirect';
import LandingNavbar from './LandingNavbar';
import LandingFooter from './LandingFooter';
import ShowLoginWatcher from './ShowLoginWatcher';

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

    // A plain sign-in request (e.g. an expired session): no page to land on afterwards.
    const handleOpenLogin = () => {
      setAuthRedirectTo(undefined);
      openSignin();
    };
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
