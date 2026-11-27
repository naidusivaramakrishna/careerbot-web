/**
 * A card from a new scan is the same suggestion as one already on the page only when the id AND the text
 * match: careerbot-ai reuses ids for different problems between scans.
 */
import { describe, it, expect } from "vitest";
import { isSameIssue, newlyOfferedSuggestions } from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionIdentity";

const card = (id: string, message: string, before_example?: string | null) => ({ id, message, before_example });

describe("isSameIssue", () => {
  it("is false for different ids", () => {
    expect(isSameIssue(card("a", "m"), card("b", "m"))).toBe(false);
  });

  it("compares by message when the cards have no resume text", () => {
    expect(isSameIssue(card("cert_0_year", "A has no year."), card("cert_0_year", "A has no year."))).toBe(true);
    expect(isSameIssue(card("cert_0_year", "A has no year."), card("cert_0_year", "B has no year."))).toBe(false);
  });

  it("ignores case and spacing", () => {
    expect(isSameIssue(card("x", "  Add   your  LinkedIn "), card("x", "add your linkedin"))).toBe(true);
  });

  it("compares by resume text when the cards have it, even if the page rewrote the message", () => {
    // the page replaces "n+" in a fixed card's message with the number the user typed
    const fixed = card("skills_evidence_gap", "supporting 20+ tasks", "supporting n+ tasks");
    const relisted = card("skills_evidence_gap", "supporting n+ tasks", "supporting n+ tasks");
    expect(isSameIssue(fixed, relisted)).toBe(true);
  });

  it("is false when the resume text differs", () => {
    expect(isSameIssue(card("x", "m", "old text"), card("x", "m", "new text"))).toBe(false);
  });

  it("is false when only one card has resume text", () => {
    expect(isSameIssue(card("x", "m", "text"), card("x", "m"))).toBe(false);
  });

  it("treats the suggested summary as the same issue whatever its wording (it is rewritten every scan)", () => {
    expect(isSameIssue(
      card("suggested_summary_0", "Use this summary.", "Old summary text"),
      card("suggested_summary_0", "Use this summary instead.", "New summary text"),
    )).toBe(true);
    expect(isSameIssue(card("suggested_summary_0", "m"), card("suggested_summary_1", "m"))).toBe(false);
  });

  it("treats null and a missing resume text alike", () => {
    expect(isSameIssue(card("x", "m", null), card("x", "m"))).toBe(true);
    expect(isSameIssue(card("x", "m", ""), card("x", "m", null))).toBe(true);
  });
});

describe("newlyOfferedSuggestions", () => {
  const shown = [card("cert_0_year", "Joy has no year."), card("cert_1_year", "Java has no year.")];

  it("is empty when the scan offers only cards the page already shows", () => {
    expect(newlyOfferedSuggestions(shown, [card("cert_1_year", "Java has no year.")])).toEqual([]);
  });

  it("lists a card that is new, or that reuses a shown id for a different problem", () => {
    const fresh = [card("cert_0_year", "Java (Basic) has no year."), card("cert_2_year", "Azure has no year.")];
    expect(newlyOfferedSuggestions(shown, fresh).map((c) => c.message)).toEqual([
      "Java (Basic) has no year.",
      "Azure has no year.",
    ]);
  });

  it("does not count the summary, which is reworded every scan", () => {
    const summary = [card("suggested_summary_0", "Use this summary.", "Old")];
    expect(newlyOfferedSuggestions(summary, [card("suggested_summary_0", "Use that one.", "New")])).toEqual([]);
  });
});

describe("isSameIssue: cards the scan words differently every time", () => {
  const card = (id: string, message: string) => ({ id, message, before_example: "" });

  it("a certificate card is the same issue while it names the same certificate, however the rest is worded", () => {
    expect(isSameIssue(
      card("cert_0_unbacked", "Your certificate \"Microsoft Azure\" certifies 'Azure', 'Cloud Computing' that no skill backs."),
      card("cert_0_unbacked", "The certificate \"Microsoft Azure [AZ-900]\" certifies 'Azure' that no skill backs."),
    )).toBe(true);
  });

  it("a certificate card that now names another certificate is a different problem", () => {
    expect(isSameIssue(
      card("cert_0_year", "\"AWS Cloud Practitioner\" has no year."),
      card("cert_0_year", "\"Google Data Analytics\" has no year."),
    )).toBe(false);
  });

  it("an entry-field card is identified by its id, not by the entry's wording (the user's edit rewrites it)", () => {
    expect(isSameIssue(
      card("education_issue_1_year", "Your B.Tech entry has no finishing year."),
      card("education_issue_1_year", "Your B.Tech computer science entry has no finishing year."),
    )).toBe(true);
    expect(isSameIssue(card("project_2_company_missing", "Project 2: No company."), card("project_2_company_missing", "Project 2 'Chat App': no company named."))).toBe(true);
  });

  it("an entry-field card whose id now names another entry (a delete shifted the numbers) is a different problem", () => {
    expect(isSameIssue(
      card("education_issue_0_year", "Your B.Tech entry has no finishing year. Add it."),
      card("education_issue_0_year", "Your Intermediate entry has no finishing year. Add it."),
    )).toBe(false);
  });

  it("a different field or a different entry number is a different card", () => {
    expect(isSameIssue(card("education_issue_1_year", "x"), card("education_issue_1_degree", "x"))).toBe(false);
    expect(isSameIssue(card("education_issue_1_year", "x"), card("education_issue_2_year", "x"))).toBe(false);
  });

  it("a bullet-weakness card is still compared by its text (it is not an entry-field card)", () => {
    expect(isSameIssue(card("project_1_sentence_weak_0", "Weak verb."), card("project_1_sentence_weak_0", "Missing metric."))).toBe(false);
  });
});
