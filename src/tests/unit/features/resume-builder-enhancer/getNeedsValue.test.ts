/**
 * What the app reads out of the apply error to know it must ask for numbers: one blank (409 needs_value) or several
 * blanks the server can name (422 multiple_blanks with blank_slots). Anything else is an ordinary error.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/modules/foundation/http/http", () => ({ default: {}, httpClient: {} }));

import { getNeedsValue } from "@/modules/candidate-features/enhancer/enhancerApi";

const failure = (status: number, details: Record<string, unknown>) =>
  Object.assign(new Error("failed"), { status, __raw: { error: { details } } });

const SLOTS = [
  { token: "n%", before: "interaction workflow improved by" },
  { token: "n+", before: "across" },
  { token: "n+", before: "across" },
];

describe("getNeedsValue", () => {
  it("one blank: 409 needs_value gives the text and no slots (the single-number pop-up)", () => {
    expect(getNeedsValue(failure(409, { error: "needs_value", text: ["Built APIs used by n+ users."] })))
      .toEqual({ blankText: "Built APIs used by n+ users." });
  });

  it("several blanks: 422 multiple_blanks with blank_slots gives the slots for the multi-number pop-up", () => {
    const result = getNeedsValue(failure(422, { error: "multiple_blanks", text: ["T n% n+ n+"], blank_slots: SLOTS }));
    expect(result).toEqual({ blankText: "T n% n+ n+", slots: SLOTS });
  });

  it("several blanks the server cannot name (no slots) is an ordinary error, shown as its message", () => {
    expect(getNeedsValue(failure(422, { error: "multiple_blanks", text: ["a n% b n+"] }))).toBeNull();
    expect(getNeedsValue(failure(422, { error: "multiple_blanks", text: ["a n% b n+"], blank_slots: [] }))).toBeNull();
  });

  it("is not fooled by other errors or other statuses", () => {
    expect(getNeedsValue(failure(422, { error: "invalid_placeholder_value" }))).toBeNull();
    expect(getNeedsValue(failure(500, { error: "multiple_blanks", blank_slots: SLOTS }))).toBeNull();
    expect(getNeedsValue(failure(409, { error: "apply_individually" }))).toBeNull();
    expect(getNeedsValue(new Error("boom"))).toBeNull();
    expect(getNeedsValue(null)).toBeNull();
  });

  it("drops slots that are malformed instead of showing a broken field", () => {
    const result = getNeedsValue(failure(422, {
      error: "multiple_blanks", text: ["x"],
      blank_slots: [{ token: "n%", before: "by" }, { nope: true }, { token: "n+", before: "for" }],
    }));
    expect(result?.slots).toEqual([{ token: "n%", before: "by" }, { token: "n+", before: "for" }]);
  });
});
