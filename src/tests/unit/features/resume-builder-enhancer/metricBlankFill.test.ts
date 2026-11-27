/** Filling the blanks of a resume-enhancer suggestion card with the number the user typed. */
import { describe, it, expect } from "vitest";
import { fillMetricBlank, fillMetricBlanks, findMetricBlanks } from "@/modules/candidate-features/resume-builder/creation/_utils/metricBlank";

describe("fillMetricBlank", () => {
  it("writes the number into every blank and leaves the rest alone", () => {
    expect(fillMetricBlank("across n+ tasks, n% faster, saved $n; O(n log n)", "12"))
      .toBe("across 12+ tasks, 12% faster, saved $12; O(n log n)");
  });

  it("is not confused by a number that looks like a replacement pattern", () => {
    expect(fillMetricBlank("up by n%", "1")).toBe("up by 1%");
    expect(fillMetricBlank("saved $n", "20")).toBe("saved $20");
  });

  it("fills a bare n used as a count, after across / to / for / in and before a plain word", () => {
    expect(fillMetricBlank("built it across n projects using React", "12")).toBe("built it across 12 projects using React");
    expect(fillMetricBlank("Across n website features", "5")).toBe("Across 5 website features");
    expect(fillMetricBlank("Contributed to n small web app tasks", "7")).toBe("Contributed to 7 small web app tasks");
  });

  it("leaves maths and other uses of n alone", () => {
    for (const text of ["sorts in O(n log n) time", "for n and m inputs", "a value of N things", "runs in n squared steps"]) {
      expect(fillMetricBlank(text, "12")).toBe(text);
    }
  });
});

describe("findMetricBlanks (the blanks of a text, in reading order, repeats kept)", () => {
  it("lists every blank with its token", () => {
    expect(findMetricBlanks("Cut costs by n% for n+ users across n+ projects").map((b) => b.token)).toEqual(["n%", "n+", "n+"]);
  });

  it("puts a bare count in its place among the others, not after them", () => {
    expect(findMetricBlanks("Served n+ users across n projects at $n").map((b) => b.token)).toEqual(["n+", "n", "$n"]);
  });

  it("finds none in maths or plain text", () => {
    expect(findMetricBlanks("sorts in O(n log n) time for n and m inputs")).toEqual([]);
  });
});

describe("fillMetricBlanks (one number for each blank)", () => {
  it("writes each number into its own blank, in order", () => {
    expect(fillMetricBlanks("Cut costs by n% for n+ users across n+ projects", ["20", "5000", "3"]))
      .toBe("Cut costs by 20% for 5000+ users across 3+ projects");
  });

  it("handles a bare count and a dollar blank among the others", () => {
    expect(fillMetricBlanks("Served n+ users across n projects at $n", ["9", "4", "12"]))
      .toBe("Served 9+ users across 4 projects at $12");
  });

  it("leaves a blank it has no number for, and ignores spare numbers", () => {
    expect(fillMetricBlanks("by n% for n+ users", ["20"])).toBe("by 20% for n+ users");
    expect(fillMetricBlanks("by n%", ["20", "5"])).toBe("by 20%");
  });

  it("is the same as fillMetricBlank when every blank gets the same number", () => {
    const text = "across n+ tasks, n% faster, saved $n";
    expect(fillMetricBlanks(text, ["12", "12", "12"])).toBe(fillMetricBlank(text, "12"));
  });

  it("is not confused by dollar signs in a number's neighbours", () => {
    expect(fillMetricBlanks("saved $n then n%", ["1", "2"])).toBe("saved $1 then 2%");
  });
});
