/**
 * Web Stage 5 (AB#3964, ai-review P2 on PR 694): no test may mock, load or name a bridge a Stage 5 PR deleted, however the path is
 * written: a literal, a string concat or template, or built through the guard helpers oldSpec/pathOf (stage5Deleted.ts). A vi.mock of a
 * deleted path replaces nothing and passes silently, so the old-path gate (scripts/boundaries/oldpaths.mjs, G2) and this test read every
 * test file with the same analyser. The helpers stay usable to READ old content (a label, a git-history read); only a specifier position
 * (vi.mock / doMock / importActual / import() / require) is checked. Delete with the helpers in Stage 5.
 */
// vitest-affected-by: scripts/boundaries/stage5-deleted/
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { analyzeFile } from "../../../../scripts/boundaries/oldpaths.mjs";
import { stage5Deleted } from "./stage5Deleted";

const ts = createRequire(import.meta.url)("typescript");
const ROOT = process.cwd();

const deletedNames = (listed: Set<string>) => (cand: string | null): string | null => {
  if (cand === null) return null;
  for (const p of listed) if (cand === p || cand === p.replace(/\.(d\.ts|tsx?|jsx?|mjs|cjs)$/, "")) return p;
  return null;
};
const ctxFor = (listed: Set<string>) => ({
  ts,
  resolve: () => null,
  isBridge: () => false,
  fsDirs: new Set<string>(),
  underDirs: new Set<string>(),
  rootDirs: new Set<string>(),
  deletedNames: deletedNames(listed),
});

/** "file:line names <deleted path>" for every deleted path a source text mocks, loads or names. */
const hits = (file: string, text: string, listed: Set<string>): string[] =>
  (analyzeFile(file, text, ctxFor(listed)).named as { listed: string; line: number }[]).map((n) => `${file}:${n.line} names ${n.listed}`);

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|js|jsx|mjs)$/.test(n) ? [p] : [];
  });

describe("stage 5 deleted bridges: no test mocks or loads one (AB#3964)", () => {
  it("no test file names a deleted path (literal, concat, template, oldSpec or pathOf in a mock or load)", () => {
    const listed = stage5Deleted();
    expect(listed.size).toBeGreaterThan(0);
    const found = walk(join(ROOT, "src/tests")).flatMap((f) => hits(relative(ROOT, f), readFileSync(f, "utf8"), listed));
    expect(found).toEqual([]);
  });

  it("negative: a planted mock or load of a deleted path is caught however it is written", () => {
    const listed = new Set(["src/lib/gone.ts"]);
    const helpers = "const oldSpec = (...p: string[]) => ['@', ...p].join('/');\nconst pathOf = (...p: string[]) => p.join('/');\n";
    const planted = [
      "vi.mock('@/lib/gone', () => ({}));",
      "vi.doMock(oldSpec('lib', 'gone'), () => ({}));",
      "const OLD = oldSpec('lib', 'gone');\nvi.doMock(OLD, () => ({}));",
      "vi.doMock(pathOf('src', 'lib', 'gone.ts'), () => ({}));",
      "vi.doMock('@/' + 'lib' + '/gone', () => ({}));",
      "vi.doMock(`@/${'lib'}/gone`, () => ({}));",
      "export const m = import(oldSpec('lib', 'gone'));",
    ];
    for (const body of planted) expect(hits("src/tests/x.test.ts", `${helpers}${body}\n`, listed), body).toHaveLength(1);
  });

  it("the helpers stay usable to read old content: data that is neither a mock nor a load passes", () => {
    const listed = new Set(["src/lib/gone.ts"]);
    const body = "const oldSpec = (...p: string[]) => ['@', ...p].join('/');\nexport const label = oldSpec('lib', 'gone');\nexport const f = pathOf('src', 'lib', 'gone.ts');\n";
    expect(hits("src/tests/x.test.ts", body, listed)).toEqual([]);
    expect(hits("src/tests/x.test.ts", "vi.doMock(oldSpec('lib', 'live'), () => ({}));", listed)).toEqual([]);
  });
});
