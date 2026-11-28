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
 * Stage 5 D1b (AB#3960) deleted the 16 bridges with 0 importers; their moved leaves keep the export-name and front-door checks (DELETED).
 * Stage 5 D3b (AB#3977) deleted the 6 bridges that still had importers' guard rows (CollegeProfileSection, ConfirmDeleteModal, EmploymentInfoCard, ProfileData,
 * resumeMapper, ProfileContext): they are no longer loaded; their rows check the moved leaf and read the bridge text from git history.
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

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
const oldFile = (p: string) => `${pathOf("app", "(user)", "profile")}/${p}`;
const newFile = (p: string) => `modules/candidate-features/profile/${p}`;

// the 6 bridges deleted in Stage 5 D3b (AB#3977): [path relative to the profile folder (same at old and new location), new leaf module, runtime names at base]
const D3B: Array<[string, Mod, string[]]> = [
  ["_types/ProfileData.ts", newProfileData as Mod, []],
  ["_utils/resumeMapper.ts", newResumeMapper as Mod, ["formatPhoneNumber", "formatPhoneNumberFromResume", "mapResumeToProfile", "parseResumeDate"]],
  ["context/ProfileContext.tsx", newProfileContext as Mod, ["ProfileContextProvider", "useProfileContext"]],
  ["_components/ConfirmDeleteModal.tsx", newConfirmDeleteModal as Mod, ["default"]],
  ["_components/CollegeProfileSection.tsx", newCollegeProfileSection as Mod, ["default", "facultyLabel"]],
  ["_components/employmentInfo/EmploymentInfoCard.tsx", newEmploymentInfoCard as Mod, ["default"]],
];

// the 16 bridges deleted in Stage 5 D1b (AB#3960; 0 importers): the moved leaves keep their export-name checks and the front-door check
const DELETED: Array<[string, Mod, string[]]> = [
  ["_types/certification-types.ts", newCertificationTypes as Mod, []],
  ["_types/education-types.ts", newEducationTypes as Mod, []],
  ["_types/experience-types.ts", newExperienceTypes as Mod, []],
  ["_utils/autoFillHelper.ts", newAutoFillHelper as Mod,
    ["addCertificationItem", "addEducationItem", "addExperienceItem", "addProjectItem", "addSkillItem", "canUseRegularEndpoint"]],
  ["_utils/education-normalizer.ts", newEducationNormalizer as Mod, ["normalizeDegree", "normalizeStream"]],
  ["_components/ProfilePreview.tsx", newProfilePreview as Mod, ["default"]],
  ["_components/certifications/CertificationCard.tsx", newCertificationCard as Mod, ["default"]],
  ["_components/certifications/CertificationForm.tsx", newCertificationForm as Mod, ["default"]],
  ["_components/certifications/CertificationList.tsx", newCertificationList as Mod, ["default"]],
  ["_components/education/EducationCard.tsx", newEducationCard as Mod, ["default"]],
  ["_components/education/EducationForm.tsx", newEducationForm as Mod, ["default"]],
  ["_components/education/EducationList.tsx", newEducationList as Mod, ["default"]],
  ["_components/experience/ExperienceCard.tsx", newExperienceCard as Mod, ["default"]],
  ["_components/experience/ExperienceList.tsx", newExperienceList as Mod, ["default"]],
  ["_components/projects/ProjectsCard.tsx", newProjectsCard as Mod, ["default"]],
  ["_components/projects/ProjectsList.tsx", newProjectsList as Mod, ["default"]],
];

// the "use client" files among the 22 (directive unchanged by the move)
const CLIENT = [
  "_components/CollegeProfileSection.tsx",
  "_components/ConfirmDeleteModal.tsx",
  "_components/ProfilePreview.tsx",
  "context/ProfileContext.tsx",
];

describe("candidate-features/profile finish-3 bridges (AB#3422)", () => {
  it.each(D3B)("%s: the old path is deleted and the moved leaf exports exactly its runtime names at base", (p, newMod, expected) => {
    expect(isStage5Deleted(`src/${oldFile(p)}`)).toBe(true);
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) expect(newMod[k]).toBeDefined();
  });

  it.each(D3B)(
    "%s: the bridge (text from git history) had the marker, kept the directive, named each export and pointed at its own leaf",
    (p, _n, expected) => {
      const src = stage5DeletedText(`src/${oldFile(p)}`);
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

  it.each(DELETED)("%s: the moved leaf of a deleted bridge keeps its runtime exports", (_p, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
  });

  it("exactly the planned files are client modules (directive kept on line 1 of the moved file)", () => {
    const client = [...D3B.map(([p]) => p), ...DELETED.map(([p]) => p)].filter((p) => USE_CLIENT.test(read(newFile(p))));
    expect(client.sort()).toEqual([...CLIENT].sort());
  });

  it("the profile front door does not publish any of the 22 moved files (its exact name set stays pinned in leafBatch12Bridges.test.ts)", () => {
    const door = read("modules/candidate-features/profile/index.ts");
    for (const [p] of [...D3B, ...DELETED]) {
      const rel = `./${p.replace(/\.tsx?$/, "")}`;
      // any quote style, runtime or type-only re-export
      expect(door).not.toContain(`'${rel}'`);
      expect(door).not.toContain(`"${rel}"`);
    }
    const doorValues = Object.values(profile as Mod);
    for (const [, newMod, expected] of D3B) for (const k of expected) expect(doorValues).not.toContain(newMod[k]);
    for (const [, newMod, expected] of DELETED) for (const k of expected) expect(doorValues).not.toContain(newMod[k]);
  });

  it("the moved leaves keep the type-only names (checked by tsc)", () => {
    expectTypeOf<ProfileData>().not.toBeAny();
    expectTypeOf<CertificationValidationError>().not.toBeAny();
    expectTypeOf<CertificationSectionProps>().not.toBeAny();
    expectTypeOf<EducationValidationError>().not.toBeAny();
    expectTypeOf<EducationSectionProps>().not.toBeAny();
    expectTypeOf<ExperienceValidationError>().not.toBeAny();
    expectTypeOf<ExperienceSectionProps>().not.toBeAny();
    expect(newResumeMapper.formatPhoneNumber("98")).toBe("98");
    expect(newEducationNormalizer.normalizeDegree(null)).toBe("");
  });

  it("ProfileContext: the provider feeds the hook of the same module", () => {
    const NewProvider = newProfileContext.ProfileContextProvider;
    const wrapper = ({ children }: { children: ReactNode }) => <NewProvider>{children}</NewProvider>;
    const { result } = renderHook(() => newProfileContext.useProfileContext(), { wrapper });
    expect(result.current.activeTab).toBe("Personal Information");
    expect(result.current.profileData).toEqual({});
  });

  it("ConfirmDeleteModal renders and its buttons call the handlers", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const Modal = newConfirmDeleteModal.default;
    render(<Modal open title="Delete Education" description="Smoke delete?" onCancel={onCancel} onConfirm={onConfirm} />);
    expect(screen.getByText("Smoke delete?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /^delete$/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("ProfilePreview via the moved path renders the profile and the empty notes", () => {
    const Preview = newProfilePreview.default;
    render(<Preview profile={{ personalInformation: { fullName: "Finish3 Person" } }} />);
    expect(screen.getByText("Finish3 Person")).toBeInTheDocument();
    expect(screen.getByText("No education added yet.")).toBeInTheDocument();
  });

  it("EducationList via the moved path renders its rows with the moved EducationCard", () => {
    const List = newEducationList.default;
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

  it("CollegeProfileSection renders the college record", () => {
    expect(newCollegeProfileSection.facultyLabel(["A", "B"])).toBe("A +1");
    const Section = newCollegeProfileSection.default;
    const record = { college: { name: "Smoke College" }, student: { section_name: "Smoke-Section" }, people: { faculty: [] } } as unknown as Parameters<
      typeof Section
    >[0]["record"];
    render(<Section record={record} />);
    expect(screen.getByText("Your college record")).toBeInTheDocument();
  });
});
