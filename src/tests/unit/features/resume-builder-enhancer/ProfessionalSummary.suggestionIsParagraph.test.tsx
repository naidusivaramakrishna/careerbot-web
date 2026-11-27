/**
 * Picking an AI suggestion for the Professional Summary must store a paragraph. Every
 * template prints the summary as a paragraph, so a suggestion saved as <ul><li>…</li></ul>
 * showed a bullet in the preview and the export that the template never draws. (Experience,
 * Projects and the other bullet sections keep their bullet suggestions.)
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

const SUGGESTION =
  "Results-driven Full Stack Developer with 8+ years building scalable web applications using React, TypeScript, Node.js, and PostgreSQL.";

vi.mock("@/modules/foundation/http/http", () => ({ default: {}, httpClient: {} }));
vi.mock("@/modules/foundation/tracing", () => ({
  logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn(),
}));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({
  getSectionOrder: vi.fn(() => ["Personal Info", "Professional Summary"]),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useAISuggestions", () => ({
  useAISuggestions: () => ({
    loadingIndex: null,
    suggestions: { 0: [SUGGESTION] },
    activePopup: 0,
    setActivePopup: vi.fn(),
    generateSuggestions: vi.fn(),
  }),
}));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import ProfessionalSummary from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ProfessionalSummary";

type Ctx = ReturnType<typeof useResume>;
let latest: Ctx;
const Consumer = () => {
  latest = useResume();
  return (
    <>
      <p>Name: {latest.resumeData.personalInfo.fullname || "empty"}</p>
      {latest.resumeData.personalInfo.fullname ? <ProfessionalSummary /> : null}
    </>
  );
};
const box = () => document.querySelector('[contenteditable="true"]') as HTMLElement;

async function renderWith(summary: string) {
  vi.mocked(getEnhancedResume).mockResolvedValue({
    id: "enhanced-1",
    enhanced_data: {
      personalInfo: { fullname: "Bhavana", email: "bhavana@example.com" },
      professionalSummary: { summary, targetRole: "" },
    },
  } as never);
  render(
    <ResumeProvider resumeId="enhanced-1" source="enhanced">
      <Consumer />
    </ResumeProvider>,
  );
  await screen.findByText("Name: Bhavana");
  await screen.findByRole("button", { name: SUGGESTION });
}

describe("ProfessionalSummary — an AI suggestion is a paragraph, not a bullet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
  });

  it("stores the picked suggestion as plain text", async () => {
    await renderWith("");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SUGGESTION }));
    });

    expect(box().querySelector("ul, ol, li")).toBeNull();
    expect(box().textContent).toBe(SUGGESTION);
    await waitFor(() => expect(latest.resumeData.professionalSummary.summary).toBe(SUGGESTION));
    expect(latest.resumeData.professionalSummary.summary).not.toMatch(/<(ul|ol|li)\b/i);
  });

  it("replaces an earlier summary, even one the user had bulleted", async () => {
    await renderWith("<ul><li>An older bulleted summary</li></ul>");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: SUGGESTION }));
    });

    expect(box().textContent).toBe(SUGGESTION);
    expect(box().querySelector("ul, li")).toBeNull();
    await waitFor(() => expect(latest.resumeData.professionalSummary.summary).toBe(SUGGESTION));
  });

  it("never parses suggestion text as HTML", async () => {
    // Same hazard appendSuggestionBullet guards against: an unclosed tag must not become a live element.
    const { setSuggestionParagraph } = await import("@/modules/candidate-features/resume-builder/creation/_lib/appendSuggestionBullet");
    const el = document.createElement("div");
    setSuggestionParagraph(el, "<img src=x onerror=alert(1) Strong summary");
    expect(el.querySelector("img")).toBeNull();
    expect(el.children).toHaveLength(0);
  });
});
