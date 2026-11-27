/**
 * ai-review on #562 @ a02800cb (cross-check MISSED P2): "Restore removed sections after builder saves".
 * The Score tab can open an optional section the user removed from a BUILDER resume's list. Saving it persisted the
 * data, but only the enhanced-resume path cleared the removal record and put the section back in the order. The
 * record matches entries by id only, so an edited entry does not change it, and the next load kept the section (and
 * the data just saved) out of the preview and export.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ autoSaveEnhancedResume: vi.fn(), updateEnhancedResume: vi.fn() }));

import * as editor from "@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab";
import {
  peekRemovedSections,
  peekSectionOrder,
  sectionDataFingerprint,
  setSectionRemoved,
} from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const EMAIL = "user@example.com";
const RID = "resume-1";

/** A setSectionOrder that runs the updater against `order`, like React's state setter. */
function orderState(initial: string[]) {
  const state = { order: initial, calls: 0 };
  const setSectionOrder = (update: (previous: string[]) => string[]) => {
    state.calls += 1;
    state.order = update(state.order);
  };
  return { state, setSectionOrder };
}

describe("restoreRemovedSectionAfterBuilderSave", () => {
  beforeEach(() => localStorage.clear());

  it("a builder Save of an edited entry in a removed section clears the record and restores the order", () => {
    const atRemoval = [{ id: "c1", name: "AWS" }];
    setSectionRemoved(EMAIL, RID, "Certifications", sectionDataFingerprint(atRemoval));
    // The reviewer's case: the entry keeps its id, so the record still matches after the edit and the load would
    // keep the section hidden.
    const edited = [{ id: "c1", name: "AWS Solutions Architect" }];
    expect(peekRemovedSections(EMAIL, RID).Certifications).toBe(sectionDataFingerprint(edited));

    const { state, setSectionOrder } = orderState(["Personal Info", "Skills"]);
    expect(editor.restoreRemovedSectionAfterBuilderSave({ section: "Certifications", email: EMAIL, resumeId: RID, setSectionOrder })).toBe(true);

    expect("Certifications" in peekRemovedSections(EMAIL, RID)).toBe(false); // the next load lists it again
    expect(state.order).toEqual(["Personal Info", "Skills", "Certifications"]);
    expect(peekSectionOrder(EMAIL, RID)).toEqual(["Personal Info", "Skills", "Certifications"]);
  });

  it("a removed section still in the order is not added twice; its record is cleared", () => {
    setSectionRemoved(EMAIL, RID, "Awards", sectionDataFingerprint([{ id: "a1" }]));
    const { state, setSectionOrder } = orderState(["Awards", "Skills"]);
    expect(editor.restoreRemovedSectionAfterBuilderSave({ section: "Awards", email: EMAIL, resumeId: RID, setSectionOrder })).toBe(true);
    expect(state.order).toEqual(["Awards", "Skills"]);
    expect(peekRemovedSections(EMAIL, RID)).toEqual({});
  });

  it("control: a section the user never removed leaves the order and storage alone", () => {
    setSectionRemoved(EMAIL, RID, "Awards", sectionDataFingerprint([{ id: "a1" }]));
    const { state, setSectionOrder } = orderState(["Personal Info", "Skills"]);
    expect(editor.restoreRemovedSectionAfterBuilderSave({ section: "Declaration", email: EMAIL, resumeId: RID, setSectionOrder })).toBe(false);
    // A name that only exists on Object.prototype is not a removal record either.
    expect(editor.restoreRemovedSectionAfterBuilderSave({ section: "constructor", email: EMAIL, resumeId: RID, setSectionOrder })).toBe(false);
    expect(state.calls).toBe(0);
    expect(state.order).toEqual(["Personal Info", "Skills"]);
    expect(peekSectionOrder(EMAIL, RID)).toBeNull();
    expect(Object.keys(peekRemovedSections(EMAIL, RID))).toEqual(["Awards"]);
  });

  it("control: without a resume id nothing is restored", () => {
    setSectionRemoved(EMAIL, RID, "Certifications", "id:c1");
    const { state, setSectionOrder } = orderState(["Skills"]);
    expect(editor.restoreRemovedSectionAfterBuilderSave({ section: "Certifications", email: EMAIL, resumeId: null, setSectionOrder })).toBe(false);
    expect(state.calls).toBe(0);
    expect("Certifications" in peekRemovedSections(EMAIL, RID)).toBe(true);
  });
});
