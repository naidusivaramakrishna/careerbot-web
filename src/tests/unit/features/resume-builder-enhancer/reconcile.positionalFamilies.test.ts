/**
 * Code-review findings 1 and 3 on the certificate fix (AB#3148 / AB#3156).
 *
 * 1. Not only certificate ids are positions. Education (`education_issue_1_year`), project, internship and
 *    experience cards (`project_2_company_missing`, `internship_1_tech_stack_missing`) are numbered by the scan too,
 *    and the scan renumbers them when an earlier entry is deleted. A section Save used to mark such a card
 *    "Fix applied" (no Undo, no proof) because its old id was missing from the new list. It may do so only when the
 *    saved resume proves the field is filled for the SAME entry the card names.
 * 3. A certificate is told apart by its full name: "AWS (SAA)" and "AWS (DVA)" are two certificates.
 */
import { describe, it, expect } from "vitest";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/types/api.types";
import { reconcileServerSuggestions, type ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import {
  isCardSettledByResume,
  isPositionalEntryCard,
} from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionSection";

const card = (id: string, section: string, message: string, extra: Partial<EnhancedSuggestion> = {}): EnhancedSuggestion => ({
  id, section, message, fix_type: "manual", status: "pending", ...extra,
});

const data = (over: Record<string, unknown>) => over as unknown as ResumeData;

const save = (previous: EnhancedSuggestion[], server: EnhancedSuggestion[], section: string, resume: ResumeData) =>
  reconcileServerSuggestions(
    previous, server, new Map(), false, false, false,
    new Set([section]), undefined, undefined,
    (c) => isCardSettledByResume(resume, c),
  );

const status = (cards: EnhancedSuggestion[], id: string) => cards.find((c) => c.id === id)?.status;

describe("isPositionalEntryCard", () => {
  it.each([
    "cert_0_year", "cert_3_unbacked", "certifications_off_domain",
    "education_issue_1_year", "education_issue_0_branch",
    "project_2_company_missing", "internship_1_tech_stack_missing", "experience_1_bullets_missing",
    "project_1_sentence_weak_0", "internship_2_duration_missing",
  ])("%s names a position or a one-scan verdict", (id) => {
    expect(isPositionalEntryCard(id)).toBe(true);
  });

  it.each([
    "missing_certifications", "skills_evidence_gap", "contact_issue_0", "suggested_summary_0", "project_score_gap", "section-deleted-projects",
  ])("%s does not", (id) => {
    expect(isPositionalEntryCard(id)).toBe(false);
  });
});

describe("a section Save after an earlier project was deleted (code-review finding 1)", () => {
  const QUIZ = card("project_1_company_missing", "Projects", "Project 1 'Quiz App': no company. Add where you built it.");
  const CHAT = card("project_2_company_missing", "Projects", "Project 2 'Chat App': no company. Add where you built it.");
  // Quiz App was deleted: Chat App is now project 1, and the scan lists it under that number.
  const CHAT_RENUMBERED = card("project_1_company_missing", "Projects", "Project 1 'Chat App': no company. Add where you built it.");
  const resume = data({ projects: [{ title: "Chat App", company: "" }, { title: "Blog", company: "Acme" }] });

  it("does not mark the project that still has no company as applied, and does not show it twice", () => {
    const out = save([QUIZ, CHAT], [CHAT_RENUMBERED], "Projects", resume);
    expect(out.filter((c) => c.status === "fixed")).toEqual([]);
    const chat = out.filter((c) => /Chat App/.test(c.message));
    expect(chat).toHaveLength(1);
    expect(chat[0]).toMatchObject({ id: "project_1_company_missing", status: "pending" });
  });

  it("keeps a missing card pending when the resume does not show its project filled in", () => {
    const out = save([CHAT], [], "Projects", resume);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "project_2_company_missing", status: "pending" });
  });

  it("marks it applied (no Undo) only when the project the card names now has a company", () => {
    const filled = data({ projects: [{ title: "Quiz App", company: "" }, { title: "Chat App", company: "Acme" }] });
    const out = save([QUIZ, CHAT], [QUIZ], "Projects", filled);
    expect(out.find((c) => c.id === "project_2_company_missing")).toMatchObject({ status: "fixed", undoAvailable: false });
    expect(status(out, "project_1_company_missing")).toBe("pending");
  });

  it("does not take another project's company for proof (the number in the id is not the project)", () => {
    // index 1 is "Blog", which has a company; the card is about "Chat App" (index 0 now)
    const out = save([CHAT], [], "Projects", resume);
    expect(status(out, "project_2_company_missing")).toBe("pending");
  });

  it("a message that names no project cannot be proven by a save: it stays pending", () => {
    const anonymous = card("project_2_company_missing", "Projects", "Project 2: No company.");
    const filledSomewhere = data({ projects: [{ title: "A", company: "" }, { title: "B", company: "Acme" }] });
    expect(status(save([anonymous], [], "Projects", filledSomewhere), "project_2_company_missing")).toBe("pending");
  });

  it("does not take two anonymous cards of different projects for one renumbered card", () => {
    // Project 2 was filled in and the scan lists only project 1: the two messages differ only by number and name no project
    const p1 = card("project_1_company_missing", "Projects", "Project 1: No company.");
    const p2 = card("project_2_company_missing", "Projects", "Project 2: No company.");
    const out = save([p1, p2], [p1], "Projects", data({ projects: [{ title: "A", company: "" }, { title: "B", company: "Acme" }] }));
    expect(out.map((c) => c.id).sort()).toEqual(["project_1_company_missing", "project_2_company_missing"]);
    expect(out.every((c) => c.status === "pending")).toBe(true);
  });
});

