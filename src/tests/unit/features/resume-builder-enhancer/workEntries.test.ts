/** What the Work Experience list's buttons do to the resume's entries. */
import { describe, expect, it } from "vitest";
import {
  addBullet, duplicateBullet, duplicateEntry, listedEntries, monthLabel, moveBullet, moveEntry, removeBullet, removeEntry, replaceBullet,
  rewrittenBullets, withEntryIds,
} from "@/modules/candidate-features/resume-builder/creation/_utils/workEntries";
import { splitBullets } from "@/modules/candidate-features/resume-builder/creation/_utils/bullets";

// A blank entry (an upload's placeholder) is not listed, so a listed position is not the resume position
const ENTRIES = [
  { company: "", role: "" },
  { id: "w1", company: "Blue", role: "Officer", description: "One\nTwo\nThree" },
  { _id: "w2", company: "Red", role: "Cadet", description: "<ul><li>Four</li></ul>" },
];
const tokens = (description?: string) => splitBullets(description).items.map((item) => item.token);

describe("listedEntries", () => {
  it("lists the entries that have content, named by id", () => {
    expect(listedEntries(ENTRIES).map((entry) => [entry.ref, entry.index, entry.locked])).toEqual([["w1", 0, false], ["w2", 1, false]]);
  });

  it("locks an entry that has no id yet", () => {
    expect(listedEntries([{ company: "New" }])[0]).toMatchObject({ ref: "unsaved-0", locked: true });
  });

  it("writes a month as the preview does and leaves other dates alone", () => {
    expect(monthLabel("2022-01")).toBe("Jan 2022");
    expect(monthLabel("2022-01-15")).toBe("Jan 2022");
    expect(monthLabel("Summer 2021")).toBe("Summer 2021");
    expect(monthLabel(undefined)).toBe("");
  });
});

describe("changes to entries", () => {
  it("move, copy and remove the listed entry, leaving the others", () => {
    expect(moveEntry(ENTRIES, 1, 0).map((entry) => entry.company)).toEqual(["", "Red", "Blue"]);
    const copied = duplicateEntry(ENTRIES, 1, "new-id");
    expect(copied.map((entry) => entry.company)).toEqual(["", "Blue", "Red", "Red"]);
    expect(copied[3]).toEqual({ id: "new-id", company: "Red", role: "Cadet", description: "<ul><li>Four</li></ul>" });
    expect(removeEntry(ENTRIES, 0).map((entry) => entry.company)).toEqual(["", "Red"]);
    expect(ENTRIES).toHaveLength(3);
  });

  it("move, copy, remove and rewrite one bullet", () => {
    expect(moveBullet(ENTRIES, 0, 2, 0)[1].description).toBe("Three\nOne\nTwo");
    expect(duplicateBullet(ENTRIES, 0, 1)[1].description).toBe("One\nTwo\nTwo\nThree");
    expect(removeBullet(ENTRIES, 0, 0)[1].description).toBe("Two\nThree");
    expect(removeBullet(ENTRIES, 1, 0)[2].description).toBe("");
    expect(replaceBullet(ENTRIES, 0, tokens("Two")[0], "Better")[1].description).toBe("One\nBetter\nThree");
    expect(replaceBullet(ENTRIES, 0, "gone", "Better")[1].description).toBe("One\nTwo\nThree");
  });

  it("add a bullet at the end, in the form the description had", () => {
    expect(addBullet(ENTRIES, 0, "Four")[1].description).toBe("One\nTwo\nThree\nFour");
    expect(addBullet(ENTRIES, 1, "Five")[2].description).toBe("<ul><li>Four</li><li>Five</li></ul>");
    expect(addBullet([{ id: "w3", company: "New" }], 0, "First")[0].description).toBe("First");
  });
});

describe("withEntryIds", () => {
  it("gives every entry with content an id and leaves blank ones", () => {
    let next = 0;
    const result = withEntryIds([{ company: "" }, { company: "New" }, { id: "w1", company: "Old" }], () => `n${(next += 1)}`);
    expect(result).toEqual([{ company: "" }, { company: "New", id: "n1" }, { id: "w1", company: "Old" }]);
  });

  it("returns the same list when nothing is missing", () => {
    expect(withEntryIds(ENTRIES, () => "never")).toBe(ENTRIES);
  });
});

describe("rewrittenBullets", () => {
  const before = [{ id: "w1", description: "One\nTwo" }];

  it("pairs the old and new name of a bullet rewritten in place", () => {
    expect(rewrittenBullets(before, [{ id: "w1", description: "One\nTwo changed" }]))
      .toEqual([{ entry: "w1", from: tokens("Two")[0], to: tokens("Two changed")[0] }]);
  });

  it("does not take a move, an addition or a removal for a rewrite", () => {
    for (const description of ["Two\nOne", "One\nTwo\nThree", "One"]) {
      expect(rewrittenBullets(before, [{ id: "w1", description }])).toEqual([]);
    }
  });
});
