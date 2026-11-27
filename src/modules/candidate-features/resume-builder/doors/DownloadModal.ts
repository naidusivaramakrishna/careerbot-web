// Split door of candidate-features/resume-builder (AB#3851, resume list route finish): only DownloadModal, so importing it pulls in one leaf, not the module.
// Same shape as the old bridge src/app/(resume)/builder/start/_components/DownloadModal.tsx.
export * from '../start/_components/DownloadModal';
export { default } from '../start/_components/DownloadModal';
