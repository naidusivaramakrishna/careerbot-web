/**
 * develop2 sync 2026-11-26b (AB#3850, develop2 1d4af52b = PR #636): proves the sync's port, file by file (data in syncAB3850.ts).
 * (1) Every leaf #636 changed (and each of its 4 new files, placed in the modules) is develop2's file at its old path with exactly the
 * listed lines replaced and the listed lines added; every replaced line differs only in its quoted import specifiers (or is the one
 * pre-sync AB#3480 type fix), and every specifier this sync rewrote reaches the very same file as develop2's specifier (through the old-path
 * bridges, split doors and shims). (2) The new files' old paths are bridges and hand out the leaves' values; the ScoreTab bridge also
 * re-exports develop2's new scoreRowTitle. (3) #636's new tests mock the leaves, never an old-path bridge, exactly as SYNC_AB3850_LEAF_MOCKERS
 * lists. (4) Revert proofs: a dropped develop2 line, an unlisted change and a missing listed line all fail checkSyncAB3850.
 * Delete with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, normalize } from "node:path";

import { describe, expect, it } from "vitest";

import * as newExportOptions from "@/modules/candidate-features/resume-builder/_lib/exportOptions";
import * as newSavedStyle from "@/modules/candidate-features/resume-builder/_lib/savedStyle";
import * as newSectionMenu from "@/modules/candidate-features/resume-builder/creation/_components/editor/SectionMenu";
import * as newScoreTab from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";
import * as newResumeFileName from "@/modules/candidate-features/resume-core/resumeFileName";

import {
  SYNC_AB3850_LEAF_MOCKERS, SYNC_AB3850_PORTS, SYNC_AB3850_PRE, SYNC_AB3850_RENAMED_TESTS, SYNC_AB3850_UNDO, checkSyncAB3850,
  develop2TextAB3850, preSyncTextAB3850, undoSyncAB3850,
} from "./syncAB3850";
import { undoAB3851 } from "./resumeBuilderRewireAB3851";
import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";
import { undoSyncAB3897 } from "./syncAB3897";
import { undoPR682 } from "./featurePR682";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
// Stage 5 D PRs delete old bridges: a deleted bridge reads as it was before the deletion (git history, stage5Deleted.ts)
const read = (p: string) => (isStage5Deleted(p) ? stage5DeletedText(p) : readFileSync(join(ROOT, p), "utf8"));
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const LEAVES = Object.keys(SYNC_AB3850_PORTS).sort();
const stripComments = (text: string) =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? " ");
const QUOTED = /(["'])([^"']+)\1/g;
const specsOf = (line: string) => [...line.matchAll(QUOTED)].map((m) => m[2]);
// the one pre-sync line that is not an import (resume-core/resumeApi.ts, AB#3480 lint/type fix de39340c; on develop2-refactor before the sync)
const NOT_AN_IMPORT = "    const response = await httpClient.post<{ id?: string; _id?: string; skill?: { id?: string } }>(";
const TS_LINE = /^[ \t]*\/\/ @ts-expect-error TS\d+ AB#3612: pre-existing type error, moved as-is$/;

// '@/x' -> src/x, './x' -> next to `from` (a path under src/); the file it names (extension or /index added)
const resolveFile = (from: string, spec: string): string | null => {
  const raw = spec.startsWith("@/") ? `src/${spec.slice(2)}` : spec.startsWith(".") ? normalize(join(dirname(from), spec)).replace(/\\/g, "/") : null;
  if (raw === null) return null;
  for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    if (isStage5Deleted(raw + ext)) return raw + ext; // a bridge deleted in Stage 5 still names its (virtual) file
    if (existsSync(join(ROOT, raw + ext)) && /\.[jt]sx?$/.test(raw + ext)) return raw + ext;
  }
  return null;
};
// follows files that only re-export one module (old-path bridges, one-leaf split doors, layout shims) to the file that holds the code
const finalFile = (file: string, seen = new Set<string>()): string => {
  if (seen.has(file)) throw new Error(`re-export cycle at ${file}`);
  seen.add(file);
  const stmts = stripComments(read(file)).split(/;?\r?\n/).map((l) => l.trim()).filter((l) => l && !/^['"]use client['"];?$/.test(l));
  const targets = new Set<string>();
  for (const s of stmts) {
    const m = s.match(/^export (?:\*|type \{[^}]*\}|\{[^}]*\}) from ['"]([^'"]+)['"];?$/);
    if (!m) return file;
    targets.add(resolveFile(file, m[1]) ?? `unresolved:${m[1]}`);
  }
  return targets.size === 1 ? finalFile([...targets][0], seen) : file;
};
// the pre-sync text of a ported leaf, or null for a file this sync added
const preSyncOrNull = (leaf: string): string | null => {
  try {
    execFileSync("git", ["cat-file", "-e", `${SYNC_AB3850_PRE}:src/modules/${leaf}`], { cwd: ROOT, stdio: ["ignore", "ignore", "ignore"] });
  } catch {
    return null;
  }
  return preSyncTextAB3850(leaf);
};
// the listed replacements this sync made (a leaf line the leaf did not have before the sync)
const pairsNewInSync = (leaf: string) => {
  const pre = new Set((preSyncOrNull(leaf) ?? "").split("\n").map((l) => l.replace(/\r$/, "")));
  return SYNC_AB3850_PORTS[leaf].pairs.filter(([now]) => !pre.has(now));
};

describe("develop2 sync 1126b (AB#3850): #636 ported into the moved files", () => {
  it("covers the 15 bridged files #636 changed and its 4 new source files", () => {
    expect(LEAVES).toHaveLength(19);
    expect(SYNC_AB3850_UNDO.size).toBe(11);
    for (const leaf of SYNC_AB3850_UNDO) expect(LEAVES).toContain(leaf);
  });

  it.each(LEAVES)("%s is develop2's file with exactly the listed lines changed", (leaf) => {
    // sync AB#3897: develop2 #657 changed parserApi.ts again in place; checked as it was before that sync (undoSyncAB3897 proves the rest)
    expect(() => checkSyncAB3850(leaf, undoSyncAB3897(`modules/${leaf}`, read(`src/modules/${leaf}`)))).not.toThrow();
  });

  it.each(LEAVES)("%s: every replaced line differs only in its quoted specifiers; the added lines are the AB#3612 type comments", (leaf) => {
    for (const [now, then] of SYNC_AB3850_PORTS[leaf].pairs) {
      if (now === NOT_AN_IMPORT) {
        expect(leaf).toBe("candidate-features/resume-core/resumeApi.ts");
        continue;
      }
      expect(now.replace(QUOTED, "Q"), now).toBe(then.replace(QUOTED, "Q"));
      expect(now).toMatch(/\bimport\b/);
    }
    for (const [line] of SYNC_AB3850_PORTS[leaf].extra) expect(line).toMatch(TS_LINE);
  });

  it.each(LEAVES)("%s: each specifier this sync rewrote reaches the same file as develop2's", (leaf) => {
    const { old } = SYNC_AB3850_PORTS[leaf];
    for (const [now, then] of pairsNewInSync(leaf)) {
      const a = specsOf(now);
      const b = specsOf(then);
      expect(a).toHaveLength(1);
      expect(b).toHaveLength(1);
      const mine = resolveFile(`src/modules/${leaf}`, a[0]);
      const theirs = resolveFile(`src/${old}`, b[0]);
      expect(mine, a[0]).not.toBeNull();
      expect(theirs, b[0]).not.toBeNull();
      expect(finalFile(mine as string), `${a[0]} vs ${b[0]}`).toBe(finalFile(theirs as string));
      expect(a[0]).not.toMatch(/(?:^|\/)index$/); // a split door or the leaf, never a module index
    }
  });

  it("the sync rewrote 12 specifiers (the rest were rewritten by the moves before it)", () => {
    expect(LEAVES.flatMap((leaf) => pairsNewInSync(leaf))).toHaveLength(12);
  });

  it("the 4 new files' old paths are bridges to the leaves, with the very same values", () => {
    const rows: Array<[string, string, Mod | null, Mod, boolean]> = [
      [pathOf("app", "(resume)", "builder", "_lib", "exportOptions.ts"), // bridge deleted in Stage 5 D2c (AB#3972): its text is read from git history
        "candidate-features/resume-builder/_lib/exportOptions.ts", null, newExportOptions, false],
      [pathOf("app", "(resume)", "builder", "_lib", "savedStyle.ts"), // bridge deleted in Stage 5 D2c (AB#3972): its text is read from git history
        "candidate-features/resume-builder/_lib/savedStyle.ts", null, newSavedStyle, false],
      [pathOf("app", "(resume)", "builder", "creation", "_components", "editor", "SectionMenu.tsx"), // bridge deleted in Stage 5 D2a (AB#3970): its text is read from git history
        "candidate-features/resume-builder/creation/_components/editor/SectionMenu.tsx", null, newSectionMenu, true],
      [pathOf("utils", "resumeFileName.ts"), // bridge deleted in Stage 5 D5b (AB#3986): its text is read from git history
        "candidate-features/resume-core/resumeFileName.ts", null, newResumeFileName, false],
    ];
    for (const [oldPath, leaf, oldMod, newMod, hasDefault] of rows) {
      expect(SYNC_AB3850_PORTS[leaf].old).toBe(oldPath);
      const spec = `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
      const lines = [`// @refactor-bridge AB#3850: moved to src/modules/${leaf} - delete in Stage 5`, `export * from '${spec}';`];
      if (hasDefault) lines.push(`export { default } from '${spec}';`);
      expect(read(`src/${oldPath}`)).toBe(`${lines.join("\n")}\n`);
      expect(names(newMod).length).toBeGreaterThan(0);
      if (oldMod === null) continue;
      expect(names(oldMod)).toEqual(names(newMod));
      for (const k of names(newMod)) expect(oldMod[k], k).toBe(newMod[k]);
    }
  });

  it("the ScoreTab bridge also hands out develop2's new scoreRowTitle, the leaf's", () => {
    // the ScoreTab bridge was deleted in Stage 5 D2a (AB#3970): read its text from git history
    const bridge = read(`src/${pathOf("app", "(resume)", "builder", "creation", "_components", "score", "ScoreTab.tsx")}`);
    expect(bridge).toContain("scoreRowTitle");
    expect(typeof newScoreTab.scoreRowTitle).toBe("function");
  });

  it("the resume list route file (held for #636) is develop2's file byte for byte", () => {
    const page = "src/app/(resume)/builder/start/list/page.tsx";
    // AB#3851 (resume list route finish) later rewired its imports to the module doors and moved its Resume type into the module;
    // undoAB3851 puts those lines back first
    expect(read(page)).not.toBe(undoAB3851(page, read(page)));
    expect(undoAB3851(page, read(page))).toBe(execFileSync("git", ["show", `1d4af52b:${page}`], { cwd: ROOT, encoding: "utf8" }));
  });

  it("#636's new tests mock leaves only, exactly as SYNC_AB3850_LEAF_MOCKERS lists (ResumeListPage.test: the userApi leaf)", () => {
    const MOCK = /\bvi\s*\.\s*(?:mock|doMock)\s*(?:<[^>]*>)?\s*\(\s*['"`]([^'"`]+)['"`]/g;
    const newTests = [...new Set(Object.values(SYNC_AB3850_LEAF_MOCKERS).flat())].filter((t) => !t.endsWith("/ResumeListPage.test.tsx")).sort();
    expect(newTests).toHaveLength(9);
    const found: Record<string, string[]> = {};
    for (const t of newTests) {
      for (const m of stripComments(read(t)).matchAll(MOCK)) {
        const f = resolveFile(t, m[1]);
        if (f === null) continue; // a package (next/navigation, sonner)
        expect(finalFile(f), `${t} mocks ${m[1]}, an old-path bridge`).toBe(f);
        if (m[1].startsWith("@/modules/")) (found[m[1]] ??= []).push(t);
      }
    }
    const listed = Object.fromEntries(Object.entries(SYNC_AB3850_LEAF_MOCKERS)
      .map(([leaf, ts]) => [leaf, ts.filter((t) => !t.endsWith("/ResumeListPage.test.tsx"))] as const)
      .filter(([, ts]) => ts.length > 0)
      .map(([leaf, ts]) => [leaf, [...ts].sort()]));
    expect(Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.sort()]))).toEqual(listed);
    const listPage = "src/tests/unit/features/resume-builder-enhancer/ResumeListPage.test.tsx";
    expect([...stripComments(read(listPage)).matchAll(MOCK)].map((m) => m[1])).toContain("@/modules/candidate-features/profile/userApi");
    expect(SYNC_AB3850_LEAF_MOCKERS["@/modules/candidate-features/profile/userApi"]).toContain(listPage);
  });

  it("the test develop2 renamed exists only under its new name", () => {
    for (const [from, to] of Object.entries(SYNC_AB3850_RENAMED_TESTS)) {
      expect(existsSync(join(ROOT, from))).toBe(false);
      expect(existsSync(join(ROOT, to))).toBe(true);
    }
  });

  it("undoSyncAB3850 gives the older guards the pre-sync text, and leaves other files alone", () => {
    for (const leaf of SYNC_AB3850_UNDO) {
      const pre = preSyncTextAB3850(leaf);
      expect(undoSyncAB3850(leaf, read(`src/modules/${leaf}`))).toBe(pre);
      expect(undoSyncAB3850(leaf, pre)).toBe(pre);
    }
    const other = "candidate-features/resume-builder/creation/_components/job/JobMatchTab.tsx";
    expect(undoSyncAB3850(other, "x")).toBe("x");
    expect(SYNC_AB3850_PRE).toBe("f9a2d6ef");
  });

  it("revert proof: a dropped develop2 line, an unlisted change and a missing listed line all fail the check", () => {
    const leaf = "candidate-features/resume-builder/creation/_components/editor/SectionItem.tsx";
    const text = read(`src/modules/${leaf}`);
    const lines = text.split("\n");
    const d2 = develop2TextAB3850(leaf).split("\n");
    const menu = lines.findIndex((l) => l.includes('from "./SectionMenu"'));
    expect(menu).toBeGreaterThan(0);
    // develop2's SectionMenu import dropped (a lost develop2 change)
    expect(() => checkSyncAB3850(leaf, [...lines.slice(0, menu), ...lines.slice(menu + 1)].join("\n"))).toThrow();
    // an unlisted change to a code line
    const body = lines.findIndex((l, i) => i > menu + 5 && l.trim().length > 10);
    expect(() => checkSyncAB3850(leaf, lines.map((l, i) => (i === body ? `${l} ` : l)).join("\n"))).toThrow();
    // the listed specifier rewrite undone (develop2's old-path line instead of the listed leaf line)
    const [now, then] = SYNC_AB3850_PORTS[leaf].pairs[0];
    expect(() => checkSyncAB3850(leaf, text.replace(now, then))).toThrow();
    // develop2's own text is not the leaf
    expect(() => checkSyncAB3850(leaf, d2.join("\n"))).toThrow();
    // (Codex r1 P3) a leaf-only line moved to another place fails: the PreviewPanel type comment one line lower
    const pp = "candidate-features/resume-builder/creation/_components/PreviewPanel.tsx";
    const ppLines = undoPR682(pp, read(`src/modules/${pp}`)).split("\n"); // develop2 PR #682 edits put back (featurePR682.ts)
    const at = ppLines.findIndex((l) => l.replace(/\r$/, "") === SYNC_AB3850_PORTS[pp].extra[0][0]);
    expect(at).toBeGreaterThan(0);
    expect(() => checkSyncAB3850(pp, ppLines.join("\n"))).not.toThrow();
    const moved = [...ppLines.slice(0, at), ppLines[at + 1], ppLines[at], ...ppLines.slice(at + 2)];
    expect(() => checkSyncAB3850(pp, moved.join("\n"))).toThrow();
  });
});
