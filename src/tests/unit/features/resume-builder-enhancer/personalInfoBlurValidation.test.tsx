/**
 * Leaving a Personal Info field must only flag the fields Save also requires. The on-blur check
 * used to keep its own, older optional-field list, so Notice Period and Work Type turned red
 * ("This field is required") when left empty even though they have no asterisk and Save accepts
 * them blank. Location is the opposite: it is marked "*", so blur and Save both require it.
 */
import React, { useState } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

let domain: string | undefined;
let source = "builder";
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/activeTemplateDomain", () => ({
  getActiveTemplateDomain: () => domain,
  getAccountEmail: () => null,
  useAccountEmail: () => null,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({
    resumeData: { personalInfo: {}, resume_id: "r1" },
    setResumeData: vi.fn(),
    resumeSource: source,
  }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));

import PersonalInfo from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/PersonalInfo";
import {
  blurValidationError,
  isFormFieldRequired,
  noticePeriodSaveError,
} from "@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab";

const REQUIRED = "This field is required";

beforeEach(() => {
  domain = undefined;
  source = "builder";
});
afterEach(cleanup);

describe("blurValidationError", () => {
  it.each([["notice_period_days"], ["work_mode"], ["linkedinUrl"], ["githubUrl"], ["portfolioUrl"]])(
    "does not flag an empty %s",
    (key) => {
      expect(blurValidationError(key, "")).toBeNull();
      expect(blurValidationError(key, "   ")).toBeNull();
    },
  );

  it.each([["fullname"], ["email"], ["phone"], ["location"]])("flags an empty %s", (key) => {
    expect(blurValidationError(key, "")).toBe(REQUIRED);
    expect(blurValidationError(key, "  ")).toBe(REQUIRED);
  });

  it("agrees with the rule Save uses for every Personal Info field outside a domain template", () => {
    const keys = [
      "fullname", "email", "phone", "countryCode", "location",
      "linkedinUrl", "githubUrl", "portfolioUrl", "notice_period_days", "work_mode",
    ];
    for (const key of keys) {
      expect(blurValidationError(key, "") === REQUIRED, key).toBe(isFormFieldRequired(key));
    }
  });

  it("does not flag an empty Location on an enhanced resume, but still flags the other required fields", () => {
    expect(blurValidationError("location", "", true)).toBeNull();
    expect(blurValidationError("location", "  ", true)).toBeNull();
    expect(blurValidationError("fullname", "", true)).toBe(REQUIRED);
    expect(blurValidationError("phone", "", true)).toBe(REQUIRED);
  });

  it("requires a domain field only when the template's domain asks for it", () => {
    expect(blurValidationError("dateOfBirth", "")).toBeNull();

    domain = "government_standard";
    expect(blurValidationError("dateOfBirth", "")).toBe(REQUIRED);

    domain = "healthcare";
    expect(blurValidationError("dateOfBirth", "")).toBeNull();
    expect(blurValidationError("medicalRegNo", "")).toBe(REQUIRED);
  });

  it("keeps the URL checks", () => {
    expect(blurValidationError("linkedinUrl", "linkedin.com/in/x")).toMatch(/must start with http/);
    expect(blurValidationError("linkedinUrl", "https://example.com/x")).toMatch(/linkedin\.com address/);
    expect(blurValidationError("linkedinUrl", "https://linkedin.com/in/x")).toBeNull();
    expect(blurValidationError("githubUrl", "https://example.com")).toMatch(/github\.com address/);
    expect(blurValidationError("portfolioUrl", "me.dev")).toMatch(/must start with http/);
    expect(blurValidationError("portfolioUrl", "https://me.dev")).toBeNull();
  });

  // Save marks each field in its error list through this check: a loaded "30 days" must stay marked, not be cleared.
  it("flags a Notice Period loaded with the resume that the API would refuse (422)", () => {
    expect(blurValidationError("notice_period_days", "30 days")).toMatch(/digits only/i);
    expect(blurValidationError("notice_period_days", "400")).toMatch(/at most 365 days/i);
    expect(blurValidationError("notice_period_days", "30")).toBeNull();
    expect(blurValidationError("notice_period_days", 30 as unknown as string)).toBeNull();   // the API can send a number
  });
});

