/**
 * Stage 3 finish-3 (AB#3422): 22 used candidate-features/profile leftovers moved from src/app/(user)/profile/<P> to
 * src/modules/candidate-features/profile/<P> (same relative layout as the leaves moved in batches 7/8/10/12):
 * - _types/{ProfileData,certification-types,education-types,experience-types}.ts
 * - _utils/{autoFillHelper,education-normalizer,resumeMapper}.ts
 * - context/ProfileContext.tsx
 * - _components/{ConfirmDeleteModal,ProfilePreview,CollegeProfileSection}.tsx
 * - _components/certifications/{CertificationCard,CertificationForm,CertificationList}.tsx,
 *   _components/education/{EducationCard,EducationForm,EducationList}.tsx, _components/employmentInfo/EmploymentInfoCard.tsx,
 *   _components/experience/{ExperienceCard,ExperienceList}.tsx, _components/projects/{ProjectsCard,ProjectsList}.tsx
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes exactly the
 * runtime export names the file had before the move, that every value is the very same object as the moved leaf's, that each
 * bridge keeps the directive of its moved file, names each export (no `export *` in a "use client" module) and points at its own
 * leaf, that the type-only names are unchanged (expectTypeOf, enforced by tsc), that the profile front door is unchanged, that
 * ProfileContext is one React context instance behind the bridge, and that the moved components still render via the old paths.
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import * as oldCollegeProfileSection from "@/app/(user)/profile/_components/CollegeProfileSection";
import * as oldConfirmDeleteModal from "@/app/(user)/profile/_components/ConfirmDeleteModal";
import * as oldProfilePreview from "@/app/(user)/profile/_components/ProfilePreview";
import * as oldCertificationCard from "@/app/(user)/profile/_components/certifications/CertificationCard";
import * as oldCertificationForm from "@/app/(user)/profile/_components/certifications/CertificationForm";
import * as oldCertificationList from "@/app/(user)/profile/_components/certifications/CertificationList";
import * as oldEducationCard from "@/app/(user)/profile/_components/education/EducationCard";
import * as oldEducationForm from "@/app/(user)/profile/_components/education/EducationForm";
import * as oldEducationList from "@/app/(user)/profile/_components/education/EducationList";
import * as oldEmploymentInfoCard from "@/app/(user)/profile/_components/employmentInfo/EmploymentInfoCard";
import * as oldExperienceCard from "@/app/(user)/profile/_components/experience/ExperienceCard";
import * as oldExperienceList from "@/app/(user)/profile/_components/experience/ExperienceList";
import * as oldProjectsCard from "@/app/(user)/profile/_components/projects/ProjectsCard";
import * as oldProjectsList from "@/app/(user)/profile/_components/projects/ProjectsList";
import * as oldProfileData from "@/app/(user)/profile/_types/ProfileData";
import type { ProfileData as OldProfileData } from "@/app/(user)/profile/_types/ProfileData";
import * as oldCertificationTypes from "@/app/(user)/profile/_types/certification-types";
import type {
  CertificationSectionProps as OldCertificationSectionProps,
  ValidationError as OldCertificationValidationError,
} from "@/app/(user)/profile/_types/certification-types";
import * as oldEducationTypes from "@/app/(user)/profile/_types/education-types";
import type {
  EducationSectionProps as OldEducationSectionProps,
  ValidationError as OldEducationValidationError,
} from "@/app/(user)/profile/_types/education-types";
import * as oldExperienceTypes from "@/app/(user)/profile/_types/experience-types";
import type {
  ExperienceSectionProps as OldExperienceSectionProps,
  ValidationError as OldExperienceValidationError,
} from "@/app/(user)/profile/_types/experience-types";
import * as oldAutoFillHelper from "@/app/(user)/profile/_utils/autoFillHelper";
import * as oldEducationNormalizer from "@/app/(user)/profile/_utils/education-normalizer";
import * as oldResumeMapper from "@/app/(user)/profile/_utils/resumeMapper";
import * as oldProfileContext from "@/app/(user)/profile/context/ProfileContext";

import * as profile from "@/modules/candidate-features/profile";
import * as newCollegeProfileSection from "@/modules/candidate-features/profile/_components/CollegeProfileSection";
import * as newConfirmDeleteModal from "@/modules/candidate-features/profile/_components/ConfirmDeleteModal";
import * as newProfilePreview from "@/modules/candidate-features/profile/_components/ProfilePreview";
import * as newCertificationCard from "@/modules/candidate-features/profile/_components/certifications/CertificationCard";
import * as newCertificationForm from "@/modules/candidate-features/profile/_components/certifications/CertificationForm";
import * as newCertificationList from "@/modules/candidate-features/profile/_components/certifications/CertificationList";
import * as newEducationCard from "@/modules/candidate-features/profile/_components/education/EducationCard";
import * as newEducationForm from "@/modules/candidate-features/profile/_components/education/EducationForm";
import * as newEducationList from "@/modules/candidate-features/profile/_components/education/EducationList";
import * as newEmploymentInfoCard from "@/modules/candidate-features/profile/_components/employmentInfo/EmploymentInfoCard";
import * as newExperienceCard from "@/modules/candidate-features/profile/_components/experience/ExperienceCard";
import * as newExperienceList from "@/modules/candidate-features/profile/_components/experience/ExperienceList";
import * as newProjectsCard from "@/modules/candidate-features/profile/_components/projects/ProjectsCard";
import * as newProjectsList from "@/modules/candidate-features/profile/_components/projects/ProjectsList";
import * as newProfileData from "@/modules/candidate-features/profile/_types/ProfileData";
import type { ProfileData } from "@/modules/candidate-features/profile/_types/ProfileData";
import * as newCertificationTypes from "@/modules/candidate-features/profile/_types/certification-types";
import type {
  CertificationSectionProps,
  ValidationError as CertificationValidationError,
} from "@/modules/candidate-features/profile/_types/certification-types";
import * as newEducationTypes from "@/modules/candidate-features/profile/_types/education-types";
import type {
  EducationSectionProps,
  ValidationError as EducationValidationError,
} from "@/modules/candidate-features/profile/_types/education-types";
import * as newExperienceTypes from "@/modules/candidate-features/profile/_types/experience-types";
import type {
  ExperienceSectionProps,
  ValidationError as ExperienceValidationError,
} from "@/modules/candidate-features/profile/_types/experience-types";
import * as newAutoFillHelper from "@/modules/candidate-features/profile/_utils/autoFillHelper";
import * as newEducationNormalizer from "@/modules/candidate-features/profile/_utils/education-normalizer";
import * as newResumeMapper from "@/modules/candidate-features/profile/_utils/resumeMapper";
import * as newProfileContext from "@/modules/candidate-features/profile/context/ProfileContext";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3422";
const USE_CLIENT = /^["']use client["'];/;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/candidate-features\/profile['"]/;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (p: string) => `@/modules/candidate-features/profile/${p.replace(/\.tsx?$/, "")}`;
const marker = (p: string) => `// @refactor-bridge ${AB}: moved to src/modules/candidate-features/profile/${p} - delete in Stage 5`;
const oldFile = (p: string) => `app/(user)/profile/${p}`;
const newFile = (p: string) => `modules/candidate-features/profile/${p}`;

// [path relative to the profile folder (same at old and new location), old module, new leaf module, runtime names at base]
const ITEMS: Array<[string, Mod, Mod, string[]]> = [
  ["_types/ProfileData.ts", oldProfileData as Mod, newProfileData as Mod, []],
  ["_types/certification-types.ts", oldCertificationTypes as Mod, newCertificationTypes as Mod, []],
  ["_types/education-types.ts", oldEducationTypes as Mod, newEducationTypes as Mod, []],
  ["_types/experience-types.ts", oldExperienceTypes as Mod, newExperienceTypes as Mod, []],
  ["_utils/autoFillHelper.ts", oldAutoFillHelper as Mod, newAutoFillHelper as Mod,
    ["addCertificationItem", "addEducationItem", "addExperienceItem", "addProjectItem", "addSkillItem", "canUseRegularEndpoint"]],
  ["_utils/education-normalizer.ts", oldEducationNormalizer as Mod, newEducationNormalizer as Mod, ["normalizeDegree", "normalizeStream"]],
  ["_utils/resumeMapper.ts", oldResumeMapper as Mod, newResumeMapper as Mod,
    ["formatPhoneNumber", "formatPhoneNumberFromResume", "mapResumeToProfile", "parseResumeDate"]],
  ["context/ProfileContext.tsx", oldProfileContext as Mod, newProfileContext as Mod, ["ProfileContextProvider", "useProfileContext"]],
  ["_components/ConfirmDeleteModal.tsx", oldConfirmDeleteModal as Mod, newConfirmDeleteModal as Mod, ["default"]],
  ["_components/ProfilePreview.tsx", oldProfilePreview as Mod, newProfilePreview as Mod, ["default"]],
  ["_components/CollegeProfileSection.tsx", oldCollegeProfileSection as Mod, newCollegeProfileSection as Mod, ["default", "facultyLabel"]],
  ["_components/certifications/CertificationCard.tsx", oldCertificationCard as Mod, newCertificationCard as Mod, ["default"]],
  ["_components/certifications/CertificationForm.tsx", oldCertificationForm as Mod, newCertificationForm as Mod, ["default"]],
  ["_components/certifications/CertificationList.tsx", oldCertificationList as Mod, newCertificationList as Mod, ["default"]],
  ["_components/education/EducationCard.tsx", oldEducationCard as Mod, newEducationCard as Mod, ["default"]],
  ["_components/education/EducationForm.tsx", oldEducationForm as Mod, newEducationForm as Mod, ["default"]],
  ["_components/education/EducationList.tsx", oldEducationList as Mod, newEducationList as Mod, ["default"]],
  ["_components/employmentInfo/EmploymentInfoCard.tsx", oldEmploymentInfoCard as Mod, newEmploymentInfoCard as Mod, ["default"]],
  ["_components/experience/ExperienceCard.tsx", oldExperienceCard as Mod, newExperienceCard as Mod, ["default"]],
  ["_components/experience/ExperienceList.tsx", oldExperienceList as Mod, newExperienceList as Mod, ["default"]],
  ["_components/projects/ProjectsCard.tsx", oldProjectsCard as Mod, newProjectsCard as Mod, ["default"]],
  ["_components/projects/ProjectsList.tsx", oldProjectsList as Mod, newProjectsList as Mod, ["default"]],
];

// the "use client" files among the 22 (directive unchanged by the move)
const CLIENT = [
  "_components/CollegeProfileSection.tsx",
  "_components/ConfirmDeleteModal.tsx",
  "_components/ProfilePreview.tsx",
  "context/ProfileContext.tsx",
];

describe("candidate-features/profile finish-3 bridges (AB#3422)", () => {
  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_p, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_p, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)(
    "%s: the bridge has the marker, keeps the directive, names each export and points at its own leaf",
    (p, _o, _n, expected) => {
      const src = read(oldFile(p));
      const moved = read(newFile(p));
      const lines = src.split(/\r?\n/).filter((l) => l !== "");
      if (USE_CLIENT.test(moved)) {
        const directive = moved.split(/\r?\n/)[0];
        expect(lines).toEqual([directive, marker(p), ...expected.map((n) => `export { ${n} } from '${spec(p)}';`)]);
        expect(src).not.toMatch(/export \*/);
      } else if (p.endsWith(".tsx")) {
        expect(expected).toEqual(["default"]);
        expect(lines).toEqual([marker(p), `export { default } from '${spec(p)}';`]);
      } else {
        expect(lines).toEqual([marker(p), `export * from '${spec(p)}';`]);
      }
      expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    },
  );

  it("exactly the planned files are client modules (directive kept on line 1 of the moved file)", () => {
    const client = ITEMS.map(([p]) => p).filter((p) => USE_CLIENT.test(read(newFile(p))));
    expect(client.sort()).toEqual([...CLIENT].sort());
  });

  it("the profile front door does not publish any of the 22 moved files (its exact name set stays pinned in leafBatch12Bridges.test.ts)", () => {
    const door = read("modules/candidate-features/profile/index.ts");
    for (const [p] of ITEMS) {
      const rel = `./${p.replace(/\.tsx?$/, "")}`;
      // any quote style, runtime or type-only re-export
      expect(door).not.toContain(`'${rel}'`);
      expect(door).not.toContain(`"${rel}"`);
    }
    const doorValues = Object.values(profile as Mod);
    for (const [, oldMod, , expected] of ITEMS) for (const k of expected) expect(doorValues).not.toContain(oldMod[k]);
  });

  it("the old paths keep the same type-only names (checked by tsc)", () => {
    expectTypeOf<OldProfileData>().toEqualTypeOf<ProfileData>();
    expectTypeOf<OldCertificationValidationError>().toEqualTypeOf<CertificationValidationError>();
    expectTypeOf<OldCertificationSectionProps>().toEqualTypeOf<CertificationSectionProps>();
    expectTypeOf<OldEducationValidationError>().toEqualTypeOf<EducationValidationError>();
    expectTypeOf<OldEducationSectionProps>().toEqualTypeOf<EducationSectionProps>();
    expectTypeOf<OldExperienceValidationError>().toEqualTypeOf<ExperienceValidationError>();
    expectTypeOf<OldExperienceSectionProps>().toEqualTypeOf<ExperienceSectionProps>();
    expect(oldResumeMapper.formatPhoneNumber("98")).toBe("98");
    expect(oldEducationNormalizer.normalizeDegree(null)).toBe("");
  });

  it("ProfileContext is one React context behind the bridge (provider from the old path, hook from the new path)", () => {
    const OldProvider = oldProfileContext.ProfileContextProvider;
    const wrapper = ({ children }: { children: ReactNode }) => <OldProvider>{children}</OldProvider>;
    const { result } = renderHook(() => newProfileContext.useProfileContext(), { wrapper });
    expect(result.current.activeTab).toBe("Personal Information");
    expect(result.current.profileData).toEqual({});
    // and the reverse direction
    const NewProvider = newProfileContext.ProfileContextProvider;
    const wrapper2 = ({ children }: { children: ReactNode }) => <NewProvider>{children}</NewProvider>;
    expect(renderHook(() => oldProfileContext.useProfileContext(), { wrapper: wrapper2 }).result.current.activeTab).toBe(
      "Personal Information",
    );
  });

  it("ConfirmDeleteModal via the old path renders and its buttons call the handlers", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const Modal = oldConfirmDeleteModal.default;
    render(<Modal open title="Delete Education" description="Smoke delete?" onCancel={onCancel} onConfirm={onConfirm} />);
    expect(screen.getByText("Smoke delete?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /^delete$/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("ProfilePreview via the old path renders the profile and the empty notes", () => {
    const Preview = oldProfilePreview.default;
    render(<Preview profile={{ personalInformation: { fullName: "Finish3 Person" } }} />);
    expect(screen.getByText("Finish3 Person")).toBeInTheDocument();
    expect(screen.getByText("No education added yet.")).toBeInTheDocument();
  });

  it("EducationList via the old path renders its rows with the moved EducationCard", () => {
    const List = oldEducationList.default;
    render(
      <List
        educationList={[{ id: "e1", institution: "Finish3 University", degree: "B.Tech", stream: "CS", start_date: "2018-07-01" }]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
      />,
    );
    expect(screen.getByText("Finish3 University")).toBeInTheDocument();
    expect(screen.getByTestId("add-education-btn")).toBeInTheDocument();
  });

  it("CollegeProfileSection via the old path renders the college record", () => {
    expect(oldCollegeProfileSection.facultyLabel(["A", "B"])).toBe("A +1");
    const Section = oldCollegeProfileSection.default;
    const record = { college: { name: "Smoke College" }, student: { section_name: "Smoke-Section" }, people: { faculty: [] } } as unknown as Parameters<
      typeof Section
    >[0]["record"];
    render(<Section record={record} />);
    expect(screen.getByText("Your college record")).toBeInTheDocument();
  });
});
