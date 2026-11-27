/**
 * An outside fix (an enhancer fix, a reload) that reaches the resume while an entry editor's form has data in it used to
 * be skipped, and the editor's next write-back (the next keystroke) put the old saved entries back over it. Now only the
 * form's own entries are protected and the rest is taken over.
 */
import { describe, it, expect } from "vitest";
import { adoptResumeEntriesAroundOpenForm as around, formHasDraft, mergeEdits } from "@/modules/candidate-features/resume-builder/creation/_utils/adoptResumeEntries";
import { entriesWithEditingInPlace } from "@/modules/candidate-features/resume-builder/creation/_utils/entryOrder";

type Entry = { id?: string; school: string; endDate?: string };
type Listed = (entries: Entry[]) => Entry[];
/** The saved list the editor keeps; `openAt` is where its form goes (the answer's openIndex). */
const adopt = (saved: Entry[], fromResume: Entry[], written: Entry[] | null, open: Entry[], openIndex: number | null, keepsOriginal = false, listed?: Listed) =>
  around(saved, fromResume, written, open, openIndex, keepsOriginal, listed).saved;
const openAt = (saved: Entry[], fromResume: Entry[], written: Entry[] | null, open: Entry[], openIndex: number | null, keepsOriginal = false, listed?: Listed) =>
  around(saved, fromResume, written, open, openIndex, keepsOriginal, listed).openIndex;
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

  it("a reorder from outside: the form's entry is found by its id (never a saved entry cut) and the form moves with it", () => {
    const saved = [a, c];
    const written = entriesWithEditingInPlace(saved, [editing], 1);           // [a, editing, c]
    expect(adopt(saved, [b, a, c], written, [editing], 1)).toBe(saved);
    expect(openAt(saved, [b, a, c], written, [editing], 1)).toBe(0);
    expect(adopt([a, b, c], [b, a, c], [a, editing, c], [editing], 1, true)).toEqual([b, a, c]);
    expect(openAt([a, b, c], [b, a, c], [a, editing, c], [editing], 1, true)).toBe(0);
  });

  it("keeps the saved list when the form's slot holds an id-less entry that is not the form's", () => {
    const fresh: Entry = { school: "Fresh" };
    const saved = [a, c];
    const written = entriesWithEditingInPlace(saved, [fresh], 1);             // [a, fresh, c]
    expect(adopt(saved, [a, c, fresh], written, [fresh], 1)).toBe(saved);
  });

  it("takes over an entry added or removed from outside; the open entry stays with the form", () => {
    const saved = [a, c];
    const written = entriesWithEditingInPlace(saved, [editing], 1);            // [a, editing, c]
    const d: Entry = { id: "e4", school: "D" };
    // an enhancer fix adds D and writes an end year to c
    expect(adopt(saved, [a, editing, { ...c, endDate: "2020" }, d], written, [editing], 1)).toEqual([a, { ...c, endDate: "2020" }, d]);
    // the server's list no longer has c (the server's copy of b, by id, is the form's entry)
    expect(adopt(saved, [a, b], written, [editing], 1)).toEqual([a]);
    // an entry added in front of the open one: found by its id one place further on, and the form moves with it
    expect(adopt(saved, [d, a, b, c], written, [editing], 1)).toEqual([d, a, c]);
    expect(openAt(saved, [d, a, b, c], written, [editing], 1)).toBe(2);
    expect(entriesWithEditingInPlace([d, a, c], [editing], 2).map((e) => e.id)).toEqual(["e4", "e1", "e2", "e3"]);
    // nothing taken over: the form stays where it is
    expect(openAt(saved, written, written, [editing], 1)).toBe(1);
  });

  it("Education: an entry added from outside is taken over and the opened entry stays at its index", () => {
    const d: Entry = { id: "e4", school: "D" };
    expect(adopt([a, b, c], [a, editing, { ...c, endDate: "2020" }, d], [a, editing, c], [editing], 1, true))
      .toEqual([a, b, { ...c, endDate: "2020" }, d]);
    // an entry added in front: the opened entry stays where the form is in the resume's list
    expect(adopt([a, b, c], [d, a, editing, c], [a, editing, c], [editing], 1, true)).toEqual([d, a, b, c]);
    expect(openAt([a, b, c], [d, a, editing, c], [a, editing, c], [editing], 1, true)).toBe(2);
  });

  it("Education: an outside removal in front of the opened entry is taken over, and the form moves with its entry", () => {
    const atEnd: Entry = { ...b, school: "B (renamed)" };
    expect(adopt([a, c, b], [atEnd], [a, c, atEnd], [atEnd], 2, true)).toEqual([b]);
    expect(openAt([a, c, b], [atEnd], [a, c, atEnd], [atEnd], 2, true)).toBe(0);
  });

  it("keeps the saved list when one of two identical id-less entries was removed from outside (which one is unknown)", () => {
    const twin: Entry = { school: "Twin" };
    const y: Entry = { id: "e5", school: "Y" };
    const saved = [twin, y];                                                   // the first twin is open in the form
    const written = entriesWithEditingInPlace(saved, [twin], 0);              // [twin, twin, y]
    expect(adopt(saved, [twin, { ...y, endDate: "2020" }], written, [twin], 0)).toBe(saved);
    // a new form identical to a saved id-less entry, and the resume lost one copy
    expect(adopt([twin], [twin, { school: "Twin!" }], [twin, twin], [twin], null)).toEqual([twin]);
  });

  it("finds an id-less entry the sync moved out of the form's slot", () => {
    const fresh: Entry = { school: "Fresh" };
    const saved = [a, c];
    const written = entriesWithEditingInPlace(saved, [fresh], 1);             // [a, fresh, c]
    expect(adopt(saved, [a, { ...c, endDate: "2020" }, fresh], written, [fresh], 1)).toEqual([a, { ...c, endDate: "2020" }]);
  });

  it("keeps the saved list when the edited id-less entry is in the list twice (cannot tell which is the form's)", () => {
    const fresh: Entry = { school: "Fresh" };
    const saved = [a, c];
    expect(adopt(saved, [fresh, a, { ...c, endDate: "2020" }, fresh], [a, fresh, c], [fresh], 1)).toBe(saved);
  });
});

