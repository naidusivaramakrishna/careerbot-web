/**
 * Composition root for the college slots of the b2c/app-shell Sidebar (Stage 3 web final pass C2, AB#3893). Loaded for its side effect by
 * the app-layer wiring files (Stage 5, AB#4010) of the Sidebar and of the two module layouts that render the Sidebar
 * (src/app/_wiring/CollegeSidebar.tsx, DashboardClientLayout.tsx, CoverLetterShell.tsx), all 'use client'. b2c code may not import
 * college code (wall W4); the app layer may, so it hands the Sidebar the very hooks and function the Sidebar imported before, from the same
 * paths. Import it only from a 'use client' file: a server-only import would leave the browser's slots empty.
 */
import { registerAppShellCollegeSlots } from '@/modules/b2c/app-shell/doors/collegeSlots';
import { useHasCollegeMembership, useStudentCollege } from '@/modules/college/institution/hooks/useCollegeMembership';
import { useCollegeDisabledFeatures } from '@/hooks/useCollegeFeatureAccess';
import { withoutDisabledFeatures } from '@/modules/college/institution/lib/collegeFeatures';

registerAppShellCollegeSlots({ useHasCollegeMembership, useStudentCollege, useCollegeDisabledFeatures, withoutDisabledFeatures });
