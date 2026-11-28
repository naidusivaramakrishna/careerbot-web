/**
 * Stage 3 batch 6 (AB#3352): 5 small b2c files moved into src/modules/b2c/:
 * - src/app/(jobs)/jobmatch/_components/resume/ResumeHeader.tsx -> jobmatch/resume/ResumeHeader.tsx ('use client')
 * - src/lib/job-match/bands.ts -> jobmatch/bands.ts
 * - src/lib/coverLetterTones.ts -> cover-letter/coverLetterTones.ts
 * - src/lib/coverLetterMessages.ts -> cover-letter/coverLetterMessages.ts
 * - src/types/dashboard.types.ts -> dashboard/dashboard.types.ts (types only)
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes exactly
 * the runtime export names the file had before the move (types are erased; the type-only names are checked with
 * expectTypeOf, which only tsc enforces), that every value is the very same object as the module front door's, and
 * that each bridge file has the bridge marker, keeps the "use client" directive of its moved file and points at its
 * own leaf (not the front door). Delete together with the bridges in Stage 5.
 * The ResumeHeader bridge was deleted in Stage 5 D3a (AB#3975): it is no longer loaded; its names are checked on the moved leaf and the front door, and the
 * bridge text is read from git history.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

// the lib bridges (coverLetterMessages, coverLetterTones, job-match/bands) were deleted in Stage 5 D5a (AB#3985): the moved leaves stand in for them
import * as oldCoverLetterMessages from "@/modules/b2c/cover-letter/coverLetterMessages";
import type { CoverLetterApiErrorReason as OldCoverLetterApiErrorReason } from "@/modules/b2c/cover-letter/coverLetterMessages";
import * as oldCoverLetterTones from "@/modules/b2c/cover-letter/coverLetterTones";
import type { CoverLetterToneOption as OldCoverLetterToneOption } from "@/modules/b2c/cover-letter/coverLetterTones";
import * as oldBands from "@/modules/b2c/jobmatch/bands";
import type { MatchBand as OldMatchBand } from "@/modules/b2c/jobmatch/bands";
import * as oldDashboardTypes from "@/modules/b2c/dashboard/dashboard.types";
import type {
  Activity as OldActivity,
  DashboardSummary as OldDashboardSummary,
  RecommendedStep as OldRecommendedStep,
  TrendingRole as OldTrendingRole,
} from "@/modules/b2c/dashboard/dashboard.types";

import * as coverLetter from "@/modules/b2c/cover-letter";
import type { CoverLetterApiErrorReason, CoverLetterToneOption } from "@/modules/b2c/cover-letter";
import * as dashboard from "@/modules/b2c/dashboard";
import type { Activity, DashboardSummary, RecommendedStep, TrendingRole } from "@/modules/b2c/dashboard";
import * as jobmatch from "@/modules/b2c/jobmatch";
import type { MatchBand } from "@/modules/b2c/jobmatch";
// RESUME_FONTS (data array of a 'use client' module) is not published in the jobmatch front door; it is compared via its leaf
import * as newResumeHeader from "@/modules/b2c/jobmatch/resume/ResumeHeader";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3352";

// [old path under src/ (with extension), old module, runtime names at base, moved leaf under src/modules/b2c/ (with extension),
//  front door, front-door name of the default export (or null), names compared with the moved leaf instead of the front door]
const ITEMS: Array<[string, Mod, string[], string, Mod, string | null, string[]?]> = [
  [
    `${pathOf("app", "(jobs)", "jobmatch", "_components", "resume")}/ResumeHeader.tsx`,
    newResumeHeader as Mod, // the deleted old path is stood in by the moved leaf (same names, same objects)
    ["RESUME_FONTS", "default"],
    "jobmatch/resume/ResumeHeader.tsx",
    jobmatch as Mod,
    "ResumeHeader",
    ["RESUME_FONTS"],
  ],
  [
    `${pathOf("lib", "job-match")}/bands.ts`,
    oldBands as Mod,
    ["BANDS", "bandColors", "bandStyles", "getBand"],
    "jobmatch/bands.ts",
    jobmatch as Mod,
    null,
  ],
  [
    `${pathOf("lib")}/coverLetterTones.ts`,
    oldCoverLetterTones as Mod,
    ["COVER_LETTER_TONES", "availableCoverLetterTones", "newTonesEnabled", "refusedGatedTone"],
    "cover-letter/coverLetterTones.ts",
    coverLetter as Mod,
    null,
  ],
  [
    `${pathOf("lib")}/coverLetterMessages.ts`,
    oldCoverLetterMessages as Mod,
    ["ERROR_MESSAGES", "FAILED_REASON_MESSAGES", "UNKNOWN_WARNING_MESSAGE", "WARNING_MESSAGES", "warningMessage"],
    "cover-letter/coverLetterMessages.ts",
    coverLetter as Mod,
    null,
  ],
  [`${pathOf("types")}/dashboard.types.ts`, oldDashboardTypes as Mod, [], "dashboard/dashboard.types.ts", dashboard as Mod, null],
];

const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
// the bridge text: a bridge deleted in Stage 5 is read from git history, the others from the work tree
const bridgeText = (p: string) => (isStage5Deleted(`src/${p}`) ? stage5DeletedText(`src/${p}`) : read(p));
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/${leaf} - delete in Stage 5`;
const spec = (leaf: string) => `@/modules/b2c/${leaf.replace(/\.tsx?$/, "")}`;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/(jobmatch|cover-letter|dashboard)['"]/;
const USE_CLIENT = /^\s*['"]use client['"]/;

describe(`b2c leaf batch 6 bridges (${AB})`, () => {
  it.each(ITEMS)("%s: exports exactly the runtime names it had before the move", (_p, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every export is the very same value as in the front door", (_p, oldMod, _e, _l, door, defaultName, viaLeaf = []) => {
    for (const k of viaLeaf) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe((newResumeHeader as Mod)[k]);
      expect((door as Mod)[k]).toBeUndefined();
    }
    for (const k of names(oldMod).filter((n) => !viaLeaf.includes(n))) {
      const doorName = k === "default" ? defaultName : k;
      expect(doorName).not.toBeNull();
      expect((door as Mod)[doorName as string]).toBeDefined();
      expect(oldMod[k]).toBe((door as Mod)[doorName as string]);
    }
  });

  it.each(ITEMS)(
    "%s: the bridge has the marker, keeps the directive and re-exports its own moved leaf, not the front door",
    (oldPath, _m, expected, leaf) => {
      const src = bridgeText(oldPath);
      const moved = read(`modules/b2c/${leaf}`);
      const lines = src.split(/\r?\n/).filter((l) => l !== "");
      let exportLines: string[];
      if (USE_CLIENT.test(moved)) {
        // Next.js does not allow `export *` in a "use client" module: the bridge names each runtime export
        exportLines = [
          `export { default } from '${spec(leaf)}';`,
          ...expected.filter((n) => n !== "default").map((n) => `export { ${n} } from '${spec(leaf)}';`),
        ];
        expect(moved.split(/\r?\n/)[0]).toBe('"use client";');
        expect(lines).toEqual(['"use client";', marker(leaf), ...exportLines]);
        expect(src).not.toMatch(/export \*/);
      } else {
        expect(lines).toEqual([marker(leaf), `export * from '${spec(leaf)}';`]);
      }
      expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    },
  );

  it("the ResumeHeader bridge (D3a, AB#3975) and the lib bridges (D5a, AB#3985) are deleted", () => {
    for (const i of [0, 1, 2, 3]) expect(isStage5Deleted(`src/${ITEMS[i][0]}`)).toBe(true);
  });

  it("only ResumeHeader is 'use client' (unchanged by the move)", () => {
    const client = ITEMS.filter(([, , , leaf]) => USE_CLIENT.test(read(`modules/b2c/${leaf}`))).map(([, , , leaf]) => leaf);
    expect(client).toEqual(["jobmatch/resume/ResumeHeader.tsx"]);
  });

  it("the dashboard front door has no runtime export (types only)", () => {
    expect(names(dashboard as Mod)).toEqual([]);
  });

  it("the old paths call the moved functions", () => {
    expect(oldBands.getBand(90)).toBe("strong");
    expect(oldCoverLetterMessages.warningMessage("NOT_A_REAL_CODE")).toBe(oldCoverLetterMessages.UNKNOWN_WARNING_MESSAGE);
    expect(oldCoverLetterTones.COVER_LETTER_TONES[0].id).toBe("professional");
  });

  it("the old paths and the front doors expose the same type-only names (checked by tsc)", () => {
    expectTypeOf<OldMatchBand>().toEqualTypeOf<MatchBand>();
    expectTypeOf<OldCoverLetterToneOption>().toEqualTypeOf<CoverLetterToneOption>();
    expectTypeOf<OldCoverLetterApiErrorReason>().toEqualTypeOf<CoverLetterApiErrorReason>();
    expectTypeOf<OldDashboardSummary>().toEqualTypeOf<DashboardSummary>();
    expectTypeOf<OldTrendingRole>().toEqualTypeOf<TrendingRole>();
    expectTypeOf<OldRecommendedStep>().toEqualTypeOf<RecommendedStep>();
    expectTypeOf<OldActivity>().toEqualTypeOf<Activity>();
    const band: OldMatchBand = "good";
    expect(band).toBe("good");
  });
});
