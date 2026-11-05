'use client';

import LandingShell from './LandingShell';
import HeroSection from './HeroSection';
import TrustStats from './TrustStats';
import ResumeOptions from './ResumeOptions';
import FeatureShowcase from './FeatureShowcase';
import TemplateShowcase from './TemplateShowcase';
import ResumeCTA from './ResumeCTA';

// The Resume Builder home page (`/builder`).
export default function ResumeLandingPage() {
  return (
    <LandingShell>
      {({ onRequireLogin }) => (
        <>
          <HeroSection onRequireLogin={onRequireLogin} />
          <TrustStats />
          <ResumeOptions onRequireLogin={onRequireLogin} />
          <FeatureShowcase />
          <TemplateShowcase onRequireLogin={onRequireLogin} />
          <ResumeCTA onRequireLogin={onRequireLogin} />
        </>
      )}
    </LandingShell>
  );
}
