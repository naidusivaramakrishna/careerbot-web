import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/doors/apiTypes";
import { isSameIssue } from "./suggestionIdentity";

/**
 * Does the server's applied-fix ledger confirm the fix the user just made?
 *
 * `true`: confirmed. `false`: the apply did not complete. `undefined`: the ledger says nothing
 * (not an apply response), keep looking at the suggestion list and the score.
 *
 * The backend leaves an applied id out of the ledger while the latest scan still lists that id as
 * pending, so a re-offered suggestion is not shown as "Fix applied" with nothing changed. That is
 * right when the SAME problem is offered again. But the re-scan behind a manual fix also reuses ids
 * for different problems (see isSameIssue): the fix WAS applied, the ledger just does not say so.
 * Reading that as "not applied" left the card pending, with no Undo, and showed the new problem in
 * its place. When what is offered under the id is a different problem than the card the user acted
 * on, the fix is confirmed.
 */
export function resolutionFromLedger(
  ledger: unknown,
  operationType: unknown,
  suggestionId: string,
  original: EnhancedSuggestion | undefined,
  offered: EnhancedSuggestion[] | null,
): boolean | undefined {
  if (!Array.isArray(ledger)) return undefined;
  const isApplied = ledger.some(item =>
    !!item && typeof item === "object" && (item as { suggestion_id?: unknown }).suggestion_id === suggestionId,
  );
  if (isApplied) return true;
  if (operationType !== "apply_fix") return undefined;

  const offeredUnderId = (offered ?? []).filter(card => card.id === suggestionId);
  if (original && offeredUnderId.length > 0 && !offeredUnderId.some(card => isSameIssue(card, original))) {
    return true;
  }
  return false;
}
