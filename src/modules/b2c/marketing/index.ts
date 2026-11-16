// Front door of b2c/marketing (Stage 3 move P2a-5a, AB#3049).
// NOTE: ./blog reads src/content/blog with node 'fs' - server code only (pages,
// route handlers). A 'use client' file must not import this index; import
// the landing components or ./blogFormat directly from inside the module.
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
export * from './blog';
export * from './ArticleIllustrations';
