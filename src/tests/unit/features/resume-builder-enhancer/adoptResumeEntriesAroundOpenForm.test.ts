/**
 * An outside fix (an enhancer fix, a reload) that reaches the resume while an entry editor's form has data in it used to
 * be skipped, and the editor's next write-back (the next keystroke) put the old saved entries back over it. Now only the
 * form's own entries are protected and the rest is taken over.
 */
import { describe, it, expect } from "vitest";
import { adoptResumeEntriesAroundOpenForm as adopt } from "@/app/(resume)/builder/creation/_utils/adoptResumeEntries";
import { entriesWithEditingInPlace } from "@/app/(resume)/builder/creation/_utils/entryOrder";

type Entry = { id?: string; school: string; endDate?: string };
const a: Entry = { id: "e1", school: "A", endDate: "" };
const b: Entry = { id: "e2", school: "B", endDate: "" };
const typed: Entry = { school: "New College" };

describe("a new-entry form with data in it", () => {
  const written = [a, b, typed];

  it("takes over a fix to a saved entry and leaves the typed entry to the form", () => {
    const fixed = [a, { ...b, endDate: "2022" }, typed];
    expect(adopt([a, b], fixed, written, [typed], null)).toEqual([a, { ...b, endDate: "2022" }]);
  });

  it("takes over an entry the fix added before the typed one", () => {
    const added: Entry = { id: "e3", school: "C" };
    expect(adopt([a, b], [a, b, added, typed], written, [typed], null)).toEqual([a, b, added]);
  });

  it("keeps the saved list when nothing came from outside", () => {
    const saved = [a, b];
    expect(adopt(saved, written, written, [typed], null)).toBe(saved);
  });

  it("keeps the saved list when the resume's last entries are not the form's (cannot tell them apart)", () => {
    const saved = [a, b];
    expect(adopt(saved, [a, { ...b, endDate: "2022" }], written, [typed], null)).toBe(saved);
    expect(adopt(saved, [a, b, { school: "Other" }], written, [typed], null)).toBe(saved);
  });

  it("keeps the saved list before the editor wrote anything", () => {
    const saved = [a, b];
    expect(adopt(saved, [a, { ...b, endDate: "2022" }, typed], null, [typed], null)).toBe(saved);
  });
});

describe("an entry opened for editing", () => {
  const c: Entry = { id: "e3", school: "C", endDate: "" };
  const editing: Entry = { ...b, school: "B (renamed)" };

  it("editors that take the entry out of their list: the open slot is left to the form", () => {
    const saved = [a, c];                                                      // b is open in the form
    const written = entriesWithEditingInPlace(saved, [editing], 1);           // [a, editing, c]
    // the fix wrote an end year to c, and the server's copy of b came back as it was saved
    const fromResume = [a, b, { ...c, endDate: "2020" }];
    expect(adopt(saved, fromResume, written, [editing], 1)).toEqual([a, { ...c, endDate: "2020" }]);
  });

  it("Education keeps the opened entry in its list: it stays there, untouched", () => {
    const saved = [a, b, c];
    const written = [a, editing, c];
    const fromResume = [{ ...a, endDate: "2019" }, b, c];
    expect(adopt(saved, fromResume, written, [editing], 1, true)).toEqual([{ ...a, endDate: "2019" }, b, c]);
  });

  it("keeps the saved list when the entries were reordered from outside (the cut would take a saved entry)", () => {
    const saved = [a, c];
    const written = entriesWithEditingInPlace(saved, [editing], 1);           // [a, editing, c]
    expect(adopt(saved, [b, a, c], written, [editing], 1)).toBe(saved);
    expect(adopt([a, b, c], [b, a, c], [a, editing, c], [editing], 1, true)).toEqual([a, b, c]);
  });

  it("keeps the saved list when the form's slot holds an id-less entry that is not the form's", () => {
    const fresh: Entry = { school: "Fresh" };
    const saved = [a, c];
    const written = entriesWithEditingInPlace(saved, [fresh], 1);             // [a, fresh, c]
    expect(adopt(saved, [a, c, fresh], written, [fresh], 1)).toBe(saved);
  });

  it("keeps the saved list when an entry was added or removed from outside", () => {
    const saved = [a, c];
    const written = entriesWithEditingInPlace(saved, [editing], 1);
    expect(adopt(saved, [a, b], written, [editing], 1)).toBe(saved);
    expect(adopt(saved, [a, b, c, { school: "D" }], written, [editing], 1)).toBe(saved);
  });
});
