// Split door of candidate-features/ats (final pass B): only the resume nav memory leaf (../store/resumeNavMemory), for b2c/dashboard and
// b2c/app-shell, so importing it pulls in one leaf, not the module. Same shape as the old bridge src/lib/resumeNavMemory.ts.
export * from '../store/resumeNavMemory';
