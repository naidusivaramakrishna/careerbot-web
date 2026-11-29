/**
 * A blocked Save must mark every empty required field: a red border and an inline message on
 * the field itself, cleared as soon as the user types. The domain sections validate through the
 * shared useValidation hook, so these run against the real hook (not a mock) -- a mocked hook is
 * how an editor that never reads `errors` went unnoticed.
 */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({ resumeData: {}, setResumeData: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ deleteResumeSectionItem: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ deleteSectionItemFromEnhancedResume: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import ConferencePresentations from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ConferencePresentations";
import EditorialActivities from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/EditorialActivities";
import MaritimeCertifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/MaritimeCertifications";
import Interests from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Interests";
import PortsExperience from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/PortsExperience";
import ResearchGrants from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ResearchGrants";
import SeaServiceRecord from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/SeaServiceRecord";
import VesselsOperated from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/VesselsOperated";
import { focusFirstInvalidField } from "@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab";

const MESSAGE = "This field is mandatory";

// [Save's section name, editor, required labels (in form order)]
const SECTIONS: Array<[string, React.FC, string[]]> = [
  ["Conference Presentations", ConferencePresentations, ["Presentation Title", "Conference/Symposium Name"]],
  ["Editorial Activities", EditorialActivities, ["Activity Type", "Journal/Organization Name"]],
  ["Research Grants", ResearchGrants, ["Grant Title", "Funding Agency"]],
  ["Sea Service Record", SeaServiceRecord, ["Current Rank", "Rank Progression"]],
  ["Maritime Certifications", MaritimeCertifications, ["Certificate Type", "Issuing Authority"]],
  ["Ports Experience", PortsExperience, ["Port Name", "Region"]],
  ["Vessels Operated", VesselsOperated, ["Vessel Type", "Vessel Size"]],
];

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** The input/select/textarea that sits under a required label. */
const fieldOf = (container: HTMLElement, labelText: string): Field => {
  const label = Array.from(container.querySelectorAll("label")).find((l) =>
    l.textContent!.replace("*", "").trim() === labelText,
  );
  if (!label) throw new Error(`no label "${labelText}"`);
  return label.parentElement!.querySelector("input, select, textarea") as Field;
};

/** What Save does first: ask the open section to validate itself. */
const clickSave = (section: string) => {
  const resultRef = { valid: true };
  act(() => {
    window.dispatchEvent(new CustomEvent("resume-validate-section", { detail: { section, resultRef } }));
  });
  return resultRef.valid;
};

afterEach(cleanup);

describe.each(SECTIONS)("%s: blocked Save marks the empty required fields", (section, Editor, labels) => {
  it("turns every empty required field red with an inline message", () => {
    const { container } = render(<Editor />);
    expect(clickSave(section)).toBe(false);

    for (const label of labels) {
      const field = fieldOf(container, label);
      expect(field.className, label).toContain("border-red-500");
      expect(field.getAttribute("aria-invalid"), label).toBe("true");
    }
    expect(screen.getAllByText(MESSAGE)).toHaveLength(labels.length);
  });

  it("leaves the fields looking normal until Save is clicked", () => {
    const { container } = render(<Editor />);
    for (const label of labels) {
      expect(fieldOf(container, label).className, label).not.toMatch(/(^|\s)border-red-500/);
    }
    expect(screen.queryByText(MESSAGE)).toBeNull();
  });

  it("clears a field's red state once the user types in it, and only that field", () => {
    const { container } = render(<Editor />);
    clickSave(section);

    const first = fieldOf(container, labels[0]);
    fireEvent.change(first, { target: { value: first.tagName === "SELECT" ? (first as HTMLSelectElement).options[1].value : "x" } });

    expect(first.className).not.toMatch(/(^|\s)border-red-500/);
    expect(first.getAttribute("aria-invalid")).toBe("false");
    expect(fieldOf(container, labels[1]).className).toContain("border-red-500");
    expect(screen.getAllByText(MESSAGE)).toHaveLength(labels.length - 1);
  });

  it("only flags the field that is still empty", () => {
    const { container } = render(<Editor />);
    const first = fieldOf(container, labels[0]);
    fireEvent.change(first, { target: { value: first.tagName === "SELECT" ? (first as HTMLSelectElement).options[1].value : "x" } });
    clickSave(section);

    expect(first.className).not.toMatch(/(^|\s)border-red-500/);
    expect(fieldOf(container, labels[1]).className).toContain("border-red-500");
    expect(screen.getAllByText(MESSAGE)).toHaveLength(labels.length - 1);
  });

  it("is valid once everything required is filled", () => {
    const { container } = render(<Editor />);
    for (const label of labels) {
      const field = fieldOf(container, label);
      fireEvent.change(field, { target: { value: field.tagName === "SELECT" ? (field as HTMLSelectElement).options[1].value : "x" } });
    }
    expect(clickSave(section)).toBe(true);
    expect(screen.queryByText(MESSAGE)).toBeNull();
  });
});

describe("Conference Presentations: the reported case", () => {
  it("flags only the empty Conference/Symposium Name when the title and the optional fields are filled", () => {
    const { container } = render(<ConferencePresentations />);
    fireEvent.change(container.querySelector("select")!, { target: { value: "Invited Lecture" } });
    fireEvent.change(container.querySelector('input[placeholder="2024"]')!, { target: { value: "2025" } });
    fireEvent.change(fieldOf(container, "Presentation Title"), { target: { value: "AI Application in Medicine" } });

    expect(clickSave("Conference Presentations")).toBe(false);

    expect(fieldOf(container, "Presentation Title").className).not.toMatch(/(^|\s)border-red-500/);
    expect(fieldOf(container, "Conference/Symposium Name").className).toContain("border-red-500");
    expect(screen.getAllByText(MESSAGE)).toHaveLength(1);
  });
});

describe("Interests: the Description is required, like its asterisk says", () => {
  const nameInput = (container: HTMLElement) =>
    container.querySelector<HTMLInputElement>('input[placeholder^="e.g., Artificial Intelligence"]')!;
  const editorOf = (container: HTMLElement) => container.querySelector<HTMLElement>('[contenteditable="true"]')!;
  const typeDescription = (container: HTMLElement, html: string) => {
    const editor = editorOf(container);
    editor.innerHTML = html;
    fireEvent.input(editor);
  };

  it("blocks Save and marks the Description when only the name is filled", () => {
    const { container } = render(<Interests />);
    fireEvent.change(nameInput(container), { target: { value: "Open source" } });

    expect(clickSave("Interests")).toBe(false);

    expect(editorOf(container).getAttribute("aria-invalid")).toBe("true");
    expect(editorOf(container).parentElement!.className).toContain("border-red-500");
    expect(nameInput(container).className).not.toMatch(/(^|\s)border-red-500/);
    expect(screen.getAllByText(MESSAGE)).toHaveLength(1);
  });

  it("marks both the name and the Description when both are empty", () => {
    const { container } = render(<Interests />);
    expect(clickSave("Interests")).toBe(false);

    expect(nameInput(container).className).toContain("border-red-500");
    expect(editorOf(container).getAttribute("aria-invalid")).toBe("true");
    expect(screen.getAllByText(MESSAGE)).toHaveLength(2);
  });

  it("treats a description that is only empty markup as empty", () => {
    const { container } = render(<Interests />);
    fireEvent.change(nameInput(container), { target: { value: "Open source" } });
    typeDescription(container, "<p><br></p>&nbsp;");

    expect(clickSave("Interests")).toBe(false);
    expect(editorOf(container).getAttribute("aria-invalid")).toBe("true");
  });

  it("clears the Description's red state as soon as the user types", () => {
    const { container } = render(<Interests />);
    fireEvent.change(nameInput(container), { target: { value: "Open source" } });
    clickSave("Interests");

    typeDescription(container, "Contribute to Linux tooling.");

    expect(editorOf(container).getAttribute("aria-invalid")).toBe("false");
    expect(editorOf(container).parentElement!.className).not.toContain("border-red-500");
    expect(screen.queryByText(MESSAGE)).toBeNull();
  });

  it("saves once the name and the Description are both filled", () => {
    const { container } = render(<Interests />);
    fireEvent.change(nameInput(container), { target: { value: "Open source" } });
    typeDescription(container, "Contribute to Linux tooling.");

    expect(clickSave("Interests")).toBe(true);
    expect(screen.queryByText(MESSAGE)).toBeNull();
  });
});

describe("focusFirstInvalidField", () => {
  const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

  const editor = (inner: string) => {
    document.body.innerHTML = `<div data-section-editor>${inner}</div>`;
    const spy = vi.fn();
    (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView = spy;
    return spy;
  };

  it("focuses and scrolls to the first invalid field, not a later one", async () => {
    const scroll = editor(`
      <input id="ok" />
      <input id="first" aria-invalid="true" />
      <input id="second" aria-invalid="true" />`);
    focusFirstInvalidField();
    await frame();

    expect(document.activeElement?.id).toBe("first");
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("finds a field marked only by the red border class", async () => {
    editor(`<input id="a" /><textarea id="b" class="border-2 border-red-500"></textarea>`);
    focusFirstInvalidField();
    await frame();

    expect(document.activeElement?.id).toBe("b");
  });

  it("focuses the input inside a wrapper that carries the red border", async () => {
    editor(`<input id="a" /><div class="border-red-500"><input id="inner" /></div>`);
    focusFirstInvalidField();
    await frame();

    expect(document.activeElement?.id).toBe("inner");
  });

  it("picks the earlier field when one is marked by attribute and another by border", async () => {
    editor(`<input id="a" class="border-red-500" /><input id="b" aria-invalid="true" />`);
    focusFirstInvalidField();
    await frame();
    expect(document.activeElement?.id).toBe("a");

    editor(`<input id="c" aria-invalid="true" /><input id="d" class="border-red-500" />`);
    focusFirstInvalidField();
    await frame();
    expect(document.activeElement?.id).toBe("c");
  });

  it("does nothing when no field is invalid", async () => {
    const scroll = editor(`<input id="a" aria-invalid="false" /><input id="b" class="focus:border-red-500" />`);
    focusFirstInvalidField();
    await frame();

    expect(document.activeElement).toBe(document.body);
    expect(scroll).not.toHaveBeenCalled();
  });

  it("ignores red fields outside the section editor", async () => {
    document.body.innerHTML = `<input id="outside" aria-invalid="true" /><div data-section-editor><input id="in" /></div>`;
    focusFirstInvalidField();
    await frame();

    expect(document.activeElement?.id).not.toBe("outside");
  });
});
