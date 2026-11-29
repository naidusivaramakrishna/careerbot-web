/**
 * After a manual fix the backend re-scans and the new scan can hand an id to a different problem.
 * The page used to match cards by id only, so the new, still-open problem was shown as fixed
 * (with Undo) and a fixed card took on the new problem's text.
 *
 * Seen in the Certifications bug video: after the three off-domain certifications were dropped,
 * "1 certification belongs to a different field (Azure ...)" appeared as "Fixed via Auto Fix", and
 * "Java (Basic) has no year" as "Fixed via Manual Fix" after the user had only edited "Joy of computing".
 */
import { describe, it, expect } from "vitest";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/types/api.types";
import { reconcileConfirmedFix, reconcileServerSuggestions, reopenUndoneCard, skillUndoKey, skillUndoKeyForCard, undoTargetIn } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

const card = (
  id: string,
  message: string,
  extra: Partial<EnhancedSuggestion> = {},
): EnhancedSuggestion => ({ id, section: "Certifications", message, fix_type: "manual", status: "pending", ...extra });

const fixed = (id: string, message: string, extra: Partial<EnhancedSuggestion> = {}) =>
  card(id, message, { status: "fixed", undoAvailable: true, ...extra });

const OFF3 = "3 certifications belong to a different field than Java Developer. Drop them.";
const OFF1 = "1 certification belongs to a different field than Java Developer (Azure). Drop it.";

describe("reconcileServerSuggestions: an id reused for a different problem", () => {
  it("keeps the fixed card as it was and shows the new problem as pending", () => {
    const previous = [fixed("certifications_off_domain", OFF3, { fix_type: "auto" })];
    const server = [card("certifications_off_domain", OFF1, { fix_type: "auto" })];

    const next = reconcileServerSuggestions(previous, server, undefined, false, true);

    expect(next).toHaveLength(2);
    expect(next[0]).toMatchObject({ message: OFF3, status: "fixed", undoAvailable: true });
    expect(next[1]).toMatchObject({ message: OFF1, status: "pending" });
  });

  it("still keeps a fixed card fixed when a stale list repeats the same problem", () => {
    const previous = [fixed("certifications_off_domain", OFF3, { fix_type: "auto" })];
    const server = [card("certifications_off_domain", OFF3, { fix_type: "auto" })];

    const next = reconcileServerSuggestions(previous, server, undefined, false, true);

    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ status: "fixed", undoAvailable: true });
  });

  it("does not duplicate a fixed card the user typed a number into (its message was rewritten)", () => {
    const previous = [fixed("skills_evidence_gap", "supporting 20+ tasks", {
      fix_type: "auto", section: "Skills", before_example: "supporting n+ tasks",
    })];
    const server = [card("skills_evidence_gap", "supporting n+ tasks", {
      fix_type: "auto", section: "Skills", before_example: "supporting n+ tasks",
    })];

    const next = reconcileServerSuggestions(previous, server, undefined, false, true);

    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ status: "fixed", undoAvailable: true });
  });

  it("lets a pending card become the scan's card for the same id (Contact is renumbered)", () => {
    const previous = [card("contact_issue_0", "Add your LinkedIn URL.")];
    const server = [card("contact_issue_0", "Add your GitHub URL.")];

    const next = reconcileServerSuggestions(previous, server, undefined, false, true);

    expect(next.map((c) => [c.message, c.status])).toEqual([["Add your GitHub URL.", "pending"]]);
  });

  it("does not apply to the card an Undo just reopened", () => {
    // no resume text, and the page had rewritten the message: the server re-lists it as it was
    const previous = [fixed("some_card", "has 20 items", { fix_type: "auto" })];
    const server = [card("some_card", "has n items", { fix_type: "auto" })];

    const next = reconcileServerSuggestions(previous, server, undefined, false, true, false, new Set(), "some_card");

    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ message: "has n items", status: "pending" });
  });

  it("on load, an unbacked green card is replaced by the server's pending card, as before", () => {
    const previous = [fixed("certifications_off_domain", OFF3, { fix_type: "auto" })];
    const server = [card("certifications_off_domain", OFF1, { fix_type: "auto" })];

    const next = reconcileServerSuggestions(
      previous, server, new Map(), true, false, true, new Set(), undefined, true,
    );

    expect(next.map((c) => [c.message, c.status])).toEqual([[OFF1, "pending"]]);
  });

  it("with the server's applied ledger, keeps the fixed card and still shows the new problem", () => {
    const previous = [fixed("certifications_off_domain", OFF3, { fix_type: "auto" })];
    const server = [card("certifications_off_domain", OFF1, { fix_type: "auto" })];

    const next = reconcileServerSuggestions(
      previous, server, new Map([["certifications_off_domain", true]]), true, false, true,
    );

    expect(next.map((c) => [c.message, c.status])).toEqual([[OFF3, "fixed"], [OFF1, "pending"]]);
  });

  it("with the server's applied ledger, does not duplicate the same problem", () => {
    const previous = [fixed("certifications_off_domain", OFF3, { fix_type: "auto" })];
    const server = [card("certifications_off_domain", OFF3, { fix_type: "auto" })];

    const next = reconcileServerSuggestions(
      previous, server, new Map([["certifications_off_domain", true]]), true, false, true,
    );

    expect(next).toHaveLength(1);
    expect(next[0].status).toBe("fixed");
  });
});

