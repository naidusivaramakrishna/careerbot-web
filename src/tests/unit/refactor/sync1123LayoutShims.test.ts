/**
 * develop2 sync 2026-11-23 (AB#3593, develop2 269cc04a = PRs #558-#562). develop2 changed builder files that Stage 3 had moved into
 * src/modules/candidate-features/resume-builder/ and made them import, relatively, 10 files develop2 ADDED next to them at the old
 * paths. A sync does not move files, so those 10 stay where develop2 put them, and each relative import is served by a layout shim at
 * the matching module path (same pattern as the AB#3495 ResumeContext shim): marker + one re-export of the OLD alias, so there is one
 * module instance and every old-path vi.mock of these files still applies. This test proves: each shim is exactly marker + re-export;
 * it exposes the very same values as the real file; the moved files reach each shim only by their relative imports (no other product
 * file imports a shim). Delete together with the bridges in Stage 5 (or when the 10 files move into the module).
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as realAddEntryButton from "@/app/(resume)/builder/creation/_components/editor/AddEntryButton";
import * as realSummaryDetailsModal from "@/app/(resume)/builder/creation/_components/editor/sections/SummaryDetailsModal";
import * as realSuggestionOptions from "@/app/(resume)/builder/creation/_lib/suggestionOptions";
import * as realSummaryDetails from "@/app/(resume)/builder/creation/_lib/summaryDetails";
import * as realAdoptResumeEntries from "@/app/(resume)/builder/creation/_utils/adoptResumeEntries";
import * as realChangedTextBaselines from "@/app/(resume)/builder/creation/_utils/changedTextBaselines";
import * as realEntryOrder from "@/app/(resume)/builder/creation/_utils/entryOrder";
import * as realSafeStorage from "@/app/(resume)/builder/creation/_utils/safeStorage";
import * as realSectionDeleteRules from "@/app/(resume)/builder/creation/_utils/sectionDeleteRules";
import * as realImportProgress from "@/app/(resume)/builder/start/_components/importProgress";

import * as shimAddEntryButton from "@/modules/candidate-features/resume-builder/creation/_components/editor/AddEntryButton";
import * as shimSummaryDetailsModal from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/SummaryDetailsModal";
import * as shimSuggestionOptions from "@/modules/candidate-features/resume-builder/creation/_lib/suggestionOptions";
import * as shimSummaryDetails from "@/modules/candidate-features/resume-builder/creation/_lib/summaryDetails";
import * as shimAdoptResumeEntries from "@/modules/candidate-features/resume-builder/creation/_utils/adoptResumeEntries";
import * as shimChangedTextBaselines from "@/modules/candidate-features/resume-builder/creation/_utils/changedTextBaselines";
import * as shimEntryOrder from "@/modules/candidate-features/resume-builder/creation/_utils/entryOrder";
import * as shimSafeStorage from "@/modules/candidate-features/resume-builder/creation/_utils/safeStorage";
import * as shimSectionDeleteRules from "@/modules/candidate-features/resume-builder/creation/_utils/sectionDeleteRules";
import * as shimImportProgress from "@/modules/candidate-features/resume-builder/start/_components/importProgress";

type Mod = Record<string, unknown>;
const names = (m: Mod) => Object.keys(m).sort();
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const RB = "src/modules/candidate-features/resume-builder/";
const OLD = "src/app/(resume)/builder/";

// [path under resume-builder/ and under (resume)/builder/, the relative specifier(s) the moved files use, kind, shim module, real module]
// kind: n = export *, d = export { default } (no named runtime export), c = "use client" + default + type re-export
type Shim = [string, string, "n" | "d" | "c", Mod, Mod];
const SHIMS: Shim[] = [
  ["creation/_components/editor/AddEntryButton.tsx", "'../AddEntryButton'", "d", shimAddEntryButton as Mod, realAddEntryButton as Mod],
  ["creation/_components/editor/sections/SummaryDetailsModal.tsx", "'./SummaryDetailsModal'", "c", shimSummaryDetailsModal as Mod, realSummaryDetailsModal as Mod],
  ["creation/_lib/suggestionOptions.ts", "'../_lib/suggestionOptions'", "n", shimSuggestionOptions as Mod, realSuggestionOptions as Mod],
  ["creation/_lib/summaryDetails.ts", "'../../../_lib/summaryDetails'", "n", shimSummaryDetails as Mod, realSummaryDetails as Mod],
  ["creation/_utils/adoptResumeEntries.ts", "'../../../_utils/adoptResumeEntries'", "n", shimAdoptResumeEntries as Mod, realAdoptResumeEntries as Mod],
  ["creation/_utils/changedTextBaselines.ts", "'../_utils/changedTextBaselines' / './changedTextBaselines'", "n", shimChangedTextBaselines as Mod, realChangedTextBaselines as Mod],
  ["creation/_utils/entryOrder.ts", "'../../../_utils/entryOrder'", "n", shimEntryOrder as Mod, realEntryOrder as Mod],
  ["creation/_utils/safeStorage.ts", "'../_utils/safeStorage'", "n", shimSafeStorage as Mod, realSafeStorage as Mod],
  ["creation/_utils/sectionDeleteRules.ts", "'../../../_utils/sectionDeleteRules'", "n", shimSectionDeleteRules as Mod, realSectionDeleteRules as Mod],
  ["start/_components/importProgress.ts", "'./importProgress'", "n", shimImportProgress as Mod, realImportProgress as Mod],
];

const alias = (p: string) => `@/app/(resume)/builder/${p.replace(/\.tsx?$/, "")}`;
const expectedText = ([p, rel, kind]: Shim) => {
  const marker = `// @refactor-bridge AB#3593: layout shim for moved files importing ${rel}; real file ${OLD}${p} (new in develop2, left at its develop2 path by the 2026-11-23 sync) - delete in Stage 5`;
  const a = alias(p);
  if (kind === "n") return `${marker}\nexport * from '${a}';\n`;
  if (kind === "d") return `${marker}\nexport { default } from '${a}';\n`;
  return `"use client";\n${marker}\nexport { default } from '${a}';\nexport type { SummaryDetailsValue } from '${a}';\n`;
};

describe("develop2 sync 2026-11-23 layout shims (AB#3593)", () => {
  it("covers the 10 develop2 files the moved builder files import relatively", () => {
    expect(SHIMS).toHaveLength(10);
  });

  it.each(SHIMS)("%s: the shim is exactly marker + re-export of the old alias", (...shim) => {
    expect(read(`${RB}${shim[0]}`)).toBe(expectedText(shim));
  });

  it.each(SHIMS)("%s: the shim exposes the very same values as the real file", (p, _rel, kind, shim, real) => {
    expect(names(shim)).toEqual(names(real));
    if (kind !== "n") expect(names(real)).toEqual(["default"]);
    for (const k of names(real)) expect(shim[k]).toBe(real[k]);
  });

  it("the real files are not bridges (develop2 code, left in place)", () => {
    for (const [p] of SHIMS) expect(read(`${OLD}${p}`)).not.toContain("@refactor-bridge");
  });

  it("only the moved resume-builder files import a shim, and only by a relative specifier", () => {
    const shimPaths = new Set(SHIMS.map(([p]) => `${RB}${p}`.replace(/\.tsx?$/, "")));
    const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "src"], { cwd: process.cwd(), encoding: "utf8" })
      .split("\n").filter((f) => /\.(tsx?|jsx?)$/.test(f) && !f.startsWith("src/tests/"));
    const offenders: string[] = [];
    let relativeHits = 0;
    for (const f of files) {
      for (const m of read(f).matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)) {
        const s = m[1];
        const target = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? join(f, "..", s).replace(/\\/g, "/") : null;
        if (!target || !shimPaths.has(target.replace(/\.tsx?$/, ""))) continue;
        if (s.startsWith(".") && f.startsWith(RB)) relativeHits += 1;
        else offenders.push(`${f}: ${s}`);
      }
    }
    expect(offenders).toEqual([]);
    expect(relativeHits).toBeGreaterThanOrEqual(10);
  });
});