describe("a new-entry form whose entry is identical to an id-less saved entry (Education drops repeated entries)", () => {
  const listed = (entries: Entry[]) => entries.filter((entry, index) => entries.findIndex((other) => JSON.stringify(other) === JSON.stringify(entry)) === index);
  const idless: Entry = { school: "Same College", endDate: "" };
  const same: Entry = { school: "Same College", endDate: "" };

  it("keeps the saved entry: the form's copy is cut, not the saved one", () => {
    const saved = [a, idless];
    const written = [a, idless, same];
    expect(adopt(saved, written, written, [same], null, false, listed)).toBe(saved);
  });

  it("still takes over a fix to another entry", () => {
    const saved = [a, idless];
    expect(adopt(saved, [{ ...a, endDate: "2019" }, idless, same], [a, idless, same], [same], null, false, listed))
      .toEqual([{ ...a, endDate: "2019" }, idless]);
  });

  it("Education: the opened entry goes back before repeated entries are dropped (it keeps its index)", () => {
    const t: Entry = { school: "Twin" };
    const t2: Entry = { id: "e6", school: "T2" };
    const typed2: Entry = { school: "Twin (typed)" };
    const result = around([t, t2, t], [t, { ...t2, endDate: "2021" }, typed2], [t, t2, typed2], [typed2], 2, true, listed);
    expect(result.saved).toEqual([t, { ...t2, endDate: "2021" }, t]);
    expect(result.openIndex).toBe(2);
  });

  it("Education: repeated entries elsewhere do not stop the takeover, and the form's index counts only listed entries", () => {
    const t: Entry = { school: "Twin" };
    const e: Entry = { id: "e7", school: "E" };
    const typedE: Entry = { ...e, school: "E (typed)" };
    const g: Entry = { id: "e8", school: "G", endDate: "" };
    // the resume holds the twin twice in front of the open entry; Education lists it once
    const result = around([t, e, g], [t, t, typedE, { ...g, endDate: "2020" }], [t, typedE, g], [typedE], 1, true, listed);
    expect(result.saved).toEqual([t, e, { ...g, endDate: "2020" }]);
    expect(result.openIndex).toBe(1);
  });

  it("an opened entry with an id is found by its id only (another entry with the same content is not the form's)", () => {
    const x5: Entry = { id: "e5", school: "X" };
    const x9: Entry = { id: "e9", school: "X" };
    const y: Entry = { id: "e10", school: "Y" };
    const result = around([x9, y], [y, x9, x5], [x5, x9, y], [x5], 0);
    expect(result.saved).toEqual([y, x9]);
    expect(result.openIndex).toBe(2);
  });

  it("takes over the id a sync gave to a saved twin of the new form's entry", () => {
    const twin: Entry = { school: "Twin" };
    expect(adopt([twin], [{ ...twin, id: "e11" }, twin], [twin, twin], [twin], null)).toEqual([{ ...twin, id: "e11" }]);
  });

  it("an opened entry whose fields were all cleared stays where it is", () => {
    const saved = [a, b];
    expect(openAt(saved, [b], [a, b], [], 2)).toBe(2);
    expect(openAt(saved, [a, { ...b, endDate: "2020" }], [a, b], [], 1)).toBe(1);
  });

  it("control: with the list deduplicated before the cut, the fix to another entry cannot be taken over", () => {
    const saved = [a, idless];
    expect(adopt(saved, listed([{ ...a, endDate: "2019" }, idless, same]), [a, idless, same], [same], null)).toBe(saved);
  });
});

