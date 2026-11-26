/**
 * candidate-features/resume-core import rewire, pass 2 (AB#3644; pass 1 AB#3635 kept only useStructureNames -> ../structureNames). Owner
 * 2026-11-24 allows up to +1 KB raw page JS for finish/rewire PRs until Stage 5, so the rewires pass 1 reverted are applied again:
 * http/logger -> foundation doors, the api.types self-bridge (type-only) -> the module's own leaf (the resumeRegion / resumeApi self-bridge rewires are reverted: over +1 KB on three builder pages), the profile / resume-builder
 * values -> three small split doors, blankEntries moved into the module (bridge at src/utils/blankEntries.ts). Every old path stays a bridge, so
 * each pair must expose the very same runtime object (Object.is). Tests that exercise the moved files mock the LEAF paths (a mock of an old
 * bridge no longer reaches a moved file that imports the leaf). Remaining legacy imports are allow-listed below with the reason. Delete with the
 * bridges in Stage 5.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldStructure from "@/lib/structureNames";
import * as newStructure from "@/modules/candidate-features/resume-core/structureNames";
import oldHttp, { httpClient as oldHttpClient } from "@/lib/http";
import doorHttp, { httpClient as doorHttpClient } from "@/modules/foundation/http/doors/http";
import oldLogger from "@/lib/logger";
import logger from "@/modules/foundation/logger";
import * as oldRegion from "@/lib/resumeRegion";
import * as newRegion from "@/modules/candidate-features/resume-core/resumeRegion";
import * as oldResumeApi from "@/api/resumeApi";
import * as newResumeApi from "@/modules/candidate-features/resume-core/resumeApi";
import * as oldBlank from "@/utils/blankEntries";
import * as newBlank from "@/modules/candidate-features/resume-core/blankEntries";
import * as oldEducation from "@/utils/educationPersistence";
import * as doorEducation from "@/modules/candidate-features/profile/doors/educationPersistence";
import * as oldUserApi from "@/api/userApi";
import * as doorUserApi from "@/modules/candidate-features/profile/doors/userApi";
import * as oldIdentity from "@/app/(resume)/builder/creation/_utils/customSectionIdentity";
import * as doorIdentity from "@/modules/candidate-features/resume-builder/doors/customSectionIdentity";
import type { ATSScore as OldATS } from "@/types/api.types";
import type { ATSScore as NewATS } from "@/modules/candidate-features/resume-core/types/api.types";

const RC = "modules/candidate-features/resume-core/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const specifiers = (file: string) =>
  [...read(RC + file).matchAll(/(?:from\s*|import\s*\(\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);

// legacy specifiers that stay on purpose, per file (only blockers: no home, W3 forbids the home, owner-held, shim)
const KEPT_LEGACY: Record<string, string[]> = {
  // ResumeContext (SHARED-NO-HOME, must not move): type-only imports
  // @/lib/resumeRegion and the hooks' @/api/resumeApi were rewired to the own leaves and REVERTED: a next build showed they push builder/start,
  // builder/start/list and templates pages past +1 KB raw (+1277 B); they stay on the old paths until Stage 5
  "resumeApi.ts": ["@/app/(resume)/builder/creation/_context/ResumeContext", "@/lib/resumeRegion"],
  // (AB#3690 re-homed targetRole into this module: resumeMappers now imports ./targetRole)
  "resumeMappers.ts": ["@/app/(resume)/builder/creation/_context/ResumeContext"],
  // coverLetterResume / types/coverLetter live in b2c/cover-letter; W3 forbids the b2c home (cover-letter pass 2 owns them)
  "hooks/useHasParsedResume.ts": ["@/api/resumeApi", "@/lib/coverLetterResume"],
  "hooks/useLatestParsedResume.ts": ["@/api/resumeApi", "@/lib/coverLetterResume", "@/types/coverLetter"],
  // layout shim that points at the old alias on purpose (tests mock it); real file src/hooks/useInstitutionResource.ts is college-owned
  "hooks/useInstitutionResource.ts": ["@/hooks/useInstitutionResource"],
  // AB#3807 moved src/api/parserApi.ts in byte-identical apart from its type-only api.types import: the session HTTP client and the
  // tracing bridge stay until the session-client rewire wave
  "parserApi.ts": ["@/lib/http", "@/lib/tracing"],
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
    // reverted self-bridge pairs (still on the old paths) keep their identity guarantee too
    sameValues(oldRegion as Record<string, unknown>, newRegion as Record<string, unknown>);
    sameValues(oldResumeApi as Record<string, unknown>, newResumeApi as Record<string, unknown>);
    sameValues(oldBlank as Record<string, unknown>, newBlank as Record<string, unknown>);
    sameValues(oldEducation as Record<string, unknown>, doorEducation as Record<string, unknown>);
    sameValues(oldUserApi as Record<string, unknown>, doorUserApi as Record<string, unknown>);
    sameValues(oldIdentity as Record<string, unknown>, doorIdentity as Record<string, unknown>);
    expectTypeOf<OldATS>().toEqualTypeOf<NewATS>();
  });

  it("src/utils/blankEntries.ts is a bridge to the moved leaf", () => {
    expect(read("utils/blankEntries.ts")).toBe(
      "// @refactor-bridge AB#3644: moved to src/modules/candidate-features/resume-core/blankEntries.ts - delete in Stage 5\n" +
        "export * from '@/modules/candidate-features/resume-core/blankEntries';\n");
  });

  it("the rewired files import the new targets and none of the old specifiers", () => {
    const want: Record<string, string[]> = {
      "resumeApi.ts": ["@/modules/foundation/http/doors/http", "@/modules/foundation/logger", "@/modules/candidate-features/profile/doors/userApi", "./types/api.types"],
      "resumeParsingApi.ts": ["@/modules/foundation/http/doors/http", "@/modules/foundation/logger", "./types/api.types"],
      "suggestionGenerationApi.ts": ["@/modules/foundation/http/doors/http"],
      "hooks/useCatalogues.ts": ["@/modules/foundation/http/doors/http", "@/modules/foundation/logger"],
      "resumeMappers.ts": ["@/modules/candidate-features/profile/doors/educationPersistence", "./blankEntries", "@/modules/candidate-features/resume-builder/doors/customSectionIdentity", "./targetRole"],
    };
    for (const [f, targets] of Object.entries(want)) for (const t of targets) expect(specifiers(f), `${f} -> ${t}`).toContain(t);
    for (const f of Object.keys(want)) {
      for (const old of ["@/lib/http", "@/lib/logger", "@/types/api.types", "./userApi", "@/utils/educationPersistence", "@/utils/blankEntries", "@/utils/targetRole"])
        expect(specifiers(f), `${f} !-> ${old}`).not.toContain(old);
    }
  });

  it("useStructureNames imports the leaf and no longer the old bridge", () => {
    const found = specifiers("hooks/useStructureNames.ts");
    expect(found).toContain("../structureNames");
    expect(found).not.toContain("@/lib/structureNames");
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
    expect(specifiers("hooks/useStructureNames.ts").filter((s) => s.startsWith("@/"))).toEqual([]);
  });
});
