/**
 * Stage 3 candidate-features/profile: move remaining files (moved, not finished, AB#3460) (AB#3447): the last used profile files moved
 * byte-for-byte to
 * src/modules/candidate-features/profile (same relative layout as the AB#3422 leaves; API client + hook flat at the module root):
 * - src/app/(user)/profile/_components/{MainSection,PersonalInfoSection,ProfileTabs,ResumeSection,RightSection,SkillsSection}.tsx
 * - src/app/(user)/profile/_components/certifications/CertificationsSection.tsx, education/EducationSection.tsx,
 *   employmentInfo/{EmploymentInfoSection,EmploymentInfoForm}.tsx, experience/{WorkExperienceSection,ExperienceForm}.tsx,
 *   projects/{ProjectsSection,ProjectsForm}.tsx
 * - src/api/userApi.ts, src/api/linkedinParsingApi.ts, src/hooks/useResumeProfileFill.ts
 * Each old path is a bridge that re-exports its own moved leaf. This test proves: the old paths expose exactly the runtime names
 * they had at base, each value is the very same object as the moved leaf's, the bridges have the repo shape (directive kept,
 * named re-exports in "use client" bridges, export * for plain TS modules), the moved files keep their relative sibling imports,
 * no test mocks an old path that the moved files now bypass (they import the moved siblings relatively), no product file imports
 * the new leaf paths directly, and the profile front door is unchanged. Stage 5 D1b (AB#3960) deleted the 3 form bridges
 * (EmploymentInfoForm, ExperienceForm, ProjectsForm; 0 importers): DELETED keeps their leaf checks. Delete together with the bridges in Stage 5.
 */
import { readdirSync, statSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join, posix } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { SYNC_AB3897_PROFILE_LEAF_IMPORTERS } from "./syncAB3897";

import * as oldMainSection from "@/app/(user)/profile/_components/MainSection";
import * as oldPersonalInfoSection from "@/app/(user)/profile/_components/PersonalInfoSection";
import * as oldProfileTabs from "@/app/(user)/profile/_components/ProfileTabs";
import * as oldResumeSection from "@/app/(user)/profile/_components/ResumeSection";
import * as oldRightSection from "@/app/(user)/profile/_components/RightSection";
import * as oldSkillsSection from "@/app/(user)/profile/_components/SkillsSection";
import * as oldCertificationsSection from "@/app/(user)/profile/_components/certifications/CertificationsSection";
import * as oldEducationSection from "@/app/(user)/profile/_components/education/EducationSection";
import * as oldEmploymentInfoSection from "@/app/(user)/profile/_components/employmentInfo/EmploymentInfoSection";
import * as oldWorkExperienceSection from "@/app/(user)/profile/_components/experience/WorkExperienceSection";
import * as oldProjectsSection from "@/app/(user)/profile/_components/projects/ProjectsSection";
import * as oldUserApi from "@/api/userApi";
import type { EmploymentInfo as OldEmploymentInfo, UserProfile as OldUserProfile } from "@/api/userApi";
import * as oldLinkedinParsingApi from "@/api/linkedinParsingApi";
import type { LinkedinImportResponse as OldLinkedinImportResponse } from "@/api/linkedinParsingApi";
import * as oldUseResumeProfileFill from "@/hooks/useResumeProfileFill";
import type { FillResult as OldFillResult, FillStep as OldFillStep } from "@/hooks/useResumeProfileFill";

