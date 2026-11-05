"use client";
// @refactor-bridge AB#3049: client-safe entry to src/modules/b2c/marketing/landing/ShowLoginWatcher.tsx for src/app/page.tsx - delete in Stage 5
// (page.tsx is a 'use client' component and must not import the b2c/marketing front door: ./blog reads node 'fs'.)
export { default } from '@/modules/b2c/marketing/landing/ShowLoginWatcher';
