/**
 * Sibling of the certificate bug (AB#3148 / AB#3156): "missing from the new list" is not "applied".
 *
 * careerbot-ai numbers education / internship / project / certificate cards by POSITION. Deleting an earlier entry
 * shifts every later number, so a card the page shows as `education_issue_2_year` comes back as `..._1_year`.
 * The old id is then absent from the list, and a section Save used to take that for "applied": the Secondary entry
 * showed a green "fixed" card next to its own pending one, though it still had no year.
 */
import { describe, it, expect } from "vitest";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/types/api.types";
import { reconcileServerSuggestions, type ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { isCertificateCardSettledByResume } from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionSection";
import { isRenumberedIssue } from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionIdentity";

const card = (id: string, section: string, message: string): EnhancedSuggestion => ({
  id, section, message, fix_type: "manual", status: "pending",
});

const save = (previous: EnhancedSuggestion[], server: EnhancedSuggestion[], section: string, data: ResumeData) =>
  reconcileServerSuggestions(
    previous, server, new Map(), false, false, false,
    new Set([section]), undefined, undefined,
    (c) => isCertificateCardSettledByResume(data, c),
  );

const states = (cards: EnhancedSuggestion[]) => cards.map((c) => `${c.id}:${c.status}`).sort();

describe("isRenumberedIssue", () => {
  const a = card("education_issue_2_year", "Education", "Your Secondary entry has no finishing year. Add it.");
  it("is the same text under another id", () => {
    expect(isRenumberedIssue(a, { ...a, id: "education_issue_1_year" })).toBe(true);
    expect(isRenumberedIssue(a, { ...a, id: "education_issue_1_year", message: "  your SECONDARY entry has no finishing year. add it. " })).toBe(true);
  });
  it("is not the same id, nor a different problem", () => {
    expect(isRenumberedIssue(a, { ...a })).toBe(false);
    expect(isRenumberedIssue(a, { ...a, id: "education_issue_1_year", message: "Your Intermediate entry has no finishing year. Add it." })).toBe(false);
  });
  it("compares by before_example when the card carries one", () => {
    const withBefore = { ...a, before_example: "Led the team" };
    // same kind of card (the id minus its number): the quoted text decides, whatever the message says now
    expect(isRenumberedIssue(withBefore, { ...withBefore, id: "education_issue_1_year", message: "reworded" })).toBe(true);
    expect(isRenumberedIssue(withBefore, { ...withBefore, id: "x_1", before_example: "Other text" })).toBe(false);
  });
});

describe("section Save after an education entry was deleted", () => {
  const BTECH_BRANCH = "Your B.Tech entry does not name your branch or specialisation. Add it.";
  const INTER = "Your Intermediate entry has no finishing year. Add it.";
  const SECONDARY = "Your Secondary entry has no finishing year. Add it.";
  const data = { education: [{ school: "A", degree: "Intermediate", endDate: "" }, { school: "B", degree: "Secondary", endDate: "" }] } as unknown as ResumeData;

  const previous = [
    card("education_issue_0_branch", "Education", BTECH_BRANCH),
    card("education_issue_1_year", "Education", INTER),
    card("education_issue_2_year", "Education", SECONDARY),
  ];
  // B.Tech was deleted: the scan renumbers, Intermediate is now 0 and Secondary is 1.
  const server = [card("education_issue_0_year", "Education", INTER), card("education_issue_1_year", "Education", SECONDARY)];

  it("never shows the Secondary entry as fixed while it still has no year", () => {
    const out = save(previous, server, "Education", data);
    expect(out.filter((c) => /Secondary/.test(c.message))).toHaveLength(1);
    expect(out.find((c) => /Secondary/.test(c.message))?.status).toBe("pending");
    expect(out.find((c) => /Intermediate/.test(c.message))?.status).toBe("pending");
  });

  it("keeps exactly one card per still-open problem, under the id the scan uses now", () => {
    const out = save(previous, server, "Education", data);
    // The deleted B.Tech entry's branch card cannot be proven applied by the saved resume (code-review finding 1:
    // no proof, no "Fix applied"), so it is not shown as applied; it stays as it was until the next full scan drops it.
    expect(states(out.filter((c) => c.status === "pending"))).toEqual([
      "education_issue_0_branch:pending",
      "education_issue_0_year:pending",
      "education_issue_1_year:pending",
    ]);
    expect(out.filter((c) => c.status === "fixed")).toEqual([]);
  });
});

describe("the same renumbering for certificates", () => {
  const AWS = '"AWS Certified Cloud Practitioner" has no year. Add the year you earned it.';
  const ORACLE = '"Oracle Certified Professional Java SE 11" has no year. Add the year you earned it.';
  it("drops the old position's card instead of marking it applied", () => {
    const previous = [card("cert_0_year", "Certifications", AWS), card("cert_1_year", "Certifications", ORACLE)];
    // AWS was deleted: Oracle is now certificate 0.
    const server = [card("cert_0_year", "Certifications", ORACLE)];
    const data = { certifications: [{ name: "Oracle Certified Professional Java SE 11", issuer: "", issueDate: "" }] } as unknown as ResumeData;
    const out = save(previous, server, "Certifications", data);
    expect(out.filter((c) => c.status === "fixed")).toEqual([]);
    expect(out.filter((c) => /Oracle/.test(c.message))).toHaveLength(1);
  });
});

describe("what is unchanged", () => {
  it("still shows a card as fixed when the section Save really resolved it and nothing renumbered", () => {
    const year = card("education_issue_1_year", "Education", "Your Intermediate entry has no finishing year. Add it.");
    const other = card("education_issue_2_year", "Education", "Your Secondary entry has no finishing year. Add it.");
    const data = { education: [{ school: "T", degree: "B.Tech", endDate: "2023" }, { school: "A", degree: "Intermediate", endDate: "2019" }, { school: "B", degree: "Secondary", endDate: "" }] } as unknown as ResumeData;
    // The re-scan no longer lists the Intermediate card; the Secondary one is still open under its own id.
    const out = save([year, other], [other], "Education", data);
    expect(out.find((c) => c.id === "education_issue_1_year")?.status).toBe("fixed");
    expect(out.find((c) => c.id === "education_issue_2_year")?.status).toBe("pending");
  });
});
