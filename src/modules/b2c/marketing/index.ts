// Front door of b2c/marketing (Stage 3 move P2a-5a, AB#3049).
// The server-only blog loader (./blog, Node 'fs') is NOT published here: import it from ./server.ts
// (owner decision 2026-11-20 night (c), AB#3494). Small client-safe doors: ./doors/LandingNavbar.ts and
// ./doors/LandingFooter.ts (they pull only that component into a page bundle).
export { default as LandingNavbar } from './landing/LandingNavbar';
export { default as LandingFooter } from './landing/LandingFooter';
export { default as HeroSection } from './landing/HeroSection';
export { default as ProblemStatement } from './landing/ProblemStatement';
export { default as FeaturesSection } from './landing/FeaturesSection';
export { default as HowItWorks } from './landing/HowItWorks';
export { default as UserSegments } from './landing/UserSegments';
export { default as Testimonials } from './landing/Testimonials';
export { default as PricingTeaser } from './landing/PricingTeaser';
export { default as FAQSection } from './landing/FAQSection';
export { default as FinalCTASection } from './landing/FinalCTASection';
export { CareerPromoSection, MockTestSection } from './landing/FeaturesSection';
export { default as MainLandingPage } from './landing/MainLandingPage';
export { default as ResumeLandingPage } from './landing/ResumeLandingPage';
export * from './blogFormat';
export * from './ArticleIllustrations';
