'use client';

import LandingShell from './LandingShell';
import HomeHero from './home/HomeHero';
import HomeStatistics from './home/HomeStatistics';
import ToolsOverview from './home/ToolsOverview';
import HomeFeatureShowcase from './home/HomeFeatureShowcase';
import HomeMoreTools from './home/HomeMoreTools';
import HomeTemplateCarousel from './home/HomeTemplateCarousel';
import HowItWorks from './home/HowItWorks';
import HomeCareerStages from './home/HomeCareerStages';
import HomeTestimonials from './home/HomeTestimonials';
import HomeFaq from './home/HomeFaq';
import HomeCTA from './home/HomeCTA';

// The main landing page (`/`): the whole platform, one section per header menu in the same order. Routes match the header
// menus. The Resume Builder's own page is `/builder`.
export default function MainLandingPage() {
  return (
    <LandingShell>
      {({ onOpenSignup, onRequireLogin }) => (
        <>
          <HomeHero onOpenSignup={onOpenSignup} />
          <HomeStatistics />
          <ToolsOverview />

          <HomeFeatureShowcase />
          <HomeMoreTools />
          <HomeTemplateCarousel />

          <HowItWorks onRequireLogin={onRequireLogin} />
          <HomeCareerStages />
          <HomeTestimonials />
          <HomeFaq />
          <HomeCTA onOpenSignup={onOpenSignup} />
        </>
      )}
    </LandingShell>
  );
}
