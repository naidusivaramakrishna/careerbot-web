/**
 * Was the fix the user just made applied? The backend leaves an applied id out of its applied-fix ledger
 * while the latest scan lists that id as pending. The app read that as "not applied", so after a manual
 * fix (whose re-scan reuses ids for other problems) the card never turned green and had no Undo.
 */
import { describe, it, expect } from "vitest";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/types/api.types";
import { resolutionFromLedger } from "@/modules/candidate-features/resume-builder/creation/_utils/fixResolution";

const card = (id: string, message: string, extra: Partial<EnhancedSuggestion> = {}): EnhancedSuggestion =>
  ({ id, section: "Certifications", message, fix_type: "manual", ...extra });

const JOY = card("cert_0_year", "Joy of computing has no year.");
const JAVA = card("cert_0_year", "Java (Basic) has no year.");

describe("resolutionFromLedger", () => {
  it("says nothing when the response has no ledger", () => {
    expect(resolutionFromLedger(undefined, "apply_fix", "cert_0_year", JOY, [])).toBeUndefined();
  });

  it("confirms an id the ledger lists", () => {
    const ledger = [{ suggestion_id: "cert_0_year", status: "applied" }];
    expect(resolutionFromLedger(ledger, "apply_fix", "cert_0_year", JOY, [JAVA])).toBe(true);
  });

  it("says nothing for a ledger that is not an apply response", () => {
    expect(resolutionFromLedger([], "section_save", "cert_0_year", JOY, [])).toBeUndefined();
  });

  it("is not applied when the ledger omits the id and the same problem is offered again", () => {
    expect(resolutionFromLedger([], "apply_fix", "cert_0_year", JOY, [JOY])).toBe(false);
  });

  it("is applied when the ledger omits the id but the scan offers a DIFFERENT problem under it", () => {
    expect(resolutionFromLedger([], "apply_fix", "cert_0_year", JOY, [JAVA])).toBe(true);
  });

  it("is not applied when the same problem is offered next to a different one", () => {
    expect(resolutionFromLedger([], "apply_fix", "cert_0_year", JOY, [JAVA, JOY])).toBe(false);
  });

  it("is not applied when the ledger omits the id and nothing is offered under it", () => {
    expect(resolutionFromLedger([], "apply_fix", "cert_0_year", JOY, [card("other", "x")])).toBe(false);
    expect(resolutionFromLedger([], "apply_fix", "cert_0_year", JOY, null)).toBe(false);
  });

  it("is not applied when the card the user acted on is unknown", () => {
    expect(resolutionFromLedger([], "apply_fix", "cert_0_year", undefined, [JAVA])).toBe(false);
  });

  it("treats the suggested summary as the same issue however it was reworded", () => {
    const before = card("suggested_summary_0", "Replace your summary.", { section: "Summary", before_example: "Old summary" });
    const reoffered = card("suggested_summary_0", "Replace your summary.", { section: "Summary", before_example: "New summary" });
    expect(resolutionFromLedger([], "apply_fix", "suggested_summary_0", before, [reoffered])).toBe(false);
  });
});
