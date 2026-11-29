/**
 * Profile college slot, page composition (AB#3532, Codex change review P2): the REAL /profile page -> MainSection ->
 * ProfileTabs (only leaf sections, the right column and APIs mocked) shows the College tab first for a ready student, and no
 * College tab for a non-student - the provider installed by the page reaches ProfileTabs through the unmocked chain.
 */
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const record = vi.hoisted(() => ({
  state: { status: "none" } as { status: string; record?: unknown },
}));
vi.mock("@/hooks/useStudentRecord", () => ({ useStudentRecord: () => record.state }));
vi.mock("@/modules/college/institution/hooks/useCollegeMembership", () => ({ useIsStudentOnly: () => false }));
vi.mock("@/modules/b2c/dashboard/DashboardContext", () => ({ useDashboard: () => ({ data: null }) }));
vi.mock("@/modules/candidate-features/profile/userApi", () => ({
  getProfile: vi.fn(() => Promise.resolve({ email: "s@example.test", is_verified: true })),
  getProfilePicture: vi.fn(() => Promise.resolve(null)),
  uploadProfilePicture: vi.fn(),
  deleteProfilePicture: vi.fn(),
  getEducation: vi.fn(() => Promise.resolve([])),
  getExperience: vi.fn(() => Promise.resolve([])),
  getSkills: vi.fn(() => Promise.resolve([])),
  getEmploymentInfo: vi.fn(() => Promise.resolve(null)),
  getProjects: vi.fn(() => Promise.resolve([])),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/modules/foundation/logger/logger", () => {
  const m = { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() };
  return { default: m, logger: m };
});
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => React.createElement("img", { src, alt }),
}));
vi.mock("@/modules/foundation/session-ui/EmailVerificationBanner", () => ({ EmailVerificationBanner: () => null }));
vi.mock("@/modules/candidate-features/profile/_components/RightSection", () => ({ default: () => null }));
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

import ProfilePage from "@/app/(user)/profile/page";

const READY = {
  status: "ready",
  record: { college: { name: "VIT Chennai" }, student: { department_name: "CSE" }, people: null },
};
const labels = () => screen.queryAllByRole("tab").map((t) => t.textContent?.trim());

beforeEach(() => {
  record.state = { status: "none" };
});

describe("profile college slot - real /profile composition (AB#3532)", () => {
  it("a ready student sees the College tab first through page -> MainSection -> ProfileTabs", async () => {
    record.state = READY;
    render(<ProfilePage />);
    await waitFor(() => expect(labels().length).toBeGreaterThan(0), { timeout: 50000 });
    expect(labels()[0]).toContain("College");
  }, 60000);

  it("a non-student gets no College tab", async () => {
    render(<ProfilePage />);
    await waitFor(() => expect(labels().length).toBeGreaterThan(0), { timeout: 50000 });
    expect(labels().some((t) => t === "College")).toBe(false);
  }, 60000);
});
