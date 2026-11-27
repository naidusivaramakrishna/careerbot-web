/**
 * A custom section (e.g. "Strengths") expanded in the accordion had part of its content cut off at the right edge,
 * unlike a standard section such as Certifications.
 *
 * The accordion wraps the open editor in `.inline-section-editor`, and globals.css makes room for the narrow panel by
 * hiding the Tips column of the standard editors (`.inline-section-editor .w-80 { display: none }`) and resetting
 * their left margin. The custom editor's Tips column was `w-72`, so that rule did not match it: a fixed 288px
 * column stayed beside the form, the form column shrank (the "+ Add Field" button wrapped onto two lines) and the
 * panel was pushed past the edge and clipped.
 *
 * The rules under test are read from the real globals.css, so this cannot pass against a stylesheet that differs.
 */
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import React from "react";

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({ addCustomField: vi.fn(), updateCustomFieldValue: vi.fn(), deleteCustomField: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import CustomSectionEditor from "@/modules/candidate-features/resume-builder/creation/_components/editor/CustomSectionEditor";

const GLOBALS = fs.readFileSync(path.resolve(__dirname, "../../../../app/globals.css"), "utf8");

/** The accordion's layout rules, copied out of the real stylesheet. */
function inlineLayoutRules(): string {
  const wanted = [
    /\.inline-section-editor \.w-80\s*\{[^}]*\}/,
    /\.inline-section-editor \.ml-6\s*\{[^}]*\}/,
  ];
  return wanted.map((re) => GLOBALS.match(re)?.[0] ?? "").join("\n");
}

const section = {
  id: "s1",
  sectionName: "Strengths",
  fields: [{ id: "f1", fieldName: "Description", fieldType: "textarea" as const, value: "If any of task assigned" }],
} as never;

beforeAll(() => {
  const rules = inlineLayoutRules();
  expect(rules).toContain(".w-80");                     // the stylesheet really has them
  const style = document.createElement("style");
  style.textContent = rules;
  document.head.appendChild(style);
});
afterEach(cleanup);

const tipsPanel = (root: HTMLElement) => {
  const heading = Array.from(root.querySelectorAll("h3")).find((h) => h.textContent === "Tips");
  const panel = heading?.parentElement;
  if (!panel) throw new Error("Tips panel not found");
  return panel as HTMLElement;
};

describe("custom section editor inside the accordion", () => {
  it("has its Tips column hidden, as every standard editor does, so nothing is pushed past the edge", () => {
    const { container } = render(
      <div className="inline-section-editor"><CustomSectionEditor section={section} /></div>,
    );
    expect(getComputedStyle(tipsPanel(container)).display).toBe("none");
  });

  it("still shows the Tips column when the editor is NOT in the accordion (the modal)", () => {
    const { container } = render(<CustomSectionEditor section={section} />);
    expect(getComputedStyle(tipsPanel(container)).display).not.toBe("none");
  });

  it("uses the same column width as the standard editors (w-80), the class the accordion rule hides", () => {
    const { container } = render(<CustomSectionEditor section={section} />);
    expect(tipsPanel(container).className).toMatch(/\bw-80\b/);
    expect(tipsPanel(container).className).not.toMatch(/\bw-72\b/);
  });

  it("keeps the form itself: field, new-field row and the Add Field button are all still there", () => {
    const { container, getByText, getByPlaceholderText } = render(
      <div className="inline-section-editor"><CustomSectionEditor section={section} /></div>,
    );
    expect(getByText("Description")).toBeTruthy();
    expect(getByPlaceholderText("New field name")).toBeTruthy();
    expect(getByText("Add Field")).toBeTruthy();
    expect(container.querySelector("textarea")).toBeTruthy();
  });
});
