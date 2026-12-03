/**
 * Stage 3 candidate-features/resume-core (AB#3480, pass 2). Stage 5 (AB#4008): the in-module layout shim hooks/useInstitutionResource.ts and
 * the old alias are deleted; useStructureNames lives in college/institution and loads './useInstitutionResource' (the leaf), so the mock
 * (H1: moved to the new path) replaces what it loads. The ./userApi shim is gone: resumeApi now reads the profile through the profile split door, so the mock target
 * is the profile leaf (an old-alias mock of '@/api/userApi' no longer reaches resumeApi, by design). This test imports the moved leaves
 * directly (not the old-path bridges) and proves the mocks are observed. Delete together with the bridges and shim in Stage 5.
 */
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getProfile, post } = vi.hoisted(() => ({ getProfile: vi.fn(), post: vi.fn() }));

vi.mock("@/modules/candidate-features/profile/userApi", () => ({ getProfile }));
vi.mock("@/modules/foundation/http/http", () => ({ httpClient: { post }, default: { post } }));
vi.mock("@/modules/college/institution/hooks/useInstitutionResource", () => ({
  useDepartments: () => ({ data: [{ id: "civil", name: "Civil Engineering" }] }),
  useSections: () => ({ data: [{ id: "sec-0001", name: "Section A" }] }),
}));

import { createResumeWithAuth } from "@/modules/candidate-features/resume-core/resumeApi";
import { useStructureNames } from "@/modules/college/institution/hooks/useStructureNames";

describe("resume-core: profile leaf mock reaches resumeApi; college/institution useStructureNames reads the mocked institution hooks (AB#3480, AB#4008)", () => {
  beforeEach(() => {
    getProfile.mockReset();
    post.mockReset();
    localStorage.clear();
  });

  it("the moved resumeApi reads the profile from the mocked profile leaf (via the profile split door)", async () => {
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

  it("useStructureNames reads the mocked college/institution useInstitutionResource hooks (the leaf, via ./useInstitutionResource)", () => {
    const { result } = renderHook(() => useStructureNames());

    expect(result.current.departmentName("civil")).toBe("Civil Engineering");
    expect(result.current.sectionName("sec-0001")).toBe("Section A");
    expect(result.current.sectionName("unknown")).toBeNull();
  });
});
