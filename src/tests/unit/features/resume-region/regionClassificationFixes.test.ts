/**
 * PR #519 ai-review (8808f413) fixes for region-specific templates and the UK
 * "Classification" score type:
 *  - P2 regionFromPhone: +1 numbers fell through to India.
 *  - P2 Education: switching Classification "2:1" to CGPA/GPA/Percentage/Marks
 *    kept "2:1", and parseFloat("2:1") === 2 let it pass validation (the
 *    documented parseFloat tolerance of other stored values is kept).
 *  - P1 the shared score contracts (mappers, persistence) dropped Classification
 *    on reload, so a saved "2:1" came back with no score type.
 *  - P2 (regrade) the government/compact table cells printed "2:1 Classification".
 */
import { describe, it, expect, vi } from "vitest";

const { mockPost, mockPatch } = vi.hoisted(() => ({ mockPost: vi.fn(), mockPatch: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({
  httpClient: { post: (...a: unknown[]) => mockPost(...a), patch: (...a: unknown[]) => mockPatch(...a), get: vi.fn(), defaults: {} },
  default: { post: (...a: unknown[]) => mockPost(...a), patch: (...a: unknown[]) => mockPatch(...a), get: vi.fn(), defaults: {} },
}));
vi.mock("@/modules/candidate-features/profile/userApi", () => ({ getProfile: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { regionFromPhone } from "@/modules/candidate-features/resume-core/resumeRegion";
import { convertScoreValue, validateScoreValue } from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Education";
import { formatEducationScoreCell } from "@/modules/candidate-features/resume-builder/templates/_utils/educationScoreCell";
import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/resumeMappers";
import { normalizeEducationForBuilder, prepareEducationForPersistence } from "@/modules/candidate-features/profile/educationPersistence";

describe("regionFromPhone", () => {
  it.each([
    ["+91 98765 43210", "india"],
    ["+44 20 7946 0958", "uk"],
    ["+1 (212) 555-0100", "us"],
    ["+1-415-555-0100", "us"],
    ["+61 2 9999 9999", "india"],
    ["", "india"],
    [undefined, "india"],
  ])("%s -> %s", (phone, region) => {
    expect(regionFromPhone(phone as string | undefined)).toBe(region);
  });
});

describe("Classification score type in the editor", () => {
  it.each(["CGPA", "GPA", "Percentage", "Marks"] as const)(
    "switching Classification 2:1 to %s clears the value instead of keeping 2:1",
    (toType) => {
      expect(convertScoreValue("2:1", "Classification", toType)).toBe("");
    },
  );

  it("switching a number into Classification starts empty (no 80.75 left as a classification)", () => {
    expect(convertScoreValue("8.5", "CGPA", "Classification")).toBe("");
  });

  it("keeps a value that is already a valid classification", () => {
    expect(convertScoreValue("2:1", undefined, "Classification")).toBe("2:1");
  });

  it.each(["CGPA", "GPA", "Percentage", "Marks"] as const)("rejects a leftover 2:1 as a %s score", (type) => {
    expect(validateScoreValue("2:1", type)).toBe(`Score must be a number for ${type}`);
    expect(validateScoreValue("2:2", type)).toBe(`Score must be a number for ${type}`);
  });

  it("still accepts plain numbers and a % suffix (control)", () => {
    expect(validateScoreValue("8.5", "CGPA")).toBeNull();
    expect(validateScoreValue("3.6", "GPA")).toBeNull();
    expect(validateScoreValue("85%", "Percentage")).toBeNull();
    expect(convertScoreValue("8", "CGPA", "Percentage")).toBe("76");
    // parseFloat's documented tolerance of stored values such as "8.5/10" is kept.
    expect(validateScoreValue("8.5/10", "CGPA")).toBeNull();
    expect(validateScoreValue("450/500", "Marks")).toBeNull();
  });

  it("validates classifications against the UK list", () => {
    expect(validateScoreValue("2:1", "Classification")).toBeNull();
    expect(validateScoreValue("2:3", "Classification")).toMatch(/Choose one of/);
  });
});

describe("Classification survives the shared score contracts", () => {
  const saved = { id: "edu-1", school: "Example University", degree: "BSc", scoreType: "Classification", scoreValue: "2:1" };

  it("the reload mapper keeps the type", () => {
    const [edu] = mapParserOutputToBuilderData({ education: [saved] }).education!;
    expect(edu).toMatchObject({ scoreType: "Classification", scoreValue: "2:1" });
  });

  it("the persistence projection keeps the type", () => {
    expect(normalizeEducationForBuilder([{ ...saved }])[0]).toMatchObject({ scoreType: "Classification", scoreValue: "2:1" });
    expect(prepareEducationForPersistence([{ ...saved }])[0]).toMatchObject({ scoreType: "Classification", scoreValue: "2:1" });
  });

  it("a numeric type is unchanged (control)", () => {
    const [edu] = mapParserOutputToBuilderData({ education: [{ ...saved, scoreType: "CGPA", scoreValue: "8.5" }] }).education!;
    expect(edu).toMatchObject({ scoreType: "CGPA", scoreValue: "8.5" });
  });
});

describe("table score cell", () => {
  it("prints a classification as Classification: 2:1", () => {
    expect(formatEducationScoreCell("2:1", "Classification")).toBe("Classification: 2:1");
  });

  it("keeps the other formats (control)", () => {
    expect(formatEducationScoreCell("85", "Percentage")).toBe("85%");
    expect(formatEducationScoreCell("8.5", "CGPA")).toBe("8.5 CGPA");
    expect(formatEducationScoreCell("8.5", undefined)).toBe("8.5");
    expect(formatEducationScoreCell("", "CGPA")).toBe("");
  });
});

