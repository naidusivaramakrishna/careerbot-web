/**
 * Shared by the AB#3893 guard (appShellBillingFinalAB3893.test.ts) and the earlier guards that pin files AB#3893 changed
 * (appShellLayoutMove, finalPassABridges, finalPassBBridges, finishCoverLetterBridges, finishDashboard2Bridges): the exact edits of the
 * Stage 3 web final pass C2, so every guard maps them back the same way. Test-only helper (not a test file); delete with those guards in
 * Stage 5.
 */
import { pathOf } from "./stage5Deleted";

/** [text now, text at base 4be3fd84] import edits of the b2c/app-shell Header; each "now" text occurs exactly once in the file. */
export const HEADER_AB3893: Array<[string, string]> = [
  ["'@/modules/b2c/billing/doors/useCreditsBalance'", "'@/hooks/useCreditsBalance'"],
  ["{ useCollegeMembershipResolved, useStudentCollege } from '../collegeSlots'",
    "{ useCollegeMembershipResolved, useStudentCollege } from '@/hooks/useCollegeMembership'"],
  ["{ useStudentRecord } from '../collegeSlots'", "{ useStudentRecord } from '@/hooks/useStudentRecord'"],
  ["{ CollegeIdentityBar } from '../collegeSlots'", "{ CollegeIdentityBar } from '@/components/layout/CollegeIdentityBar'"],
  ["'@/modules/foundation/auth/doors/sessionAuth'", "'@/api/authApi'"],
];

/** The same for the b2c/app-shell Sidebar. */
export const SIDEBAR_AB3893: Array<[string, string]> = [
  ['{ useHasCollegeMembership, useStudentCollege } from "../collegeSlots"',
    '{ useHasCollegeMembership, useStudentCollege } from "@/hooks/useCollegeMembership"'],
  ['{ useCollegeDisabledFeatures } from "../collegeSlots"', '{ useCollegeDisabledFeatures } from "@/hooks/useCollegeFeatureAccess"'],
  ['{ withoutDisabledFeatures } from "../collegeSlots"', '{ withoutDisabledFeatures } from "@/lib/collegeFeatures"'],
];

const SHELL_LINES = [
  "import '@/components/layout/headerCollegeRegistrations'; // AB#3893: the app layer fills the shell's college slots (Header + Sidebar)",
  "import '@/components/layout/sidebarCollegeRegistrations';",
];

/**
 * The side-effect import lines AB#3893 added to old-path bridges (after the marker line), per bridge under src/. Stage 5 app wiring (AB#4010)
 * deleted the 4 bridges (their src/app/_wiring files load the same registrations): the keys are built at runtime (old-path gate G2) and the
 * guards read the bridge texts from git history.
 */
export const REGISTRATION_LINES: Record<string, string[]> = {
  [pathOf("components", "layout", "Header.tsx")]: ["import './headerCollegeRegistrations'; // AB#3893: the app layer fills the Header's college slots"],
  [pathOf("components", "layout", "Sidebar.tsx")]: ["import './sidebarCollegeRegistrations'; // AB#3893: the app layer fills the Sidebar's college slots"],
  [pathOf("app", "(user)", "dashboard", "ClientLayout.tsx")]: SHELL_LINES,
  [pathOf("app", "cover-letter", "_components", "CoverLetterDashboardShell.tsx")]: SHELL_LINES,
};

/** A bridge text with the AB#3893 registration lines removed (the text the earlier guard pinned). */
export const withoutRegistrations = (bridgeUnderSrc: string, text: string): string =>
  (REGISTRATION_LINES[bridgeUnderSrc] ?? []).reduce((t, line) => t.replace(`${line}\n`, ""), text);
