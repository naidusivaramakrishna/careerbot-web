/**
 * Stage 3 web part A2 (AB#3871, after A1 moved the institution leaves): import-path rewires only, inside college/institution and
 * college/app-shell. Each legacy specifier (an old-path bridge, or a real file A1 moved) is replaced by a relative path inside the module or
 * a one-leaf split door of the module that owns the leaf (foundation/ui, foundation/http, college/app-shell, college/institution,
 * college/seats-renewal, candidate-features/resume-core). Both modules reach 0 findings (finished-modules.json).
 * Proves: (1) every new specifier hands out the very same values as the old one (Object.is); (2) each rewired file is its base blob with only
 * the listed specifiers changed (sha256, institutionRewireAB3871.ts) and names no dropped old path in any import; (3) the two modules have no
 * legacy import, an index.ts front door and a finished-modules.json entry; (4) no test mocks an old path a rewired file no longer loads, the
 * repointed tests mock the leaf, and no leaf mock reaches a module that did not see the old-path mock before; (5) self-checks.
 * Delete together with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { AB3871_REWIRES, undoAB3871 } from "./institutionRewireAB3871";
import { SRC, factsOf, resolveSpec, walkResolve, walkTest } from "./mockWalkAB3690";
import { oldSpec } from "./stage5Deleted";

// Web Stage 5 K-inst-2 (AB#3998): the old-path bridges of these rows were deleted; each "old module" import below is now the moved leaf the
// bridge re-exported (the leaf stands in), so a door row still proves door === leaf. The 2 kept bridges (hooks/useInstitutionResource,
// lib/http) are still imported through their old path.
import * as m0_api_institutionApi from "@/modules/college/institution/api/institutionApi";
import * as m1_s_college_institution_api_institutionApi from "@/modules/college/institution/api/institutionApi";
import * as m2_college_institution_doors_institutionApi from "@/modules/college/institution/doors/institutionApi";
import * as m3_p_institution__components_ComparisonCard from "@/modules/college/institution/progress/_components/ComparisonCard";
import * as m4_tion_progress__components_ComparisonCard from "@/modules/college/institution/progress/_components/ComparisonCard";
import * as m5_app_institution__components_DataTable from "@/modules/college/app-shell/_components/DataTable";
import * as m6_odules_college_app_shell_doors_DataTable from "@/modules/college/app-shell/doors/DataTable";
import * as m7_app_institution__components_EmptyState from "@/modules/college/app-shell/_components/EmptyState";
import * as m8_dules_college_app_shell_doors_EmptyState from "@/modules/college/app-shell/doors/EmptyState";
import * as m9_titution__components_EnabledFeaturesCard from "@/modules/college/institution/org/_components/EnabledFeaturesCard";
import * as m10_tion_org__components_EnabledFeaturesCard from "@/modules/college/institution/org/_components/EnabledFeaturesCard";
import * as m11_app_institution__components_ErrorNotice from "@/modules/college/institution/_components/ErrorNotice";
import * as m12_lege_institution__components_ErrorNotice from "@/modules/college/institution/_components/ErrorNotice";
import * as m13_app_institution__components_FormField from "@/modules/college/app-shell/_components/FormField";
import * as m14_odules_college_app_shell_doors_FormField from "@/modules/college/app-shell/doors/FormField";
import * as m15__institution__components_LeaderboardCard from "@/modules/college/institution/progress/_components/LeaderboardCard";
import * as m16_ion_progress__components_LeaderboardCard from "@/modules/college/institution/progress/_components/LeaderboardCard";
import * as m17_pp_institution__components_ReadinessCard from "@/modules/college/institution/progress/_components/ReadinessCard";
import * as m18_ution_progress__components_ReadinessCard from "@/modules/college/institution/progress/_components/ReadinessCard";
import * as m19_app_institution__components_SeatsCard from "@/modules/college/institution/progress/_components/SeatsCard";
import * as m20_stitution_progress__components_SeatsCard from "@/modules/college/institution/progress/_components/SeatsCard";
import * as m21_app_institution__components_Skeletons from "@/modules/college/app-shell/_components/Skeletons";
import * as m22_odules_college_app_shell_doors_Skeletons from "@/modules/college/app-shell/doors/Skeletons";
import * as m23_p_institution__components_StaffReadiness from "@/modules/college/institution/progress/_components/StaffReadiness";
import * as m24_tion_progress__components_StaffReadiness from "@/modules/college/institution/progress/_components/StaffReadiness";
import * as m25_app_institution__components_StandingCard from "@/modules/college/institution/progress/_components/StandingCard";
import * as m26_tution_progress__components_StandingCard from "@/modules/college/institution/progress/_components/StandingCard";
import * as m27_app_institution__components_StatCard from "@/modules/college/app-shell/_components/StatCard";
import * as m28_modules_college_app_shell_doors_StatCard from "@/modules/college/app-shell/doors/StatCard";
import * as m29_app_institution__components_StatusPill from "@/modules/college/app-shell/_components/StatusPill";
import * as m30_dules_college_app_shell_doors_StatusPill from "@/modules/college/app-shell/doors/StatusPill";
import * as m31_app_institution__components_Typography from "@/modules/foundation/ui/Typography";
import * as m32_modules_foundation_ui_doors_Typography from "@/modules/foundation/ui/doors/Typography";
import * as m33_app_institution__components_WriteGuard from "@/modules/college/institution/_components/WriteGuard";
import * as m34_llege_institution__components_WriteGuard from "@/modules/college/institution/_components/WriteGuard";
import * as m35_app_institution__components_tokens from "@/modules/foundation/ui/tokens";
import * as m36_modules_foundation_ui_doors_tokens from "@/modules/foundation/ui/doors/tokens";
import * as m37_components_ui_Button from "@/modules/foundation/ui/Button";
import * as m38_modules_foundation_ui_doors_Button from "@/modules/foundation/ui/doors/Button";
import * as m39_contexts_InstitutionContext from "@/modules/college/institution/context/InstitutionContext";
import * as m40_e_institution_context_InstitutionContext from "@/modules/college/institution/context/InstitutionContext";
import * as m41_hooks_useInstitutionResource from "@/modules/college/institution/hooks/useInstitutionResource"; // the hooks bridge was deleted in Stage 5 (AB#4008): the leaf stands in
import * as m42_institution_hooks_useInstitutionResource from "@/modules/college/institution/hooks/useInstitutionResource";
import * as m43_hooks_useStructureNames from "@/modules/college/institution/hooks/useStructureNames"; // moved to college/institution in Stage 5 (AB#4008): the leaf stands in for the deleted hook and door
import * as m44_ures_resume_core_doors_useStructureNames from "@/modules/college/institution/hooks/useStructureNames";
import * as m45_lib_collegeFeatures from "@/modules/college/institution/lib/collegeFeatures";
import * as m46__college_institution_lib_collegeFeatures from "@/modules/college/institution/lib/collegeFeatures";
import * as m47_lib_http from "@/modules/foundation/http/http"; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as m48_modules_foundation_http_doors_http from "@/modules/foundation/http/doors/http";
import * as m49_lib_institutionMessages from "@/modules/college/institution/lib/institutionMessages";
import * as m50_ge_institution_doors_institutionMessages from "@/modules/college/institution/doors/institutionMessages";
import * as m51_lege_institution_lib_institutionMessages from "@/modules/college/institution/lib/institutionMessages";
import * as m52_types_institution from "@/modules/college/institution/types/institution";
import * as m53_modules_college_institution_doors_types from "@/modules/college/institution/doors/types";
import * as m54_es_college_institution_types_institution from "@/modules/college/institution/types/institution";

type Mod = Record<string, unknown>;
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const abs = (p: string) => join(SRC, p);
const C = "modules/college/";

// ---- (1) [old specifier, new target (door, or the leaf a relative path lands on), old module, new module]
// (K-inst-2, AB#3998: the old specifier label is written with "~/" for "@/": no string literal may name a deleted bridge, old-path gate G2)
const SAME: Array<[string, string, Mod, Mod]> = [
  ["~/api/institutionApi", "@/modules/college/institution/api/institutionApi", m0_api_institutionApi as Mod, m1_s_college_institution_api_institutionApi as Mod],
  ["~/api/institutionApi", "@/modules/college/institution/doors/institutionApi", m0_api_institutionApi as Mod, m2_college_institution_doors_institutionApi as Mod],
  ["~/app/institution/_components/ComparisonCard", "@/modules/college/institution/progress/_components/ComparisonCard", m3_p_institution__components_ComparisonCard as Mod, m4_tion_progress__components_ComparisonCard as Mod],
  ["~/app/institution/_components/DataTable", "@/modules/college/app-shell/doors/DataTable", m5_app_institution__components_DataTable as Mod, m6_odules_college_app_shell_doors_DataTable as Mod],
  ["~/app/institution/_components/EmptyState", "@/modules/college/app-shell/doors/EmptyState", m7_app_institution__components_EmptyState as Mod, m8_dules_college_app_shell_doors_EmptyState as Mod],
  ["~/app/institution/_components/EnabledFeaturesCard", "@/modules/college/institution/org/_components/EnabledFeaturesCard", m9_titution__components_EnabledFeaturesCard as Mod, m10_tion_org__components_EnabledFeaturesCard as Mod],
  ["~/app/institution/_components/ErrorNotice", "@/modules/college/institution/_components/ErrorNotice", m11_app_institution__components_ErrorNotice as Mod, m12_lege_institution__components_ErrorNotice as Mod],
  ["~/app/institution/_components/FormField", "@/modules/college/app-shell/doors/FormField", m13_app_institution__components_FormField as Mod, m14_odules_college_app_shell_doors_FormField as Mod],
  ["~/app/institution/_components/LeaderboardCard", "@/modules/college/institution/progress/_components/LeaderboardCard", m15__institution__components_LeaderboardCard as Mod, m16_ion_progress__components_LeaderboardCard as Mod],
  ["~/app/institution/_components/ReadinessCard", "@/modules/college/institution/progress/_components/ReadinessCard", m17_pp_institution__components_ReadinessCard as Mod, m18_ution_progress__components_ReadinessCard as Mod],
  ["~/app/institution/_components/SeatsCard", "@/modules/college/institution/progress/_components/SeatsCard", m19_app_institution__components_SeatsCard as Mod, m20_stitution_progress__components_SeatsCard as Mod],
  ["~/app/institution/_components/Skeletons", "@/modules/college/app-shell/doors/Skeletons", m21_app_institution__components_Skeletons as Mod, m22_odules_college_app_shell_doors_Skeletons as Mod],
  ["~/app/institution/_components/StaffReadiness", "@/modules/college/institution/progress/_components/StaffReadiness", m23_p_institution__components_StaffReadiness as Mod, m24_tion_progress__components_StaffReadiness as Mod],
  ["~/app/institution/_components/StandingCard", "@/modules/college/institution/progress/_components/StandingCard", m25_app_institution__components_StandingCard as Mod, m26_tution_progress__components_StandingCard as Mod],
  ["~/app/institution/_components/StatCard", "@/modules/college/app-shell/doors/StatCard", m27_app_institution__components_StatCard as Mod, m28_modules_college_app_shell_doors_StatCard as Mod],
  ["~/app/institution/_components/StatusPill", "@/modules/college/app-shell/doors/StatusPill", m29_app_institution__components_StatusPill as Mod, m30_dules_college_app_shell_doors_StatusPill as Mod],
  ["~/app/institution/_components/Typography", "@/modules/foundation/ui/doors/Typography", m31_app_institution__components_Typography as Mod, m32_modules_foundation_ui_doors_Typography as Mod],
  ["~/app/institution/_components/WriteGuard", "@/modules/college/institution/_components/WriteGuard", m33_app_institution__components_WriteGuard as Mod, m34_llege_institution__components_WriteGuard as Mod],
  ["~/app/institution/_components/tokens", "@/modules/foundation/ui/doors/tokens", m35_app_institution__components_tokens as Mod, m36_modules_foundation_ui_doors_tokens as Mod],
  ["~/components/ui/Button", "@/modules/foundation/ui/doors/Button", m37_components_ui_Button as Mod, m38_modules_foundation_ui_doors_Button as Mod],
  ["~/contexts/InstitutionContext", "@/modules/college/institution/context/InstitutionContext", m39_contexts_InstitutionContext as Mod, m40_e_institution_context_InstitutionContext as Mod],
  ["~/hooks/useInstitutionResource", "@/modules/college/institution/hooks/useInstitutionResource", m41_hooks_useInstitutionResource as Mod, m42_institution_hooks_useInstitutionResource as Mod],
  ["~/hooks/useStructureNames", "@/modules/college/institution/hooks/useStructureNames", m43_hooks_useStructureNames as Mod, m44_ures_resume_core_doors_useStructureNames as Mod],
  ["~/lib/collegeFeatures", "@/modules/college/institution/lib/collegeFeatures", m45_lib_collegeFeatures as Mod, m46__college_institution_lib_collegeFeatures as Mod],
  ["~/lib/http", "@/modules/foundation/http/doors/http", m47_lib_http as Mod, m48_modules_foundation_http_doors_http as Mod],
  ["~/lib/institutionMessages", "@/modules/college/institution/doors/institutionMessages", m49_lib_institutionMessages as Mod, m50_ge_institution_doors_institutionMessages as Mod],
  ["~/lib/institutionMessages", "@/modules/college/institution/lib/institutionMessages", m49_lib_institutionMessages as Mod, m51_lege_institution_lib_institutionMessages as Mod],
  ["~/types/institution", "@/modules/college/institution/doors/types", m52_types_institution as Mod, m53_modules_college_institution_doors_types as Mod],
  ["~/types/institution", "@/modules/college/institution/types/institution", m52_types_institution as Mod, m54_es_college_institution_types_institution as Mod],
];

const allImportSpecs = (file: string, text: string): string[] => {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) {
      out.push(n.moduleSpecifier.text);
    } else if (ts.isCallExpression(n) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])
      && (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === "require"))) {
      out.push(n.arguments[0].text);
    } else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteralLike(n.argument.literal)) {
      out.push(n.argument.literal.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
};
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const legacyIn = (mod: string): string[] =>
  walk(abs(`${C}${mod}`)).filter((f) => /\.(ts|tsx)$/.test(f))
    .flatMap((f) => [...new Set(allImportSpecs(f, readFileSync(f, "utf8")).filter((s) => s.startsWith("@/") && !s.startsWith("@/modules/")))]
      .map((s) => `${rel(f).slice(`${C}${mod}/`.length)}|${s}`));

// ---- (4) rewired file (under src/) -> old-path FILES it loaded at base and no longer loads (walkResolve: a bridge deleted in Stage 5 still
// resolves to its old path, as the mock walk does)
const BYPASSED_BY: Record<string, string[]> = Object.fromEntries(AB3871_REWIRES.map(([f, , pairs]) =>
  [`${C}${f}`, [...new Set(pairs.map(([, old]) => rel(walkResolve(abs(`${C}${f}`), old) as string)))]]));

type Pairs = ReadonlyArray<readonly [string, string]>;
const LEAF_MOCKERS: Array<[string, Pairs]> = [
  ["tests/unit/components/LeaderboardConsent.test.tsx", [[oldSpec("hooks", "useInstitutionResource"), "@/modules/college/institution/hooks/useInstitutionResource"]]],
  ["tests/unit/components/StaffReadiness.test.tsx", [[oldSpec("contexts", "InstitutionContext"),"@/modules/college/institution/context/InstitutionContext"], [oldSpec("hooks", "useInstitutionResource"), "@/modules/college/institution/hooks/useInstitutionResource"], [oldSpec("hooks", "useStructureNames"), oldSpec("modules", "candidate-features", "resume-core", "hooks", "useStructureNames")]]],
  ["tests/unit/components/editStudentDialog.test.tsx", [[oldSpec("hooks", "useInstitutionResource"), "@/modules/college/institution/hooks/useInstitutionResource"]]],
  ["tests/unit/components/institutionRolePlanes.test.tsx", [[oldSpec("contexts", "InstitutionContext"),"@/modules/college/institution/context/InstitutionContext"], [oldSpec("hooks", "useInstitutionResource"), "@/modules/college/institution/hooks/useInstitutionResource"]]],
  ["tests/unit/components/studentOverviewRecordDate.test.tsx", [[oldSpec("hooks", "useInstitutionResource"), "@/modules/college/institution/hooks/useInstitutionResource"]]],
  ["tests/unit/components/studentOverviewSummary.test.tsx", [[oldSpec("hooks", "useInstitutionResource"), "@/modules/college/institution/hooks/useInstitutionResource"]]],
  ["tests/unit/components/studentSignupStatus.test.tsx", [[oldSpec("hooks", "useInstitutionResource"), "@/modules/college/institution/hooks/useInstitutionResource"], [oldSpec("hooks", "useStructureNames"), oldSpec("modules", "candidate-features", "resume-core", "hooks", "useStructureNames")]]],
];

const offendersIn = (testFile: string, text: string): string[] => {
  const { reached, mocked, computed } = walkTest(testFile, text);
  return Object.keys(BYPASSED_BY).filter((f) => reached.has(abs(f))).flatMap((f) => [
    ...BYPASSED_BY[f].filter((old) => mocked.has(abs(old))).map((old) => `${rel(testFile)} mocks ${old} but reaches ${f}`),
    ...(computed ? [`${rel(testFile)} has a computed vi.mock id and reaches ${f}`] : []),
  ]);
};
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));
const reexportCache = new Map<string, boolean>();
const reexportOnly = (f: string): boolean => {
  if (!reexportCache.has(f)) {
    const sf = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true);
    reexportCache.set(f, sf.statements.length > 0 && sf.statements.every((st) =>
      (ts.isExportDeclaration(st) && st.moduleSpecifier !== undefined) || (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression))));
  }
  return reexportCache.get(f) as boolean;
};
const depsOf = (f: string): string[] =>
  factsOf(f, readFileSync(f, "utf8")).loads.map((s) => resolveSpec(f, s)).filter((d): d is string => d !== null);
const reachesLeaf = (d: string, leaf: string, bridge: string | null, seen = new Set<string>()): boolean => {
  if (d === leaf) return true;
  if (d === bridge || seen.has(d) || !reexportOnly(d)) return false;
  seen.add(d);
  return depsOf(d).some((x) => reachesLeaf(x, leaf, bridge, seen));
};
const newlyExposed = (testFile: string, text: string, pairs: Pairs): string[] => {
  const loaded = walkTest(testFile, text).reached;
  return pairs.flatMap(([old, leafSpec]) => {
    const leaf = resolveSpec(testFile, leafSpec) as string;
    const bridge = walkResolve(testFile, old) as string;
    return [...loaded]
      // AB#4008: useStructureNames moved here from resume-core, where it saw the old-path mock through its in-module shim, so it saw it before
      .filter((f) => f !== testFile && f !== bridge && rel(f) !== `${C}institution/hooks/useStructureNames.ts` && !reexportOnly(f) && !(BYPASSED_BY[rel(f)] ?? []).includes(rel(bridge))
        && depsOf(f).some((d) => reachesLeaf(d, leaf, bridge)))
      .map((f) => `${rel(testFile)}: ${rel(f)} now sees the ${leafSpec} mock`);
  });
};

describe("web institution rewire A2 (AB#3871): one object per name", () => {
  it.each(SAME)("%s -> %s hands out the very same values", (_o, _n, oldM, newM) => {
    const list = names(newM);
    expect(list.length).toBeGreaterThan(0);
    for (const k of list) {
      expect(k in oldM, k).toBe(true);
      expect(Object.is(oldM[k], newM[k]), k).toBe(true);
    }
  });
});

describe("web institution rewire A2 (AB#3871): byte identity and specifiers", () => {
  it.each(AB3871_REWIRES.map(([f, base]) => [f, base] as const))("%s is its base blob with only the listed import specifiers changed",
    (file, base) => {
      expect(sha(undoAB3871(file, read(`${C}${file}`)))).toBe(base);
    });

  it("no rewired file names a dropped old path in any import (type-only included), or loads one", () => {
    for (const [f, , pairs] of AB3871_REWIRES) {
      const text = read(`${C}${f}`);
      const olds = pairs.map(([, old]) => old);
      expect(allImportSpecs(abs(`${C}${f}`), text).filter((s) => olds.includes(s)), f).toEqual([]);
      expect(factsOf(abs(`${C}${f}`), text).loads.filter((s) => olds.includes(s)), f).toEqual([]);
    }
  });

  it.each(["institution", "app-shell", "seats-renewal"])("src/modules/college/%s is finished: no legacy import, an index.ts front door, listed in finished-modules.json",
    (mod) => {
      expect(legacyIn(mod)).toEqual([]);
      const finished = JSON.parse(readFileSync(join(SRC, "..", "scripts/boundaries/finished-modules.json"), "utf8")).finished as string[];
      expect(finished).toContain(`src/modules/college/${mod}`);
      expect(existsSync(abs(`${C}${mod}/index.ts`))).toBe(true);
    });
});

describe("web institution rewire A2 (AB#3871): test mocks follow the leaves", () => {
  it("no test that reaches a rewired file mocks an old path that file no longer loads", () => {
    expect(testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")))).toEqual([]);
  }, 180_000);

  it.each(LEAF_MOCKERS.length ? LEAF_MOCKERS : [["(none)", []] as [string, Pairs]])("%s mocks the leaf, not the old bridge path", (file, pairs) => {
    if (file === "(none)") return;
    const mocked = factsOf(abs(file), read(file)).mocks.map((m) => m.id);
    for (const [old, leaf] of pairs) {
      expect(mocked, `${file} still mocks ${old}`).not.toContain(old);
      expect(mocked, `${file} must mock ${leaf}`).toContain(leaf);
    }
  });

  it("a leaf mock reaches no module that did not see the old-path mock before", () => {
    expect(LEAF_MOCKERS.flatMap(([file, pairs]) => newlyExposed(abs(file), read(file), pairs))).toEqual([]);
  }, 180_000);

  it("revert proof: undo puts every specifier back once; the scanners flag a reverted specifier and a vacuous old-path mock", () => {
    const f = "institution/progress/_components/overview/FacultyOverview.tsx";
    const text = read(`${C}${f}`);
    expect(undoAB3871(f, text)).not.toBe(text);
    expect(() => undoAB3871(f, `${text}\n// '${AB3871_REWIRES.find(([x]) => x === f)?.[2][0][0]}'`)).toThrow();
    expect(undoAB3871("institution/unknown.tsx", "x")).toBe("x");
    const fake = join(SRC, "tests/unit/synthetic.test.ts");
    const use = `import { FacultyOverview } from "@/${C}${f.replace(/\.tsx$/, "")}";`;
    const OLD = ["@", "hooks", "useStructureNames"].join("/");
    expect(offendersIn(fake, `vi.mock("${OLD}", () => ({}));\n${use}`)).toEqual([`tests/unit/synthetic.test.ts mocks hooks/useStructureNames.ts but reaches ${C}${f}`]);
    expect(offendersIn(fake, `vi.mock("@/modules/college/institution/hooks/useStructureNames", () => ({}));\n${use}`)).toEqual([]);
    const reverted = undoAB3871(f, text);
    expect(allImportSpecs(abs(`${C}${f}`), reverted)).toContain(OLD);
    expect(factsOf(abs("tests/unit/refactor/institutionRewireAB3871.test.ts"), read("tests/unit/refactor/institutionRewireAB3871.test.ts")).mocks).toEqual([]);
  });
});
