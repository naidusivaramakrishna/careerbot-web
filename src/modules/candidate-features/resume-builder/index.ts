// Front door of candidate-features/resume-builder (Stage 3 AB#3366, owner Q6 decision 2026-11-18). So far only the builder's
// static suggestion lists (data/: companies, locations, technologies; from src/types/) and detectCareerLevel (from src/utils/).
// Still at their old paths: the builder editor (app/(resume)/builder, ResumeContext), app/(resume)/templates and their components.
export * from './data/companies';
export * from './data/locations';
export * from './data/technologies';
export * from './careerLevelDetection';
// Batch 9 (AB#3376): the templates page's section-order helpers and domain thumbnail constants (from app/(resume)/templates/_utils and
// _constants; relative layout templates/_utils, templates/_constants kept). The templates page and its components stay at their old paths.
export * from './templates/_utils/sectionOrder';
export * from './templates/_utils/domainSectionOrder';
export * from './templates/_constants/templateImages';
