/**
 * Stage 3 candidate-features/resume-core (AB#3480): the two in-module layout shims keep the old aliases on purpose, so a test that
 * vi.mock()s '@/api/userApi' or '@/hooks/useInstitutionResource' still replaces what the MOVED leaves load through their byte-identical
 * relative imports ('./userApi' in resumeApi, './useInstitutionResource' in useStructureNames). This test imports the moved leaves directly
 * (not the old-path bridges) and proves the mocks are observed. Delete together with the bridges and shims in Stage 5.
 */
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getProfile, post } = vi.hoisted(() => ({ getProfile: vi.fn(), post: vi.fn() }));

vi.mock("@/api/userApi", () => ({ getProfile }));
vi.mock("@/lib/http", () => ({ httpClient: { post }, default: { post } }));
vi.mock("@/hooks/useInstitutionResource", () => ({
  useDepartments: () => ({ data: [{ id: "civil", name: "Civil Engineering" }] }),
  useSections: () => ({ data: [{ id: "sec-0001", name: "Section A" }] }),
}));

import { createResumeWithAuth } from "@/modules/candidate-features/resume-core/resumeApi";
import { useStructureNames } from "@/modules/candidate-features/resume-core/hooks/useStructureNames";

describe("resume-core layout shims keep old-alias mocks effective (AB#3480)", () => {
  beforeEach(() => {
    getProfile.mockReset();
    post.mockReset();
    localStorage.clear();
  });

  it("the moved resumeApi reads the profile from the mocked '@/api/userApi' (via the ./userApi shim)", async () => {
    getProfile.mockResolvedValueOnce({ email: "shim@example.test", full_name: "Shim User" });
    post.mockResolvedValueOnce({ data: { id: "r-shim" } });

    const resume = await createResumeWithAuth();

    expect(getProfile).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledTimes(1);
    const [url, body] = post.mock.calls[0] as [string, { personalInfo: Record<string, string> }];
    expect(url).toBe("/resumes/");
    expect(body.personalInfo).toMatchObject({ email: "shim@example.test", fullname: "Shim User" });
    expect(resume.id).toBe("r-shim");
  });

  it("the moved useStructureNames reads the mocked '@/hooks/useInstitutionResource' hooks (via the ./useInstitutionResource shim)", () => {
    const { result } = renderHook(() => useStructureNames());

    expect(result.current.departmentName("civil")).toBe("Civil Engineering");
    expect(result.current.sectionName("sec-0001")).toBe("Section A");
    expect(result.current.sectionName("unknown")).toBeNull();
  });
});
