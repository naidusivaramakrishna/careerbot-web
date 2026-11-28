'use client';
// Split door of b2c/app-shell (AB#3806): only the app Sidebar (../components/Sidebar). Same shape as the app-layer
// wiring file src/app/_wiring/CollegeSidebar.tsx, which also fills the college slots.
export { default, activeNavId, studentNavGroups } from '../components/Sidebar';
