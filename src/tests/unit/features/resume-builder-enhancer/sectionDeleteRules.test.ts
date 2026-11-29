/**
 * AB#3240: the last Education entry offered a Delete that the server refuses (422), and the failure read
 * "Failed to delete education entry. Please try again." for a business rule. The rule and the wording live in
 * sectionDeleteRules.ts.
 */
import { describe, it, expect } from "vitest";
import {
  MIN_ENTRIES,
  categoryDeleteBlockedReason,
  countSkills,
  deleteBlockedReason,
  deleteFailureMessage,
  skillRemovalBlockedReason,
} from "@/modules/candidate-features/resume-builder/creation/_utils/sectionDeleteRules";

describe("deleteBlockedReason", () => {
  it("blocks the only entry, saved or not", () => {
    expect(deleteBlockedReason("education", [{ id: "e1" }], 0)).toMatch(/at least one education entry is required/i);
    expect(deleteBlockedReason("education", [{}], 0)).toMatch(/at least one education entry is required/i);
  });

  it("allows deleting one of several saved entries", () => {
    const entries = [{ id: "e1" }, { id: "e2" }];
    expect(deleteBlockedReason("education", entries, 0)).toBeNull();
    expect(deleteBlockedReason("education", entries, 1)).toBeNull();
  });

  it("blocks the only SAVED entry even when an unsaved one sits beside it (the server would refuse it)", () => {
    const entries = [{ id: "e1" }, {}];                 // the second is new, not saved yet
    expect(deleteBlockedReason("education", entries, 0)).toMatch(/save your other education entry first/i);
  });

  it("lets the unsaved entry go: it never reached the server", () => {
    expect(deleteBlockedReason("education", [{ id: "e1" }, {}], 1)).toBeNull();
  });

  it("does not block when two entries are saved and one more is unsaved", () => {
    expect(deleteBlockedReason("education", [{ id: "e1" }, { id: "e2" }, {}], 0)).toBeNull();
  });

  it("applies to skills as well", () => {
    expect(deleteBlockedReason("skills", [{ id: "s1" }], 0)).toMatch(/at least one skill is required/i);
  });

  it("mirrors the backend minimums (SECTION_POLICIES: education 1, skills 1)", () => {
    expect(MIN_ENTRIES).toEqual({ education: 1, skills: 1 });
  });
});

describe("deleteFailureMessage", () => {
  const BUILDER_422 = {
    response: {
      status: 422,
      data: { error: { code: "DATA_VALIDATION_ERROR", message: "Validation error on field 'education': Cannot delete item: at least 1 education entry is required. Current count: 1." } },
    },
  };
  const ENHANCED_400 = {
    response: { status: 400, data: { error: { message: "Cannot delete item: at least 1 entry required in 'education'" } } },
  };
  const SKILLS_400 = {
    response: { status: 400, data: { detail: "Cannot delete the last skill: at least 1 skill(s) required across the entire skills section. Current total: 1" } },
  };

  it("explains the 422 from the builder in one plain sentence", () => {
    const text = deleteFailureMessage(BUILDER_422, "Failed to delete education entry. Please try again.", "education");
    expect(text).toBe("At least one education entry is required, so the last one can't be deleted.");
    expect(text).not.toMatch(/failed|try again/i);
  });

  it("explains the 400 from the enhanced resume the same way, whichever wording the server used", () => {
    expect(deleteFailureMessage(ENHANCED_400, "x", "education")).toBe("At least one education entry is required, so the last one can't be deleted.");
  });

  it("explains the skills refusal", () => {
    expect(deleteFailureMessage(SKILLS_400, "x", "skills")).toBe("At least one skill is required, so the last one can't be deleted.");
  });

  it("shows another reason the server gives, without the technical prefix", () => {
    const err = { response: { status: 422, data: { error: { message: "Validation error on field 'item': Item is locked." } } } };
    expect(deleteFailureMessage(err, "fallback", "education")).toBe("Item is locked.");
  });

  it("shows the server's reason when no section is named", () => {
    expect(deleteFailureMessage(BUILDER_422, "fallback")).toMatch(/Cannot delete item: at least 1 education entry is required/);
  });

  it.each([
    ["a network error", new Error("Network Error")],
    ["a server error", { response: { status: 500, data: { error: { message: "boom" } } } }],
    ["an auth error", { response: { status: 401, data: {} } }],
    ["nothing", undefined],
    ["a 422 with no reason", { response: { status: 422, data: {} } }],
  ])("keeps the generic message for %s", (_label, err) => {
    expect(deleteFailureMessage(err, "Failed to delete education entry. Please try again.", "education"))
      .toBe("Failed to delete education entry. Please try again.");
  });
});

describe("countSkills (the same set the server counts)", () => {
  it("counts the fixed categories and the custom ones", () => {
    expect(countSkills({
      programming_languages: ["Python", "Go"], frameworks: ["React"], soft_skills: [], project_management: [], marketing_sales: [],
      custom_categories: [{ id: "c1", name: "DevOps", skills: ["Docker", "Helm"] }],
    })).toBe(5);
  });

  it("counts skills kept in state for other domains, shown or not", () => {
    expect(countSkills({ programming_languages: ["Python"], clinical_skills: ["Triage"] })).toBe(2);
  });

  it("ignores the metadata keys and blank names", () => {
    expect(countSkills({
      programming_languages: ["Python", "", "  "], skill_id_map: { "programming_languages:Python": "id" },
      hidden_predefined_categories: ["frameworks"], custom_categories: [{ id: "c", name: "x", skills: [] }],
    })).toBe(1);
  });

  it.each([undefined, null, "text", 5, [], {}])("is 0 for %j", (value) => {
    expect(countSkills(value)).toBe(0);
  });

  it("tolerates a malformed custom category", () => {
    expect(countSkills({ custom_categories: [null, { skills: "x" }, { skills: ["Docker"] }] })).toBe(1);
  });
});

describe("skillRemovalBlockedReason", () => {
  it("blocks removing the last skill (and the impossible empty case)", () => {
    expect(skillRemovalBlockedReason(1)).toMatch(/at least one skill is required/i);
    expect(skillRemovalBlockedReason(0)).toMatch(/at least one skill is required/i);
  });
  it("allows removal while more than one remains", () => {
    expect(skillRemovalBlockedReason(2)).toBeNull();
    expect(skillRemovalBlockedReason(10)).toBeNull();
  });
});

describe("categoryDeleteBlockedReason", () => {
  it("blocks a category that holds every skill", () => {
    expect(categoryDeleteBlockedReason(3, 3)).toMatch(/category that holds your last skills/i);
    expect(categoryDeleteBlockedReason(1, 1)).toMatch(/category that holds your last skills/i);
  });
  it("allows a category when at least one skill would remain", () => {
    expect(categoryDeleteBlockedReason(3, 2)).toBeNull();
    expect(categoryDeleteBlockedReason(2, 1)).toBeNull();
  });
  it("always allows an empty category (nothing in it to lose)", () => {
    expect(categoryDeleteBlockedReason(0, 0)).toBeNull();
    expect(categoryDeleteBlockedReason(1, 0)).toBeNull();
  });
});