describe("reconcileServerSuggestions: the backend's applied list keeps the old fix next to the new problem", () => {
  // The backend now leaves an applied id in its ledger while the scan offers that id for a DIFFERENT problem.
  const ledger = new Map([["cert_0_year", true]]);

  it("does not turn the new, still-open problem into a fixed card", () => {
    const previous = [fixed("cert_0_year", "Joy has no year."), card("cert_0_year", "Java (Basic) has no year.")];
    const server = [card("cert_0_year", "Java (Basic) has no year.")];

    const next = reconcileServerSuggestions(previous, server, ledger, false, false, false);

    expect(next.map((c) => [c.message, c.status])).toEqual([
      ["Joy has no year.", "fixed"],
      ["Java (Basic) has no year.", "pending"],
    ]);
  });

  it("still marks a pending card fixed when the server does not offer its id at all", () => {
    const previous = [card("cert_0_year", "Joy has no year.")];

    const next = reconcileServerSuggestions(previous, [], ledger, false, false, false);

    expect(next.map((c) => [c.message, c.status])).toEqual([["Joy has no year.", "fixed"]]);
  });

  it("shows the old fix and the new problem when the page only had the old card", () => {
    const previous = [card("cert_0_year", "Joy has no year.")];
    const server = [card("cert_0_year", "Java (Basic) has no year.")];

    const next = reconcileServerSuggestions(previous, server, ledger, false, false, false);

    expect(next.map((c) => [c.message, c.status])).toEqual([
      ["Joy has no year.", "fixed"],
      ["Java (Basic) has no year.", "pending"],
    ]);
  });

  it("keeps a pending card pending when the server offers that same problem again", () => {
    // a stale ledger entry must not turn a problem that is still offered into "Fix applied"
    const previous = [card("cert_0_year", "Joy has no year.")];
    const server = [card("cert_0_year", "Joy has no year.")];

    const next = reconcileServerSuggestions(previous, server, ledger, false, false, false);

    expect(next.map((c) => [c.message, c.status])).toEqual([["Joy has no year.", "pending"]]);
  });
});

describe("reconcileConfirmedFix: only the card the user acted on becomes fixed", () => {
  it("marks the card fixed with Undo when the list does not mention it again (normal case)", () => {
    const previous = [card("cert_0_year", "Joy has no year."), card("cert_1_year", "Java has no year.")];
    const server = [card("cert_1_year", "Java has no year.")];

    const next = reconcileConfirmedFix(previous, server, "cert_0_year", true);

    expect(next.map((c) => [c.id, c.status])).toEqual([["cert_0_year", "fixed"], ["cert_1_year", "pending"]]);
    expect(next[0].undoAvailable).toBe(true);
  });

  it("leaves another problem that now has the same id pending (Joy fixed, Java (Basic) renumbered into its id)", () => {
    const previous = [card("cert_0_year", "Joy of computing has no year."), card("cert_1_year", "Java Programming has no year.")];
    const server = [
      card("cert_0_year", "Java (Basic) - Hacker Rank has no year."),
      card("cert_1_year", "Java Programming has no year."),
    ];

    const next = reconcileConfirmedFix(previous, server, "cert_0_year", true);

    const joy = next.find((c) => c.message.startsWith("Joy"));
    const java = next.find((c) => c.message.startsWith("Java (Basic)"));
    expect(joy).toMatchObject({ status: "fixed", undoAvailable: true });
    expect(java).toMatchObject({ status: "pending" });
    expect(next.find((c) => c.message.startsWith("Java Programming"))?.status).toBe("pending");
    expect(next).toHaveLength(3);
  });

  it("shows the fixed card ahead of the new problem it shares an id with", () => {
    const previous = [card("contact_issue_0", "Add your LinkedIn URL."), card("c", "Other", { section: "Summary" })];
    const server = [card("contact_issue_0", "Add your GitHub URL."), card("c", "Other", { section: "Summary" })];

    const next = reconcileConfirmedFix(previous, server, "contact_issue_0", true);

    expect(next.map((c) => [c.message, c.status])).toEqual([
      ["Add your LinkedIn URL.", "fixed"],
      ["Add your GitHub URL.", "pending"],
      ["Other", "pending"],
    ]);
  });

  it("applying the new problem later fixes that one, not the earlier fixed card", () => {
    const afterFirst = [
      fixed("contact_issue_0", "Add your LinkedIn URL."),
      card("contact_issue_0", "Add your GitHub URL."),
    ];

    const next = reconcileConfirmedFix(afterFirst, null, "contact_issue_0", false);

    expect(next.map((c) => [c.message, c.status])).toEqual([
      ["Add your LinkedIn URL.", "fixed"],
      ["Add your GitHub URL.", "fixed"],
    ]);
  });

  it("restores the card when an older list repeats its id without it", () => {
    const previous = [card("cert_0_year", "Joy has no year.")];

    const next = reconcileConfirmedFix(previous, [card("cert_0_year", "Other problem.")], "cert_0_year", true);

    expect(next.map((c) => [c.message, c.status])).toEqual([
      ["Joy has no year.", "fixed"],
      ["Other problem.", "pending"],
    ]);
  });

  it("fixes the card the user acted on, not another pending card that now shares its id", () => {
    // an earlier response already put the fixed Joy card and the new Java (Basic) problem under cert_0_year
    const joy = card("cert_0_year", "Joy of computing has no year.");
    const previous = [fixed("cert_0_year", "Joy of computing has no year."), card("cert_0_year", "Java (Basic) has no year.")];
    const server = [card("cert_0_year", "Java (Basic) has no year.")];

    const next = reconcileConfirmedFix(previous, server, "cert_0_year", true, joy);

    expect(next.map((c) => [c.message, c.status])).toEqual([
      ["Joy of computing has no year.", "fixed"],
      ["Java (Basic) has no year.", "pending"],
    ]);
    expect(next[0].undoAvailable).toBe(true);
  });

  it("falls back to marking by id when the card was never on the page", () => {
    const next = reconcileConfirmedFix([], [card("x", "Server card.")], "x", true);
    expect(next.map((c) => [c.id, c.status])).toEqual([["x", "fixed"]]);
  });
});

