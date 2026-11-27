/**
 * Undo of a card that added a whole entry.
 *
 * Reported: with no certificate, the user added one. The page offered its issuer and year cards. Undoing the
 * certificate card brought "No certifications listed" back, but the issuer and year cards stayed next to it, although
 * the server had restored the section (its snapshot lists only the original card).
 *
 * An Undo response is the restored section, so a pending card of the undone card's section that it no longer lists
 * belongs to the undone fix. The other sections keep the partial-response rule: an omission there proves nothing.
 */
import { describe, it, expect } from "vitest";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/types/api.types";
import { reconcileServerSuggestions } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

const card = (id: string, section: string, message: string, status: EnhancedSuggestion["status"] = "pending"): EnhancedSuggestion => ({
  id, section, message, fix_type: "manual", status,
});

const MISSING = card("missing_certifications", "Certifications", "No certifications listed. Add at least one.");
const ISSUER = card("cert_0_issuer", "Certifications", '"AWS Certified Solutions Architect" does not say who issued it.');
const YEAR = card("cert_0_year", "Certifications", '"AWS Certified Solutions Architect" has no year.');
const SUMMARY = card("suggested_summary_0", "Summary", "Replace the summary.");

const states = (cards: EnhancedSuggestion[]) => cards.map((c) => `${c.id}:${c.status}`).sort();

// what the page shows after the certificate card was applied: its own card green, the two it offered pending
const afterApply = [{ ...MISSING, status: "fixed" as const, undoAvailable: true }, ISSUER, YEAR, SUMMARY];

// the Undo response: the restored state, which lists the original card only (for the Certifications section)
const restored = [MISSING, SUMMARY];

// the call undoFix makes: the undone card out of the list, its section passed as the last argument
const undo = (previous: EnhancedSuggestion[], server: EnhancedSuggestion[], undoneId: string) =>
  reconcileServerSuggestions(
    previous.filter((c) => c.id !== undoneId), server,
    undefined, false, false, false, undefined, undefined, undefined, undefined,
    previous.find((c) => c.id === undoneId)?.section,
  );

describe("Undo of a whole-entry card", () => {
  it("takes away the cards the fix offered and brings the original card back", () => {
    const next = undo(afterApply, restored, "missing_certifications");

    expect(states(next)).toEqual(["missing_certifications:pending", "suggested_summary_0:pending"]);
  });

  it("keeps a pending card of another section that the response does not list", () => {
    const other = card("project_1_company_missing", "Projects", "Add the company.");

    const next = undo([...afterApply, other], restored, "missing_certifications");

    expect(states(next)).toContain("project_1_company_missing:pending");
    expect(states(next)).not.toContain("cert_0_issuer:pending");
  });

  it("keeps a card the page made up for a deleted section", () => {
    const local = card("section-deleted-certifications", "Certifications", "Add content to this section.");

    const next = undo([...afterApply, local], restored, "missing_certifications");

    expect(states(next)).toContain("section-deleted-certifications:pending");
  });

  it("keeps a card of the same section that the restored list still offers", () => {
    const next = undo(afterApply, [MISSING, ISSUER, SUMMARY], "missing_certifications");

    expect(states(next)).toEqual(["cert_0_issuer:pending", "missing_certifications:pending", "suggested_summary_0:pending"]);
  });

  it("without the section, nothing changes: the partial-response rule still applies", () => {
    const next = reconcileServerSuggestions(
      afterApply.filter((c) => c.id !== "missing_certifications"), restored,
    );

    expect(states(next)).toContain("cert_0_issuer:pending");
    expect(states(next)).toContain("cert_0_year:pending");
  });
});
