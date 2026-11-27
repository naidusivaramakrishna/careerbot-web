/**
 * Acceptance for AB#3148 / AB#3156 ("after clicking Add on ONE certification suggestion the OTHER, unapplied
 * suggestions show as Applied with Edit and Undo, the clicked one is still offered, and Undo says 'No applied
 * suggestions to delete'"), for a certificate year card and for the same shape of card in Education and Projects.
 *
 * Every card here is named by a POSITION (cert_0_year, education_issue_0_year, project_1_company_missing) and the
 * scan renumbers them after every apply, so the page must tell cards apart by what they say, not by their id.
 */
import { describe, it, expect } from "vitest";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/types/api.types";
import { reconcileConfirmedFix, reconcileServerSuggestions, type ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { isCardSettledByResume } from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionSection";

const mk = (id: string, section: string, message: string, extra: Partial<EnhancedSuggestion> = {}): EnhancedSuggestion =>
  ({ id, section, message, fix_type: "manual", status: "pending", ...extra }) as EnhancedSuggestion;

interface Family {
  name: string;
  section: string;
  // The three cards the page shows, and what the scan lists after the first one was applied (it renumbered).
  a: EnhancedSuggestion;
  b: EnhancedSuggestion;
  c: EnhancedSuggestion;
  afterApply: EnhancedSuggestion[];
  resume: ResumeData;
}

const resume = (over: Record<string, unknown>) => over as unknown as ResumeData;

const certMsg = (name: string) => `"${name}" has no year. Add the year you earned it so a recruiter can see how current it is.`;
const AWS = certMsg("AWS Certified Cloud Practitioner");
const ORACLE = certMsg("Oracle Certified Professional Java SE 11");
const CKA = '"Kubernetes Administrator CKA" does not say who issued it. Add the issuing body.';

const families: Family[] = [
  {
    name: "certificate",
    section: "Certifications",
    a: mk("cert_0_year", "Certifications", AWS),
    b: mk("cert_1_year", "Certifications", ORACLE),
    c: mk("cert_2_issuer", "Certifications", CKA),
    afterApply: [mk("cert_0_year", "Certifications", ORACLE), mk("cert_1_issuer", "Certifications", CKA)],
    resume: resume({ certifications: [
      { name: "AWS Certified Cloud Practitioner", issuer: "", issueDate: "2021" },
      { name: "Oracle Certified Professional Java SE 11", issuer: "", issueDate: "" },
      { name: "Kubernetes Administrator CKA", issuer: "", issueDate: "" },
    ] }),
  },
  {
    name: "education field",
    section: "Education",
    a: mk("education_issue_0_year", "Education", "Your B.Tech entry has no finishing year. Add it."),
    b: mk("education_issue_1_year", "Education", "Your Intermediate entry has no finishing year. Add it."),
    c: mk("education_issue_2_year", "Education", "Your Secondary entry has no finishing year. Add it."),
    afterApply: [
      mk("education_issue_0_year", "Education", "Your Intermediate entry has no finishing year. Add it."),
      mk("education_issue_1_year", "Education", "Your Secondary entry has no finishing year. Add it."),
    ],
    resume: resume({ education: [
      { school: "T", degree: "B.Tech", endDate: "2023" },
      { school: "I", degree: "Intermediate", endDate: "" },
      { school: "S", degree: "Secondary", endDate: "" },
    ] }),
  },
  {
    name: "project field",
    section: "Projects",
    a: mk("project_1_company_missing", "Projects", "Project 1 'Quiz App': no company. Add where you built it."),
    b: mk("project_2_company_missing", "Projects", "Project 2 'Chat App': no company. Add where you built it."),
    c: mk("project_3_company_missing", "Projects", "Project 3 'Blog': no company. Add where you built it."),
    afterApply: [
      mk("project_1_company_missing", "Projects", "Project 1 'Chat App': no company. Add where you built it."),
      mk("project_2_company_missing", "Projects", "Project 2 'Blog': no company. Add where you built it."),
    ],
    resume: resume({ projects: [
      { title: "Quiz App", company: "Acme" },
      { title: "Chat App", company: "" },
      { title: "Blog", company: "" },
    ] }),
  },
];

const view = (cards: EnhancedSuggestion[]) => cards.map((c) => `${c.status}:${c.message}`);

// A card that names an entry by number ("Project 2 'Chat App'") shows the freshest text the scan sent, and the scan
// numbers the entries as they are NOW, so the number may legitimately differ from the one on the older card. What
// must stay the same is which problem it is (the entry's name and the wording), and that it is listed once.
const kindOf = (message: string) =>
  message.replace(/\b(project|internship|experience|work experience|education|certification)\s+\d+\b/gi, "$1");

describe.each(families)("$name cards", (family) => {
  const { a, b, c, afterApply, section } = family;
  const settle = (card: EnhancedSuggestion) => isCardSettledByResume(family.resume, card);

  describe("(a) the user applies the first card and the scan renumbers the rest", () => {
    const previous = [a, b, c];
    const ledger = new Map([[a.id, true]]);
    const next = reconcileServerSuggestions(previous, afterApply, ledger, false, false, false);

    it("shows the applied card as Applied with Undo, and each other card once, pending", () => {
      expect(next.filter((x) => x.status === "fixed").map((x) => [x.message, x.undoAvailable])).toEqual([[a.message, true]]);
      expect(next.filter((x) => x.status === "pending").map((x) => kindOf(x.message)).sort())
        .toEqual([kindOf(b.message), kindOf(c.message)].sort());
      expect(next).toHaveLength(3);
    });

    it("stays the same when the scan is repeated (a later autosave response)", () => {
      const again = reconcileServerSuggestions(next, afterApply, ledger, false, false, false);
      expect(view(again).sort()).toEqual(view(next).sort());
    });

    it("keeps the same picture when a section Save follows", () => {
      const saved = reconcileServerSuggestions(next, afterApply, ledger, false, false, false, new Set([section]), undefined, undefined, settle);
      expect(view(saved).sort()).toEqual(view(next).sort());
    });
  });

  describe("(b) the id of the applied card is now used for another problem", () => {
    it("gives exactly one fixed and one pending card for it (reconcileConfirmedFix)", () => {
      const next = reconcileConfirmedFix([a, b, c], afterApply, a.id, true, a);
      expect(next.filter((x) => x.status === "fixed").map((x) => x.message)).toEqual([a.message]);
      expect(next.filter((x) => x.status === "pending" && x.id === a.id).map((x) => kindOf(x.message))).toEqual([kindOf(b.message)]);
      expect(next.find((x) => x.message === a.message)?.undoAvailable).toBe(true);
    });
  });

  describe("(c) a section Save while the server still lists the applied card", () => {
    const applied = { ...a, status: "fixed" as const, undoAvailable: true };
    const current = [applied, b, c];

    it("leaves the other cards pending", () => {
      const next = reconcileServerSuggestions(current, [a], new Map([[a.id, true]]), false, false, false, new Set([section]), undefined, undefined, settle);
      expect(next.find((x) => x.id === a.id)).toMatchObject({ status: "fixed", undoAvailable: true });
      expect(next.find((x) => x.id === b.id)).toMatchObject({ status: "pending" });
      expect(next.find((x) => x.id === c.id)).toMatchObject({ status: "pending" });
    });

    it("does the same when the server lists nothing", () => {
      const next = reconcileServerSuggestions(current, [], new Map([[a.id, true]]), false, false, false, new Set([section]), undefined, undefined, settle);
      expect(next.map((x) => x.status)).toEqual(["fixed", "pending", "pending"]);
    });
  });
});

describe("certificate: a reworded cert_N_unbacked after Apply (Microsoft Azure -> Azure)", () => {
  const UNBACKED_MS = "\"Microsoft Azure\" certifies 'Azure', but your skills list names none of them. Add: Azure";
  const UNBACKED_AZ = "\"Azure\" certifies 'Azure', but your skills list names none of them. Add: Azure";
  const before = mk("cert_3_unbacked", "Certifications", UNBACKED_MS, { fix_type: "auto" });
  const reworded = mk("cert_3_unbacked", "Certifications", UNBACKED_AZ, { fix_type: "auto" });

  it("reconcileConfirmedFix: one fixed (what was applied) and one pending (what is left)", () => {
    const next = reconcileConfirmedFix([before], [reworded], "cert_3_unbacked", true, before);
    expect(next.map((x) => [x.status, x.message])).toEqual([["fixed", UNBACKED_MS], ["pending", UNBACKED_AZ]]);
  });

  it("the applied-fix ledger gives the same", () => {
    const next = reconcileServerSuggestions([before], [reworded], new Map([["cert_3_unbacked", true]]), false, false, false);
    expect(next.map((x) => [x.status, x.message])).toEqual([["fixed", UNBACKED_MS], ["pending", UNBACKED_AZ]]);
  });

  it("a following section Save keeps exactly one of each", () => {
    const first = reconcileConfirmedFix([before], [reworded], "cert_3_unbacked", true, before);
    const data = resume({ certifications: [{ name: "Azure", issuer: "", issueDate: "" }] });
    const next = reconcileServerSuggestions(first, [reworded], new Map([["cert_3_unbacked", true]]), false, false, false, new Set(["Certifications"]), undefined, undefined, (card) => isCardSettledByResume(data, card));
    expect(next.map((x) => [x.status, x.message])).toEqual([["fixed", UNBACKED_MS], ["pending", UNBACKED_AZ]]);
  });
});
