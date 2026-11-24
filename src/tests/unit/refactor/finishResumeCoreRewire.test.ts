/**
 * candidate-features/resume-core import rewire (moved, not finished). useStructureNames now reaches structureNames.ts through the
 * module's own leaf ('../structureNames') instead of the old-path bridge '@/lib/structureNames' that points back into resume-core. The
 * old path stays a bridge, so both must give the very same runtime object. The other self-bridge / foundation rewires were tried and
 * reverted: a next build showed they grow page JS (http + logger doors: +59 bytes on 144 of 207 routes; the hooks' '../resumeApi',
 * './resumeRegion': +361..+500 bytes on builder, templates, ats-login and jobmatch layouts), so those imports stay on the old
 * paths and are allow-listed below with the reason. Delete with the bridges in Stage 5.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldStructure from "@/lib/structureNames";
import * as newStructure from "@/modules/candidate-features/resume-core/structureNames";

const RC = "modules/candidate-features/resume-core/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const specifiers = (file: string) =>
  [...read(RC + file).matchAll(/(?:from\s*|import\s*\(\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);

// legacy specifiers that stay on purpose, per file
const KEPT_LEGACY: Record<string, string[]> = {
  // grows page JS when rewired (next build base vs branch)
  "resumeApi.ts": ["@/lib/http", "@/lib/logger", "@/lib/resumeRegion", "@/types/api.types", "@/types/api.types", "@/app/(resume)/builder/creation/_context/ResumeContext"],
  "resumeParsingApi.ts": ["@/lib/http", "@/lib/logger", "@/types/api.types"],
  "suggestionGenerationApi.ts": ["@/lib/http"],
  "hooks/useCatalogues.ts": ["@/lib/logger", "@/lib/http"],
  "hooks/useHasParsedResume.ts": ["@/api/resumeApi", "@/lib/coverLetterResume"],
  "hooks/useLatestParsedResume.ts": ["@/api/resumeApi", "@/lib/coverLetterResume", "@/types/coverLetter"],
  // layout shims (bridges) that point at the old alias on purpose (tests mock those aliases)
  "userApi.ts": ["@/api/userApi"],
  "hooks/useInstitutionResource.ts": ["@/hooks/useInstitutionResource"],
  // no home yet / W3 forbids the home
  "resumeMappers.ts": [
    "@/app/(resume)/builder/creation/_context/ResumeContext",
    "@/utils/educationPersistence",
    "@/utils/targetRole",
    "@/utils/blankEntries",
    "@/app/(resume)/builder/creation/_utils/customSectionIdentity",
  ],
};

describe("resume-core import rewire: useStructureNames -> ../structureNames", () => {
  it("the old path and the leaf expose the very same values", () => {
    const keys = Object.keys(newStructure).sort();
    expect(keys.length).toBeGreaterThan(0);
    expect(Object.keys(oldStructure).sort()).toEqual(keys);
    for (const k of keys) expect((oldStructure as Record<string, unknown>)[k]).toBe((newStructure as Record<string, unknown>)[k]);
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