describe("the same guard for the other entry families", () => {
  const cases = [
    {
      name: "internship tech stack",
      section: "Internships",
      id: "internship_2_tech_stack_missing",
      message: "Internship 2 'Globex': no tech stack. List the technologies you used.",
      filled: { internships: [{ company: "Acme", technologies: [] }, { company: "Globex", technologies: ["Java"] }] },
      emptyHere: { internships: [{ company: "Globex", technologies: [] }, { company: "Acme", technologies: ["Java"] }] },
    },
    {
      name: "experience bullets",
      section: "Work Experience",
      id: "experience_2_bullets_missing",
      message: "Experience 2 'Globex': no bullet points. Describe what you did.",
      filled: { workExperience: [{ company: "Acme", role: "Dev", description: "" }, { company: "Globex", role: "Dev", description: "<div>Built an API.</div>" }] },
      emptyHere: { workExperience: [{ company: "Globex", role: "Dev", description: "" }, { company: "Acme", role: "Dev", description: "<div>Built an API.</div>" }] },
    },
    {
      name: "education year",
      section: "Education",
      id: "education_issue_1_year",
      message: "Your Secondary entry has no finishing year. Add it.",
      filled: { education: [{ school: "T", degree: "B.Tech", endDate: "" }, { school: "S", degree: "Secondary", endDate: "2019" }] },
      emptyHere: { education: [{ school: "S", degree: "Secondary", endDate: "" }, { school: "T", degree: "B.Tech", endDate: "2023" }] },
    },
    {
      name: "project duration",
      section: "Projects",
      id: "project_2_duration_missing",
      message: "Project 2 'Chat App': no duration. Add the dates.",
      filled: { projects: [{ title: "Quiz", startDate: "", endDate: "" }, { title: "Chat App", startDate: "Jan 2023", endDate: "Mar 2023" }] },
      emptyHere: { projects: [{ title: "Chat App", startDate: "", endDate: "" }, { title: "Quiz", startDate: "Jan 2023", endDate: "Mar 2023" }] },
    },
  ];

  describe.each(cases)("$name", ({ section, id, message, filled, emptyHere }) => {
    const c = card(id, section, message);

    it("is marked applied when the entry it names is filled in", () => {
      expect(save([c], [], section, data(filled))[0]).toMatchObject({ status: "fixed", undoAvailable: false });
    });

    it("stays pending when another entry (at the old position) is filled but the named one is not", () => {
      expect(save([c], [], section, data(emptyHere))[0]).toMatchObject({ status: "pending" });
    });

    it("stays pending when the entry it names is gone", () => {
      expect(save([c], [], section, data({ projects: [], internships: [], workExperience: [], education: [] }))[0]).toMatchObject({ status: "pending" });
    });
  });
});

describe("certificate names keep their distinguishing text (code-review finding 3)", () => {
  const cert = (name: string, issueDate = "") => ({ name, issuer: "", issueDate });
  const SAA = card("cert_0_year", "Certifications", '"AWS (SAA)" has no year. Add the year you earned it.');

  it("adding a year to AWS (DVA) does not settle the AWS (SAA) card", () => {
    const resume = data({ certifications: [cert("AWS (SAA)"), cert("AWS (DVA)", "2023")] });
    expect(isCardSettledByResume(resume, SAA)).toBe(false);
    expect(save([SAA], [], "Certifications", resume)[0]).toMatchObject({ status: "pending" });
  });

  it("adding the year to AWS (SAA) settles it, and only it", () => {
    const resume = data({ certifications: [cert("AWS (SAA)", "2022"), cert("AWS (DVA)")] });
    expect(isCardSettledByResume(resume, SAA)).toBe(true);
    const DVA = card("cert_1_year", "Certifications", '"AWS (DVA)" has no year. Add the year you earned it.');
    expect(isCardSettledByResume(resume, DVA)).toBe(false);
  });

  it("a card that quotes the bare name matches a certificate with a bracketed suffix only when it is the only one", () => {
    const bare = card("cert_0_year", "Certifications", '"AWS" has no year. Add the year you earned it.');
    expect(isCardSettledByResume(data({ certifications: [cert("AWS (SAA)", "2022")] }), bare)).toBe(true);
    expect(isCardSettledByResume(data({ certifications: [cert("AWS (SAA)", "2022"), cert("AWS (DVA)")] }), bare)).toBe(false);
  });

  it("the off-domain card is not settled while a certificate with a different bracket text remains", () => {
    const off = card("certifications_off_domain", "Certifications", '1 certification belongs to a different field than Java Developer ("AWS (SAA)"). Drop it.');
    expect(isCardSettledByResume(data({ certifications: [cert("AWS (SAA)")] }), off)).toBe(false);
    expect(isCardSettledByResume(data({ certifications: [cert("AWS (DVA)")] }), off)).toBe(true);
  });

  it("an off-domain card with no quoted name is settled once no certificate is left, and not before", () => {
    const off = card("certifications_off_domain", "Certifications", "2 certifications belong to a different field than Java Developer. Drop them.");
    expect(isCardSettledByResume(data({ certifications: [cert("AWS (SAA)")] }), off)).toBe(false);
    expect(isCardSettledByResume(data({ certifications: [] }), off)).toBe(true);
  });

  it("a year card that quotes no name is never settled by a save", () => {
    const anon = card("cert_0_year", "Certifications", "A certificate has no year. Add it.");
    expect(isCardSettledByResume(data({ certifications: [cert("AWS (SAA)", "2022")] }), anon)).toBe(false);
  });
});
