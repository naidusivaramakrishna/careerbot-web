/**
 * Code-review finding 2: two DIFFERENT cards that quote the same sentence are not one renumbered card.
 *
 * A weak-verb card and a missing-metric card about one bullet carry the same `before_example`. Treating the
 * pair as "the same issue under another id" dropped the resolved one with no Applied state and no Undo.
 * A renumbered card keeps its kind: same id family (the id with its numbers removed), or the same wording
 * once the entry number is taken out of a message that names the entry.
 */
import { describe, it, expect } from "vitest";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/types/api.types";
import { isRenumberedIssue } from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionIdentity";
import { reconcileServerSuggestions } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

const card = (id: string, message: string, extra: Partial<EnhancedSuggestion> = {}): EnhancedSuggestion => ({
  id, section: "Projects", message, fix_type: "auto", status: "pending", ...extra,
});

const SENTENCE = "Helped with the dashboard for the team.";

describe("isRenumberedIssue needs the same kind of card, not just the same quoted sentence", () => {
  const weak = card("project_1_sentence_weak_0", "Replace the weak verb 'Helped'.", { before_example: SENTENCE });
  const metric = card("project_1_metric_missing_0", "Add a measurable result.", { before_example: SENTENCE });

  it("a weak-verb card and a missing-metric card on one sentence are two cards", () => {
    expect(isRenumberedIssue(weak, metric)).toBe(false);
    expect(isRenumberedIssue(metric, weak)).toBe(false);
  });

  it("the same family under another number is the renumbered card", () => {
    expect(isRenumberedIssue(weak, { ...weak, id: "project_2_sentence_weak_0" })).toBe(true);
    expect(isRenumberedIssue(weak, { ...weak, id: "project_1_sentence_weak_3" })).toBe(true);
  });

  it("a card with no quoted sentence needs the same wording with the entry number taken out", () => {
    const a = card("project_2_company_missing", "Project 2 'Chat App': no company. Add where you built it.");
    expect(isRenumberedIssue(a, card("project_1_company_missing", "Project 1 'Chat App': no company. Add where you built it."))).toBe(true);
    expect(isRenumberedIssue(a, card("project_1_company_missing", "Project 1 'Quiz App': no company. Add where you built it."))).toBe(false);
  });

  it("a message that names no entry is compared as written (two anonymous cards differ only by number)", () => {
    const p2 = card("project_2_company_missing", "Project 2: No company.");
    expect(isRenumberedIssue(p2, card("project_1_company_missing", "Project 1: No company."))).toBe(false);
  });

  it("a different family with the same message is the same issue (the scan changed the card's kind)", () => {
    const a = card("cert_0_year", '"AWS" has no year.', { section: "Certifications" });
    expect(isRenumberedIssue(a, { ...a, id: "certifications_year_gap" })).toBe(true);
  });
});

describe("a resolved card is not swallowed by a pending card that quotes the same sentence", () => {
  it("keeps the applied weak-verb card visible next to the still-pending missing-metric card", () => {
    const weak = card("project_1_sentence_weak_0", "Replace the weak verb 'Helped'.", { before_example: SENTENCE });
    const metric = card("project_1_metric_missing_0", "Add a measurable result.", { before_example: SENTENCE });
    // The user applied the weak-verb card; the ledger says so and the scan still offers the metric card.
    const next = reconcileServerSuggestions([weak, metric], [metric], new Map([["project_1_sentence_weak_0", true]]), true);
    expect(next.map((c) => [c.id, c.status])).toEqual([
      ["project_1_sentence_weak_0", "fixed"],
      ["project_1_metric_missing_0", "pending"],
    ]);
  });

  it("does not drop the pending weak-verb card when the scan offers a metric card for the same sentence", () => {
    const weak = card("project_1_sentence_weak_0", "Replace the weak verb 'Helped'.", { before_example: SENTENCE });
    const metric = card("project_1_metric_missing_0", "Add a measurable result.", { before_example: SENTENCE });
    const next = reconcileServerSuggestions([weak], [metric]);
    expect(next.map((c) => c.id).sort()).toEqual(["project_1_metric_missing_0", "project_1_sentence_weak_0"]);
  });
});
