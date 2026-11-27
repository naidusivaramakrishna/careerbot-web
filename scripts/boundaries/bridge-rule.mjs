// The one Stage 3 bridge rule (AB#2914 report, web Stage 5 B0): a file whose first 5 lines contain "@refactor-bridge".
// report.mjs re-exports it (isBridgeText / isBridge) and oldpaths.mjs, stage5-rewire.mjs and the vitest guard
// stage5BridgeIdentity.test.ts use it. Kept in its own file without a "#!" line, so vitest can import it.

/** True when the first 5 lines of `text` contain "@refactor-bridge". */
export function isBridgeText(text) {
  return typeof text === "string" && text.split("\n").slice(0, 5).join("\n").includes("@refactor-bridge");
}
