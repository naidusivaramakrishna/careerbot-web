// Front door of candidate-features/profile (Stage 3 batch 7 AB#3367, batch 8 AB#3369, batch 10 AB#3378). So far the degree and stream lists
// (education-data.ts, from src/utils/), the bullet-point helpers of the experience/project forms (bulletPoints.ts, from src/lib/), the
// degree + field-of-study merge used when education is loaded/saved (educationPersistence.ts, from src/utils/), and from app/(user)/profile:
// the Employment Information dropdown options (_utils/employmentData.ts), the Skills suggestions (_utils/skillsData.ts) and the
// LinkedIn/GitHub focus handle type (_types/PersonalInfoRef.ts).
// Still at their old paths: the rest of app/(user)/profile and onboarding, api/userApi, linkedinParsingApi and hooks/useResumeProfileFill.
export * from './education-data';
export * from './bulletPoints';
export * from './educationPersistence';
export * from './_utils/employmentData';
export * from './_utils/skillsData';
export * from './_types/PersonalInfoRef';
