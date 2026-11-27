/**
 * Notice Period (Days): a refused entry must say why. The field used to throw away anything that was not
 * 1-3 digits or was above 365 without a word, so typing "400" or "abc" just did nothing. The rule is the
 * same (whole days, 0-365); now a refused entry leaves the field as it was and shows a message.
 */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/activeTemplateDomain", () => ({
  getActiveTemplateDomain: () => undefined,
  getAccountEmail: () => null,
  useAccountEmail: () => null,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({ resumeData: { personalInfo: {}, resume_id: "r1" }, setResumeData: vi.fn(), resumeSource: "builder" }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));

import PersonalInfo, { checkNoticePeriodInput } from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/PersonalInfo";

const DIGITS_ONLY = /digits only/i;
const TOO_BIG = /at most 365 days/i;

const Form = ({ initial = "" }: { initial?: string }) => {
  const [formData, setFormData] = React.useState<Record<string, string>>({ notice_period_days: initial });
  return (
    <PersonalInfo
      formData={formData}
      errors={{}}
      onChange={(key: string, value: string) => setFormData((prev) => ({ ...prev, [key]: value }))}
      onBlur={() => undefined}
    />
  );
};

const field = (container: HTMLElement) => container.querySelector<HTMLInputElement>('input[name="notice_period_days"]')!;
const type = (container: HTMLElement, value: string) => fireEvent.change(field(container), { target: { value } });

afterEach(cleanup);

describe("checkNoticePeriodInput", () => {
  it.each([["", ""], ["   ", ""], ["0", "0"], ["30", "30"], ["365", "365"], [" 90 ", "90"]])("accepts %j as %j", (raw, value) => {
    expect(checkNoticePeriodInput(raw)).toEqual({ ok: true, value });
  });

  it.each([["007", "7"], ["000", "0"], ["0030", "30"], ["00365", "365"]])("drops leading zeros: %j becomes %j", (raw, value) => {
    expect(checkNoticePeriodInput(raw)).toEqual({ ok: true, value });
  });

  it.each([["abc"], ["3e"], ["-5"], ["+5"], ["1.5"], ["30 days"], ["१२"]])("refuses %j and says digits only", (raw) => {
    const result = checkNoticePeriodInput(raw);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toMatch(DIGITS_ONLY);
  });

  it.each([["366"], ["999"], ["1000"], ["12345"]])("refuses %j and says the limit", (raw) => {
    const result = checkNoticePeriodInput(raw);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toMatch(TOO_BIG);
  });
});

describe("Notice Period field", () => {
  it("is a text box with a numeric keypad, so the browser neither swallows keys nor drops a digit unannounced", () => {
    const { container } = render(<Form />);

    expect(field(container).type).toBe("text");
    expect(field(container).getAttribute("inputmode")).toBe("numeric");
    expect(field(container).hasAttribute("maxlength")).toBe(false);
  });

  it("shows nothing until something is refused", () => {
    const { container } = render(<Form />);
    type(container, "30");

    expect(field(container).value).toBe("30");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field(container).className).not.toContain("border-red-500");
  });

  it("keeps the value and explains when a 4th digit would go past 365", () => {
    const { container } = render(<Form initial="40" />);
    type(container, "400");

    expect(field(container).value).toBe("40");
    expect(screen.getByRole("alert").textContent).toMatch(TOO_BIG);
    expect(field(container).className).toContain("border-red-500");
    expect(field(container).getAttribute("aria-invalid")).toBe("true");
  });

  it.each([["abc"], ["3e"], ["-5"], ["2.5"]])("keeps the value and explains when %j is typed", (typed) => {
    const { container } = render(<Form initial="30" />);
    type(container, typed);

    expect(field(container).value).toBe("30");
    expect(screen.getByRole("alert").textContent).toMatch(DIGITS_ONLY);
  });

  it("clears the message as soon as a valid number is entered", () => {
    const { container } = render(<Form initial="30" />);
    type(container, "abc");
    expect(screen.queryByRole("alert")).not.toBeNull();

    type(container, "45");

    expect(field(container).value).toBe("45");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field(container).className).not.toContain("border-red-500");
  });

  it("clears the message when the field is left", () => {
    const { container } = render(<Form initial="30" />);
    type(container, "999");
    expect(screen.queryByRole("alert")).not.toBeNull();

    fireEvent.blur(field(container));

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("stores a number typed with leading zeros without them", () => {
    const { container } = render(<Form />);
    type(container, "007");

    expect(field(container).value).toBe("7");
  });

  it("flags a value that came with the resume but is not a whole number of days, once the field is left", () => {
    const { container } = render(<Form initial="30 days" />);
    expect(field(container).value).toBe("30 days"); // visible, not blank as a number box would show it

    fireEvent.blur(field(container));

    expect(screen.getByRole("alert").textContent).toMatch(DIGITS_ONLY);
  });

  // Save refuses "30 days", so the user must be able to Backspace it down to "30" (every step on the way is invalid).
  it("lets a bad value that came with the resume be shortened to digits, and clears the message there", () => {
    const { container } = render(<Form initial="30 days" />);
    type(container, "30 day");
    expect(field(container).value).toBe("30 day");
    expect(screen.getByRole("alert").textContent).toMatch(DIGITS_ONLY);

    type(container, "30 days!");   // growing it is still refused
    expect(field(container).value).toBe("30 day");

    type(container, "30");
    expect(field(container).value).toBe("30");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not crash on a Notice Period the API returned as a number", () => {
    expect(checkNoticePeriodInput(30 as unknown as string)).toEqual({ ok: true, value: "30" });
  });

  it("lets the user empty the field", () => {
    const { container } = render(<Form initial="30" />);
    type(container, "");

    expect(field(container).value).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
