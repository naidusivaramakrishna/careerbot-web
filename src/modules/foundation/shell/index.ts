// Front door of foundation/shell (Stage 3 move P2a-3a, AB#3047): app-shell
// primitives. The route files src/app/Footer/page.tsx, src/app/403/page.tsx and
// src/app/maintenance/page.tsx stay in src/app (Next.js routes) and re-export these pages.
export { default as Footer } from './Footer';
export { default as Forbidden } from './Forbidden';
export { default as MaintenancePage } from './MaintenancePage';
