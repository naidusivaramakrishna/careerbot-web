/**
 * Education cards that careerbot-ai (PR #628, score version v21) names by field:
 * `education_issue_{n}_{year|degree|institution|grade}`. After `education_none` it asks for each missing field of an
 * entry as its own card. Whether such a card is settled is a plain presence check on that one field of that one entry
 * (like the finishing-year card), never "some text of the section changed". `branch` is the exception: the editor has no
 * branch input, so a filled degree says nothing about the branch, and that card is settled the way it was before.
 */
import { describe, expect, it } from "vitest";
import {
  entryFieldValue,
  getSectionValue,
  isStructuralSuggestionSatisfied,
  parseEntryFieldCard,
  suggestionsToConfirm,
} from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionSection";
import type { ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

const card = (id: string, message = "") => ({ id, section: "Education", fix_type: "manual", message });

const resume = (education: Array<Record<string, string>>) => ({ education } as unknown as ResumeData);

const FILLED = { degree: "B.Tech Computer Science", school: "JNTU Hyderabad", endDate: "Jun 24", scoreValue: "8.2", scoreType: "CGPA" };
const EMPTY = { degree: "", school: "", endDate: "", scoreValue: "", scoreType: "" };

describe("parseEntryFieldCard: education cards by id", () => {
  it.each([
    ["education_issue_0_year", 0, "year"],
    ["education_issue_0_degree", 0, "degree"],
    ["education_issue_2_institution", 2, "institution"],
    ["education_issue_3_grade", 3, "grade"],
    ["education_issue_10_year", 10, "year"],
  ])("%s is the %s card of entry %i", (id, index, field) => {
    expect(parseEntryFieldCard({ id, message: "" })).toEqual({ kind: "education", index, field });
  });

  it.each([
    "education_issue_0_branch",        // settled as before: a filled degree does not show a branch
    "education_issue_0",               // the older id with no field: read from the message
    "education_issue_0_year_extra",
    "education_issue_x_year",
    "education_none",
  ])("%s is not a field card", (id) => {
    expect(parseEntryFieldCard({ id, message: "" })).toBeNull();
  });

  it("still reads the other card kinds, unchanged", () => {
    expect(parseEntryFieldCard({ id: "internship_2_company_missing", message: "" }))
      .toEqual({ kind: "entry", list: "internships", index: 1, field: "company" });
    expect(parseEntryFieldCard({ id: "cert_1_year", message: 'Certificate "AWS CCP" has no year' }))
      .toMatchObject({ kind: "certificate", field: "year" });
  });
});

describe("entryFieldValue: what each card asks for", () => {
  const data = resume([FILLED, { ...EMPTY, degree: "M.Sc" }]);
  const value = (id: string) => entryFieldValue(data, parseEntryFieldCard({ id, message: "" })!);

  it("is that field's own value, never the degree and the school glued together", () => {
    expect(value("education_issue_0_degree")).toBe("B.Tech Computer Science");
    expect(value("education_issue_0_institution")).toBe("JNTU Hyderabad");
    expect(value("education_issue_0_year")).toBe("Jun 2024");
    expect(value("education_issue_0_grade")).toBe("8.2 CGPA");
  });

  it("reads the entry the id names, not the first one", () => {
    expect(value("education_issue_1_degree")).toBe("M.Sc");
    expect(value("education_issue_1_institution")).toBe("");
    expect(value("education_issue_1_grade")).toBe("");
  });

  it("is empty for an entry that does not exist, and for a year still being typed", () => {
    expect(value("education_issue_5_degree")).toBe("");
    expect(entryFieldValue(resume([{ ...FILLED, endDate: "202" }]), { kind: "education", index: 0, field: "year" })).toBe("");
  });

  it("adds the scale to a grade that lacks it, and does not add it twice", () => {
    expect(entryFieldValue(resume([{ ...FILLED, scoreValue: "8.2" }]), { kind: "education", index: 0, field: "grade" })).toBe("8.2 CGPA");
    expect(entryFieldValue(resume([{ ...FILLED, scoreValue: "8.2 CGPA" }]), { kind: "education", index: 0, field: "grade" })).toBe("8.2 CGPA");
    expect(entryFieldValue(resume([{ ...FILLED, scoreType: "" }]), { kind: "education", index: 0, field: "grade" })).toBe("8.2");
  });
});

describe("isStructuralSuggestionSatisfied for education field cards", () => {
  it.each(["degree", "institution", "year", "grade"])("the %s card is settled only by that field", (field) => {
    const id = (n: number) => `education_issue_${n}_${field}`;
    expect(isStructuralSuggestionSatisfied(resume([FILLED, EMPTY]), card(id(0), "Education entry 1: missing"))).toBe(true);
    expect(isStructuralSuggestionSatisfied(resume([FILLED, EMPTY]), card(id(1), "Education entry 2: missing"))).toBe(false);
    expect(isStructuralSuggestionSatisfied(resume([EMPTY, FILLED]), card(id(0), "Education entry 1: missing"))).toBe(false);
  });

  it("is not moved by another field of the same entry", () => {
    const onlyDegree = resume([{ ...EMPTY, degree: "B.Tech" }]);
    expect(isStructuralSuggestionSatisfied(onlyDegree, card("education_issue_0_institution", "missing"))).toBe(false);
    expect(isStructuralSuggestionSatisfied(onlyDegree, card("education_issue_0_grade", "missing"))).toBe(false);
    expect(isStructuralSuggestionSatisfied(onlyDegree, card("education_issue_0_year", "missing"))).toBe(false);
  });

  it("does not take a filled degree for a filled branch", () => {
    const onlyDegree = resume([{ ...EMPTY, degree: "B.Tech" }]);
    expect(isStructuralSuggestionSatisfied(onlyDegree, card("education_issue_0_branch", "Education entry 1: branch is missing"))).toBe(false);
  });

  it("reads the older id with no field from the message, as before", () => {
    const entry = resume([{ ...EMPTY, endDate: "Jun 24" }]);
    expect(isStructuralSuggestionSatisfied(entry, card("education_issue_0", "Education entry 1: Year of completion is missing."))).toBe(true);
    expect(isStructuralSuggestionSatisfied(entry, card("education_issue_0", "Education entry 1: Grade or score is missing."))).toBe(false);
  });
});

describe("getSectionValue for education field cards", () => {
  const data = resume([FILLED]);
  it.each([
    ["education_issue_0_degree", "B.Tech Computer Science"],
    ["education_issue_0_institution", "JNTU Hyderabad"],
    ["education_issue_0_grade", "8.2 CGPA"],
    ["education_issue_0_year", "Jun 2024"],
    ["education_issue_0_branch", "B.Tech Computer Science"],     // unchanged: the branch is written in the degree
  ])("%s sends %s", (id, expected) => {
    expect(getSectionValue(data, "Education", card(id, "Education entry 1: missing"), "Education")).toBe(expected);
  });

  it("keeps the message-based value for a card with the older id", () => {
    expect(getSectionValue(data, "Education", card("education_issue_0", "Education entry 1: Grade or score is missing."), "Education"))
      .toBe("8.2 CGPA");
  });
});

describe("suggestionsToConfirm for education field cards", () => {
  const cards = [
    card("education_issue_0_degree", "Education entry 1: degree is missing"),
    card("education_issue_0_institution", "Education entry 1: institution is missing"),
    card("education_issue_0_grade", "Education entry 1: grade is missing"),
    card("education_issue_0_branch", "Education entry 1: branch is missing"),
  ];
  const confirmed = (saved: ResumeData, pending?: { id: string; initialValue: string }) =>
    suggestionsToConfirm(saved, cards, "Education", pending ?? null).map((item) => [item.suggestion.id, item.value]);

  it("confirms each filled field with its own value, once the saved resume holds it", () => {
    expect(confirmed(resume([{ ...EMPTY, degree: "B.Tech", school: "JNTU" }]))).toEqual([
      ["education_issue_0_degree", "B.Tech"],
      ["education_issue_0_institution", "JNTU"],
    ]);
  });

  it("confirms nothing while the fields are empty", () => {
    expect(confirmed(resume([EMPTY]))).toEqual([]);
  });

  it("does not confirm the branch card just because the degree is filled", () => {
    const ids = confirmed(resume([{ ...EMPTY, degree: "B.Tech" }])).map(([id]) => id);
    expect(ids).toContain("education_issue_0_degree");
    expect(ids).not.toContain("education_issue_0_branch");
  });

  it("still confirms the branch card when the user changed the degree text after opening it", () => {
    const saved = resume([{ ...EMPTY, degree: "B.Tech Computer Science" }]);
    const ids = confirmed(saved, { id: "education_issue_0_branch", initialValue: "B.Tech" }).map(([id]) => id);
    expect(ids).toContain("education_issue_0_branch");
  });

  it("leaves the branch card alone when the degree text is the one it started with", () => {
    const saved = resume([{ ...EMPTY, degree: "B.Tech" }]);
    const ids = confirmed(saved, { id: "education_issue_0_branch", initialValue: "B.Tech" }).map(([id]) => id);
    expect(ids).not.toContain("education_issue_0_branch");
  });
});
