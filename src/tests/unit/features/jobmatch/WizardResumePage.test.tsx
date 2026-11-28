import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import WizardStepResume from "@/app/(jobs)/jobmatch/_components/wizard/WizardStepResume";
import WizardPageShell from "@/modules/b2c/jobmatch/wizard/WizardPageShell";
import { loadSavedResumes } from "@/modules/b2c/jobmatch/wizard/savedResumes";

vi.mock("@/modules/b2c/jobmatch/wizard/savedResumes", () => ({ loadSavedResumes: vi.fn() }));

const SAVED = [
  { id: "r1", name: "Alex_Resume.pdf", updatedAt: "2026-11-04T10:00:00Z", sizeBytes: 2516582 },
  { id: "r2", name: "Alex_Backend.docx", updatedAt: null, sizeBytes: null },
];
const base = { uploadedFile: null, sessionResumeName: null, error: null, onFileSelected: vi.fn(), onClear: vi.fn() };

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Job match resume step as a page", () => {
  it("lists saved resumes and reports the one the user picks", async () => {
    vi.mocked(loadSavedResumes).mockResolvedValue(SAVED);
    const onSavedSelected = vi.fn();
    render(<WizardStepResume {...base} onSavedSelected={onSavedSelected} />);
    expect(await screen.findByText("Alex_Resume.pdf")).toBeTruthy();
    expect(screen.getByText("Updated 4 Nov 2026 · 2.4 MB")).toBeTruthy();
    expect(screen.queryByText("Selected")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Alex_Backend\.docx/ }));
    expect(onSavedSelected).toHaveBeenCalledWith(SAVED[1]);
  });

  it("marks the chosen saved resume, and an uploaded file takes over from it", async () => {
    vi.mocked(loadSavedResumes).mockResolvedValue(SAVED);
    const { rerender } = render(<WizardStepResume {...base} sessionResumeId="r1" sessionResumeName="Alex_Resume.pdf" />);
    await screen.findByText("Selected");
    expect((screen.getByRole("radio", { name: /Alex_Resume\.pdf/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole("status")).toBeNull();
    rerender(<WizardStepResume {...base} uploadedFile={new File(["x"], "New.pdf")} />);
    expect(screen.queryByText("Selected")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("New.pdf");
  });

  it("explains an empty or failed list without blocking upload", async () => {
    vi.mocked(loadSavedResumes).mockRejectedValue(new Error("offline"));
    const view = render(<WizardStepResume {...base} />);
    expect(await screen.findByText("Couldn’t load your saved resumes")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Browse Files" })).toBeTruthy();
    view.unmount();
    vi.mocked(loadSavedResumes).mockResolvedValue([]);
    render(<WizardStepResume {...base} />);
    expect(await screen.findByText("No saved resumes yet")).toBeTruthy();
    expect(screen.getByText("Resumes you analyze in Job Match will appear here.")).toBeTruthy();
  });

  it("is a popup dialog with progress, Cancel and a gated Continue", () => {
    const onCancel = vi.fn();
    const onContinue = vi.fn();
    const props = { step: 1 as const, titleId: "t", onCancel, onContinue };
    const { rerender } = render(<WizardPageShell {...props} continueDisabled><h1 id="t">Add your resume</h1></WizardPageShell>);
    expect(screen.getByRole("dialog", { name: "Add your resume" })).toBeTruthy();
    expect(screen.getByText("Step 1 of 4")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(onContinue).not.toHaveBeenCalled();
    rerender(<WizardPageShell {...props} continueDisabled={false}><h1 id="t">Add your resume</h1></WizardPageShell>);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onContinue).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("offers Back and a named primary action on later steps, and no actions while analyzing", () => {
    const onBack = vi.fn();
    const onContinue = vi.fn();
    const { rerender } = render(<WizardPageShell step={3} titleId="t" onBack={onBack} onContinue={onContinue} continueLabel="Run Analysis"><h1 id="t">Review and confirm</h1></WizardPageShell>);
    expect(screen.getByText("Step 3 of 4")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(screen.getByRole("button", { name: "Run Analysis" }));
    expect(onBack).toHaveBeenCalledOnce();
    expect(onContinue).toHaveBeenCalledOnce();
    rerender(<WizardPageShell step={4} titleId="t"><h1 id="t">Analyzing</h1></WizardPageShell>);
    expect(screen.getByText("Step 4 of 4")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
