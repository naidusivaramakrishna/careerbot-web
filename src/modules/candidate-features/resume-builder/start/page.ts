// @refactor-bridge AB#3493: layout shim for the moved YourResumes ('../page', type-only); the type lives in ./startPageTypes since AB#3829 (moved out of the route file src/app/(resume)/builder/start/page.tsx, which stays) - delete in Stage 5
export type { StartResume } from './startPageTypes';
