// Types of the resume start page (AB#3829, resume-builder finish pass 5): moved here verbatim from the Next route file
// src/app/(resume)/builder/start/page.tsx, which imports them back through doors/startPageTypes (a route file is not a module home).
export interface Resume {
  id: string;
  initials: string;
  name: string;
  job: string;
  score: number;
  modified: string;
  created: string;
  primary: boolean;
  source?: 'enhanced' | 'builder';
  createdAt?: string;
  updatedAt?: string;
}

export interface StartResume {
  id: string;
  name: string;
  score: number;
  modified: string;
  updatedAt: string;
  source: 'enhanced' | 'builder';
}
