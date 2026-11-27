/**
 * Web Stage 5 (B0, plan refactor-work/web-stage5-bridge-inventory.md sec. 5): the guards' stage5Undo helper and the rows folder
 * src/tests/unit/refactor/stage5-rows/. Every rows file must be valid and every row must still apply to the file it names (a later
 * edit of a rewired line has to update its row, otherwise the guards that read that file would throw). The row logic itself is
 * tested with the rewire tool (scripts/boundaries/test_stage5_rewire.mjs). Delete with stage5Undo.ts.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync as fsReadFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { undoRows } from "../../../../scripts/boundaries/stage5-rows.mjs";
import { readFileSync, stage5GitGrepWith, stage5Key, stage5Lists, stage5Undo } from "./stage5Undo";

const ROOT = process.cwd();

describe("stage5Undo (web Stage 5 B0)", () => {
  it("every rows file is valid and every row still applies to the file it names (files deleted since are skipped)", () => {
    for (const list of stage5Lists()) {
      for (const f of new Set(list.rows.map((r) => r.file))) {
        if (!existsSync(join(ROOT, f))) continue;
        expect(() => stage5Undo(f, fsReadFileSync(join(ROOT, f), "utf8")), `${list.name}: ${f}`).not.toThrow();
      }
    }
  });

  it("readFileSync is node:fs for files without rows and for files outside src/ (string and Buffer reads)", () => {
    const self = "src/tests/unit/refactor/stage5Undo.ts";
    expect(readFileSync(join(ROOT, self), "utf8")).toBe(fsReadFileSync(join(ROOT, self), "utf8"));
    expect(readFileSync(self, { encoding: "utf8" })).toBe(fsReadFileSync(self, "utf8"));
    expect(readFileSync("package.json", "utf8")).toBe(fsReadFileSync("package.json", "utf8"));
    const buf = readFileSync(join(ROOT, "package.json"));
    expect(Buffer.isBuffer(buf) && buf.equals(fsReadFileSync(join(ROOT, "package.json")))).toBe(true);
  });

  it("stage5GitGrep is `git grep` itself without rows (same list, same exit-1 error when nothing matches)", () => {
    const args = ["-l", "--untracked", "-F", "-e", "stage5GitGrepWith", "--", "src/tests/unit/refactor"];
    expect(stage5GitGrepWith([], args, { cwd: ROOT, encoding: "utf8" })).toBe(execFileSync("git", ["grep", ...args], { cwd: ROOT, encoding: "utf8" }));
    expect(() => stage5GitGrepWith([], ["-lE", "zz-no-such-text-[0-9]{40}", "--", "src/lib"])).toThrow(expect.objectContaining({ status: 1 }));
  });

  it("stage5GitGrep with rows matches a file on its undone text: adds, drops, pathspecs, -F and -E; other options throw", () => {
    // fixture rows on a real file: pretend its stage5Undo line was "// <OLD>" before Stage 5 (OLD is built from parts, so no file holds it)
    const file = "src/tests/unit/refactor/stage5Undo.ts";
    const lines = fsReadFileSync(join(ROOT, file), "utf8").split("\n");
    const at = lines.findIndex((l) => l.startsWith("export const stage5Undo = "));
    const OLD = ["zz", "Stage5", "Old", "Marker"].join("");
    const lists = [{ name: "1-1.json", pr: 1, rows: [{ file, line: at + 1, before: `// ${OLD}`, after: lines[at] }], handEdits: [] }];
    const grep = (args: string[]) => stage5GitGrepWith(lists, args, { cwd: ROOT, encoding: "utf8" });
    expect(grep(["-l", "-F", "-e", OLD, "--", file])).toBe(`${file}\n`); // added: only the undone text has it
    expect(grep(["-lE", `zzStage5Old[A-Z]arker`, "--", "src/tests/*.ts"])).toBe(`${file}\n`); // -E, a glob pathspec
    expect(() => grep(["-l", "-F", lines[at].slice(0, 40), "--", file])).toThrow(expect.objectContaining({ status: 1 })); // dropped
    expect(() => grep(["-l", "-F", "-e", OLD, "--", "src/lib"])).toThrow(expect.objectContaining({ status: 1 })); // outside the pathspec
    expect(() => grep(["-l", "-i", "-F", OLD, "--", file])).toThrow(/unsupported git grep option -i/);
    expect(() => grep(["-F", OLD, "--", file])).toThrow(/expected -l/);
  });

  it("keys: absolute and repo paths under src/; anything else is a wiring mistake", () => {
    expect(stage5Key(join(ROOT, "src", "lib", "a.ts"))).toBe("src/lib/a.ts");
    expect(stage5Key("src/lib/a.ts")).toBe("src/lib/a.ts");
    expect(() => stage5Key("modules/b2c/a.ts")).toThrow(/repo path/);
    expect(() => stage5Undo("package.json", "{}")).toThrow(/repo path/);
  });

  it("a recorded specifier swap is put back; the newest rows file first", () => {
    const older = { name: "1-2.json", pr: 1, rows: [{ file: "src/x.ts", line: 1, before: "import a from '@/lib/old';", after: "import a from '@/modules/m/a';" }] };
    const newer = { name: "3-4.json", pr: 3, rows: [{ file: "src/x.ts", line: 1, before: "import a from '@/modules/m/a';", after: "import a from './a';" }] };
    expect(undoRows("src/x.ts", "import a from './a';\n", [newer, older])).toBe("import a from '@/lib/old';\n");
  });
});
