/**
 * Opening a certification to edit it must not move it in the list the editor writes to the resume.
 *
 * It used to go to the end: the section writes `savedEntries + editingEntries`, and the entry being
 * edited is taken out of `savedEntries`. The ATS suggestions name a certification by its position
 * (`cert_0_year`), so after editing the first one, that id pointed at another certification and its
 * card was marked fixed (the Certifications bug video: "Joy of computing" jumped to the bottom).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import Certifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Certifications";
import { useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { useValidation } from "@/modules/candidate-features/resume-builder/creation/_hooks/useValidation";

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: vi.fn() }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useValidation", () => ({ useValidation: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ deleteResumeSectionItem: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ deleteSectionItemFromEnhancedResume: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/MonthYearPicker", () => ({ default: () => null }));

const CERTS = [
  { id: "c1", name: "Joy of computing Using Python - NPTEL", issuedBy: "", year: "" },
  { id: "c2", name: "Java (Basic) - Hacker Rank", issuedBy: "", year: "" },
  { id: "c3", name: "Java Programming - Great Learning", issuedBy: "", year: "" },
  { id: "c4", name: "Azure Fundamentals (AZ-900) - Microsoft", issuedBy: "", year: "" },
];

const setResumeData = vi.fn();

function mount() {
  vi.mocked(useResume).mockReturnValue({
    resumeData: { certifications: CERTS },
    setResumeData,
    resumeSource: "enhanced",
  } as never);
  vi.mocked(useValidation).mockReturnValue({
    errors: {}, validateRequired: vi.fn(), clearError: vi.fn(),
    clearSectionIndexErrors: vi.fn(), reindexErrors: vi.fn(), setFieldError: vi.fn(),
  } as never);
  return render(<Certifications />);
}

/** Apply every updater the section passed to setResumeData, in order; return the last list. */
const lastNames = (): string[] => {
  let state: { certifications: Array<{ name: string }> } = { certifications: CERTS };
  for (const [arg] of setResumeData.mock.calls) {
    if (typeof arg === "function") state = arg(state);
  }
  return state.certifications.map((c) => c.name);
};

describe("Certifications: editing an entry keeps it in place", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.setItem("current_resume_id", "resume-123");
  });

  it("opening the first certification does not move it to the end", () => {
    const { container } = mount();
    // First row's first button is its edit (pencil) button.
    fireEvent.click(container.querySelectorAll("button")[0]);

    expect(lastNames()).toEqual(CERTS.map((c) => c.name));
  });

  it("typing the year of the first certification keeps it first", () => {
    const { container } = mount();
    fireEvent.click(container.querySelectorAll("button")[0]);

    const year = container.querySelector('input[placeholder="YYYY"]') as HTMLInputElement;
    fireEvent.change(year, { target: { value: "2023" } });

    const names = lastNames();
    expect(names[0]).toBe("Joy of computing Using Python - NPTEL");
    expect(names).toHaveLength(4);
  });

  it("opening a middle certification keeps every certification at its position", () => {
    const { container } = mount();
    // Second row's edit button: buttons are [edit0, delete0, edit1, delete1, ...].
    fireEvent.click(container.querySelectorAll("button")[2]);

    expect(lastNames()).toEqual(CERTS.map((c) => c.name));
  });
});
