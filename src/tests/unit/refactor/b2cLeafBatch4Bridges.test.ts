/**
 * Stage 3 batch 4 (AB#3348): 6 b2c leaf UI components moved into src/modules/b2c/:
 * - src/app/(jobs)/jobslogin/_components/{JobSkeleton, JobsTabs, Pagination}.tsx -> jobs/components/
 * - src/app/(jobs)/jobslogin/_components/sidebar/TopPickCard.tsx -> jobs/sidebar/
 * - src/app/(jobs)/jobmatch/_components/analysis/DownloadMenu.tsx -> jobmatch/analysis/
 * - src/components/cover-letter/CoverLetterListItem.tsx -> cover-letter/components/
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path
 * exposes exactly the runtime export names the file had before the move (types are erased; the type-only
 * names are checked with expectTypeOf, which only tsc enforces), that each default export is the very same
 * object as the moved leaf's (and as the module front door's named export where one is published), and that
 * each bridge file has the bridge marker, keeps the "use client" directive of its moved file, and points at
 * its own leaf (not the front door). Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldDownloadMenu from "@/app/(jobs)/jobmatch/_components/analysis/DownloadMenu";
import type { DownloadFormat as OldDownloadFormat } from "@/app/(jobs)/jobmatch/_components/analysis/DownloadMenu";
import * as oldJobSkeleton from "@/app/(jobs)/jobslogin/_components/JobSkeleton";
import * as oldJobsTabs from "@/app/(jobs)/jobslogin/_components/JobsTabs";
import type {
  FilterSort as OldFilterSort,
  SortType as OldSortType,
  TabType as OldTabType,
} from "@/app/(jobs)/jobslogin/_components/JobsTabs";
import * as oldPagination from "@/app/(jobs)/jobslogin/_components/Pagination";
import * as oldTopPickCard from "@/app/(jobs)/jobslogin/_components/sidebar/TopPickCard";
import * as oldCoverLetterListItem from "@/components/cover-letter/CoverLetterListItem";
import type { CoverLetterListItemProps as OldCoverLetterListItemProps } from "@/components/cover-letter/CoverLetterListItem";

import type { CoverLetterListItemProps } from "@/modules/b2c/cover-letter/components/CoverLetterListItem";
import * as newCoverLetterListItem from "@/modules/b2c/cover-letter/components/CoverLetterListItem";
import * as jobmatch from "@/modules/b2c/jobmatch";
import type { DownloadFormat } from "@/modules/b2c/jobmatch";
import * as newDownloadMenu from "@/modules/b2c/jobmatch/analysis/DownloadMenu";
import type { DownloadFormat as LeafDownloadFormat } from "@/modules/b2c/jobmatch/analysis/DownloadMenu";
import * as jobs from "@/modules/b2c/jobs";
import type { FilterSort, SortType, TabType } from "@/modules/b2c/jobs";
import * as newJobSkeleton from "@/modules/b2c/jobs/components/JobSkeleton";
import * as newJobsTabs from "@/modules/b2c/jobs/components/JobsTabs";
import type {
  FilterSort as LeafFilterSort,
  SortType as LeafSortType,
  TabType as LeafTabType,
} from "@/modules/b2c/jobs/components/JobsTabs";
import * as newPagination from "@/modules/b2c/jobs/components/Pagination";
import * as newTopPickCard from "@/modules/b2c/jobs/sidebar/TopPickCard";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3348";

// [old path under src/ (with extension), old module, moved leaf under src/modules/b2c/ (with extension), moved module,
//  front door module + front-door name of the default export (null = not published in the front door),
//  type-only names the bridge re-exports with `export type` (empty = none)]
const ITEMS: Array<[string, Mod, string, Mod, [Mod, string] | null, string[]]> = [
  [
    "app/(jobs)/jobslogin/_components/JobSkeleton.tsx",
    oldJobSkeleton as Mod,
    "jobs/components/JobSkeleton.tsx",
    newJobSkeleton as Mod,
    null,
    [],
  ],
  [
    "app/(jobs)/jobslogin/_components/JobsTabs.tsx",
    oldJobsTabs as Mod,
    "jobs/components/JobsTabs.tsx",
    newJobsTabs as Mod,
    [jobs as Mod, "JobsTabs"],
    ["TabType", "SortType", "FilterSort"],
  ],
  [
    "app/(jobs)/jobslogin/_components/Pagination.tsx",
    oldPagination as Mod,
    "jobs/components/Pagination.tsx",
    newPagination as Mod,
    [jobs as Mod, "Pagination"],
    [],
  ],
  [
    "app/(jobs)/jobslogin/_components/sidebar/TopPickCard.tsx",
    oldTopPickCard as Mod,
    "jobs/sidebar/TopPickCard.tsx",
    newTopPickCard as Mod,
    [jobs as Mod, "TopPickCard"],
    [],
  ],
  [
    "app/(jobs)/jobmatch/_components/analysis/DownloadMenu.tsx",
    oldDownloadMenu as Mod,
    "jobmatch/analysis/DownloadMenu.tsx",
    newDownloadMenu as Mod,
    [jobmatch as Mod, "DownloadMenu"],
    ["DownloadFormat"],
  ],
  [
    "components/cover-letter/CoverLetterListItem.tsx",
    oldCoverLetterListItem as Mod,
    "cover-letter/components/CoverLetterListItem.tsx",
    newCoverLetterListItem as Mod,
    null,
    ["CoverLetterListItemProps"],
  ],
];

const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/${leaf} - delete in Stage 5`;
const spec = (leaf: string) => `@/modules/b2c/${leaf.replace(/\.tsx?$/, "")}`;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/(jobmatch|jobs|cover-letter)['"]/;
const USE_CLIENT = /^\s*['"]use client['"]/;

describe(`b2c leaf batch 4 bridges (${AB})`, () => {
  it.each(ITEMS)("%s: exports exactly what it had before the move (default only at runtime)", (_p, oldMod, _l, newMod) => {
    expect(names(oldMod)).toEqual(["default"]);
    expect(names(newMod)).toEqual(["default"]);
    expect(oldMod.default).toBeDefined();
  });

  it.each(ITEMS)("%s: the default export is the very same object as the moved leaf's and the front door's", (_p, oldMod, _l, newMod, front) => {
    // TopPickCard's default is memo(TopPickCard): an object created once in the moved module, so identity also proves no second memo()
    expect(oldMod.default).toBe(newMod.default);
    if (front) {
      const [frontMod, name] = front;
      expect(frontMod[name]).toBeDefined();
      expect(oldMod.default).toBe(frontMod[name]);
    }
  });

  it.each(ITEMS)(
    "%s: the bridge has the marker, keeps the directive and re-exports its own moved leaf, not the front door",
    (oldPath, _m, leaf, _n, _f, types) => {
      const src = read(oldPath);
      const moved = read(`modules/b2c/${leaf}`);
      const lines = src.split(/\r?\n/).filter((l) => l !== "");
      const expected = [marker(leaf), `export { default } from '${spec(leaf)}';`];
      if (types.length) expected.push(`export type { ${types.join(", ")} } from '${spec(leaf)}';`);
      if (USE_CLIENT.test(moved)) {
        // a "use client" module keeps the directive and its bridge repeats it on line 1 (same quote style)
        expect(moved.split(/\r?\n/)[0]).toBe('"use client";');
        expected.unshift('"use client";');
      }
      expect(lines).toEqual(expected);
      // Next.js does not allow `export *` in a "use client" module; no bridge here uses it
      expect(src).not.toMatch(/export \*/);
      expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    },
  );

  it("5 of the 6 moved files are 'use client' and JobSkeleton is not (unchanged by the move)", () => {
    const client = ITEMS.filter(([, , leaf]) => USE_CLIENT.test(read(`modules/b2c/${leaf}`))).map(([, , leaf]) => leaf);
    expect(client).toEqual([
      "jobs/components/JobsTabs.tsx",
      "jobs/components/Pagination.tsx",
      "jobs/sidebar/TopPickCard.tsx",
      "jobmatch/analysis/DownloadMenu.tsx",
      "cover-letter/components/CoverLetterListItem.tsx",
    ]);
  });

  it("the old paths, the moved leaves and the front doors expose the same type-only names (checked by tsc)", () => {
    expectTypeOf<OldTabType>().toEqualTypeOf<LeafTabType>();
    expectTypeOf<OldSortType>().toEqualTypeOf<LeafSortType>();
    expectTypeOf<OldFilterSort>().toEqualTypeOf<LeafFilterSort>();
    expectTypeOf<OldTabType>().toEqualTypeOf<TabType>();
    expectTypeOf<OldSortType>().toEqualTypeOf<SortType>();
    expectTypeOf<OldFilterSort>().toEqualTypeOf<FilterSort>();
    expectTypeOf<OldDownloadFormat>().toEqualTypeOf<LeafDownloadFormat>();
    expectTypeOf<OldDownloadFormat>().toEqualTypeOf<DownloadFormat>();
    expectTypeOf<OldCoverLetterListItemProps>().toEqualTypeOf<CoverLetterListItemProps>();
    const tab: OldTabType = "saved";
    const sort: OldFilterSort = "most-recent";
    const format: OldDownloadFormat = "docx";
    expect([tab, sort, format]).toEqual(["saved", "most-recent", "docx"]);
  });
});
