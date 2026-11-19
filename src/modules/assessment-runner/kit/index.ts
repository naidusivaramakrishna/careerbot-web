// Front door of assessment-runner/kit (Stage 3 batch 7 AB#3367, batch 8 AB#3369, batch 10 AB#3378, finish-1 AB#3405). So far the elapsed-time clock
// (useElapsedSeconds.ts, from src/hooks/), the proctored mock-test camera recorder (useAttemptRecorder.ts, from src/hooks/), the
// communication-assessment camera/mic recording context (VideoRecordingContext.tsx, from src/contexts/) and the 3-2-1 countdown shown before
// the coding round of a live mock interview (CodingTransition.tsx, from src/components/interview/) and the coding-test feedback list
// (FeedbackSection.tsx, from src/components/coding-test/, finish-1 AB#3405); all but the first are 'use client' modules.
// Still at their old paths: utils/audioUtils and the other player parts of components/interview and components/coding-test.
export * from './useElapsedSeconds';
export * from './useAttemptRecorder';
export * from './VideoRecordingContext';
export * from './CodingTransition';
export { default as FeedbackSection } from './FeedbackSection';
