// Front door of candidate-features/profile (Stage 3 batch 7 AB#3367, batch 8 AB#3369). So far the degree and stream lists
// (education-data.ts, from src/utils/), the bullet-point helpers of the experience/project forms (bulletPoints.ts, from src/lib/) and the
// degree + field-of-study merge used when education is loaded/saved (educationPersistence.ts, from src/utils/).
// Still at their old paths: app/(user)/profile and onboarding, api/userApi, linkedinParsingApi and hooks/useResumeProfileFill.
export * from './education-data';
export * from './bulletPoints';
export * from './educationPersistence';
