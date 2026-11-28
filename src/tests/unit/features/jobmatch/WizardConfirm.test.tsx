import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import WizardStepConfirm from "@/app/(jobs)/jobmatch/_components/wizard/WizardStepConfirm";
import WizardModalShell from "@/app/(jobs)/jobmatch/_components/wizard/WizardModalShell";

afterEach(cleanup);

describe("Review and confirm popup", () => {
  it("shows real resume metadata and plain-text job content with working review actions", () => {
    const onReplaceResume = vi.fn();
    const text = "Role: Frontend Engineer\nSkills: React, TypeScript\n<script>alert(1)</script>";
    const { container } = render(<WizardStepConfirm uploadedFile={new File(["resume"], "Resume.pdf")} sessionResumeName={null} jdFile={null} jdText={text} error={null} onReplaceResume={onReplaceResume} />);
    expect(screen.getByText("Resume.pdf")).toBeTruthy();
    expect(screen.getByText("PDF")).toBeTruthy();
    expect(screen.getByText("7 words")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Job description preview" }).textContent).toBe(text);
    expect(container.querySelector("script")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    expect(onReplaceResume).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Show full description" })).toBeNull();
  });

  it("handles saved resumes and files without extracted text honestly", () => {
    render(<WizardStepConfirm uploadedFile={null} sessionResumeName="Saved Resume" jdFile={new File(["job"], "Role.docx")} jdText="" error="Analysis unavailable" onReplaceResume={vi.fn()} />);
    expect(screen.getByText("Saved Resume")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Job description preview" }).textContent).toContain("Text preview is not available");
    expect(screen.getByRole("alert").textContent).toBe("Analysis unavailable");
  });

  it("collapses a long job description until the user asks for all of it", () => {
    const long = Array.from({ length: 12 }, (_, i) => `Requirement ${i + 1}`).join("\n");
    render(<WizardStepConfirm uploadedFile={null} sessionResumeName="Saved Resume" jdFile={null} jdText={long} error={null} onReplaceResume={vi.fn()} />);
    const preview = screen.getByRole("region", { name: "Job description preview" });
    expect(preview.getAttribute("data-collapsed")).toBe("true");
    expect(preview.textContent).toBe(long);
    fireEvent.click(screen.getByRole("button", { name: "Show full description" }));
    expect(preview.getAttribute("data-collapsed")).toBe("false");
    expect(screen.getByRole("button", { name: "Show less" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps analysis inside the dialog and calls the original analysis action", () => {
    const onAnalyzeClick = vi.fn();
    const onBack = vi.fn();
    const onContinueClick = vi.fn();
    const props = { open: true, wizardStep: 3 as const, onClose: vi.fn(), onBack, onContinueClick, onAnalyzeClick };
    const child = <h2 id="review-confirm-title">Review &amp; Confirm</h2>;
    const { rerender } = render(<WizardModalShell {...props} continueDisabled>{child}</WizardModalShell>);
    expect(screen.getByRole("dialog", { name: "Review & Confirm" })).toBeTruthy();
    expect(screen.getByText("Step 3 of 4")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Analyze Match" }));
    expect(onAnalyzeClick).not.toHaveBeenCalled();
    rerender(<WizardModalShell {...props} continueDisabled={false}>{child}</WizardModalShell>);
    fireEvent.click(screen.getByRole("button", { name: "Analyze Match" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onAnalyzeClick).toHaveBeenCalledOnce();
    expect(onBack).toHaveBeenCalledOnce();
    expect(onContinueClick).not.toHaveBeenCalled();
  });
});
