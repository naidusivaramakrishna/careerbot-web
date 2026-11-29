/**
 * The points shown on an applied card: a single card gets the whole gain, a bulk apply shares it by what each card
 * announced (before, the gain was split equally, so a 0.8-point and a 3-point card both read the same number).
 */
import { describe, expect, it } from "vitest";

import { splitScoreGain } from "@/modules/candidate-features/resume-builder/creation/_utils/splitScoreGain";

const announced = (entries: Record<string, number>) => new Map(Object.entries(entries));

describe("splitScoreGain", () => {
  it("gives one card the whole gain", () => {
    expect(splitScoreGain(2.8, ["suggested_summary_0"], announced({ suggested_summary_0: 2.8 }))).toEqual({ suggested_summary_0: 2.8 });
  });

  it("shares a bulk apply by the points each card announced", () => {
    const shares = splitScoreGain(6.44, ["a", "b", "c"], announced({ a: 0.78, b: 2.66, c: 3 }));
    expect(shares).toEqual({ a: 0.8, b: 2.7, c: 3 });
  });

  it("shares equally when any card announced nothing", () => {
    expect(splitScoreGain(3, ["a", "b"], announced({ a: 2 }))).toEqual({ a: 1.5, b: 1.5 });
    expect(splitScoreGain(3, ["a", "b"], announced({}))).toEqual({ a: 1.5, b: 1.5 });
  });

  it("pays nothing for a score that did not rise", () => {
    expect(splitScoreGain(0, ["a"], announced({ a: 1 }))).toEqual({});
    expect(splitScoreGain(-1.7, ["a"], announced({ a: 1 }))).toEqual({});
  });

  it("returns nothing when no card was fixed", () => {
    expect(splitScoreGain(2, [], announced({}))).toEqual({});
  });
});
