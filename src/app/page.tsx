'use client';

import { Suspense, useState, useEffect } from 'react';
import SignUpModal from '@/components/SignUpModal';
import { useTenant } from '@/contexts/TenantContext';
import { sanitizeAuthRedirect } from '@/lib/authRedirect';
import LandingNavbar from './(landing)/_components/LandingNavbar';
import ShowLoginWatcher from './(landing)/_components/ShowLoginWatcher';
import HeroSection from './(landing)/_components/HeroSection';
import ProblemStatement from './(landing)/_components/ProblemStatement';
import FeaturesSection, { CareerPromoSection, MockTestSection } from './(landing)/_components/FeaturesSection';
import HowItWorks from './(landing)/_components/HowItWorks';
import UserSegments from './(landing)/_components/UserSegments';
import Testimonials from './(landing)/_components/Testimonials';
import PricingTeaser from './(landing)/_components/PricingTeaser';
import FAQSection from './(landing)/_components/FAQSection';
import FinalCTASection from './(landing)/_components/FinalCTASection';
import LandingFooter from './(landing)/_components/LandingFooter';

export default function Home() {
  const [showModal, setShowModal] = useState(false);
  const [initialFormType, setInitialFormType] = useState<'signup' | 'signin'>('signup');
  const [authRedirectTo, setAuthRedirectTo] = useState<string | undefined>();
  const { setActiveTenant } = useTenant();

  const openForm = (type: 'signup' | 'signin') => {
    setInitialFormType(type);
    setShowModal(true);
  };

  // The header and the openLoginModal event ask for a plain sign-in / sign-up: no page to land on afterwards.
  const openSignup = () => {
    setAuthRedirectTo(undefined);
    openForm('signup');
  };

  const openSignin = () => {
    setAuthRedirectTo(undefined);
    openForm('signin');
  };

  // Opens sign-in for a protected page the visitor asked for; they land on `next` after logging in.
  const showLoginFor = (next: string | null) => {
    setAuthRedirectTo(sanitizeAuthRedirect(next));
    // Delay slightly to ensure state updates properly
    setTimeout(() => {
      openForm('signin');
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

      {/* The route guard sends logged-out visitors to /?showLogin=true&next=…; that is a same-page navigation when they are already here. */}
      <Suspense fallback={null}>
        <ShowLoginWatcher onShowLogin={showLoginFor} />
      </Suspense>

      <main>
        <LandingNavbar onOpenSignup={openSignup} onOpenSignin={openSignin} />
        <HeroSection />
        <ProblemStatement />
        <FeaturesSection />
        <HowItWorks />
        <CareerPromoSection />
        <MockTestSection />
        <UserSegments />
        <Testimonials />
        <PricingTeaser />
        <FAQSection />
        <FinalCTASection />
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