// A server reload (AI fix) leaves an editor mounted only while its form has unsaved input (useModalMountVersion).
describe("formHasDraft and mergeEdits (a server reload while the form is open)", () => {
  const empty: Entry = { school: "" };
  const listed: Entry[] = [{ id: "e1", school: "One" }];
  it("a new entry's form is a draft once anything is typed in it", () => {
    expect(formHasDraft([empty], null, empty, listed)).toBe(false);
    expect(formHasDraft([{ school: "New" }], null, empty, listed)).toBe(true);
    expect(formHasDraft([], null, empty, listed)).toBe(false);
  });
  it("an opened entry is a draft once it differs from what was opened, with or without an id, cleared or not", () => {
    const opened = { id: "e1", school: "Old" };
    expect(formHasDraft<Entry>([opened], opened, empty, listed)).toBe(false);
    expect(formHasDraft<Entry>([{ ...opened, school: "Typed" }], opened, empty, listed)).toBe(true);
    expect(formHasDraft<Entry>([{ ...opened, school: "" }], opened, empty, listed)).toBe(true);
    expect(formHasDraft<Entry>([{ school: "Typed" }], { school: "Old" }, empty, listed)).toBe(true);
    // opened and untouched, but the server never had it
    expect(formHasDraft<Entry>([{ school: "Old" }], { school: "Old" }, empty, listed)).toBe(true);
  });
  it("a listed entry the server never had (no id) is unsaved input too, even with no form open", () => {
    expect(formHasDraft<Entry>([], null, empty, [...listed, { school: "Added, not saved" }])).toBe(true);
  });
  it("mergeEdits keeps the typed fields and takes the server's value for the rest", () => {
    const base = { id: "e1", school: "Old", endDate: "" };
    expect(mergeEdits(base, { ...base, school: "Typed" }, { ...base, endDate: "2022" })).toEqual({ id: "e1", school: "Typed", endDate: "2022" });
    // a field both changed: the user's typing wins
    expect(mergeEdits(base, { ...base, school: "Typed" }, { ...base, school: "Fixed" }).school).toBe("Typed");
  });
});

