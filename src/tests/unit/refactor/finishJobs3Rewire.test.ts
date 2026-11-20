/**
 * Stage 3 b2c/jobs import rewire (AB#3489, follow-up of AB#3463 / AB#3471; owner 2026-11-20 "3 yes": moved files may have their
 * imports rewritten to module paths). Proves:
 * - src/api/premiumApi.ts -> src/modules/b2c/billing/premiumApi.ts and src/api/parserApi.ts -> src/modules/b2c/jobmatch/parserApi.ts
 *   (git mv, byte-identical): each old path is a bridge (marker + re-export of its own leaf), exposes exactly the runtime names the
 *   file had before the move, and every value is the very same object as the moved leaf's (one module instance, either import order);
 * - the names added to the foundation/session-ui, b2c/billing and b2c/jobmatch front doors are the very same values as their leaves;
 * - every import inside src/modules/b2c/jobs is a package, a relative path that stays inside the module, or another module's front
 *   door ("@/modules/<zone>/<module>") - except the two /jobs landing imports that wait for an owner decision (the b2c/marketing front
 *   door also publishes the server-only blog loader, see src/modules/b2c/jobs/index.ts).
 * Delete together with the bridges in Stage 5.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { describe, expect, it, vi } from "vitest";

import * as oldPremium from "@/api/premiumApi";
import * as oldParser from "@/api/parserApi";
import * as newPremium from "@/modules/b2c/billing/premiumApi";
import * as newParser from "@/modules/b2c/jobmatch/parserApi";
import * as billing from "@/modules/b2c/billing";
import * as jobmatch from "@/modules/b2c/jobmatch";
import * as sessionUi from "@/modules/foundation/session-ui";
import * as useAuthLeaf from "@/modules/foundation/session-ui/useAuth";
import * as signUpLeaf from "@/modules/foundation/session-ui/SignUpModal";
import * as jobmatchSessionLeaf from "@/modules/b2c/jobmatch/jobmatchSession";

type Mod = Record<string, unknown>;
const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3489";
const SRC = join(process.cwd(), "src");
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/${leaf} - delete in Stage 5`;

const PREMIUM_NAMES = [
  "createPremiumAction", "executePremiumAction", "getPremiumActionStatus", "parseJdByJob", "parseResumeFromProfile", "setPremiumConsent",
];
const PARSER_NAMES = [
  "buildExportRequestBody", "default", "deleteResume", "downloadResumeJson", "downloadResumePdf", "enhanceKeywords", "getMatchAnalytics",
  "getParsedJDDetails", "getResume", "listAllMatches", "matchResumeAndJD", "matcherDeleteSection", "matcherEnhanceApply",
  "matcherEnhanceRemove", "matcherUpdateSections", "parseJDByJob", "parseJDFile", "parseJDText", "parseJDUrl", "parseResume",
  "parseResumeFromProfile", "parserApi", "previewResume",
];

// [old path under src/, leaf under src/, old module, new module, runtime names at base, bridge lines after the marker]
const ITEMS: Array<[string, string, Mod, Mod, string[], string[]]> = [
  ["api/premiumApi.ts", "modules/b2c/billing/premiumApi.ts", oldPremium as Mod, newPremium as Mod, PREMIUM_NAMES,
    ["export * from '@/modules/b2c/billing/premiumApi';"]],
  ["api/parserApi.ts", "modules/b2c/jobmatch/parserApi.ts", oldParser as Mod, newParser as Mod, PARSER_NAMES,
    ["export * from '@/modules/b2c/jobmatch/parserApi';", "export { default } from '@/modules/b2c/jobmatch/parserApi';"]],
];

// [front door, name, leaf module, leaf name]
const DOOR_ADDITIONS: Array<[string, Mod, string, Mod, string]> = [
  ["foundation/session-ui", sessionUi as Mod, "useAuth", useAuthLeaf as Mod, "useAuth"],
  ["foundation/session-ui", sessionUi as Mod, "SignUpModal", signUpLeaf as Mod, "default"],
  ["b2c/billing", billing as Mod, "parseResumeFromProfile", newPremium as Mod, "parseResumeFromProfile"],
  ["b2c/billing", billing as Mod, "parseJdByJob", newPremium as Mod, "parseJdByJob"],
  ["b2c/jobmatch", jobmatch as Mod, "matchResumeAndJD", newParser as Mod, "matchResumeAndJD"],
  ["b2c/jobmatch", jobmatch as Mod, "getResume", newParser as Mod, "getResume"],
  ["b2c/jobmatch", jobmatch as Mod, "getMatchAnalytics", newParser as Mod, "getMatchAnalytics"],
  ["b2c/jobmatch", jobmatch as Mod, "parseJDText", newParser as Mod, "parseJDText"],
  ["b2c/jobmatch", jobmatch as Mod, "writeJobmatchSessionSnapshot", jobmatchSessionLeaf as Mod, "writeJobmatchSessionSnapshot"],
];

const JOBS_ROOT = join(SRC, "modules/b2c/jobs");
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []);
// static `from "x"`, side-effect `import "x"`, dynamic `import("x")` and `require("x")` specifiers
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/gm;
const FRONT_DOOR = /^@\/modules\/(foundation|candidate-features|assessment-runner|b2c|college)\/[a-z0-9-]+$/;
// waiting for the owner (b2c/marketing front door publishes the server-only blog loader; home/JobsHomePage.tsx is a client file)
const PENDING = new Set([
  "home/JobsHomePage.tsx|@/app/(landing)/_components/LandingNavbar",
  "home/JobsHomePage.tsx|@/app/(landing)/_components/LandingFooter",
]);

describe("b2c/jobs import rewire (AB#3489)", () => {
  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base, all the very same values as the moved leaf's",
    (_o, _l, oldMod, newMod, expected) => {
      expect(names(oldMod)).toEqual([...expected].sort());
      expect(names(newMod)).toEqual([...expected].sort());
      for (const k of expected) {
        expect(oldMod[k]).toBeDefined();
        expect(oldMod[k]).toBe(newMod[k]);
      }
    });

  it.each(ITEMS)("%s: the bridge is exactly marker + re-export of its own leaf (no directive, no front-door import)", (oldPath, leaf, _o, _n, _e, lines) => {
    expect(read(oldPath)).toBe([marker(leaf), ...lines].join("\n") + "\n");
    expect(read(leaf).split(/\r?\n/, 1)[0]).not.toMatch(/^["']use client["']/);
  });

  it("parserApi's default export is still the parserApi object", () => {
    expect((oldParser as Mod).default).toBe((newParser as Mod).parserApi);
  });

  it.each(["@/api/parserApi", "@/api/premiumApi"])("%s: cold import, old path first then new path: one module instance", async (oldSpec) => {
    vi.resetModules();
    const o = (await import(/* @vite-ignore */ oldSpec)) as Mod;
    const n = (oldSpec.endsWith("parserApi")
      ? await import("@/modules/b2c/jobmatch/parserApi")
      : await import("@/modules/b2c/billing/premiumApi")) as Mod;
    for (const k of names(n)) expect(o[k]).toBe(n[k]);
  });

  it("cold import, new path first then old path: one module instance", async () => {
    vi.resetModules();
    const n = (await import("@/modules/b2c/jobmatch/parserApi")) as Mod;
    const o = (await import("@/api/parserApi")) as Mod;
    const p2 = (await import("@/modules/b2c/billing/premiumApi")) as Mod;
    const o2 = (await import("@/api/premiumApi")) as Mod;
    for (const k of names(n)) expect(o[k]).toBe(n[k]);
    for (const k of names(p2)) expect(o2[k]).toBe(p2[k]);
  });

  it.each(DOOR_ADDITIONS)("%s front door: %s is the very same value as its leaf", (_d, door, name, leaf, leafName) => {
    expect(door[name]).toBeDefined();
    expect(door[name]).toBe(leaf[leafName]);
  });

  it("every import in src/modules/b2c/jobs is a package, a relative path inside the module or a module front door", () => {
    const files = walk(JOBS_ROOT);
    expect(files.length).toBeGreaterThan(20);
    const offenders: string[] = [];
    const pendingSeen: string[] = [];
    for (const f of files) {
      const rel = relative(JOBS_ROOT, f).split(sep).join("/");
      for (const m of readFileSync(f, "utf8").matchAll(SPEC)) {
        const s = m[1];
        if (s.startsWith(".")) {
          const target = resolve(dirname(f), s);
          if (relative(JOBS_ROOT, target).startsWith("..")) offenders.push(`${rel}: ${s} (leaves the module)`);
        } else if (s.startsWith("@/")) {
          if (PENDING.has(`${rel}|${s}`)) pendingSeen.push(`${rel}|${s}`);
          else if (!FRONT_DOOR.test(s)) offenders.push(`${rel}: ${s}`);
        }
      }
    }
    expect(offenders).toEqual([]);
    // the pending list must not hide anything new and must shrink to nothing once the owner decides
    expect(pendingSeen.sort()).toEqual([...PENDING].sort());
  });

  it("the import guard catches legacy aliases, deep module paths and relative escapes (self-check)", () => {
    const sample = [
      'import x from "@/lib/http";',
      "import { y } from '@/modules/b2c/jobmatch/parserApi';",
      'const z = await import("@/utils/jobIdHelper");',
    ].join("\n");
    const specs = [...sample.matchAll(SPEC)].map((m) => m[1]);
    expect(specs).toEqual(["@/lib/http", "@/modules/b2c/jobmatch/parserApi", "@/utils/jobIdHelper"]);
    expect(specs.filter((s) => FRONT_DOOR.test(s))).toEqual([]);
    expect(FRONT_DOOR.test("@/modules/b2c/jobmatch")).toBe(true);
    expect(relative(JOBS_ROOT, resolve(JOBS_ROOT, "tracker/_components", "../../../jobmatch/x")).startsWith("..")).toBe(true);
  });
});
