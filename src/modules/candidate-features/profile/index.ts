// Front door of candidate-features/profile (Stage 3 batch 7 AB#3367, batch 8 AB#3369, batch 10 AB#3378, batch 12 AB#3393, finish-3 AB#3422, AB#3447). So far the degree and stream lists
// (education-data.ts, from src/utils/), the bullet-point helpers of the experience/project forms (bulletPoints.ts, from src/lib/), the
// degree + field-of-study merge used when education is loaded/saved (educationPersistence.ts, from src/utils/), and from app/(user)/profile:
// the Employment Information dropdown options (_utils/employmentData.ts), the Skills suggestions (_utils/skillsData.ts) and the
// LinkedIn/GitHub focus handle type (_types/PersonalInfoRef.ts); batch 12: the five "No ... added yet" empty-state cards of the
// Certifications, Education, Employment Information, Experience and Projects sections (_components/<section>/*EmptyState.tsx, default exports).
// Finish-3 AB#3422 moved 22 more files here at the same relative paths (_types/ProfileData + *-types, _utils/autoFillHelper,
// education-normalizer, resumeMapper, context/ProfileContext, _components/ConfirmDeleteModal, ProfilePreview, CollegeProfileSection and the
// Card/List/Form leaves of the sections); they are reached by their leaf paths and are NOT published here (export list unchanged).
// AB#3447 (profile: move remaining files (moved, not finished, AB#3460): module-internal imports still use legacy paths; follow-up AB#3460
// rewires them + their mocks, then adds the module to finished-modules.json) moved the rest here at the same relative paths: the *Section components, ProfileTabs, Main/Right/Resume/PersonalInfo
// sections, ExperienceForm, ProjectsForm, EmploymentInfoForm, and flat at this root userApi.ts, linkedinParsingApi.ts and useResumeProfileFill.ts;
// they are also NOT published here (leaf paths only; publishing userApi would pull the HTTP client into every door importer).
// Still at their old paths: the route files page.tsx/layout.tsx, ClientLayout.tsx (app shell, roadmap: foundation/shell), onboarding, and
// (no product importer, waiting for developer confirmation) _types/resume.ts, _utils/linkedinMapper.ts, LinkedinImportModal.tsx and
// employmentInfo/EmploymentInfoList.tsx.
export * from './education-data';
export * from './bulletPoints';
export * from './educationPersistence';
export * from './_utils/employmentData';
export * from './_utils/skillsData';
export * from './_types/PersonalInfoRef';
export { default as CertificationEmptyState } from './_components/certifications/CertificationEmptyState';
export { default as EducationEmptyState } from './_components/education/EducationEmptyState';
export { default as EmploymentInfoEmptyState } from './_components/employmentInfo/EmploymentInfoEmptyState';
export { default as ExperienceEmptyState } from './_components/experience/ExperienceEmptyState';
export { default as ProjectsEmptyState } from './_components/projects/ProjectsEmptyState';
