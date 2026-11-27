// Front door of college/seats-renewal (AB#3871). Publishes the pure seat-renewal helpers (seatRenewal.ts: money, date and tick rules, no
// React). The renewal page and its table/summary are 'use client' UI: the route file src/app/institution/renewal/page.tsx re-exports the
// page by its leaf path. The seats card of the CPO overview lives in college/institution (progress), so this module depends one way only.
export * from './seatRenewal';
