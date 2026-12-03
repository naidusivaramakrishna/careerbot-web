'use client';
// Split door of b2c/app-shell (AB#3893): only the college slot registration, for the app layer that fills the slots
// (src/components/layout/headerCollegeRegistrations.ts, sidebarCollegeRegistrations.ts), and the slot types.
export { registerAppShellCollegeSlots } from '../collegeSlots';
export type { AppShellCollegeSlots, ShellStudentCollege, ShellStudentRecordState } from '../collegeSlots';
