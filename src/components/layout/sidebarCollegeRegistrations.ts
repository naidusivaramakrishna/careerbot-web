/**
 * Composition root for the college slots of the b2c/app-shell Sidebar (Stage 3 web final pass C2, AB#3893). Loaded for its side effect by
 * the Sidebar's old-path bridge (./Sidebar.tsx) and by the bridges of the two module layouts that render the Sidebar
 * (src/app/(user)/dashboard/ClientLayout.tsx, src/app/cover-letter/_components/CoverLetterDashboardShell.tsx). b2c code may not import
 * college code (wall W4); the app layer may, so it hands the Sidebar the very hooks and function the Sidebar imported before, from the same
 * paths. Moves to the b2c app layer in Stage 5, with the bridges.
 */
import { registerAppShellCollegeSlots } from '@/modules/b2c/app-shell/doors/collegeSlots';
import { useHasCollegeMembership, useStudentCollege } from '@/modules/college/institution/hooks/useCollegeMembership';
import { useCollegeDisabledFeatures } from '@/hooks/useCollegeFeatureAccess';
import { withoutDisabledFeatures } from '@/modules/college/institution/lib/collegeFeatures';

registerAppShellCollegeSlots({ useHasCollegeMembership, useStudentCollege, useCollegeDisabledFeatures, withoutDisabledFeatures });
