/**
 * Personal Info in the inline editor: the dropdown (Work Type) and the phone field must be styled like
 * the text inputs next to them. The inline editor styles its fields from globals.css, which can only
 * reach what it can select: a <select> and plain inputs by tag, but the phone field is a wrapper <div>.
 * These pin the markup hooks that stylesheet relies on, and that the stylesheet really uses them.
 */
import React from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";

vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/activeTemplateDomain", () => ({
  getActiveTemplateDomain: () => undefined,
  getAccountEmail: () => null,
  useAccountEmail: () => null,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({ resumeData: { personalInfo: {}, resume_id: "r1" }, setResumeData: vi.fn(), resumeSource: "builder" }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));

import PersonalInfo from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/PersonalInfo";

const Harness = () => {
  const [formData, setFormData] = React.useState<Record<string, string>>({ phone: "8765432109" });
  return (
    <PersonalInfo
      formData={formData}
      errors={{}}
      onChange={(key: string, value: string) => setFormData((prev) => ({ ...prev, [key]: value }))}
      onBlur={() => undefined}
    />
  );
};

afterEach(cleanup);

const globalsCss = fs.readFileSync(path.resolve(__dirname, "../../../../app/globals.css"), "utf8");

describe("Personal Info control styling hooks", () => {
  it("marks the phone number's wrapper so the inline editor can style it like the other inputs", () => {
    const { container } = render(<Harness />);
    const wrapper = container.querySelector<HTMLElement>("[data-phone-field]");

    expect(wrapper).not.toBeNull();
    expect(wrapper!.contains(container.querySelector('input[name="phone"]'))).toBe(true);
  });

  it("tells the stylesheet whether the Work Type dropdown still shows its placeholder", () => {
    const { container } = render(<Harness />);
    const select = container.querySelector("select")!;
    expect(select.getAttribute("data-empty")).toBe("true");

    fireEvent.change(select, { target: { value: select.options[1].value } });

    expect(select.getAttribute("data-empty")).toBe("false");
  });

  it("has inline-editor rules for those hooks, so the dropdown and phone field match the inputs", () => {
    const inline = globalsCss.slice(globalsCss.indexOf(".inline-section-editor .w-80"));

    expect(inline).toMatch(/\.inline-section-editor \[data-phone-field\]:not\(\[class\*="border-red"\]\)\s*\{[^}]*background-color:\s*#fff/);
    expect(inline).toMatch(/\.inline-section-editor select,\s*\.inline-section-editor \[data-phone-field\]\s*\{[^}]*height:\s*2\.5rem/);
    expect(inline).toMatch(/select\[data-empty="true"\]\s*\{[^}]*color:/);
  });

  it("zeroes the padding of the country-code button only, not of the rows in its open list (they are touch targets)", () => {
    const inline = globalsCss.slice(globalsCss.indexOf(".inline-section-editor .w-80"));

    expect(inline).toMatch(/\[data-phone-field\] > div > button\s*\{[^}]*padding-top:\s*0/);
    // a descendant selector `[data-phone-field] button` would also reach the list rows and flatten them
    expect(inline).not.toMatch(/\[data-phone-field\] button/);
  });

  it("takes the extra error-border pixel off the padding only for inputs whose error border is border-2 (not border-b-2)", () => {
    const inline = globalsCss.slice(globalsCss.indexOf(".inline-section-editor .w-80"));

    expect(inline).toMatch(/input\[class\*="border-red"\]\[class\*="border-2"\][^{]*\{[^}]*calc\(0\.5625rem - 1px\)/);
  });
});
