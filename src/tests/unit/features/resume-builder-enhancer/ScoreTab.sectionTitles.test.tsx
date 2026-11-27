/**
 * A section the user renamed (Rename in its menu) is listed under that name in the Score tab's breakdown too, for a
 * builder resume (preview rows and the AI's rows) as for an enhanced one, whose score names sections its own way
 * ("Experience", "Summary", "Contact"). The score itself stays keyed by the section's own name.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

import { ScoreProvider } from "@/modules/candidate-features/resume-builder/creation/_context/ScoreContext";
import ScoreTab, { scoreRowTitle } from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";
import { saveSectionTitles } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionTitleStorage";

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({
    resumeData: {}, resumeId: "builder-1", resumeSource: "builder", completionStatus: {},
    enhancedAtsScore: null, enhancedSuggestions: [], applyAutoFix: vi.fn(), undoFix: vi.fn(),
  }),
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  triggerScoreCalculation: vi.fn().mockResolvedValue({ status: "processing" }),
  getBuilderScore: vi.fn().mockRejectedValue({ response: { status: 404 } }),
  getBuilderScoreSuggestions: vi.fn().mockRejectedValue({ response: { status: 409 } }),
  applyBuilderScoreFix: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({
  useResumeScorePreview: () => ({
    score: 30, band: "weak",
    breakdown: { contact: 10, summary: 7, education: 15, skills: 6, evidence: 12, metrics: 5, certifications: 3, formatting: 5, achievements: 0, languages: 0, extras: 0 },
    suggestions: [],
  }),
}));

const EMAIL = "asha@example.com";
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
});

describe("Score tab breakdown of a builder resume", () => {
  it("lists a renamed section under its new name", () => {
    saveSectionTitles(EMAIL, "builder-1", { "Work Experience": "Career History", Education: "Studies" });
    render(<ScoreProvider><ScoreTab /></ScoreProvider>);
    expect(screen.getByRole("progressbar", { name: "Career History" })).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Studies" })).toBeInTheDocument();
    expect(screen.queryByRole("progressbar", { name: "Work Experience" })).not.toBeInTheDocument();
  });

  it("keeps the default names when nothing was renamed (control), and another resume's names do not apply", () => {
    saveSectionTitles(EMAIL, "builder-2", { "Work Experience": "Career History" });
    render(<ScoreProvider><ScoreTab /></ScoreProvider>);
    expect(screen.getByRole("progressbar", { name: "Work Experience" })).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Impact & Metrics" })).toBeInTheDocument();
  });
});

describe("scoreRowTitle", () => {
  const titles = { "Work Experience": "Career History", "Professional Summary": "Profile", "Personal Info": "About Me", Skills: "Tools" };

  it.each([
    ["Experience", "Career History"], ["workExperience", "Career History"], ["Work Experience", "Career History"],
    ["Summary", "Profile"], ["professionalSummary", "Profile"], ["Contact", "About Me"], ["Contact Information", "About Me"],
    ["Skills", "Tools"],
  ])("an enhanced or AI score row %s shows the section's new name", (row, shown) => {
    expect(scoreRowTitle(row, titles)).toBe(shown);
  });

  it.each(["ATS Compatibility", "Impact & Metrics", "Education", "constructor", "toString"])("%s keeps its own name", (row) => {
    expect(scoreRowTitle(row, titles)).toBe(row);
  });
});
