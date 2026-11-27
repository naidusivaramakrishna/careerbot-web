/**
 * Location is required in Personal Info, matching the form (marked "*",
 * `required: true`). A "location" field in any other section stays optional.
 */
import { describe, it, expect } from "vitest";
import { isFieldRequiredForSection } from "@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab";

describe("isFieldRequiredForSection (Location is required in Personal Info)", () => {
  it("requires Location in Personal Info", () => {
    expect(isFieldRequiredForSection("location", "Personal Info")).toBe(true);
  });

  it("requires it on blur too, where no section is open", () => {
    expect(isFieldRequiredForSection("location", null)).toBe(true);
  });

  it("keeps a location field in every other section optional", () => {
    expect(isFieldRequiredForSection("location", "Work Experience")).toBe(false);
    expect(isFieldRequiredForSection("location", "Education")).toBe(false);
  });

  it("still requires an ordinary non-optional field regardless of section", () => {
    expect(isFieldRequiredForSection("fullname", "Personal Info")).toBe(true);
    expect(isFieldRequiredForSection("company", "Work Experience")).toBe(true);
  });

  it("still treats other globally-optional fields as optional in Personal Info", () => {
    expect(isFieldRequiredForSection("linkedin url", "Personal Info")).toBe(false);
  });
});

describe("isFieldRequiredForSection (Location stays optional on an enhanced resume)", () => {
  // The ATS scan suggests "Missing location" and it must stay removable, so Save is never refused over it.
  it("does not require Location in Personal Info", () => {
    expect(isFieldRequiredForSection("location", "Personal Info", true)).toBe(false);
    expect(isFieldRequiredForSection("location", null, true)).toBe(false);
  });

  it("still requires the other Personal Info fields", () => {
    expect(isFieldRequiredForSection("fullname", "Personal Info", true)).toBe(true);
    expect(isFieldRequiredForSection("email", "Personal Info", true)).toBe(true);
    expect(isFieldRequiredForSection("phone", "Personal Info", true)).toBe(true);
  });

  it("defaults to a resume built here, where Location is required", () => {
    expect(isFieldRequiredForSection("location", "Personal Info")).toBe(true);
    expect(isFieldRequiredForSection("location", "Personal Info", false)).toBe(true);
  });
});

describe("isFieldRequiredForSection (notice_period_days and work_mode are optional)", () => {
  it("keeps notice_period_days optional in Personal Info", () => {
    expect(isFieldRequiredForSection("notice_period_days", "Personal Info")).toBe(false);
  });

  it("keeps work_mode optional in Personal Info", () => {
    expect(isFieldRequiredForSection("work_mode", "Personal Info")).toBe(false);
  });

  it("is case-insensitive for notice_period_days", () => {
    expect(isFieldRequiredForSection("Notice_Period_Days", "Personal Info")).toBe(false);
  });

  it("is case-insensitive for work_mode", () => {
    expect(isFieldRequiredForSection("Work_Mode", "Personal Info")).toBe(false);
  });
});
