"use client";
// App-layer wiring (AB#4010): the b2c/dashboard ClientLayout with the Header and Sidebar college slots filled. A 'use client' file, so the
// registrations run in the browser before the shell renders, also when the server dashboard layout imports this file.
import '@/components/layout/headerCollegeRegistrations'; // AB#3893: the app layer fills the shell's college slots (Header + Sidebar)
import '@/components/layout/sidebarCollegeRegistrations';
export { default } from '@/modules/b2c/dashboard/components/ClientLayout';
