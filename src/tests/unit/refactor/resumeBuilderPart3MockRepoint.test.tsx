/**
 * Stage 3 resume-builder part 3 (AB#3495): the moved JobMatchTab imports '../../_hooks/useSavedResumeSnapshot', which now resolves to the
 * moved leaf src/modules/candidate-features/resume-builder/creation/_hooks/useSavedResumeSnapshot (part 2), not to the old-path bridge.
 * A test that wants to replace that hook must mock the leaf (JobMatchTab.test.tsx was repointed in this PR). This test proves the leaf
 * mock is the one JobMatchTab - (the old-path bridge was deleted in Stage 5 D2a, AB#3970, so it is imported from the leaf) - actually calls. Mocking the old path instead makes it fail.
 * Delete together with the bridges in Stage 5.
 */
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

import JobMatchTab from "@/modules/candidate-features/resume-builder/creation/_components/job/JobMatchTab";

const { snapshot } = vi.hoisted(() => ({ snapshot: vi.fn((data: unknown) => data) }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/modules/candidate-features/resume-core/jobsApi", () => ({ getSmartMatchedJobs: vi.fn(() => new Promise(() => {})) }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({
    resumeData: { personalInfo: {}, workExperience: [], education: [], categorizedSkills: {} },
    completionStatus: {},
    lastUpdated: new Date(2026, 9, 18),
  }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useSavedResumeSnapshot", () => ({ useSavedResumeSnapshot: snapshot }));

describe("resume-builder part 3: JobMatchTab useSavedResumeSnapshot mock targets the moved leaf (AB#3495)", () => {
  it("JobMatchTab calls the mocked useSavedResumeSnapshot leaf", () => {
    render(<JobMatchTab />);
    expect(snapshot).toHaveBeenCalled();
  });
});
