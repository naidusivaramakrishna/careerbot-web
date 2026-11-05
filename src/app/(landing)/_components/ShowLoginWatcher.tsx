"use client";
// Client-safe entry for src/app/page.tsx: that file is a 'use client' component, and the b2c/marketing front door must not be
// imported from those (./blog reads node 'fs'). Same pattern as the other files in this folder; delete when page.tsx moves
// to the module.
export { default } from '@/modules/b2c/marketing/landing/ShowLoginWatcher';
