// Front door of candidate-features/resume-builder (Stage 3 AB#3366, owner Q6 decision 2026-11-18). So far only the builder's
// static suggestion lists (data/: companies, locations, technologies; from src/types/) and detectCareerLevel (from src/utils/).
// Still at their old paths: the builder editor (app/(resume)/builder, ResumeContext), app/(resume)/templates and their components.
export * from './data/companies';
export * from './data/locations';
export * from './data/technologies';
export * from './careerLevelDetection';
