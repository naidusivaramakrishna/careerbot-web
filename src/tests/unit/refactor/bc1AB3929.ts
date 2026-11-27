/**
 * Web Stage 5 BC1 (AB#3929, plan refactor-work/web-stage5-bridge-inventory.md sec. 7): next build now type-checks the app. The
 * dockerfile installs with `npm install --legacy-peer-deps`, which leaves out the nested @types/react 18 (under @hello-pangea/dnd)
 * that declares the global JSX namespace, so the dockerfile build failed on this one leaf's `JSX.Element` (TS2503) while an
 * `npm ci` tree passed. The line now names `React.JSX.Element` (a type annotation the build erases: no runtime change).
 * The Stage 3 guards pin this leaf through syncAB3850 (checkSyncAB3850 puts this line back first), so they keep proving what they
 * proved; any other change still fails them. bc1AB3929.test.ts pins the leaf to its base blob with only this line changed.
 * Not a test file (no .test suffix). Delete with the bridges in Stage 5.
 */

/** The leaf (under src/modules) BC1 edited. */
export const BC1_AB3929_LEAF = "candidate-features/resume-builder/creation/_components/PreviewPanel.tsx";
/** develop2-refactor before BC1 (the PR base). */
export const BC1_AB3929_BASE = "e7790a5d";
/** [the line now, the line before BC1]. */
export const BC1_AB3929_LINE: readonly [string, string] = [
  "    const templateMap: { [key: string]: React.JSX.Element } = {",
  "    const templateMap: { [key: string]: JSX.Element } = {",
];

/**
 * `text` (a leaf under src/modules, as read) with the BC1 line put back. Other leaves, and a text that does not have the BC1 line
 * (already undone, or BC1 reverted), come back unchanged; a text with the BC1 line more than once throws.
 */
export const undoBC1AB3929 = (leaf: string, text: string): string => {
  if (leaf !== BC1_AB3929_LEAF) return text;
  const lines = text.split("\n");
  const at = lines.flatMap((line, i) => (line === BC1_AB3929_LINE[0] ? [i] : []));
  if (at.length > 1) throw new Error(`bc1AB3929: ${leaf} has the BC1 line ${at.length} times`);
  if (at.length === 0) return text;
  lines[at[0]] = BC1_AB3929_LINE[1];
  return lines.join("\n");
};
