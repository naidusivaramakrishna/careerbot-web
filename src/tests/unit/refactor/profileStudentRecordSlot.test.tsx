/**
 * Profile college slot (AB#3498 follow-up, coordinator decision 2026-11-21 under the owner standing rule).
 *
 * candidate-features/profile no longer imports the college student-record hook (wall W3). The /profile page passes
 * useStudentRecord into ProfileStudentRecordProvider; ProfileTabs calls it through useProfileStudentRecord() at the same call
 * site. Proves:
 *  - outside a provider the slot is a stable { status: 'none' } and ProfileTabs never calls useStudentRecord;
 *  - inside, the provided hook runs on ProfileTabs' renders and its very object reaches ProfileTabs;
 *  - the hook does not run until ProfileTabs renders (same mount timing as the direct call);
 *  - the provider freezes the first hook, so a re-render with another function cannot change the hook order;
 *  - a full record built from the REAL types (@/types/institution, @/hooks/useStudentRecord) renders in CollegeProfileSection with
 *    the shown fields (runtime: a renamed or removed field fails a test; a purely type-level drift is only seen by tsc, which CI gates on touched files);
 *  - useStudentRecord's type fits the slot (compile-time) and the real /profile page feeds it to the profile (rendered);
 *  - no file of the profile module imports @/hooks/useStudentRecord or other college code.
 */
import React from "react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ProfileStudentRecordProvider,
  useProfileStudentRecord,
  type ProfileStudentRecordState,
} from "@/modules/candidate-features/profile/studentRecordSlot";
import * as door from "@/modules/candidate-features/profile/doors/studentRecordSlot";
import * as leaf from "@/modules/candidate-features/profile/studentRecordSlot";
import { useStudentRecord, type StudentRecord, type StudentRecordState } from "@/hooks/useStudentRecord";
import type { MyPeople, Student } from "@/modules/college/institution/types/institution"; // the types/institution bridge was deleted in Stage 5 K-inst-2 (AB#3998): the real types at the leaf
import CollegeProfileSection from "@/modules/candidate-features/profile/_components/CollegeProfileSection";

const PROFILE_DATA = vi.hoisted(() => ({}));
vi.mock("@/modules/candidate-features/profile/context/ProfileContext", () => ({
  useProfileContext: () => ({ profileData: PROFILE_DATA, activeTab: "Personal Information", setActiveTab: vi.fn() }),
  ProfileContextProvider: ({ children }: { children: React.ReactNode }) => children,
}));
// the /profile page's other children, for the page composition test (MainSection -> a probe of the slot)
vi.mock("@/modules/candidate-features/profile/_components/MainSection", async () => {
  const slot = await import("@/modules/candidate-features/profile/studentRecordSlot");
  return { default: () => React.createElement("div", { "data-testid": "main" }, slot.useProfileStudentRecord().status) };
});
vi.mock("@/modules/candidate-features/profile/_components/RightSection", () => ({ default: () => null }));
vi.mock("@/modules/b2c/dashboard/DashboardContext", () => ({ useDashboard: () => ({ data: null }) }));
vi.mock("@/modules/candidate-features/profile/userApi", () => ({ getProfile: vi.fn(() => Promise.resolve({ email: null, is_verified: true })) }));
vi.mock("@/modules/foundation/session-ui/EmailVerificationBanner", () => ({ EmailVerificationBanner: () => null }));
vi.mock("@/modules/college/institution/hooks/useCollegeMembership", () => ({ useIsStudentOnly: () => false }));
const directHook = vi.hoisted(() => vi.fn(() => ({ status: "ready", record: { college: { name: "X" }, student: null, people: null } })));
vi.mock("@/hooks/useStudentRecord", () => ({ useStudentRecord: directHook }));
const stub = vi.hoisted(() => (name: string) => ({
  default: () => React.createElement("div", { "data-testid": `section-${name}` }),
}));
vi.mock("@/modules/candidate-features/profile/_components/education/EducationSection", () => stub("education"));
vi.mock("@/modules/candidate-features/profile/_components/certifications/CertificationsSection", () => stub("certs"));
vi.mock("@/modules/candidate-features/profile/_components/experience/WorkExperienceSection", () => stub("experience"));
vi.mock("@/modules/candidate-features/profile/_components/PersonalInfoSection", () => stub("personal"));
vi.mock("@/modules/candidate-features/profile/_components/SkillsSection", () => stub("skills"));
vi.mock("@/modules/candidate-features/profile/_components/employmentInfo/EmploymentInfoSection", () => stub("employment"));
vi.mock("@/modules/candidate-features/profile/_components/ResumeSection", () => stub("resume"));
vi.mock("@/modules/candidate-features/profile/_components/projects/ProjectsSection", () => stub("projects"));

import ProfileTabs from "@/modules/candidate-features/profile/_components/ProfileTabs";

// compile-time: the real hook fits the slot (tsc reports here if StudentRecordState drifts; CI's tsc gate checks touched files only,
// so the runtime test below is what guards field renames)
const _fits: () => ProfileStudentRecordState = useStudentRecord;
void _fits;

