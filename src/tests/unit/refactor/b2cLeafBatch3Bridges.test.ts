/**
 * Stage 3 batch 3 (AB#3347): 6 b2c leaf files moved into src/modules/b2c/:
 * - src/app/(jobs)/jobmatch/_components/_types/{highlighter.ts, suggestions.ts} -> jobmatch/types/ (types only;
 *   the _types/index.ts barrel is unchanged and now re-exports them through the bridges)
 * - src/app/(jobs)/jobslogin/_components/chat/PromptCard.tsx -> jobs/chat/PromptCard.tsx ('use client')
 * - src/components/cover-letter/CoverLetter{Layout,TopBar,Empty}.tsx -> cover-letter/components/
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path
 * exposes exactly the runtime export names the file had before the move (types are erased; the type-only
 * names are checked with expectTypeOf, which only tsc enforces), that each component's default export is
 * the very same function as the module front door's named export, and that each bridge file has the
 * bridge marker and points at its own leaf (not the front door). Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldHighlighterTypes from "@/app/(jobs)/jobmatch/_components/_types/highlighter";
import type {
  HighlightSpan as OldHighlightSpan,
  JDHighlighterProps as OldJDHighlighterProps,
  TokenAliases as OldTokenAliases,
} from "@/app/(jobs)/jobmatch/_components/_types/highlighter";
import * as oldSuggestionsTypes from "@/app/(jobs)/jobmatch/_components/_types/suggestions";
import type { SuggestionItem as OldSuggestionItem } from "@/app/(jobs)/jobmatch/_components/_types/suggestions";
import type {
  HighlightSpan as BarrelHighlightSpan,
  JDHighlighterProps as BarrelJDHighlighterProps,
  SuggestionItem as BarrelSuggestionItem,
  TokenAliases as BarrelTokenAliases,
} from "@/app/(jobs)/jobmatch/_components/_types";
import * as oldPromptCard from "@/app/(jobs)/jobslogin/_components/chat/PromptCard";
import * as oldCoverLetterEmpty from "@/components/cover-letter/CoverLetterEmpty";
import * as oldCoverLetterLayout from "@/components/cover-letter/CoverLetterLayout";
import * as oldCoverLetterTopBar from "@/components/cover-letter/CoverLetterTopBar";

import * as coverLetter from "@/modules/b2c/cover-letter";
import type { HighlightSpan, JDHighlighterProps, SuggestionItem, TokenAliases } from "@/modules/b2c/jobmatch";
import * as newHighlighterTypes from "@/modules/b2c/jobmatch/types/highlighter";
import * as newSuggestionsTypes from "@/modules/b2c/jobmatch/types/suggestions";
import * as jobs from "@/modules/b2c/jobs";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3347";

// [old path under src/ (with extension), old module, moved leaf under src/modules/b2c/ (with extension)]
const TYPES: Array<[string, Mod, string]> = [
  ["app/(jobs)/jobmatch/_components/_types/highlighter.ts", oldHighlighterTypes as Mod, "jobmatch/types/highlighter.ts"],
  ["app/(jobs)/jobmatch/_components/_types/suggestions.ts", oldSuggestionsTypes as Mod, "jobmatch/types/suggestions.ts"],
];

// [old path under src/ (with extension), old module, moved leaf under src/modules/b2c/ (with extension),
// front door module, front-door name of the default export, moved file (and so its bridge) starts with "use client"]
const COMPONENTS: Array<[string, Mod, string, Mod, string, boolean]> = [
  ["app/(jobs)/jobslogin/_components/chat/PromptCard.tsx", oldPromptCard as Mod, "jobs/chat/PromptCard.tsx", jobs as Mod, "PromptCard", true],
  [
    "components/cover-letter/CoverLetterLayout.tsx",
    oldCoverLetterLayout as Mod,
    "cover-letter/components/CoverLetterLayout.tsx",
    coverLetter as Mod,
    "CoverLetterLayout",
    false,
  ],
  [
    "components/cover-letter/CoverLetterTopBar.tsx",
    oldCoverLetterTopBar as Mod,
    "cover-letter/components/CoverLetterTopBar.tsx",
    coverLetter as Mod,
    "CoverLetterTopBar",
    false,
  ],
  [
    "components/cover-letter/CoverLetterEmpty.tsx",
    oldCoverLetterEmpty as Mod,
    "cover-letter/components/CoverLetterEmpty.tsx",
    coverLetter as Mod,
    "CoverLetterEmpty",
    false,
  ],
];

const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/${leaf} - delete in Stage 5`;
const spec = (leaf: string) => `@/modules/b2c/${leaf.replace(/\.tsx?$/, "")}`;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/(jobmatch|jobs|cover-letter)['"]/;

describe(`b2c leaf batch 3 bridges (${AB})`, () => {
  it.each(TYPES)("%s: type-only, no runtime export before or after the move", (_p, oldMod) => {
    expect(names(oldMod)).toEqual([]);
  });

  it.each(TYPES)("%s: the bridge has the marker and re-exports its own moved leaf, not the front door", (oldPath, _m, leaf) => {
    const lines = read(oldPath).split(/\r?\n/);
    expect(lines[0]).toBe(marker(leaf));
    expect(lines[1]).toBe(`export * from '${spec(leaf)}';`);
    expect(read(oldPath)).not.toMatch(FRONT_DOOR_IMPORT);
  });

  it("the old type paths, the unchanged _types barrel and the front door expose the same 4 type-only names (checked by tsc)", () => {
    expectTypeOf<OldTokenAliases>().toEqualTypeOf<TokenAliases>();
    expectTypeOf<OldHighlightSpan>().toEqualTypeOf<HighlightSpan>();
    expectTypeOf<OldJDHighlighterProps>().toEqualTypeOf<JDHighlighterProps>();
    expectTypeOf<OldSuggestionItem>().toEqualTypeOf<SuggestionItem>();
    expectTypeOf<BarrelTokenAliases>().toEqualTypeOf<TokenAliases>();
    expectTypeOf<BarrelHighlightSpan>().toEqualTypeOf<HighlightSpan>();
    expectTypeOf<BarrelJDHighlighterProps>().toEqualTypeOf<JDHighlighterProps>();
    expectTypeOf<BarrelSuggestionItem>().toEqualTypeOf<SuggestionItem>();
    const span: OldHighlightSpan = { text: "React", match: true, matchType: "matched-tech" };
    const tip: OldSuggestionItem = { title: "t", tip: "p" };
    expect([span.matchType, tip.title]).toEqual(["matched-tech", "t"]);
    // the moved files are type-only too, so the jobmatch front door gains no runtime name from them
    // (its exact runtime name list is asserted in b2cJobmatchBridges.test.ts)
    expect(names(newHighlighterTypes as Mod)).toEqual([]);
    expect(names(newSuggestionsTypes as Mod)).toEqual([]);
  });

  it.each(COMPONENTS)("%s: exports exactly what it had before the move (default only)", (_p, oldMod) => {
    expect(names(oldMod)).toEqual(["default"]);
    expect(typeof oldMod.default).toBe("function");
  });

  it.each(COMPONENTS)("%s: the default export is the very same component as the front door's", (_p, oldMod, _l, front, name) => {
    expect(front[name]).toBeDefined();
    expect(oldMod.default).toBe(front[name]);
  });

  it.each(COMPONENTS)(
    "%s: the bridge has the marker and re-exports its own moved leaf's default, not the front door",
    (oldPath, _m, leaf, _f, _n, useClient) => {
      const src = read(oldPath);
      const moved = read(`modules/b2c/${leaf}`);
      const lines = src.split(/\r?\n/);
      if (useClient) {
        // a "use client" module keeps the directive and its bridge repeats it on line 1 (same quote style)
        expect(moved.split(/\r?\n/)[0]).toBe('"use client";');
        expect(lines[0]).toBe('"use client";');
        expect(lines[1]).toBe(marker(leaf));
        expect(lines[2]).toBe(`export { default } from '${spec(leaf)}';`);
      } else {
        expect(moved).not.toMatch(/^\s*['"]use client['"]/);
        expect(lines[0]).toBe(marker(leaf));
        expect(lines[1]).toBe(`export { default } from '${spec(leaf)}';`);
      }
      // Next.js does not allow `export *` in a "use client" module; no bridge here needs it
      expect(src).not.toMatch(/export \*/);
      expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    },
  );
});
