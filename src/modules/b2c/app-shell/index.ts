// Front door of b2c/app-shell (AB#3806: the logged-in Header and Sidebar; AB#3893: their college slots). The Header and Sidebar are not
// published here (each pulls its whole import tree into every front-door importer): importers use the one-leaf split doors
// doors/Header.ts and doors/Sidebar.ts, or the app-layer wiring files src/app/_wiring/College{Header,Sidebar}.tsx, which also fill the
// college slots. Published: the slot registration the app layer calls, and the slot types.
export { registerAppShellCollegeSlots } from './collegeSlots';
export type { AppShellCollegeSlots, ShellStudentCollege, ShellStudentRecordState } from './collegeSlots';