const READY: ProfileStudentRecordState = {
  status: "ready",
  record: { college: { name: "VIT Chennai" }, student: { department_name: "CSE" }, people: null },
};
const tabs = () => <ProfileTabs profile={{} as never} setProfile={vi.fn()} personalInfoRef={{ current: null }} />;
const labels = () => screen.getAllByRole("tab").map((t) => t.textContent?.trim());

beforeEach(() => {
  vi.clearAllMocks();
});

describe("profile college slot (AB#3498 follow-up)", () => {
  it("door and leaf publish the very same provider", () => {
    expect(door.ProfileStudentRecordProvider).toBe(leaf.ProfileStudentRecordProvider);
  });

  it("outside a provider: a stable { status: 'none' }, no College tab, useStudentRecord never called", () => {
    const { result, rerender } = renderHook(() => useProfileStudentRecord());
    const first = result.current;
    rerender();
    expect(first).toEqual({ status: "none" });
    expect(result.current).toBe(first);
    render(tabs());
    expect(labels().some((t) => t === "College")).toBe(false);
    expect(directHook).not.toHaveBeenCalled();
  });

  it("inside: the provided hook runs on ProfileTabs' renders and its very object reaches ProfileTabs", () => {
    const hook = vi.fn(() => READY);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ProfileStudentRecordProvider useStudentRecord={hook}>{children}</ProfileStudentRecordProvider>
    );
    const { result } = renderHook(() => useProfileStudentRecord(), { wrapper });
    expect(result.current).toBe(READY);
    hook.mockClear();
    render(tabs(), { wrapper });
    expect(labels()[0]).toContain("College");
    const afterMount = hook.mock.calls.length;
    expect(afterMount).toBeGreaterThan(0);
    expect(directHook).not.toHaveBeenCalled();
  });

  it("a full StudentRecord built from the real types renders in CollegeProfileSection with the shown fields", () => {
    const student: Student = {
      id: "s1", account_id: "a1", claim_status: "claimed", institution_id: "i1", department_id: "d1",
      full_name: "Asha K", admission_number: "21CS042", college_email: null, batch_year: 2026, section_id: "sec1",
      department_name: "Computer Science", section_name: "B", status: "enrolled",
    };
    const people: MyPeople = {
      faculty: [{ name: "Dr Rao", role: "faculty" }, { name: "Dr Iyer", role: "faculty" }],
      hods: [], placement_officers: [],
    };
    const record: StudentRecord = {
      college: { id: "c1", name: "VIT Chennai", membershipId: "m1" },
      student, readiness: null, standing: null, people,
    };
    const state: StudentRecordState = { status: "ready", record };
    // the real hook's state is accepted by the slot type, and the section shows the fields it is documented to show
    const slotState: ProfileStudentRecordState = state;
    if (slotState.status !== "ready") throw new Error("unreachable");
    render(<CollegeProfileSection record={slotState.record} />);
    expect(screen.getByText(/From VIT Chennai/)).toBeTruthy();
    for (const v of ["Computer Science", "B", "2026", "21CS042", "Dr Rao +1"]) expect(screen.getByText(v)).toBeTruthy();
  });

  it("the hook does not run until ProfileTabs renders (same mount point as the direct call)", () => {
    const hook = vi.fn(() => READY);
    const { rerender } = render(<ProfileStudentRecordProvider useStudentRecord={hook}><div /></ProfileStudentRecordProvider>);
    expect(hook).not.toHaveBeenCalled();
    rerender(<ProfileStudentRecordProvider useStudentRecord={hook}>{tabs()}</ProfileStudentRecordProvider>);
    expect(hook).toHaveBeenCalled();
  });

  it("the provider freezes its first hook: a re-render with another function changes nothing", () => {
    const first = vi.fn(() => READY);
    const second = vi.fn((): ProfileStudentRecordState => ({ status: "none" }));
    const Probe = () => <span data-testid="s">{useProfileStudentRecord().status}</span>;
    const { rerender } = render(<ProfileStudentRecordProvider useStudentRecord={first}><Probe /></ProfileStudentRecordProvider>);
    rerender(<ProfileStudentRecordProvider useStudentRecord={second}><Probe /></ProfileStudentRecordProvider>);
    expect(second).not.toHaveBeenCalled();
    expect(screen.getByTestId("s").textContent).toBe("ready");
  });

  it("the real /profile page feeds useStudentRecord to the profile through the slot (rendered)", async () => {
    const { default: ProfilePage } = await import("@/app/(user)/profile/page");
    render(<ProfilePage />);
    expect((await screen.findByTestId("main")).textContent).toBe("ready");
    expect(directHook).toHaveBeenCalled();
  });

  it("no file of the profile module imports the student-record hook or other college code", () => {
    const root = join(process.cwd(), "src/modules/candidate-features/profile");
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []);
    // college code: the student record / membership hooks, the institution API, session and types, the college zone
    const COLLEGE = /useStudentRecord$|useCollegeMembership$|institution(Api|Session|PublicApi)?$|types\/institution$|modules\/college\//;
    const specs = (t: string) => [...t.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'`]([^"'`]+)["'`]/g)].map((m) => m[1]);
    const bad = walk(root).flatMap((f) => specs(readFileSync(f, "utf8")).filter((x) => COLLEGE.test(x)).map((x) => `${f}: ${x}`));
    expect(bad).toEqual([]);
  });
});
