/**
 * Stage 3 resume-builder part 2 (AB#3493): the moved ResumeCard imports './ResumeThumbnail', which now resolves to the moved leaf
 * src/modules/candidate-features/resume-builder/start/_components/ResumeThumbnail (part 1), not to the old-path bridge. A test that
 * wants to replace the thumbnail must mock the leaf (ResumeCard.test.tsx was repointed in this PR). This test proves the leaf mock is
 * the one ResumeCard - (the leaf; its old-path bridge is deleted) actually renders. Mocking the old path instead makes it fail.
 * Delete together with the bridges in Stage 5.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

// the ResumeCard bridge was deleted in Stage 5 D2c (AB#3972): the test loads the moved leaf itself
import ResumeCard from "@/modules/candidate-features/resume-builder/start/_components/ResumeCard";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/modules/candidate-features/resume-builder/start/_components/ResumeThumbnail", () => ({
  default: () => <div data-testid="thumb-leaf-mock" />,
}));

const resume = {
  id: "r1", initials: "AB", name: "Software Developer Resume", job: "", score: 78, modified: "", created: "",
  createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-02T00:00:00Z", primary: false, source: "builder" as const,
};

describe("resume-builder part 2: ResumeCard thumbnail mock targets the moved leaf (AB#3493)", () => {
  it("the ResumeCard renders the mocked ResumeThumbnail leaf", () => {
    render(<ResumeCard resume={resume} onDownload={vi.fn()} downloading={false} />);
    expect(screen.getByTestId("thumb-leaf-mock")).toBeInTheDocument();
  });
});
