"use client";
// @refactor-bridge AB#3483: moved to src/modules/b2c/dashboard/components/ClientLayout.tsx - delete in Stage 5
import '@/components/layout/headerCollegeRegistrations'; // AB#3893: the app layer fills the shell's college slots (Header + Sidebar)
import '@/components/layout/sidebarCollegeRegistrations';
export { default } from '@/modules/b2c/dashboard/components/ClientLayout';
