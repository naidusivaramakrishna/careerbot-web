/**
 * develop2 sync 2026-11-23 (AB#3593, develop2 269cc04a = PRs #558-#562): develop2 changed builder files that Stage 3 had moved into
 * src/modules/candidate-features/resume-builder/ and made them import, relatively, 10 files develop2 ADDED next to them at the old paths.
 * A sync moves nothing, so those 10 stay where develop2 put them, and each moved importer names the real file by its old
 * '@/app/(resume)/builder/...' alias (fix round: the first version served the relative imports with 10 layout shims, which put 10 extra
 * modules into the page JS; owner rule: no page-JS growth before Stage 5). One module instance, and every old-path vi.mock of these files
 * still applies. This test proves: the 10 real files are develop2's code at their develop2 paths (not bridges, unchanged by the sync);
 * nothing exists at their module mirror paths (no shim); the product imports of them from the module are exactly the pinned list, each
 * by the exact old alias; no product file reaches a mirror path; the scan flags the shim form (self-check).
 * Part 6 (AB#3665) moved the 10 files to their module mirror paths (git mv, byte-identical) and left bridges at the old paths; the 32
 * importers were NOT rewired (they still name the old alias, now a bridge: one module instance, and every mock of these files was
 * repointed to the leaf). The checks below follow that state: each old path is an AB#3665 bridge, the leaf at the mirror path is develop2's
 * blob, the 64 imports are unchanged, and only the bridges and the files moved together in part 6 reach a mirror path. Delete when a
 * rewire PR turns the 64 imports back into relative imports (SYNC_FOLLOWUPS) or with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

import { describe, expect, it } from "vitest";

const RB = "src/modules/candidate-features/resume-builder/";
const OLD = "src/app/(resume)/builder/";
const SYNC_D2 = "269cc04a";
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

// the 10 develop2 files, as [path under (resume)/builder/ without extension, extension]
const LEFT: Array<[string, string]> = [
  ["creation/_components/editor/AddEntryButton", ".tsx"],
  ["creation/_components/editor/sections/SummaryDetailsModal", ".tsx"],
  ["creation/_lib/suggestionOptions", ".ts"],
  ["creation/_lib/summaryDetails", ".ts"],
  ["creation/_utils/adoptResumeEntries", ".ts"],
  ["creation/_utils/changedTextBaselines", ".ts"],
  ["creation/_utils/entryOrder", ".ts"],
  ["creation/_utils/safeStorage", ".ts"],
  ["creation/_utils/sectionDeleteRules", ".ts"],
  ["start/_components/importProgress", ".ts"],
];
const LEFT_KEYS = new Set(LEFT.map(([p]) => p));
const alias = (p: string) => `@/app/(resume)/builder/${p}`;

// moved importer (under resume-builder/) -> the develop2 files it imports, in source order; each import names the old alias exactly
const SECTION = "creation/_components/editor/sections/";
const ADD = "creation/_components/editor/AddEntryButton";
const ORDER = "creation/_utils/entryOrder";
const ADOPT = "creation/_utils/adoptResumeEntries";
const DELETE_RULES = "creation/_utils/sectionDeleteRules";
const IMPORTS: Record<string, string[]> = {
  ...Object.fromEntries(["Achievements", "Awards", "BarAdmissionsAndLicenses", "CertificatesAndClearances", "ConferencePresentations",
    "EditorialActivities", "Hobbies", "Interests", "Languages", "Licenses", "MaritimeCertifications", "Patents", "PortsExperience",
    "Publications", "References", "ResearchGrants", "SeaServiceRecord", "ServiceRecord", "VesselsOperated", "Volunteering",
  ].map((s) => [`${SECTION}${s}.tsx`, [ORDER, ADD]])),
  ...Object.fromEntries(["Certifications", "Internships", "Projects", "WorkExperience"].map((s) => [`${SECTION}${s}.tsx`, [ORDER, ADOPT, ADD]])),
  [`${SECTION}Education.tsx`]: [ADOPT, ADD, DELETE_RULES],
  [`${SECTION}Skills.tsx`]: [ADD, DELETE_RULES],
  [`${SECTION}ProfessionalSummary.tsx`]: ["creation/_lib/summaryDetails", "creation/_components/editor/sections/SummaryDetailsModal"],
  "creation/_context/ScoreContext.tsx": ["creation/_utils/safeStorage"],
  "creation/_hooks/useAISuggestions.ts": ["creation/_lib/suggestionOptions"],
  "creation/_hooks/useFixedTextHighlights.ts": ["creation/_utils/changedTextBaselines"],
  "creation/_utils/fixedSuggestionsStorage.ts": ["creation/_utils/changedTextBaselines"],
  "start/_components/UploadResumeModal.tsx": ["start/_components/importProgress"],
};

// static import / export-from / side-effect import / dynamic import() specifiers
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g;
const resolve = (file: string, s: string) => {
  const raw = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? normalize(join(dirname(file), s)) : null;
  return raw === null ? null : raw.replace(/\\/g, "/").replace(/\.(tsx?|jsx?)$/, "").replace(/\/index$/, "");
};
type Scan = { left: Array<[string, string]>; offenders: string[] };
// one file's imports of the 10 files: hits on the real old path (with the specifier used) and any specifier that reaches a mirror path
const scan = (file: string, text: string): Scan => {
  const out: Scan = { left: [], offenders: [] };
  for (const m of text.matchAll(SPEC)) {
    const target = resolve(file, m[1]);
    if (target?.startsWith(OLD) && LEFT_KEYS.has(target.slice(OLD.length))) out.left.push([target.slice(OLD.length), m[1]]);
    if (target?.startsWith(RB) && LEFT_KEYS.has(target.slice(RB.length))) out.offenders.push(`${file}: ${m[1]} (module mirror path, no file)`);
  }
  return out;
};
const productFiles = () =>
  execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "src"], { cwd: process.cwd(), encoding: "utf8" })
    .split("\n").filter((f) => /\.(tsx?|jsx?|mjs)$/.test(f) && !f.startsWith("src/tests/") && !/\.(test|spec)\.[jt]sx?$/.test(f));

describe("develop2 sync 2026-11-23: moved files import develop2's 10 new files by their old alias, no layout shims (AB#3593)", () => {
  it("covers the 10 develop2 files and 32 moved importers (64 imports)", () => {
    expect(LEFT).toHaveLength(10);
    expect(Object.keys(IMPORTS)).toHaveLength(32);
    expect(Object.values(IMPORTS).flat()).toHaveLength(64);
    for (const ps of Object.values(IMPORTS)) for (const p of ps) expect(LEFT_KEYS.has(p), p).toBe(true);
  });

  it.each(LEFT)("%s: the old path is a part 6 bridge and the leaf at the mirror path is develop2's code (unchanged)", (p, ext) => {
    const file = `${OLD}${p}${ext}`;
    expect(existsSync(join(process.cwd(), file)), file).toBe(true);
    expect(read(file)).toContain("// @refactor-bridge AB#3665: moved to ");
    const leaf = `${RB}${p}${ext}`;
    let d2: string;
    try {
      d2 = execFileSync("git", ["rev-parse", `${SYNC_D2}:${file}`], { cwd: process.cwd(), encoding: "utf8" }).trim();
    } catch {
      // fails closed: PR CI checks out with fetch-depth 0, and vitest runs nowhere shallow
      throw new Error(`sync1123OldPathImports: develop2 commit ${SYNC_D2} is not in this clone; fetch full history (git fetch --unshallow) to check ${file}`);
    }
    expect(execFileSync("git", ["hash-object", leaf], { cwd: process.cwd(), encoding: "utf8" }).trim()).toBe(d2);
  });

  it.each(LEFT)("%s: exactly one file exists at the module mirror path (the moved file, no layout shim beside it)", (p, ext) => {
    for (const e of [".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.tsx"]) {
      expect(existsSync(join(process.cwd(), `${RB}${p}${e}`)), `${RB}${p}${e}`).toBe(e === ext);
    }
  });

  it("the module imports the 10 files exactly as pinned, each by the old alias; only the bridges and the part 6 files reach a mirror path", () => {
    const found: Record<string, string[]> = {};
    const offenders: string[] = [];
    // the 10 old-path bridges re-export their leaf; a file moved together in part 6 (its old path is an AB#3665 bridge) imports its moved
    // siblings relatively, as it did at its old path
    const bridgeOf10 = (f: string) => LEFT.some(([p, ext]) => f === `${OLD}${p}${ext}`);
    const movedInPart6 = (f: string) => f.startsWith(RB) && existsSync(join(process.cwd(), `${OLD}${f.slice(RB.length)}`)) &&
      read(`${OLD}${f.slice(RB.length)}`).includes("// @refactor-bridge AB#3665: moved to ");
    for (const f of productFiles()) {
      const { left, offenders: bad } = scan(f, read(f));
      if (!bridgeOf10(f) && !movedInPart6(f)) offenders.push(...bad);
      if (!f.startsWith(RB)) continue;
      for (const [p, s] of left) {
        if (s !== alias(p)) offenders.push(`${f}: ${s} (not the exact old alias ${alias(p)})`);
        (found[f.slice(RB.length)] ??= []).push(p);
      }
    }
    expect(offenders).toEqual([]);
    expect(found).toEqual(IMPORTS);
  });

  it("the scan flags the shim form and accepts the alias form (self-check)", () => {
    const f = `${RB}${SECTION}Awards.tsx`;
    expect(scan(f, `import AddEntryButton from "../AddEntryButton";`).offenders).toEqual([`${f}: ../AddEntryButton (module mirror path, no file)`]);
    expect(scan(f, `import { x } from '../../../_utils/entryOrder';`).offenders).toHaveLength(1);
    expect(scan(f, `export * from "@/modules/candidate-features/resume-builder/${ORDER}";`).offenders).toHaveLength(1);
    expect(scan(f, `import AddEntryButton from "${alias(ADD)}";`)).toEqual({ left: [[ADD, alias(ADD)]], offenders: [] });
    // a relative specifier from an old-path file still reaches the real file (develop2's own layout), and is not an offender
    expect(scan(`${OLD}${SECTION}SummaryDetailsModal.tsx`, `import AddEntryButton from "../AddEntryButton";`))
      .toEqual({ left: [[ADD, "../AddEntryButton"]], offenders: [] });
    expect(scan(f, `const m = await import("${alias(ORDER)}.ts");`).left).toEqual([[ORDER, `${alias(ORDER)}.ts`]]);
  });
});
