/**
 * AB#3240: Delete on the LAST Education entry.
 *
 * The icon stayed available, the click sent a DELETE the server refuses (422 DATA_VALIDATION_ERROR: "at least 1
 * education entry is required"), and the user read "Failed to delete education entry. Please try again." Now the
 * icon is disabled with the reason, nothing is sent, and a refusal that still reaches the page is explained.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, fireEvent, waitFor, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import Education from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Education";
import { useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { useValidation } from "@/modules/candidate-features/resume-builder/creation/_hooks/useValidation";
import { deleteResumeSectionItem } from "@/modules/candidate-features/resume-core/resumeApi";
import { deleteSectionItemFromEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import { toast } from "sonner";

let source: string | null = null;

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: vi.fn() }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useValidation", () => ({ useValidation: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: (key: string) => (key === "source" ? source : null) }) }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ deleteResumeSectionItem: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ deleteSectionItemFromEnhancedResume: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel", () => ({ default: () => null }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/MonthYearPicker", async () => ({
  default: () => null,
  toYearMonth: () => null,
}));

const mockedUseResume = vi.mocked(useResume);
const mockedUseValidation = vi.mocked(useValidation);
const mockedDelete = vi.mocked(deleteResumeSectionItem);
const mockedEnhancedDelete = vi.mocked(deleteSectionItemFromEnhancedResume);

const entry = (id: string | undefined, school: string) => ({
  ...(id ? { id } : {}), school, degree: "B.Tech", startDate: "Jun 19", endDate: "Jun 23", scoreType: "", scoreValue: "",
});

function load(entries: unknown[]) {
  mockedUseResume.mockReturnValue({ resumeData: { education: entries }, setResumeData: vi.fn(), resumeSource: "builder" } as never);
}

const deleteButtons = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("button")).filter((b) => b.querySelector("svg.lucide-trash-2")) as HTMLButtonElement[];

const BLOCKED = /at least one education entry is required/i;
const CLEAR = "At least one education entry is required, so the last one can't be deleted.";
const GENERIC = "Failed to delete education entry. Please try again.";

beforeEach(() => {
  vi.clearAllMocks();
  source = null;
  localStorage.setItem("current_resume_id", "resume-123");
  mockedUseValidation.mockReturnValue({
    errors: {}, validateRequired: vi.fn(() => true), clearError: vi.fn(), clearErrors: vi.fn(),
    clearSectionIndexErrors: vi.fn(), reindexErrors: vi.fn(), setFieldError: vi.fn(),
  } as never);
  mockedDelete.mockResolvedValue(undefined as never);
  mockedEnhancedDelete.mockResolvedValue(undefined as never);
});
afterEach(cleanup);

describe("the only Education entry", () => {
  it("has its Delete icon disabled, with the reason as its title and accessible name", () => {
    load([entry("e1", "Chalapathi Institute")]);
    const { container } = render(<Education />);

    const [button] = deleteButtons(container);
    expect(button).toBeDisabled();
    expect(button.getAttribute("title")).toMatch(BLOCKED);
    expect(button.getAttribute("aria-label")).toMatch(BLOCKED);
  });

  it("shows the rule as visible text, not only in a tooltip", () => {
    load([entry("e1", "Chalapathi Institute")]);
    const { getByRole } = render(<Education />);
    expect(getByRole("note")).toHaveTextContent(/at least one education entry is required/i);
  });

  it("sends no request when the icon is clicked", async () => {
    load([entry("e1", "Chalapathi Institute")]);
    const { container } = render(<Education />);

    fireEvent.click(deleteButtons(container)[0]);
    await Promise.resolve();

    expect(mockedDelete).not.toHaveBeenCalled();
    expect(mockedEnhancedDelete).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("is blocked the same way for an enhanced resume", () => {
    source = "enhanced";
    load([entry("e1", "Chalapathi Institute")]);
    const { container } = render(<Education />);
    expect(deleteButtons(container)[0]).toBeDisabled();
  });

  it("is blocked when the entry was never saved too (nothing left otherwise)", () => {
    load([entry(undefined, "Chalapathi Institute")]);
    const { container } = render(<Education />);
    expect(deleteButtons(container)[0]).toBeDisabled();
  });
});

describe("two Education entries", () => {
  it("leave both Delete icons available and hide the rule note", () => {
    load([entry("e1", "Chalapathi Institute"), entry("e2", "APSWRS Junior College")]);
    const { container, queryByRole } = render(<Education />);

    const buttons = deleteButtons(container);
    expect(buttons).toHaveLength(2);
    buttons.forEach((b) => expect(b).toBeEnabled());
    expect(queryByRole("note")).toBeNull();
  });

  it("delete the clicked entry through the builder API", async () => {
    load([entry("e1", "Chalapathi Institute"), entry("e2", "APSWRS Junior College")]);
    const { container } = render(<Education />);

    fireEvent.click(deleteButtons(container)[0]);

    await waitFor(() => expect(mockedDelete).toHaveBeenCalledWith("resume-123", "education", "e1"));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("delete through the enhanced API for an enhanced resume", async () => {
    source = "enhanced";
    load([entry("e1", "Chalapathi Institute"), entry("e2", "APSWRS Junior College")]);
    const { container } = render(<Education />);

    fireEvent.click(deleteButtons(container)[1]);

    await waitFor(() => expect(mockedEnhancedDelete).toHaveBeenCalledWith("resume-123", "education", "e2"));
  });
});

describe("one saved entry and one new unsaved entry", () => {
  it("blocks the saved one (the server would refuse it) and says to save the other first", () => {
    load([entry("e1", "Chalapathi Institute"), entry(undefined, "New College")]);
    const { container } = render(<Education />);

    const [saved, unsaved] = deleteButtons(container);
    expect(saved).toBeDisabled();
    expect(saved.getAttribute("title")).toMatch(/save your other education entry first/i);
    expect(unsaved).toBeEnabled();
  });
});

describe("when the server still refuses", () => {
  const refusal422 = {
    response: { status: 422, data: { error: { code: "DATA_VALIDATION_ERROR", message: "Validation error on field 'education': Cannot delete item: at least 1 education entry is required. Current count: 1." } } },
  };

  it("explains the builder's 422 instead of the generic failure", async () => {
    // the page believes there are two entries; the server holds one
    load([entry("e1", "Chalapathi Institute"), entry("e2", "APSWRS Junior College")]);
    mockedDelete.mockRejectedValue(refusal422 as never);
    const { container } = render(<Education />);

    fireEvent.click(deleteButtons(container)[0]);

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(CLEAR));
    expect(toast.error).not.toHaveBeenCalledWith(GENERIC);
  });

  it("explains the enhanced resume's 400 too", async () => {
    source = "enhanced";
    load([entry("e1", "Chalapathi Institute"), entry("e2", "APSWRS Junior College")]);
    mockedEnhancedDelete.mockRejectedValue({ response: { status: 400, data: { error: { message: "Cannot delete item: at least 1 entry required in 'education'" } } } } as never);
    const { container } = render(<Education />);

    fireEvent.click(deleteButtons(container)[0]);

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(CLEAR));
  });

  it("still says it failed, generically, for an error that is not a rule (network)", async () => {
    load([entry("e1", "Chalapathi Institute"), entry("e2", "APSWRS Junior College")]);
    mockedDelete.mockRejectedValue(new Error("Network Error") as never);
    const { container } = render(<Education />);

    fireEvent.click(deleteButtons(container)[0]);

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(GENERIC));
  });
});
