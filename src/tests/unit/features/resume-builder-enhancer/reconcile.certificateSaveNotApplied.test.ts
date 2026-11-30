/**
 * Certifications bug: after one certificate suggestion was applied, the other, untouched suggestions were
 * shown as "Fix applied".
 *
 * Cause: a section Save marks every pending card of that section that the returned list no longer holds as
 * fixed. Certificate cards are named by POSITION (`cert_1_year`) or by one model verdict
 * (`certifications_off_domain`, `cert_0_unbacked`), and careerbot-ai renumbers / re-judges them on every
 * scan, so "missing from the list" does not mean "applied". Now such a card turns green only when the
 * saved resume proves it; otherwise it stays pending.
 */
import { describe, it, expect } from "vitest";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/types/api.types";
import { reconcileServerSuggestions, type ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import {
  isCertificateCardSettledByResume,
  isPositionalCertificateCard,
} from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionSection";

const card = (id: string, message: string, extra: Partial<EnhancedSuggestion> = {}): EnhancedSuggestion => ({
  id, section: "Certifications", message, fix_type: "manual", status: "pending", ...extra,
});

const AWS_YEAR = '"AWS Certified Cloud Practitioner" has no year. Add the year you earned it.';
const ORACLE_YEAR = '"Oracle Certified Professional Java SE 11" has no year. Add the year you earned it.';
const CKA_ISSUER = '"Kubernetes Administrator CKA" does not say who issued it. Add the issuing body.';
const UNBACKED = '"Spring Professional" certifies \'Spring\', but your skills list names none of them. Add: Spring';
const OFF_DOMAIN = '2 certifications belong to a different field than Java Developer ("AWS Certified Cloud Practitioner", "Kubernetes Administrator CKA"). Drop them.';

const resume = (certs: Array<{ name: string; issuer?: string; issueDate?: string }>) =>
  ({ certifications: certs.map((c) => ({ issuer: "", issueDate: "", ...c })) }) as unknown as ResumeData;

const save = (
  previous: EnhancedSuggestion[],
  server: EnhancedSuggestion[],
  data: ResumeData,
) =>
  reconcileServerSuggestions(
    previous, server, new Map(), false, false, false,
    new Set(["Certifications"]), undefined, undefined,
    (c) => isCertificateCardSettledByResume(data, c),
  );

describe("section Save: certificate cards missing from the returned list", () => {
  const previous = [
    card("cert_0_year", AWS_YEAR),
    card("cert_1_year", ORACLE_YEAR),
    card("cert_2_issuer", CKA_ISSUER),
    card("cert_3_unbacked", UNBACKED, { fix_type: "auto" }),
    card("certifications_off_domain", OFF_DOMAIN, { fix_type: "auto" }),
  ];
  // The re-scan lists only the Oracle card (the others were renumbered / re-judged away).
  const server = [card("cert_1_year", ORACLE_YEAR)];
  const data = resume([
    { name: "AWS Certified Cloud Practitioner" },
    { name: "Oracle Certified Professional Java SE 11", issueDate: "2022" }, // the one the user edited
    { name: "Kubernetes Administrator CKA" },
    { name: "Spring Professional" },
  ]);

  it("does not mark an untouched certificate card as applied", () => {
    const next = save(previous, server, data);
    for (const id of ["cert_0_year", "cert_2_issuer", "cert_3_unbacked", "certifications_off_domain"]) {
      expect(next.find((c) => c.id === id)).toMatchObject({ status: "pending" });
    }
  });

  it("still lists exactly the cards the server lists, with the server's own text", () => {
    const next = save(previous, server, data);
    expect(next.filter((c) => c.status === "fixed")).toHaveLength(0);
    expect(next.find((c) => c.id === "cert_1_year")).toMatchObject({ message: ORACLE_YEAR, status: "pending" });
  });

  it("marks a card applied (no Undo) when the saved resume really settles it", () => {
    const settled = resume([
      { name: "AWS Certified Cloud Practitioner", issueDate: "2021" },
      { name: "Oracle Certified Professional Java SE 11", issueDate: "2022" },
      { name: "Kubernetes Administrator CKA", issuer: "CNCF" },
      { name: "Spring Professional" },
    ]);
    const next = save(previous, [], settled);
    expect(next.find((c) => c.id === "cert_0_year")).toMatchObject({ status: "fixed", undoAvailable: false });
    expect(next.find((c) => c.id === "cert_1_year")).toMatchObject({ status: "fixed", undoAvailable: false });
    expect(next.find((c) => c.id === "cert_2_issuer")).toMatchObject({ status: "fixed", undoAvailable: false });
    // cannot be read from the resume, so a Save never settles them
    expect(next.find((c) => c.id === "cert_3_unbacked")).toMatchObject({ status: "pending" });
    expect(next.find((c) => c.id === "certifications_off_domain")).toMatchObject({ status: "pending" });
  });

  it("treats the off-domain card as settled once none of the certificates it lists remain", () => {
    const next = save(previous, [], resume([{ name: "Oracle Certified Professional Java SE 11" }]));
    expect(next.find((c) => c.id === "certifications_off_domain")).toMatchObject({ status: "fixed", undoAvailable: false });
  });

  it("does not trust the position in the id: a renumbered list cannot settle the wrong card", () => {
    // `cert_0_year` named the AWS certificate; a certificate was removed, so index 0 is now Oracle (with a year).
    const shifted = resume([{ name: "Oracle Certified Professional Java SE 11", issueDate: "2022" }]);
    const next = save([card("cert_0_year", AWS_YEAR)], [], shifted);
    expect(next[0]).toMatchObject({ id: "cert_0_year", status: "pending" });
  });
});

describe("section Save: other sections keep the existing rule", () => {
  it("still marks an omitted non-certificate card in the saved section as applied", () => {
    const summary = { id: "suggestion-1", section: "Summary", message: "Add a summary.", fix_type: "manual", status: "pending" } as EnhancedSuggestion;
    const next = reconcileServerSuggestions([summary], [], new Map(), false, false, false, new Set(["Summary"]));
    expect(next[0]).toMatchObject({ status: "fixed", undoAvailable: false });
  });

  it("still marks `missing_certifications` applied once a certificate exists", () => {
    const missing = card("missing_certifications", "No certifications listed. Add at least one.");
    const next = save([missing], [], resume([{ name: "AWS Certified Developer" }]));
    expect(next[0]).toMatchObject({ status: "fixed", undoAvailable: false });
  });
});

describe("helpers", () => {
  it("recognises positional certificate ids only", () => {
    expect(isPositionalCertificateCard("cert_2_year")).toBe(true);
    expect(isPositionalCertificateCard("cert_0_unbacked")).toBe(true);
    expect(isPositionalCertificateCard("certifications_off_domain")).toBe(true);
    expect(isPositionalCertificateCard("missing_certifications")).toBe(false);
    expect(isPositionalCertificateCard("skills_evidence_gap")).toBe(false);
  });

  it("is not settled when the card names no certificate or the certificate is gone", () => {
    expect(isCertificateCardSettledByResume(resume([]), { id: "cert_0_year", message: "Add the year." })).toBe(false);
    expect(isCertificateCardSettledByResume(resume([]), { id: "cert_0_year", message: AWS_YEAR })).toBe(false);
  });
});
