/**
 * Save sets the section's tick by the one completion rule (sectionHasSavedData), not to true: an Education entry
 * with no degree is saved (the data is kept) but its section is not complete, so the tick stays off.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  deleteResumeSection: vi.fn(),
  updateResume: vi.fn().mockResolvedValue({}),
  getAllResumes: vi.fn().mockResolvedValue([]),
  autoSaveResume: vi.fn(),
  transformCustomSectionsForBackend: (sections: unknown) => sections,
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({
  autoSaveEnhancedResume: vi.fn(),
  updateEnhancedResume: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("@/app/(resume)/builder/creation/_components/editor/AddNewSection", () => ({
  default: () => <div>Add new sections area</div>,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/editor/CustomSectionEditor", () => ({ default: () => null }));

import EditorTab from "@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab";
import { useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

import { updateResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { toast } from "sonner";

const renderWith = (
  education: Array<Record<string, unknown>>,
  section = "Education",
  extra: { personalInfo?: Record<string, unknown>; formData?: Record<string, string>; handleBlur?: (key: string, value: string) => void } = {},
) => {
  const setCompletionStatus = vi.fn();
  vi.mocked(useResume).mockReturnValue({
    setSectionOrder: vi.fn(),
    selectedTemplate: 1,
    setSelectedTemplate: vi.fn(),
    setCompletionStatus,
    removeCustomSection: vi.fn(),
    addCustomSection: vi.fn(),
    bumpResumeSavedVersion: vi.fn(),
    setResumeData: vi.fn(),
    resumeData: { customSections: [], education, personalInfo: extra.personalInfo ?? {} },
    resumeId: "r1",
    resumeSource: "builder",
    enhancedDataVersion: 0,
    resumeSavedVersion: 0,
    isLoadingResume: false,
    enhancedSuggestions: [],
  } as never);
  render(
    <EditorTab
      inline
      sections={[{ name: section, ai: false }]}
      extraSections={[]}
      activeSection={null}
      formData={extra.formData ?? {}}
      errors={{}}
      sectionComponents={{ [section]: () => <div>{section} form fields</div> }}
      handleDeleteSection={vi.fn()}
      handleAddSection={vi.fn()}
      handleChange={vi.fn()}
      handleBlur={extra.handleBlur ?? vi.fn()}
      setActiveSection={vi.fn()}
      handleDragEnd={vi.fn()}
      completionStatus={{}}
      clearErrors={vi.fn()}
      setErrors={vi.fn()}
    />,
  );
  return setCompletionStatus;
};

/** A section with content shows it (checkboxes) when its row is clicked; the form opens from the menu or a pencil. */
const openForm = (section: string) => {
  fireEvent.click(screen.getByRole("button", { name: `Options for ${section}` }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Edit Section" }));
};

/** The value the last setCompletionStatus call gave `section` (calls pass an updater). */
const lastTick = (setCompletionStatus: ReturnType<typeof vi.fn>, section: string) => {
  const calls = setCompletionStatus.mock.calls.filter(([update]) => typeof update === "function");
  const next = (calls[calls.length - 1][0] as (prev: Record<string, boolean>) => Record<string, boolean>)({});
  return next[section];
};

describe("EditorTab Save sets the tick by the completion rule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("leaves Education without a tick when its entry has no degree", async () => {
    const setCompletionStatus = renderWith([{ id: "e1", school: "State University", degree: "" }]);
    openForm("Education");
    fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
    await waitFor(() => expect(vi.mocked(updateResume)).toHaveBeenCalled());
    await waitFor(() => expect(setCompletionStatus).toHaveBeenCalled());
    expect(lastTick(setCompletionStatus, "Education")).toBe(false);
  });

  it("control: ticks Education when its entry has a school and a degree", async () => {
    const setCompletionStatus = renderWith([{ id: "e1", school: "State University", degree: "BS" }]);
    openForm("Education");
    fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
    await waitFor(() => expect(vi.mocked(updateResume)).toHaveBeenCalled());
    await waitFor(() => expect(setCompletionStatus).toHaveBeenCalled());
    expect(lastTick(setCompletionStatus, "Education")).toBe(true);
  });

  // Personal Info is saved from the form; the resume in context does not hold the new values yet.
  it("ticks Personal Info from what was saved (the form), not from the resume's older copy", async () => {
    const setCompletionStatus = renderWith([], "Personal Info", {
      personalInfo: { fullname: "Ada Lovelace", email: "ada@example.com", phone: "9876543210", location: "" },
      formData: { fullname: "Ada Lovelace", email: "ada@example.com", phone: "9876543210", countryCode: "+91", location: "London" },
    });
    openForm("Personal Info");
    fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
    await waitFor(() => expect(vi.mocked(updateResume)).toHaveBeenCalled());
    await waitFor(() => expect(setCompletionStatus).toHaveBeenCalled());
    expect(lastTick(setCompletionStatus, "Personal Info")).toBe(true);
  });
});

// A Notice Period loaded with the resume ("30 days" from an import) is refused by the API with a 422: Save must
// stop in the form with the reason, and mark the field, instead of sending it.
describe("Personal Info Save and a loaded Notice Period", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  const PERSON = { fullname: "Ada Lovelace", email: "ada@example.com", phone: "9876543210", countryCode: "+91", location: "London" };

  it("does not send \"30 days\": Save is blocked with the reason and the field is marked", async () => {
    const handleBlur = vi.fn();
    renderWith([], "Personal Info", { personalInfo: PERSON, formData: { ...PERSON, notice_period_days: "30 days" }, handleBlur });
    openForm("Personal Info");
    fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
    await waitFor(() => expect(vi.mocked(toast.error)).toHaveBeenCalledWith(expect.stringMatching(/digits only/i)));
    expect(handleBlur).toHaveBeenCalledWith("notice_period_days", "30 days");
    expect(vi.mocked(updateResume)).not.toHaveBeenCalled();
  });

  it("control: saves a whole number of days", async () => {
    renderWith([], "Personal Info", { personalInfo: PERSON, formData: { ...PERSON, notice_period_days: "30" } });
    openForm("Personal Info");
    fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
    await waitFor(() => expect(vi.mocked(updateResume)).toHaveBeenCalled());
    expect(vi.mocked(toast.error).mock.calls.map(([message]) => message)).not.toContainEqual(expect.stringMatching(/digits only|at most 365|required fields/i));
  });
});
