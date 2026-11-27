'use client';
// Split door of candidate-features/resume-builder (AB#3851, resume list route finish): only ResumeTableRow, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/app/(resume)/builder/start/_components/ResumeTableRow.tsx.
export { default } from '../start/_components/ResumeTableRow';