import * as profile from "@/modules/candidate-features/profile";
import * as newMainSection from "@/modules/candidate-features/profile/_components/MainSection";
import * as newPersonalInfoSection from "@/modules/candidate-features/profile/_components/PersonalInfoSection";
import * as newProfileTabs from "@/modules/candidate-features/profile/_components/ProfileTabs";
import * as newResumeSection from "@/modules/candidate-features/profile/_components/ResumeSection";
import * as newRightSection from "@/modules/candidate-features/profile/_components/RightSection";
import * as newSkillsSection from "@/modules/candidate-features/profile/_components/SkillsSection";
import * as newCertificationsSection from "@/modules/candidate-features/profile/_components/certifications/CertificationsSection";
import * as newEducationSection from "@/modules/candidate-features/profile/_components/education/EducationSection";
import * as newEmploymentInfoForm from "@/modules/candidate-features/profile/_components/employmentInfo/EmploymentInfoForm";
import * as newEmploymentInfoSection from "@/modules/candidate-features/profile/_components/employmentInfo/EmploymentInfoSection";
import * as newExperienceForm from "@/modules/candidate-features/profile/_components/experience/ExperienceForm";
import * as newWorkExperienceSection from "@/modules/candidate-features/profile/_components/experience/WorkExperienceSection";
import * as newProjectsForm from "@/modules/candidate-features/profile/_components/projects/ProjectsForm";
import * as newProjectsSection from "@/modules/candidate-features/profile/_components/projects/ProjectsSection";
import * as newUserApi from "@/modules/candidate-features/profile/userApi";
import type { EmploymentInfo, UserProfile } from "@/modules/candidate-features/profile/userApi";
import * as newLinkedinParsingApi from "@/modules/candidate-features/profile/linkedinParsingApi";
import type { LinkedinImportResponse } from "@/modules/candidate-features/profile/linkedinParsingApi";
import * as newUseResumeProfileFill from "@/modules/candidate-features/profile/useResumeProfileFill";
import type { FillResult, FillStep } from "@/modules/candidate-features/profile/useResumeProfileFill";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3447";
const USE_CLIENT = /^["']use client["'];?\s*$/;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/candidate-features\/profile['"]/;
const SRC = join(process.cwd(), "src");
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const NEW_ROOT = "modules/candidate-features/profile";
const spec = (newRel: string) => `@/${newRel.replace(/\.tsx?$/, "")}`;
const marker = (newRel: string) => `// @refactor-bridge ${AB}: moved to src/${newRel} - delete in Stage 5`;

const USER_API_NAMES = [
  "addCertification", "addCertificationAutoFill", "addEducation", "addEducationAutoFill", "addExperience", "addExperienceAutoFill",
  "addProject", "addProjectAutoFill", "addSkill", "addSkillAutoFill", "deleteCertification", "deleteEducation", "deleteExperience",
  "deleteProfilePicture", "deleteProject", "deleteResume", "deleteSkill", "formatEducationDate", "formatExperienceIdDate",
  "formatProjectIdDate", "getCertification", "getEducation", "getEmploymentInfo", "getExperience", "getProfile", "getProfilePicture",
  "getProjects", "getResume", "getSkills", "updateCertification", "updateEducation", "updateEmploymentInfo", "updateExperience",
  "updateProfile", "updateProjects", "updateSkill", "uploadProfilePicture", "uploadResume",
];

const C = "app/(user)/profile/_components";
const NC = `${NEW_ROOT}/_components`;
// [old path under src, new path under src, old module, new module, runtime names at base]
const ITEMS: Array<[string, string, Mod, Mod, string[]]> = [
  [`${C}/MainSection.tsx`, `${NC}/MainSection.tsx`, oldMainSection as Mod, newMainSection as Mod, ["default"]],
  [`${C}/PersonalInfoSection.tsx`, `${NC}/PersonalInfoSection.tsx`, oldPersonalInfoSection as Mod, newPersonalInfoSection as Mod, ["default"]],
  [`${C}/ProfileTabs.tsx`, `${NC}/ProfileTabs.tsx`, oldProfileTabs as Mod, newProfileTabs as Mod, ["default", "COLLEGE_TAB"]],
  [`${C}/ResumeSection.tsx`, `${NC}/ResumeSection.tsx`, oldResumeSection as Mod, newResumeSection as Mod, ["default"]],
  [`${C}/RightSection.tsx`, `${NC}/RightSection.tsx`, oldRightSection as Mod, newRightSection as Mod, ["default"]],
  [`${C}/SkillsSection.tsx`, `${NC}/SkillsSection.tsx`, oldSkillsSection as Mod, newSkillsSection as Mod, ["default"]],
  [`${C}/certifications/CertificationsSection.tsx`, `${NC}/certifications/CertificationsSection.tsx`, oldCertificationsSection as Mod,
    newCertificationsSection as Mod, ["default"]],
  [`${C}/education/EducationSection.tsx`, `${NC}/education/EducationSection.tsx`, oldEducationSection as Mod, newEducationSection as Mod,
    ["default"]],
  [`${C}/employmentInfo/EmploymentInfoSection.tsx`, `${NC}/employmentInfo/EmploymentInfoSection.tsx`, oldEmploymentInfoSection as Mod,
    newEmploymentInfoSection as Mod, ["default"]],
  [`${C}/experience/WorkExperienceSection.tsx`, `${NC}/experience/WorkExperienceSection.tsx`, oldWorkExperienceSection as Mod,
    newWorkExperienceSection as Mod, ["default"]],
  [`${C}/projects/ProjectsSection.tsx`, `${NC}/projects/ProjectsSection.tsx`, oldProjectsSection as Mod, newProjectsSection as Mod, ["default"]],
  ["api/userApi.ts", `${NEW_ROOT}/userApi.ts`, oldUserApi as Mod, newUserApi as Mod, USER_API_NAMES],
  ["api/linkedinParsingApi.ts", `${NEW_ROOT}/linkedinParsingApi.ts`, oldLinkedinParsingApi as Mod, newLinkedinParsingApi as Mod,
    ["importLinkedInProfile"]],
  ["hooks/useResumeProfileFill.ts", `${NEW_ROOT}/useResumeProfileFill.ts`, oldUseResumeProfileFill as Mod, newUseResumeProfileFill as Mod,
    ["useResumeProfileFill"]],
];

// the 3 form bridges deleted in Stage 5 D1b (AB#3960; 0 importers): [new path under src, new module, runtime names]; their moved leaves keep
// the export-name, directive, relative-import, bypass and front-door checks
const DELETED: Array<[string, Mod, string[]]> = [
  [`${NC}/employmentInfo/EmploymentInfoForm.tsx`, newEmploymentInfoForm as Mod, ["default"]],
  [`${NC}/experience/ExperienceForm.tsx`, newExperienceForm as Mod, ["default"]],
  [`${NC}/projects/ProjectsForm.tsx`, newProjectsForm as Mod, ["default"]],
];
const ALL_NEW = [...ITEMS.map(([, n]) => n), ...DELETED.map(([n]) => n)];

// "use client" files among the 17 (directive line unchanged by the move)
const CLIENT = [
  `${NC}/MainSection.tsx`, `${NC}/ProfileTabs.tsx`, `${NC}/ResumeSection.tsx`, `${NC}/RightSection.tsx`, `${NC}/SkillsSection.tsx`,
  `${NC}/certifications/CertificationsSection.tsx`, `${NC}/education/EducationSection.tsx`, `${NC}/employmentInfo/EmploymentInfoSection.tsx`,
  `${NC}/experience/WorkExperienceSection.tsx`, `${NC}/projects/ProjectsSection.tsx`, `${NEW_ROOT}/useResumeProfileFill.ts`,
];

// relative sibling imports the moved files must keep (they now resolve to the moved siblings / AB#3422 leaves)
const RELATIVE: Array<[string, string[]]> = [
  [`${NC}/MainSection.tsx`, ["../context/ProfileContext", "./ProfileTabs", "../_types/ProfileData"]],
  [`${NC}/PersonalInfoSection.tsx`, ["../context/ProfileContext", "../_utils/resumeMapper"]],
  [`${NC}/ProfileTabs.tsx`, ["./education/EducationSection", "./certifications/CertificationsSection", "./experience/WorkExperienceSection",
    "./PersonalInfoSection", "./SkillsSection", "./employmentInfo/EmploymentInfoSection", "./ResumeSection", "./projects/ProjectsSection",
    "../context/ProfileContext"]],
  [`${NC}/RightSection.tsx`, ["../_utils/resumeMapper", "../context/ProfileContext"]],
  [`${NC}/SkillsSection.tsx`, ["../_utils/autoFillHelper", "../_utils/skillsData", "../context/ProfileContext"]],
  [`${NC}/employmentInfo/EmploymentInfoSection.tsx`, ["./EmploymentInfoForm", "../../context/ProfileContext"]],
  [`${NC}/employmentInfo/EmploymentInfoForm.tsx`, ["../../_utils/employmentData"]],
  [`${NC}/experience/WorkExperienceSection.tsx`, ["./ExperienceForm", "../../_utils/autoFillHelper", "../../context/ProfileContext"]],
  [`${NC}/projects/ProjectsSection.tsx`, ["./ProjectsForm", "../../_utils/autoFillHelper", "../../context/ProfileContext"]],
];

// old profile paths that moved files now import relatively: a vi.mock / vi.doMock / vi.importActual of the OLD path would be
// bypassed (or, for importActual, would load the bridge over the mocked leaf), so tests must target the new path. Built from the
// relative specifiers actually found in the moved files (ai-review P3), so every newly-relative sibling is covered.
const BYPASSED_OLD = Array.from(
  new Set(
    ALL_NEW.flatMap((n) =>
      Array.from(read(n).matchAll(/from ['"](\.{1,2}\/[^'"]+)['"]/g), (m) =>
        posix.join(posix.dirname(n), m[1]).slice(NEW_ROOT.length + 1),
      ),
    ),
  ),
)
  .sort()
  .map((rel) => `@/app/(user)/profile/${rel}`);

// specifiers (old and new) of the moved files that have relative sibling imports: a test that loads one of them is "profile-subject"
const SUBJECT_SPECS = [
  ...ITEMS.filter(([, n]) => /from ['"]\.{1,2}\//.test(read(n))).flatMap(([o, n]) => [`@/${o.replace(/\.tsx?$/, "")}`, spec(n)]),
  ...DELETED.filter(([n]) => /from ['"]\.{1,2}\//.test(read(n))).map(([n]) => spec(n)),
];

const walk = (dir: string, out: string[] = []) => {
  for (const e of readdirSync(dir)) {
    const f = join(dir, e);
    if (statSync(f).isDirectory()) walk(f, out);
    else if (/\.(ts|tsx)$/.test(e)) out.push(f);
  }
  return out;
};

describe("candidate-features/profile move remaining files (moved, not finished, AB#3460) bridges (AB#3447)", () => {
  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_o, _n, oldMod, _m, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_o, _n, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(DELETED)("%s: the moved leaf of a deleted bridge keeps its runtime exports", (_n, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: the bridge has the repo shape and points at its own leaf", (oldRel, newRel, _o, _m, expected) => {
    const src = read(oldRel);
    const moved = read(newRel);
    const lines = src.split(/\r?\n/).filter((l) => l !== "");
    const first = moved.split(/\r?\n/)[0].replace(/^﻿/, "");
    if (USE_CLIENT.test(first)) {
      const typeLines =
        oldRel === "hooks/useResumeProfileFill.ts" ? [`export type { FillStep, FillResult } from '${spec(newRel)}';`] : [];
      expect(lines).toEqual([first, marker(newRel), ...expected.map((n) => `export { ${n} } from '${spec(newRel)}';`), ...typeLines]);
      expect(src).not.toMatch(/export \*/);
    } else if (newRel.endsWith(".tsx")) {
      expect(expected).toEqual(["default"]);
      expect(lines).toEqual([marker(newRel), `export { default } from '${spec(newRel)}';`]);
    } else {
      expect(lines).toEqual([marker(newRel), `export * from '${spec(newRel)}';`]);
    }
    expect(src).not.toMatch(FRONT_DOOR_IMPORT);
  });

  it("exactly the planned files are client modules (directive kept on line 1 of the moved file)", () => {
    const client = ALL_NEW.filter((n) => USE_CLIENT.test(read(n).split(/\r?\n/)[0].replace(/^﻿/, "")));
    expect(client.sort()).toEqual([...CLIENT].sort());
  });

  it.each(RELATIVE)("%s keeps its relative sibling imports (they resolve to the moved modules)", (rel, specs) => {
    const src = read(rel);
    for (const s of specs) expect(src).toMatch(new RegExp(`from ['"]${s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}['"]`));
  });

  it("the bypassed-path list covers every newly-relative sibling of the moved files", () => {
    for (const rel of ["context/ProfileContext", "_utils/autoFillHelper", "_utils/resumeMapper", "_utils/employmentData",
      "_utils/skillsData", "_components/ProfileTabs", "_components/ConfirmDeleteModal", "_components/ProfilePreview",
      "_components/CollegeProfileSection", "_components/education/EducationList", "_components/education/EducationForm",
      "_components/education/EducationEmptyState", "_components/projects/ProjectsForm", "_types/ProfileData"]) {
      expect(BYPASSED_OLD).toContain(`@/app/(user)/profile/${rel}`);
    }
    // every entry is a real module under the new root (no typo / unresolved specifier)
    for (const old of BYPASSED_OLD) {
      const rel = old.slice("@/app/(user)/profile/".length);
      const exists = [".ts", ".tsx"].some((ext) => {
        try { return statSync(join(SRC, NEW_ROOT, rel + ext)).isFile(); } catch { return false; }
      });
      expect(exists, old).toBe(true);
    }
  });

  it("no test mocks, doMocks or importActuals an old profile path that the moved files now import relatively", () => {
    const offenders: string[] = [];
    // every test file under src, including colocated tests outside src/tests (ai-review P3)
    for (const f of walk(SRC).filter((x) => /\.(test|spec)\.tsx?$/.test(x))) {
      if (f.endsWith("profileMoveRemainingBridges.test.ts")) continue;
      const src = readFileSync(f, "utf8");
      // Only tests that load a moved profile component (old or new path) are bound by this rule. Other tests (e.g. admin pages,
      // which still import ConfirmDeleteModal by its old path) may validly mock the old bridge path their subject loads.
      if (!SUBJECT_SPECS.some((s) => src.includes(`'${s}'`) || src.includes(`"${s}"`))) continue;
      for (const old of BYPASSED_OLD) {
        const q = old.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
        if (new RegExp(`vi\\.(mock|doMock|importActual)\\s*(<[^>]*>)?\\(\\s*['"]${q}['"]`).test(src)) offenders.push(`${f}: ${old}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("no product file imports the new leaf paths directly (importers keep the old paths, so old-path mocks of userApi etc. apply), apart from develop2's listed route files", () => {
    const offenders: string[] = [];
    const leafSpecs = ALL_NEW.map((n) => spec(n));
    for (const f of walk(SRC)) {
      if (f.startsWith(join(SRC, "tests"))) continue;
      const src = readFileSync(f, "utf8");
      for (const s of leafSpecs) {
        const q = s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
        if (new RegExp(`from ['"]${q}['"]`).test(src) && !src.includes(`@refactor-bridge ${AB}`)) offenders.push(`${f}: ${s}`);
      }
    }
    // sync AB#3897: develop2 #669's mock-test page imports the userApi leaf (its test mocks that leaf); exactly the listed ones are allowed
    expect(offenders).toEqual(SYNC_AB3897_PROFILE_LEAF_IMPORTERS.map(([f, s]) => `${join(SRC, f)}: ${s}`));
  });

  it("the profile front door does not publish any of the 17 moved files (its exact name set stays pinned in leafBatch12Bridges.test.ts)", () => {
    const door = read(`${NEW_ROOT}/index.ts`);
    for (const n of ALL_NEW) {
      const rel = `./${n.slice(NEW_ROOT.length + 1).replace(/\.tsx?$/, "")}`;
      expect(door).not.toContain(`'${rel}'`);
      expect(door).not.toContain(`"${rel}"`);
    }
    const doorValues = Object.values(profile as Mod);
    for (const [, , , newMod, expected] of ITEMS) for (const k of expected) expect(doorValues).not.toContain(newMod[k]);
    for (const [, newMod, expected] of DELETED) for (const k of expected) expect(doorValues).not.toContain(newMod[k]);
  });

  it("the old paths keep the same type names (checked by tsc)", () => {
    expectTypeOf<OldFillStep>().toEqualTypeOf<FillStep>();
    expectTypeOf<OldFillResult>().toEqualTypeOf<FillResult>();
    expectTypeOf<OldUserProfile>().toEqualTypeOf<UserProfile>();
    expectTypeOf<OldEmploymentInfo>().toEqualTypeOf<EmploymentInfo>();
    expectTypeOf<OldLinkedinImportResponse>().toEqualTypeOf<LinkedinImportResponse>();
    expect(oldProfileTabs.COLLEGE_TAB).toBe("College");
  });
});
