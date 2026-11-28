/**
 * candidate-features/resume-core import rewire, pass 2 (AB#3644; pass 1 AB#3635 kept only useStructureNames -> ../structureNames). Owner
 * 2026-11-24 allows up to +1 KB raw page JS for finish/rewire PRs until Stage 5, so the rewires pass 1 reverted are applied again:
 * http/logger -> foundation doors, the api.types self-bridge (type-only) -> the module's own leaf (the resumeRegion / resumeApi self-bridge rewires were reverted here: over +1 KB on three builder pages; AB#3837 applied them later within the limit), the profile / resume-builder
 * values -> three small split doors, blankEntries moved into the module (bridge at src/utils/blankEntries.ts). Every old path stays a bridge, so
 * each pair must expose the very same runtime object (Object.is). Tests that exercise the moved files mock the LEAF paths (a mock of an old
 * bridge no longer reaches a moved file that imports the leaf). Remaining legacy imports are allow-listed below with the reason. Delete with the
 * bridges in Stage 5.
 */
import { readdirSync, statSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { oldSpec, pathOf } from "./stage5Deleted";

import * as oldStructure from "@/modules/candidate-features/resume-core/structureNames";
import * as newStructure from "@/modules/candidate-features/resume-core/structureNames";
import oldHttp, { httpClient as oldHttpClient } from "@/modules/foundation/http/http"; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import doorHttp, { httpClient as doorHttpClient } from "@/modules/foundation/http/doors/http";
import oldLogger from "@/modules/foundation/logger/logger"; // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the leaf stands in
import logger from "@/modules/foundation/logger";
import * as oldRegion from "@/modules/candidate-features/resume-core/resumeRegion";
import * as newRegion from "@/modules/candidate-features/resume-core/resumeRegion";
// the src/api/resumeApi and src/api/userApi bridges were deleted in Stage 5 D6b (AB#3995): the leaves stand in
import * as oldResumeApi from "@/modules/candidate-features/resume-core/resumeApi";
import * as newResumeApi from "@/modules/candidate-features/resume-core/resumeApi";
import * as oldUserApi from "@/modules/candidate-features/profile/userApi";
import * as doorUserApi from "@/modules/candidate-features/profile/doors/userApi";
import * as doorIdentity from "@/modules/candidate-features/resume-builder/doors/customSectionIdentity";
import type { ATSScore as OldATS } from "@/modules/candidate-features/resume-core/types/api.types";
import type { ATSScore as NewATS } from "@/modules/candidate-features/resume-core/types/api.types";

const RC = "modules/candidate-features/resume-core/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const specifiers = (file: string) =>
  [...read(RC + file).matchAll(/(?:from\s*|import\s*\(\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);

// legacy specifiers that stay on purpose, per file (only blockers: no home, W3 forbids the home, owner-held, shim)
const KEPT_LEGACY: Record<string, string[]> = {
  // (AB#3690 re-homed targetRole into this module: resumeMappers now imports ./targetRole)
  // AB#3802: resumeMappers' ResumeContext types go through the resume-builder type door; coverLetterResume moved into this module and the
  // ResumeSchemaVersion type moved to ./resumeSchemaVersion (b2c/cover-letter re-exports both).
  // AB#3837 (small finish pass 2) rewired the rest: resumeApi -> ./resumeRegion + the resume-builder type door (type-only ResumeContext
  // types), the hooks -> ../resumeApi, parserApi -> the foundation/http and foundation/tracing split doors (guard:
  // finishSmallModules2Rewire.test.ts). Only the institution shim is left:
  // layout shim that points at the old alias on purpose (tests mock it); real file src/hooks/useInstitutionResource.ts is college-owned
  "hooks/useInstitutionResource.ts": ["@/hooks/useInstitutionResource"],
};

const sameValues = (a: Record<string, unknown>, b: Record<string, unknown>) => {
  const keys = Object.keys(b).filter((k) => k !== "__esModule").sort();
  expect(keys.length).toBeGreaterThan(0);
  expect(Object.keys(a).filter((k) => k !== "__esModule").sort()).toEqual(keys);
  for (const k of keys) expect(Object.is(a[k], b[k]), k).toBe(true);
};

describe("resume-core import rewire: useStructureNames -> ../structureNames", () => {
  it("the old path and the leaf expose the very same values", () => {
    const keys = Object.keys(newStructure).sort();
    expect(keys.length).toBeGreaterThan(0);
    expect(Object.keys(oldStructure).sort()).toEqual(keys);
    for (const k of keys) expect((oldStructure as Record<string, unknown>)[k]).toBe((newStructure as Record<string, unknown>)[k]);
  });

  it("pass 2: every rewired old path and its new target give the very same runtime object (Object.is)", () => {
    expect(Object.is(oldHttp, doorHttp)).toBe(true);
    expect(Object.is(oldHttpClient, doorHttpClient)).toBe(true);
    expect(Object.is(oldLogger, logger)).toBe(true);
    // the self-bridge pairs (reverted here, rewired to the leaves by AB#3837) keep their identity guarantee too
    sameValues(oldRegion as Record<string, unknown>, newRegion as Record<string, unknown>);
    sameValues(oldResumeApi as Record<string, unknown>, newResumeApi as Record<string, unknown>);
    // utils/blankEntries and utils/educationPersistence: their bridges were deleted in Stage 5 D5b (AB#3986)
    sameValues(oldUserApi as Record<string, unknown>, doorUserApi as Record<string, unknown>);
    expect(Object.keys(doorIdentity).length).toBeGreaterThan(0); // the old _utils/customSectionIdentity bridge was deleted in Stage 5 D2b (AB#3971)
    expectTypeOf<OldATS>().toEqualTypeOf<NewATS>();
  });

  it("src/utils/blankEntries.ts is a bridge to the moved leaf", () => {
    // deleted in Stage 5 D5b (AB#3986): the read comes back from git history
    expect(read(`${pathOf("utils")}/blankEntries.ts`)).toBe(
      "// @refactor-bridge AB#3644: moved to src/modules/candidate-features/resume-core/blankEntries.ts - delete in Stage 5\n" +
        "export * from '@/modules/candidate-features/resume-core/blankEntries';\n");
  });

  it("the rewired files import the new targets and none of the old specifiers", () => {
    const want: Record<string, string[]> = {
      "resumeApi.ts": ["@/modules/foundation/http/doors/http", "@/modules/foundation/logger", "@/modules/candidate-features/profile/doors/userApi", "./types/api.types"],
      "resumeParsingApi.ts": ["@/modules/foundation/http/doors/http", "@/modules/foundation/logger", "./types/api.types"],
      "suggestionGenerationApi.ts": ["@/modules/foundation/http/doors/http"],
      [`${pathOf("hooks")}/useCatalogues.ts`]: ["@/modules/foundation/http/doors/http", "@/modules/foundation/logger"],
      "resumeMappers.ts": ["@/modules/candidate-features/profile/doors/educationPersistence", "./blankEntries", "@/modules/candidate-features/resume-builder/doors/customSectionIdentity", "./targetRole"],
    };
    for (const [f, targets] of Object.entries(want)) for (const t of targets) expect(specifiers(f), `${f} -> ${t}`).toContain(t);
    for (const f of Object.keys(want)) {
      for (const old of [oldSpec("lib", "http"), oldSpec("lib", "logger"), oldSpec("types", "api.types"), "./userApi", oldSpec("utils", "educationPersistence"), oldSpec("utils", "blankEntries"), oldSpec("utils", "targetRole")])
        expect(specifiers(f), `${f} !-> ${old}`).not.toContain(old);
    }
  });

  it("useStructureNames imports the leaf and no longer the old bridge", () => {
    // the resume-core file, named through pathOf: as a src-relative literal it would name the hooks/useStructureNames bridge deleted in
    // Stage 5 K-inst-2 (AB#3998, old-path gate G2)
    const found = specifiers(pathOf("hooks", "useStructureNames.ts"));
    expect(found).toContain("../structureNames");
    expect(found).not.toContain(oldSpec("lib", "structureNames"));
  });

  it("the legacy specifiers that remain in resume-core are exactly the allow-listed ones", () => {
    const walk = (dir: string): string[] =>
      readdirSync(join(process.cwd(), "src", RC, dir)).flatMap((n) => {
        const rel = dir ? `${dir}/${n}` : n;
        return statSync(join(process.cwd(), "src", RC, rel)).isDirectory() ? walk(rel) : /\.(ts|tsx)$/.test(n) ? [rel] : [];
      });
    const found: Record<string, string[]> = {};
    for (const f of walk("")) {
      const legacy = specifiers(f).filter((s) => s.startsWith("@/") && !s.startsWith("@/modules/"));
      if (legacy.length) found[f] = legacy.sort();
    }
    const expected = Object.fromEntries(Object.entries(KEPT_LEGACY).map(([f, v]) => [f, [...v].sort()]));
    expect(found).toEqual(expected);
    expect(specifiers(pathOf("hooks", "useStructureNames.ts")).filter((s) => s.startsWith("@/"))).toEqual([]);
  });
});
