// The one Stage 3 bridge rule (AB#2914 report, web Stage 5 B0): a file whose first 5 lines carry the bridge marker
// (see MARKER below). report.mjs re-exports it (isBridgeText / isBridge) and oldpaths.mjs, stage5-rewire.mjs and the
// vitest guard stage5BridgeIdentity.test.ts use it. Kept in its own file without a "#!" line, so vitest can import it.
// (This header does not spell the marker in its first 5 lines: the rule would otherwise match this file.)

const MARKER = "@refactor-bridge";

/** True when the first 5 lines of `text` contain the marker. */
export function isBridgeText(text) {
  return typeof text === "string" && text.split("\n").slice(0, 5).join("\n").includes(MARKER);
}
