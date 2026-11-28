'use client';
// App-layer wiring (AB#4010): the b2c/cover-letter dashboard shell with the Header and Sidebar college slots filled. cover-letter/layout.tsx
// loads this file lazily (next/dynamic), so the registrations stay in that lazy chunk and run in the browser before the shell renders.
import '@/components/layout/headerCollegeRegistrations'; // AB#3893: the app layer fills the shell's college slots (Header + Sidebar)
import '@/components/layout/sidebarCollegeRegistrations';
export { default } from '@/modules/b2c/cover-letter/components/CoverLetterDashboardShell';
