/**
 * AB#3248: the sidebar's section order belongs to one resume. Deleting Achievements in resume A must not come back
 * when A is reopened after resume B was edited.
 *
 * Reading is pure (peek*). The one place that changes storage on a read path is claimSectionOrderSeed, which is
 * explicit and idempotent.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  applyTemplateSectionOrder,
  claimSectionOrderSeed,
  legacySectionOrderKey,
  peekEffectiveSectionOrder,
  peekSectionOrder,
  peekSectionOrderSeed,
  saveSectionOrder,
  sectionOrderKey,
  sectionOrderSeedKey,
  seedSectionOrder,
  peekRemovedSections,
  removedSectionsKey,
  sectionDataFingerprint,
  setSectionRemoved,
} from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const EMAIL = "user@example.com";
const WITH_ACHIEVEMENTS = ["Personal Info", "Skills", "Achievements", "Education"];
const WITHOUT = ["Personal Info", "Skills", "Education"];

// The test localStorage is a mock object, so count the writes it received instead of enumerating it.
const store = () => window.localStorage as unknown as Record<"setItem" | "removeItem", ReturnType<typeof vi.fn>>;
const clearWriteCounts = () => { store().setItem.mockClear(); store().removeItem.mockClear(); };
const writeCount = () => store().setItem.mock.calls.length + store().removeItem.mock.calls.length;

beforeEach(() => window.localStorage.clear());

describe("section order is kept per resume (AB#3248)", () => {
  it("deleting a section from A does not bring it back after B is edited and A is reopened", () => {
    saveSectionOrder(EMAIL, "resume-a", WITH_ACHIEVEMENTS);
    saveSectionOrder(EMAIL, "resume-a", WITHOUT);          // Achievements deleted in A
    saveSectionOrder(EMAIL, "resume-b", WITH_ACHIEVEMENTS); // B is edited afterwards

    expect(peekSectionOrder(EMAIL, "resume-a")).toEqual(WITHOUT);
    expect(peekSectionOrder(EMAIL, "resume-b")).toEqual(WITH_ACHIEVEMENTS);
  });

  it("a resume with no order of its own gets none from another resume", () => {
    saveSectionOrder(EMAIL, "resume-b", WITH_ACHIEVEMENTS);

    expect(peekSectionOrder(EMAIL, "resume-a")).toBeNull();
    expect(claimSectionOrderSeed(EMAIL, "resume-a")).toBeNull();
  });

  it("each account has its own orders", () => {
    saveSectionOrder(EMAIL, "resume-a", WITH_ACHIEVEMENTS);

    expect(peekSectionOrder("other@example.com", "resume-a")).toBeNull();
  });

  it("the key includes the resume and the account", () => {
    expect(sectionOrderKey(EMAIL, "resume-a")).not.toBe(sectionOrderKey(EMAIL, "resume-b"));
    expect(sectionOrderKey(EMAIL, "resume-a")).not.toBe(sectionOrderKey("other@example.com", "resume-a"));
  });
});

describe("reading is pure (peek)", () => {
  it("peeking never changes storage, with or without an own order, a seed or the legacy key", () => {
    window.localStorage.setItem(legacySectionOrderKey(EMAIL), JSON.stringify(WITH_ACHIEVEMENTS));
    seedSectionOrder(EMAIL, WITHOUT);
    saveSectionOrder(EMAIL, "resume-a", WITH_ACHIEVEMENTS);
    clearWriteCounts();

    peekSectionOrder(EMAIL, "resume-a");
    peekSectionOrder(EMAIL, "resume-fresh");
    peekSectionOrderSeed(EMAIL);
    peekEffectiveSectionOrder(EMAIL, "resume-fresh");
    peekEffectiveSectionOrder(EMAIL, "resume-a");

    expect(writeCount()).toBe(0);
  });

  it("a resume with no order of its own peeks the pending seed without using it up", () => {
    seedSectionOrder(EMAIL, WITHOUT);

    expect(peekSectionOrder(EMAIL, "resume-new")).toBeNull();
    expect(peekEffectiveSectionOrder(EMAIL, "resume-new")).toEqual(WITHOUT);
    expect(peekEffectiveSectionOrder(EMAIL, "resume-new")).toEqual(WITHOUT);   // still there
    expect(peekSectionOrderSeed(EMAIL)).toEqual(WITHOUT);
  });

  it("an own order wins over the seed when peeking", () => {
    seedSectionOrder(EMAIL, WITHOUT);
    saveSectionOrder(EMAIL, "resume-a", WITH_ACHIEVEMENTS);

    expect(peekEffectiveSectionOrder(EMAIL, "resume-a")).toEqual(WITH_ACHIEVEMENTS);
  });
});

describe("a template choice made with no resume yet seeds the next resume once", () => {
  it("claiming gives a resume with no order of its own the seed, and the seed is used up", () => {
    seedSectionOrder(EMAIL, WITHOUT);

    expect(claimSectionOrderSeed(EMAIL, "resume-new")).toEqual(WITHOUT);
    expect(peekSectionOrder(EMAIL, "resume-new")).toEqual(WITHOUT);            // now its own
    expect(claimSectionOrderSeed(EMAIL, "resume-other")).toBeNull();           // the seed applied to one resume only
    expect(peekSectionOrderSeed(EMAIL)).toBeNull();
  });

  it("claiming twice for the same resume is idempotent", () => {
    seedSectionOrder(EMAIL, WITHOUT);

    const first = claimSectionOrderSeed(EMAIL, "resume-new");
    const second = claimSectionOrderSeed(EMAIL, "resume-new");

    expect(first).toEqual(WITHOUT);
    expect(second).toEqual(WITHOUT);
  });

  it("the seed does not overwrite the order a resume already has, and is kept for a resume that has none", () => {
    saveSectionOrder(EMAIL, "resume-a", WITH_ACHIEVEMENTS);
    seedSectionOrder(EMAIL, WITHOUT);

    expect(claimSectionOrderSeed(EMAIL, "resume-a")).toEqual(WITH_ACHIEVEMENTS);
    expect(peekSectionOrderSeed(EMAIL)).toEqual(WITHOUT);
    expect(claimSectionOrderSeed(EMAIL, "resume-fresh")).toEqual(WITHOUT);
  });

  it("editing a resume does not change the seed", () => {
    seedSectionOrder(EMAIL, WITHOUT);
    saveSectionOrder(EMAIL, "resume-a", WITH_ACHIEVEMENTS);

    expect(claimSectionOrderSeed(EMAIL, "resume-b")).toEqual(WITHOUT);
  });
});

describe("a template choice made for a known resume applies to that resume only", () => {
  it("saves the order for that resume and leaves no seed for an unrelated one", () => {
    applyTemplateSectionOrder(EMAIL, "resume-x", WITHOUT);

    expect(peekSectionOrder(EMAIL, "resume-x")).toEqual(WITHOUT);
    expect(peekSectionOrderSeed(EMAIL)).toBeNull();
    expect(claimSectionOrderSeed(EMAIL, "resume-unrelated")).toBeNull();
  });

  it("with no resume it seeds, and an existing resume's own order is untouched", () => {
    saveSectionOrder(EMAIL, "resume-a", WITH_ACHIEVEMENTS);

    applyTemplateSectionOrder(EMAIL, null, WITHOUT);

    expect(peekSectionOrder(EMAIL, "resume-a")).toEqual(WITH_ACHIEVEMENTS);
    expect(peekSectionOrderSeed(EMAIL)).toEqual(WITHOUT);
  });
});

describe("the shared order from before this change is never applied and never deleted", () => {
  const legacy = () => window.localStorage.getItem(legacySectionOrderKey(EMAIL));

  it("it belonged to whichever resume was edited last, so no read applies it to a resume", () => {
    window.localStorage.setItem(legacySectionOrderKey(EMAIL), JSON.stringify(WITH_ACHIEVEMENTS));

    expect(peekSectionOrder(EMAIL, "resume-a")).toBeNull();
    expect(peekEffectiveSectionOrder(EMAIL, "resume-a")).toBeNull();
    expect(claimSectionOrderSeed(EMAIL, "resume-a")).toBeNull();
    expect(peekSectionOrder(EMAIL, "resume-a")).toBeNull();
  });

  it("it is left in place by every read and write, so nothing is lost silently", () => {
    window.localStorage.setItem(legacySectionOrderKey(EMAIL), JSON.stringify(WITH_ACHIEVEMENTS));

    peekSectionOrder(EMAIL, "resume-a");
    claimSectionOrderSeed(EMAIL, "resume-a");
    saveSectionOrder(EMAIL, "resume-a", WITHOUT);
    applyTemplateSectionOrder(EMAIL, "resume-a", WITHOUT);

    expect(legacy()).toBe(JSON.stringify(WITH_ACHIEVEMENTS));
  });

  it("it does not collide with the seed or a per-resume key", () => {
    expect(new Set([legacySectionOrderKey(EMAIL), sectionOrderSeedKey(EMAIL), sectionOrderKey(EMAIL, "a")]).size).toBe(3);
  });
});

describe("unreadable values are ignored", () => {
  it("a corrupt or non-list value is treated as no order", () => {
    window.localStorage.setItem(sectionOrderKey(EMAIL, "resume-a"), "{not json");
    expect(peekSectionOrder(EMAIL, "resume-a")).toBeNull();

    window.localStorage.setItem(sectionOrderKey(EMAIL, "resume-a"), JSON.stringify({ a: 1 }));
    expect(peekSectionOrder(EMAIL, "resume-a")).toBeNull();
  });

  it("a missing resume id reads nothing and writes nothing", () => {
    clearWriteCounts();
    saveSectionOrder(EMAIL, "", WITHOUT);

    expect(peekSectionOrder(EMAIL, "")).toBeNull();
    expect(writeCount()).toBe(0);
  });
});

describe("the sections the user removed by hand are kept per resume", () => {
  it("records a removal with its entries, clears it again, and leaves other resumes alone", () => {
    setSectionRemoved(EMAIL, "A", "Achievements", "fp-1");
    setSectionRemoved(EMAIL, "A", "Languages", "fp-2");
    expect(peekRemovedSections(EMAIL, "A")).toEqual({ Achievements: "fp-1", Languages: "fp-2" });
    expect(peekRemovedSections(EMAIL, "B")).toEqual({});

    setSectionRemoved(EMAIL, "A", "Achievements", null);
    expect(peekRemovedSections(EMAIL, "A")).toEqual({ Languages: "fp-2" });
    setSectionRemoved(EMAIL, "A", "Languages", null);
    expect(window.localStorage.getItem(removedSectionsKey(EMAIL, "A"))).toBeNull();
  });

  it("does nothing without a resume id, and writes nothing when nothing changes", () => {
    setSectionRemoved(EMAIL, "A", "Achievements", "fp-1");
    clearWriteCounts();
    setSectionRemoved(EMAIL, null, "Achievements", "fp-1");
    setSectionRemoved(EMAIL, "A", "Achievements", "fp-1");
    setSectionRemoved(EMAIL, "A", "Languages", null);
    expect(writeCount()).toBe(0);
    expect(peekRemovedSections(EMAIL, null)).toEqual({});
  });

  it("ignores an unreadable record", () => {
    window.localStorage.setItem(removedSectionsKey(EMAIL, "A"), "[\"Achievements\"]");
    expect(peekRemovedSections(EMAIL, "A")).toEqual({});
    window.localStorage.setItem(removedSectionsKey(EMAIL, "A"), "{not json");
    expect(peekRemovedSections(EMAIL, "A")).toEqual({});
  });
});

describe("sectionDataFingerprint", () => {
  it("names the entries by id (or content), whatever their order", () => {
    const a = { id: "a1", title: "Hackathon" };
    const b = { _id: "b1", title: "Prize" };
    expect(sectionDataFingerprint([a, b])).toBe(sectionDataFingerprint([b, { ...a, title: "Hackathon winner" }]));
    expect(sectionDataFingerprint(["English", "Hindi"])).toBe(sectionDataFingerprint(["Hindi", "English"]));
  });

  it("changes when an entry is added or replaced", () => {
    const a = { id: "a1", title: "Hackathon" };
    expect(sectionDataFingerprint([a])).not.toBe(sectionDataFingerprint([a, { id: "a2" }]));
    expect(sectionDataFingerprint([a])).not.toBe(sectionDataFingerprint([{ id: "a3" }]));
    expect(sectionDataFingerprint(["English"])).not.toBe(sectionDataFingerprint(["English", "Hindi"]));
  });
});
