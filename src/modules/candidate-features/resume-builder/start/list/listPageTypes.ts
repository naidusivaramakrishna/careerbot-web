// Type of the resume list page (AB#3851, resume-builder list finish): moved here verbatim from the Next route file
// src/app/(resume)/builder/start/list/page.tsx, which imports it back through doors/listPageTypes (a route file is not a module home).
export interface Resume {
  id: string;
  initials: string;
  name: string;
  job: string;
  score: number;
  modified: string;
  created: string;
  createdAt: string;
  updatedAt: string;
  primary: boolean;
  source?: 'enhanced' | 'builder';
  /** % of the core sections that have content (filled in by the card view's progress bar). */
  completion?: number | null;
}