describe("adoptResumeEntriesAroundOpenForm after a server reload", () => {
  const e1: Entry = { id: "e1", school: "One" };
  it("keeps a saved entry the server never had (no id) next to the server's entries and the new entry's form", () => {
    const card: Entry = { school: "Added, not saved" };
    const draft: Entry = { school: "Typing" };
    const next = around([e1, card], [{ ...e1, endDate: "2022" }], [e1, card, draft], [draft], null, false, undefined, true);
    expect(next.saved).toEqual([{ ...e1, endDate: "2022" }, card]);
    expect(next.openIndex).toBeNull();
  });
  it("control: without the reload the same lists keep the editor's saved entries (the form is not found)", () => {
    const card: Entry = { school: "Added, not saved" };
    const draft: Entry = { school: "Typing" };
    const saved = [e1, card];
    expect(around(saved, [{ ...e1, endDate: "2022" }], [e1, card, draft], [draft], null).saved).toBe(saved);
  });
});

describe("adoptResumeEntriesAroundOpenForm after a server reload: an opened entry it cannot find", () => {
  const e1: Entry = { id: "e1", school: "One" };
  const e2: Entry = { id: "e2", school: "Two" };
  it("an opened entry whose fields were all cleared is found by its id: it stays open, the server's copy is not listed twice", () => {
    // saved without the opened e2 (the non-Education editors take it out while it is open); the form has no data
    const next = around([e1], [{ ...e1, endDate: "2022" }, { ...e2, endDate: "2023" }], [e1], [], 1, false, undefined, true, "e2");
    expect(next.openedRemoved).toBeFalsy();
    expect(next.openIndex).toBe(1);
    expect(next.opened).toEqual({ ...e2, endDate: "2023" });
    expect(next.saved).toEqual([{ ...e1, endDate: "2022" }]);
  });
  it("a cleared opened entry found by its id moves to its place in the server's list", () => {
    // the server added e0 in front: the opened e2 is now third
    const e0: Entry = { id: "e0", school: "Zero" };
    const next = around([e1], [e0, e1, e2], [e1], [], 1, false, undefined, true, "e2");
    expect(next.openIndex).toBe(2);
    expect(next.saved).toEqual([e0, e1]);
  });
  it("a cleared opened entry the server no longer has is handled as removed", () => {
    const next = around([e1], [{ ...e1, endDate: "2022" }], [e1], [], 1, false, undefined, true, "e2");
    expect(next.openedRemoved).toBe(true);
    expect(next.openIndex).toBeNull();
    expect(next.saved).toEqual([{ ...e1, endDate: "2022" }]);
  });
  it("Education (keepsOriginal): an id-less opened entry the server cannot have stays opened, kept once, after the server's entries", () => {
    const idless: Entry = { school: "Local" };
    const typed: Entry = { school: "Local, edited" };
    const next = around([e1, idless], [e1], [e1, typed], [typed], 1, true, undefined, true);
    expect(next.openedRemoved).toBeFalsy();
    expect(next.openIndex).toBe(1);
    expect(next.saved).toEqual([e1, idless]);
  });
  it("an id-less opened entry (typed, unchanged or cleared) is not handled as removed: Back can still put it back", () => {
    const idless: Entry = { school: "Local" };
    const fixed = { ...e1, endDate: "2022" };
    for (const [written, open] of [[[e1, idless], [idless]], [[e1, { school: "Local, edited" }], [{ school: "Local, edited" }]], [[e1], []]] as Entry[][][]) {
      const next = around([e1], [fixed], written, open, 1, false, undefined, true);
      expect(next.openedRemoved).toBeFalsy();
      expect(next.openIndex).toBe(1);
      expect(next.saved).toEqual([fixed]);
    }
  });
  it("an id-less opened entry keeps its place among the other entries the server never had", () => {
    const [localA, localB]: Entry[] = [{ school: "Local A" }, { school: "Local B" }];
    const fixed = { ...e1, endDate: "2022" };
    // [e1, localA, localB] with localB open: the non-Education editors list [e1, localA] while it is open
    const next = around([e1, localA], [fixed], [e1, localA, localB], [localB], 2, false, undefined, true);
    expect(next.openIndex).toBe(2);
    expect(next.saved).toEqual([fixed, localA]);
    expect(entriesWithEditingInPlace(next.saved, [localB], next.openIndex)).toEqual([fixed, localA, localB]);
    // Education keeps the opened entry in its list
    const edu = around([e1, localA, localB], [fixed], [e1, localA, localB], [localB], 2, true, undefined, true);
    expect(edu.openIndex).toBe(2);
    expect(edu.saved).toEqual([fixed, localA, localB]);
    // opened in front of another id-less entry
    const first = around([e1, localB], [fixed], [e1, localA, localB], [localA], 1, false, undefined, true);
    expect(first.openIndex).toBe(1);
    expect(first.saved).toEqual([fixed, localB]);
  });
  it("an id-less opened entry the server's copy holds under an id (saved before the id came back) is handled as removed, as before", () => {
    const local: Entry = { school: "Local" };
    const onServer: Entry = { id: "e9", school: "Local" };
    // unchanged and typed form: the entry as opened is the server's entry
    expect(around([e1], [e1, onServer], [e1, local], [local], 1, false, undefined, true, undefined, local).openedRemoved).toBe(true);
    const typedForm: Entry = { school: "Local, edited" };
    expect(around([e1], [e1, onServer], [e1, typedForm], [typedForm], 1, false, undefined, true, undefined, local).openedRemoved).toBe(true);
    // control: the same typed form whose original the server does not have stays opened
    expect(around([e1], [e1], [e1, typedForm], [typedForm], 1, false, undefined, true, undefined, local).openedRemoved).toBeFalsy();
    // control: typing the form into another server entry's content does not make it that entry
    const asE1: Entry = { school: "One" };
    const next = around([e1], [e1], [e1, asE1], [asE1], 1, false, undefined, true, undefined, local);
    expect(next.openedRemoved).toBeFalsy();
    expect(next.openIndex).toBe(1);
  });
  it("an id-less opened entry identical to a SEPARATE server entry (one the editor already lists under its id) stays opened: Back keeps both", () => {
    // [e1, twin of e1 without an id], the twin open: the server's e1 is the listed entry, not the opened one
    const twin: Entry = { school: "One" };
    for (const open of [[twin], [{ school: "One, edited" }], []] as Entry[][]) {
      const written = open.length ? [e1, open[0]] : [e1];
      const next = around([e1], [e1], written, open, 1, false, undefined, true, undefined, twin);
      expect(next.openedRemoved).toBeFalsy();
      expect(next.openIndex).toBe(1);
      expect(entriesWithEditingInPlace(next.saved, [twin], next.openIndex)).toEqual([e1, twin]);
    }
    // Education keeps the opened entry in its list
    const edu = around([e1, twin], [e1], [e1, twin], [twin], 1, true, undefined, true, undefined, twin);
    expect(edu.openedRemoved).toBeFalsy();
    expect(edu.openIndex).toBe(1);
    expect(edu.saved).toEqual([e1, twin]);
    // control: the twin saved meanwhile (the server has it under an id the editor does not know yet) is still handled as removed
    const saved: Entry = { id: "e9", school: "One" };
    expect(around([e1], [e1, saved], [e1, twin], [twin], 1, false, undefined, true, undefined, twin).openedRemoved).toBe(true);
  });
  it("control: an opened entry with an id the server no longer has is still handled as removed", () => {
    const e2: Entry = { id: "e2", school: "Two" };
    const next = around([e1], [e1], [e1, e2], [e2], 1, false, undefined, true, "e2");
    expect(next.openedRemoved).toBe(true);
    expect(next.openIndex).toBeNull();
  });
});
