/**
 * Interests: Interest Name and Description both carry "*", and the section's completion tick needs both
 * (REQUIRED_ENTRY_FIELDS). Save used to check only the name, so an interest saved without a description
 * reported success while its tick stayed off. Save now enforces exactly the marked fields.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render } from "@testing-library/react";

const validateRequired = vi.fn((..._args: unknown[]) => true);
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useValidation", () => ({
  useValidation: () => ({
    errors: {}, validateRequired, clearError: vi.fn(), clearSectionIndexErrors: vi.fn(), reindexErrors: vi.fn(),
  }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({ resumeData: {}, setResumeData: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ deleteResumeSectionItem: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ deleteSectionItemFromEnhancedResume: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import Interests from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Interests";
import { REQUIRED_ENTRY_FIELDS } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionPayloadKeys";

describe("Interests — Save enforces the fields it marks", () => {
  beforeEach(() => validateRequired.mockClear());

  it("marks Interest Name and Description, and Save checks both (as the completion rule does)", () => {
    const { container } = render(<Interests />);
    const marked = Array.from(container.querySelectorAll("label"))
      .filter((label) => label.querySelector("span.text-red-500")?.textContent === "*")
      .map((label) => label.textContent!.replace("*", "").trim());
    expect(marked).toEqual(["Interest Name", "Description"]);

    const resultRef = { valid: true };
    act(() => {
      window.dispatchEvent(new CustomEvent("resume-validate-section", { detail: { section: "Interests", resultRef } }));
    });
    expect(validateRequired).toHaveBeenCalledTimes(1);
    expect(Object.keys(validateRequired.mock.calls[0][2] as object).sort()).toEqual([...REQUIRED_ENTRY_FIELDS["Interests"]].sort());
  });

  it("a description that is only markup (a cleared rich-text box) counts as empty", () => {
    render(<Interests />);
    const resultRef = { valid: true };
    act(() => {
      window.dispatchEvent(new CustomEvent("resume-validate-section", { detail: { section: "Interests", resultRef } }));
    });
    const fields = validateRequired.mock.calls[0][2] as Record<string, string>;
    expect(fields.description).toBe("");
  });
});