describe("noticePeriodSaveError (Personal Info's Save check)", () => {
  it("blocks Save for a loaded Notice Period like \"30 days\" or one above 365, with the reason", () => {
    expect(noticePeriodSaveError({ notice_period_days: "30 days" })).toMatch(/digits only/i);
    expect(noticePeriodSaveError({ notice_period_days: "1 month" })).toMatch(/digits only/i);
    expect(noticePeriodSaveError({ notice_period_days: "400" })).toMatch(/at most 365 days/i);
  });

  it("lets Save through for an empty or whole-day Notice Period", () => {
    expect(noticePeriodSaveError({})).toBeNull();
    expect(noticePeriodSaveError({ notice_period_days: "" })).toBeNull();
    expect(noticePeriodSaveError({ notice_period_days: "30" })).toBeNull();
    expect(noticePeriodSaveError({ notice_period_days: "0" })).toBeNull();
    expect(noticePeriodSaveError({ notice_period_days: "365" })).toBeNull();
  });
});

describe("Personal Info: leaving an optional field empty", () => {
  const Form = () => {
    const [formData, setFormData] = useState<Record<string, string>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});
    return (
      <PersonalInfo
        formData={formData}
        errors={errors}
        onChange={(key, value) => setFormData((prev) => ({ ...prev, [key]: value }))}
        onBlur={(key, value) =>
          setErrors((prev) => {
            const next = { ...prev };
            const error = blurValidationError(key, value, source === "enhanced");
            if (error) next[key] = error;
            else delete next[key];
            return next;
          })
        }
      />
    );
  };

  /** The input/select under a label, found by its text. */
  const fieldOf = (container: HTMLElement, labelText: string) => {
    const label = Array.from(container.querySelectorAll("label")).find(
      (l) => l.textContent!.replace("*", "").trim() === labelText,
    );
    if (!label) throw new Error(`no label "${labelText}"`);
    return label.parentElement!.querySelector("input, select") as HTMLInputElement | HTMLSelectElement;
  };

  const focusAndLeave = (field: HTMLElement) => {
    fireEvent.focus(field);
    fireEvent.blur(field);
  };

  it.each([["Notice Period (Days)"], ["Work Type"]])(
    "shows no error when %s is left empty",
    (label) => {
      const { container } = render(<Form />);
      const field = fieldOf(container, label);

      focusAndLeave(field);

      expect(field.className).not.toContain("border-red-500");
      expect(screen.queryByText(REQUIRED)).toBeNull();
    },
  );

  it("still flags an empty Full Name, the marked-required field", () => {
    const { container } = render(<Form />);
    const field = fieldOf(container, "Full Name");

    focusAndLeave(field);

    expect(field.className).toContain("border-red-500");
    expect(screen.getAllByText(REQUIRED)).toHaveLength(1);
  });

  it("marks Location with an asterisk and flags it when left empty", () => {
    const { container } = render(<Form />);
    const label = Array.from(container.querySelectorAll("label")).find((l) => l.textContent!.replace("*", "").trim() === "Location")!;
    expect(label.querySelector("span.text-red-500")?.textContent).toBe("*");

    const field = fieldOf(container, "Location");
    focusAndLeave(field);
    expect(field.className).toContain("border-red-500");
    expect(screen.getAllByText(REQUIRED)).toHaveLength(1);
  });

  it("leaves Location optional on an enhanced resume: no asterisk, no error when left empty", () => {
    source = "enhanced";
    const { container } = render(<Form />);
    const label = Array.from(container.querySelectorAll("label")).find((l) => l.textContent!.replace("*", "").trim() === "Location")!;
    expect(label.querySelector("span.text-red-500")).toBeNull();

    const field = fieldOf(container, "Location");
    focusAndLeave(field);
    expect(field.className).not.toContain("border-red-500");
    expect(screen.queryByText(REQUIRED)).toBeNull();
  });

  it("flags only the required fields after tabbing through the optional ones too", () => {
    const { container } = render(<Form />);
    for (const label of ["Full Name", "Location", "Notice Period (Days)", "Work Type"]) {
      focusAndLeave(fieldOf(container, label));
    }
    expect(screen.getAllByText(REQUIRED)).toHaveLength(2);   // Full Name and Location
  });
});
