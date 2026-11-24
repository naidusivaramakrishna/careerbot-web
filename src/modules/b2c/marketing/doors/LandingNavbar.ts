'use client';
// Split door of b2c/marketing (owner decision 2026-11-20 night (b), AB#3494): only the landing navbar, so importing it
// does not pull the rest of the module into a page bundle. Same shape as the old bridge
// src/app/(landing)/_components/LandingNavbar.tsx.
export { default, navGroups } from '../landing/LandingNavbar'; // navGroups: develop2 #601 exports it for the /ats landing header
