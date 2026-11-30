import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import WizardPageShell from "@/modules/b2c/jobmatch/wizard/WizardPageShell";

// The popup Overview renders for every wizard step (WizardModalShell is no longer used by it).
function Shell(props: Partial<React.ComponentProps<typeof WizardPageShell>>) {
  return (
    <WizardPageShell step={1} titleId="t" {...props}>
      <h2 id="t">Upload your resume</h2>
      <button type="button">Inside</button>
    </WizardPageShell>
  );
}

afterEach(() => { cleanup(); document.body.style.overflow = ""; document.body.innerHTML = ""; });

describe("WizardPageShell", () => {
  it("is a modal dialog named by the step's heading", () => {
    render(<Shell />);
    const dialog = screen.getByRole("dialog", { name: "Upload your resume" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByText("Step 1 of 4")).toBeTruthy();
  });

  it("closes on Escape and on the Close button when it can be left (steps 1-2)", () => {
    const onCancel = vi.fn();
    render(<Shell onCancel={onCancel} onContinue={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onCancel).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(3);
  });

  it("has no Close button and ignores Escape without onCancel (steps 3-4)", () => {
    const onBack = vi.fn();
    render(<Shell step={3} onBack={onBack} onContinue={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onBack).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Back/ })).toBeTruthy();
  });

  it("has no footer without onContinue (the analysis step cannot be left)", () => {
    render(<Shell step={4} />);
    expect(screen.queryByRole("button", { name: /Continue|Cancel|Back/ })).toBeNull();
  });

  it("keeps Tab and Shift+Tab inside the popup", () => {
    render(<Shell onCancel={vi.fn()} onContinue={vi.fn()} />);
    const dialog = screen.getByRole("dialog");
    const close = screen.getByRole("button", { name: "Close" });
    const next = screen.getByRole("button", { name: /Continue/ });
    next.focus();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(next);
  });

  it("locks page scroll while open and restores it on close", () => {
    document.body.style.overflow = "auto";
    const { unmount } = render(<Shell />);
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe("auto");
  });

  it("moves focus into the popup and gives it back to the control that opened it on close", () => {
    const opener = document.createElement("button");
    opener.textContent = "Browse Files";
    document.body.appendChild(opener);
    opener.focus();
    const { unmount } = render(<Shell onCancel={vi.fn()} />);
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
    unmount();
    expect(document.activeElement).toBe(opener);
  });
});
