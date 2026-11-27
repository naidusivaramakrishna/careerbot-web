/**
 * A section Save must not mark a card "Fix applied" that nobody applied.
 *
 * Reported (Projects): only the "No company" card was fixed, yet the bullet-rewrite card ("This line says what you
 * did but not what it achieved") also showed "Fix applied" with its After text, an Edit button and no Undo, while the
 * resume still had the old line. Same on Certifications and other sections.
 *
 * Cause: after a Save, every pending card of the saved section's group that the re-scan no longer lists was shown as
 * applied. For a bullet-rewrite card the scan re-judges which sentences are weak, so its absence proves nothing; and
 * saving Projects / Internships / Work Experience also swept in the shared ContentQuality / Leadership / Skills
 * cards, which that editor does not own.
 */
import { describe, it, expect } from "vitest";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/types/api.types";
import { reconcileServerSuggestions, type ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import {
  isCertificateCardSettledByResume,
  isRejudgedBulletCard,
  sectionsResolvedBySave,
} from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionSection";

const card = (id: string, section: string, fix_type: string, message: string): EnhancedSuggestion =>
  ({ id, section, message, fix_type, status: "pending" }) as EnhancedSuggestion;

const COMPANY = card("project_1_company_missing", "Projects", "manual", "Project 1: No company. Add where you built it.");
const BULLET = card("project_1_sentence_weak_0", "Projects", "auto", "This line says what you did but not what it achieved. The rewrite adds the outcome.");
const SKILL = card("skills_evidence_gap_0", "Skills", "manual", "'MongoDB' is listed but not demonstrated anywhere.");
const LEADERSHIP = card("leadership_0", "Leadership", "manual", "Show where you led the team.");
const JOB_BULLET = card("experience_1_sentence_weak_0", "WorkExperience", "auto", "A weak line in a job.");
const INTERN_BULLET = card("internship_1_sentence_weak_0", "Internships", "auto", "A weak line in an internship.");

const data = { projects: [], internships: [], workExperience: [], certifications: [], education: [] } as unknown as ResumeData;

/** What EditorTab does after a section Save: the re-scan lists none of the cards; `ledger` holds what was applied. */
const saveSection = (key: string, previous: EnhancedSuggestion[], ledger: string[] = [], resume: ResumeData = data) =>
  reconcileServerSuggestions(
    previous, [], new Map(ledger.map((id) => [id, true])), true, false, false,
    new Set(sectionsResolvedBySave(key)), undefined, undefined,
    (c) => isCertificateCardSettledByResume(resume, c),
  );

const byId = (cards: EnhancedSuggestion[], id: string) => cards.find((c) => c.id === id);

describe("saving Projects after fixing only the company card", () => {
  const out = saveSection("Projects", [COMPANY, BULLET, SKILL, LEADERSHIP, JOB_BULLET], ["project_1_company_missing"]);

  it("keeps the company card applied, with its Undo", () => {
    expect(byId(out, "project_1_company_missing")).toMatchObject({ status: "fixed", undoAvailable: true });
  });

  it("does not show the bullet-rewrite card as applied (no 'Fix applied', no Edit instead of Undo)", () => {
    expect(byId(out, "project_1_sentence_weak_0")?.status).toBe("pending");
  });

  it("does not show another section's cards (Skills, Leadership) as applied", () => {
    expect(byId(out, "skills_evidence_gap_0")?.status).toBe("pending");
    expect(byId(out, "leadership_0")?.status).toBe("pending");
    expect(byId(out, "experience_1_sentence_weak_0")?.status).toBe("pending");
  });
});

describe("the same for Internships and Work Experience", () => {
  it("Internships: its own rewrite card stays pending, shared cards stay pending", () => {
    const out = saveSection("Internships", [INTERN_BULLET, SKILL, LEADERSHIP]);
    expect(out.map((c) => c.status)).toEqual(["pending", "pending", "pending"]);
  });
  it("Work Experience: its own rewrite card stays pending, shared cards stay pending", () => {
    const out = saveSection("WorkExperience", [JOB_BULLET, SKILL, LEADERSHIP]);
    expect(out.map((c) => c.status)).toEqual(["pending", "pending", "pending"]);
  });
});

describe("a rewrite the user really applied is still applied (with Undo)", () => {
  it("is settled by the applied-fix ledger", () => {
    const out = saveSection("Projects", [BULLET], ["project_1_sentence_weak_0"]);
    expect(byId(out, "project_1_sentence_weak_0")).toMatchObject({ status: "fixed", undoAvailable: true });
  });
});

describe("what is unchanged", () => {
  it("a Summary save still marks an omitted Summary card applied", () => {
    const summary = card("suggestion-1", "Summary", "auto", "Add a stronger summary.");
    const out = saveSection("ProfessionalSummary", [summary]);
    expect(byId(out, "suggestion-1")).toMatchObject({ status: "fixed", undoAvailable: false });
  });
  it("an Education save still marks an omitted manual Education card applied when the saved resume shows it filled in", () => {
    // education cards are numbered by position (code-review finding 1), so the save needs proof for the SAME entry
    const edu = card("education_issue_1_year", "Education", "manual", "Your Intermediate entry has no finishing year.");
    const proven = { ...data, education: [{ school: "A", degree: "B.Tech", endDate: "2023" }, { school: "B", degree: "Intermediate", endDate: "2019" }] } as unknown as ResumeData;
    expect(byId(saveSection("Education", [edu], [], proven), "education_issue_1_year")?.status).toBe("fixed");
  });
  it("an Education save does not mark it applied when the resume does not show it", () => {
    const edu = card("education_issue_1_year", "Education", "manual", "Your Intermediate entry has no finishing year.");
    expect(byId(saveSection("Education", [edu]), "education_issue_1_year")?.status).toBe("pending");
  });
  it("a Skills save still resolves Skills cards", () => {
    expect(byId(saveSection("Skills", [SKILL]), "skills_evidence_gap_0")?.status).toBe("fixed");
  });
});

describe("sectionsResolvedBySave", () => {
  it("drops the shared groups for the three editors that merely route them", () => {
    expect(sectionsResolvedBySave("Projects")).toEqual(["Projects"]);
    expect(sectionsResolvedBySave("Internships")).toEqual(["Internships"]);
    expect(sectionsResolvedBySave("WorkExperience")).toEqual(["WorkExperience", "Experience"]);
  });
  it("leaves every other editor's sections alone", () => {
    expect(sectionsResolvedBySave("Education")).toEqual(["Education"]);
    expect(sectionsResolvedBySave("ProfessionalSummary")).toEqual(["Summary", "content"]);
    expect(sectionsResolvedBySave("Skills")).toEqual(["Skills", "Keywords"]);
    expect(sectionsResolvedBySave("Certifications")).toEqual(["Certifications"]);
  });
  it("passes an unknown key through", () => {
    expect(sectionsResolvedBySave("Mystery")).toEqual(["Mystery"]);
  });
});

describe("isRejudgedBulletCard", () => {
  it.each([
    "project_1_sentence_weak_0", "internship_2_sentence_weak_3", "experience_1_sentence_weak_0", "education_issue_0_sentence_weak_1",
  ])("is true for %s", (id) => expect(isRejudgedBulletCard(id)).toBe(true));

  it.each([
    "project_1_company_missing", "project_1_bullets_missing", "cert_1_year", "skills_evidence_gap_0", "suggested_summary_0",
  ])("is false for %s", (id) => expect(isRejudgedBulletCard(id)).toBe(false));
});
