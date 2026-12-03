"use client";
// App-layer wiring (AB#4010): the b2c/app-shell Sidebar with its college slots filled. A 'use client' file, so the registrations run in
// the browser before the Sidebar renders, also when a server layout imports this file.
import '@/components/layout/sidebarCollegeRegistrations'; // AB#3893: the app layer fills the Sidebar's college slots
export { default, activeNavId, studentNavGroups } from '@/modules/b2c/app-shell/components/Sidebar';
