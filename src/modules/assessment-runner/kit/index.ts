// Front door of assessment-runner/kit (Stage 3 batch 7 AB#3367, batch 8 AB#3369). So far the elapsed-time clock (useElapsedSeconds.ts,
// from src/hooks/), the proctored mock-test camera recorder (useAttemptRecorder.ts, from src/hooks/) and the communication-assessment
// camera/mic recording context (VideoRecordingContext.tsx, from src/contexts/); the last two are 'use client' modules.
// Still at their old paths: utils/audioUtils and the player parts of components/interview and components/coding-test.
export * from './useElapsedSeconds';
export * from './useAttemptRecorder';
export * from './VideoRecordingContext';