// An Undo with no suggestion list in its reply (and the skill-removal Undo) reopens the undone card locally.
describe("reopenUndoneCard: Undo of an id that also has a pending card", () => {
  it("reopens the fixed card when it is the only card of the id", () => {
    const next = reopenUndoneCard([fixed("x", OFF3), card("y", "Other.")], "x");
    expect(next.map((c) => [c.id, c.status, c.undoAvailable])).toEqual([["x", "pending", undefined], ["y", "pending", undefined]]);
  });

  it("drops the undone card instead of showing a second pending card of the same id, and keeps the new problem", () => {
    const next = reopenUndoneCard([fixed("x", OFF3), card("x", OFF1)], "x");
    expect(next).toEqual([card("x", OFF1)]);
  });

  it("with the clicked card given, reopens only that finished fix: a second fixed card of the id stays green", () => {
    const older = fixed("x", OFF3);
    const newer = fixed("x", OFF1);
    const next = reopenUndoneCard([older, newer], "x", older);
    expect(next.map((c) => [c.message, c.status])).toEqual([[OFF3, "pending"], [OFF1, "fixed"]]);
  });

  it("when the clicked card was reworded meanwhile (no fixed card is that issue any more), reopens the fixed card of the id", () => {
    const next = reopenUndoneCard([fixed("x", OFF1)], "x", fixed("x", OFF3));
    expect(next.map((c) => [c.message, c.status])).toEqual([[OFF1, "pending"]]);
  });

  it("never turns a pending card of the id into anything else", () => {
    const pendingOnly = [card("x", OFF1)];
    expect(reopenUndoneCard(pendingOnly, "x")).toEqual(pendingOnly);
  });
});

// ai-review at 31b30c80 (P3, Codex CONFIRM; same mechanism as the carried F3): with the clicked card reworded during the
// Undo request, the fallback targeted EVERY fixed card of the id. With two finished fixes under one id, a reply with no
// list reopened both as pending (two pending cards of one id). It falls back only when the id has one fixed card.
describe("undoTargetIn / reopenUndoneCard: the clicked card was reworded and the id has two finished fixes", () => {
  const OTHER = "Reworded meanwhile: add the issuing year.";
  it("touches neither fixed card when it cannot tell which one the server undid", () => {
    const previous = [fixed("x", OFF3), fixed("x", OFF1)];
    const clicked = fixed("x", OTHER);
    expect(undoTargetIn(previous, "x", clicked)).toBe(clicked);
    expect(reopenUndoneCard(previous, "x", clicked)).toEqual(previous);
  });

  it("still falls back to the only fixed card of the id (control)", () => {
    const previous = [fixed("x", OFF1), card("y", "Other.")];
    expect(undoTargetIn(previous, "x", fixed("x", OTHER))).toBeUndefined();
    expect(reopenUndoneCard(previous, "x", fixed("x", OTHER)).map((c) => [c.id, c.status])).toEqual([["x", "pending"], ["y", "pending"]]);
  });

  it("keeps the clicked card as the target when the list still shows it", () => {
    const older = fixed("x", OFF3);
    expect(undoTargetIn([older, fixed("x", OFF1)], "x", older)).toBe(older);
  });
});

describe("skillUndoKey: local skill Undo data is per card, not per (reusable) id", () => {
  it("two skills under one id get two keys; a card's key is its own skill's", () => {
    expect(skillUndoKey("s1", "Docker")).not.toBe(skillUndoKey("s1", "Kubernetes"));
    expect(skillUndoKeyForCard("s1", "'Docker' is listed but not demonstrated in your experience.")).toBe(skillUndoKey("s1", " docker "));
    expect(skillUndoKeyForCard("s1", "Add a metric to your summary.")).toBeNull();
  });
});
