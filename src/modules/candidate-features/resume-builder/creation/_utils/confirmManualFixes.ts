/**
 * Confirms each manual fix an editor Save satisfied, one after another, and reports the ones that failed.
 *
 * The Save has already stored the data, so a failed confirmation is not fatal; it only means the card was
 * not updated. It used to be swallowed (`.catch(() => undefined)`, an empty `catch`) and the card stayed
 * orange with no word why. One failure must not stop the others either: they are separate cards.
 */
export async function confirmManualFixes<Item extends { suggestion: unknown; value: string }>(
  items: readonly Item[],
  options: {
    /** An earlier confirmation returns a new scan whose ids can be renumbered: confirm only what is still the same pending card. */
    isStillPending: (suggestion: Item["suggestion"]) => boolean;
    apply: (item: Item) => Promise<void>;
    onConfirmed?: (item: Item) => void;
    /**
     * Confirmations on their way to the server, shared by every call. Each autosave confirms what it finds still
     * pending, and a card stays pending until the first answer arrives, so saves made while that answer was awaited
     * (an expiry date typed next to the year) re-sent the same confirmation, each one a full re-scan.
     */
    inFlight?: Set<string>;
    /** Identity of a confirmation for `inFlight`: the same card with the same value is the same confirmation. */
    keyOf?: (item: Item) => string;
  },
): Promise<string[]> {
  const failures: string[] = [];
  for (const item of items) {
    if (!options.isStillPending(item.suggestion)) continue;
    const key = options.inFlight && options.keyOf ? options.keyOf(item) : null;
    if (key !== null && options.inFlight!.has(key)) continue;
    if (key !== null) options.inFlight!.add(key);
    try {
      await options.apply(item);
      options.onConfirmed?.(item);
    } catch (error) {
      failures.push(error instanceof Error && error.message.trim() ? error.message.trim() : "the server did not confirm it");
    } finally {
      if (key !== null) options.inFlight!.delete(key);
    }
  }
  return failures;
}

/** The notice for a Save whose confirmations failed; empty when none did. */
export function confirmFailureNotice(failures: readonly string[]): string {
  if (failures.length === 0) return "";
  const what = failures.length === 1 ? "a suggestion" : `${failures.length} suggestions`;
  return `Your changes are saved, but ${what} could not be updated: ${failures[0]}`;
}
