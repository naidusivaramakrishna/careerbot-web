/**
 * Composition root for the college slots of the b2c/app-shell Header (Stage 3 web final pass C2, AB#3893). Loaded for its side effect by
 * the Header's old-path bridge (./Header.tsx) and by the bridges of the two module layouts that render the Header
 * (src/app/(user)/dashboard/ClientLayout.tsx, src/app/cover-letter/_components/CoverLetterDashboardShell.tsx). b2c code may not import
 * college code (wall W4); the app layer may, so it hands the Header the very hooks and component the Header imported before, from the same
 * paths. Moves to the b2c app layer in Stage 5, with the bridges.
 */
import { registerAppShellCollegeSlots } from '@/modules/b2c/app-shell/doors/collegeSlots';
import { useCollegeMembershipResolved, useStudentCollege } from '@/modules/college/institution/hooks/useCollegeMembership';
import { useStudentRecord } from '@/hooks/useStudentRecord';
import { CollegeIdentityBar } from '@/components/layout/CollegeIdentityBar';

registerAppShellCollegeSlots({ useStudentCollege, useCollegeMembershipResolved, useStudentRecord, CollegeIdentityBar });
