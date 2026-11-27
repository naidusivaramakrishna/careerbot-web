// @refactor-bridge AB#3493: layout shim for the moved ResumeCard ('../list/page', type-only); the type lives in ./listPageTypes since AB#3851 (moved out of the route file src/app/(resume)/builder/start/list/page.tsx, which stays) - delete in Stage 5
export type { Resume } from './listPageTypes';
