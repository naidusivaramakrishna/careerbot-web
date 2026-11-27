// Front door of b2c/recruiter-legacy (AB#3561: the legacy recruiter modals and AI chat; AB#3870: the recruiter API client and its
// auth types, moved from src/api/recruiterAuthApiMain.ts and src/types/recruiterAuthTypes.ts). The 'use client' components are not
// published here: the recruiter route pages reach them through their leaf paths (old-path bridges under src/app/(employer)/recruiter).
export { recruiterAuthApi } from './api/recruiterAuthApiMain';
export type { FormErrors, RecruiterAuthResponse, RecruiterLoginData, RecruiterSignupData } from './api/recruiterAuthTypes';
