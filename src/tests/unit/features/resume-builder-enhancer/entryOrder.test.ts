/**
 * An entry open in its editor goes back where it came from in the list the section writes to the
 * resume. Appending it moved it to the end, which shifted the position-based ATS suggestion ids.
 */
import { describe, it, expect } from "vitest";
import { entriesWithEditingInPlace } from "@/modules/candidate-features/resume-builder/creation/_utils/entryOrder";

describe("entriesWithEditingInPlace", () => {
  const saved = ["B", "C", "D"]; // "A" (index 0) is open in the editor

  it("puts the open entry back at the index it was taken from", () => {
    expect(entriesWithEditingInPlace(saved, ["A*"], 0)).toEqual(["A*", "B", "C", "D"]);
    expect(entriesWithEditingInPlace(saved, ["C*"], 2)).toEqual(["B", "C", "C*", "D"]);
  });

  it("puts it last when it was the last entry", () => {
    expect(entriesWithEditingInPlace(["A", "B"], ["C*"], 2)).toEqual(["A", "B", "C*"]);
  });

  it("appends a new entry (no original index)", () => {
    expect(entriesWithEditingInPlace(saved, ["E"], null)).toEqual(["B", "C", "D", "E"]);
  });

  it("clamps an index past the end instead of dropping the entry", () => {
    expect(entriesWithEditingInPlace(["A"], ["X"], 9)).toEqual(["A", "X"]);
  });

  it("returns just the saved entries when nothing is open", () => {
    expect(entriesWithEditingInPlace(saved, [], 1)).toEqual(["B", "C", "D"]);
  });

  it("does not modify its inputs", () => {
    const s = ["B"]; const e = ["A*"];
    entriesWithEditingInPlace(s, e, 0);
    expect(s).toEqual(["B"]);
    expect(e).toEqual(["A*"]);
  });
});
