/**
 * Composition root for the college slots of the b2c/app-shell Header (Stage 3 web final pass C2, AB#3893). Loaded for its side effect by
 * the app-layer wiring files (Stage 5, AB#4010) of the Header and of the two module layouts that render the Header
 * (src/app/_wiring/CollegeHeader.tsx, DashboardClientLayout.tsx, CoverLetterShell.tsx), all 'use client'. b2c code may not import
 * college code (wall W4); the app layer may, so it hands the Header the very hooks and component the Header imported before, from the same
 * paths. Import it only from a 'use client' file: a server-only import would leave the browser's slots empty.
 */
import { registerAppShellCollegeSlots } from '@/modules/b2c/app-shell/doors/collegeSlots';
import { useCollegeMembershipResolved, useStudentCollege } from '@/modules/college/institution/hooks/useCollegeMembership';
import { useStudentRecord } from '@/hooks/useStudentRecord';
import { CollegeIdentityBar } from '@/components/layout/CollegeIdentityBar';

registerAppShellCollegeSlots({ useStudentCollege, useCollegeMembershipResolved, useStudentRecord, CollegeIdentityBar });
