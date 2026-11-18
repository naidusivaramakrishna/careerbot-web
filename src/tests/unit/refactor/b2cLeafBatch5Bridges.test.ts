/**
 * Stage 3 batch 5 (AB#3350): 4 b2c leaf files moved into src/modules/b2c/:
 * - src/app/(jobs)/jobslogin/_components/chat/NancyGuideModal.tsx -> jobs/chat/NancyGuideModal.tsx ("use client")
 * - src/app/(jobs)/jobslogin/_components/job-cards/ResumeCustomizePrompt.tsx -> jobs/job-cards/ResumeCustomizePrompt.tsx ("use client")
 * - src/app/(ai)/chatbot/_components/FeatureIcons.tsx -> support-chat/components/FeatureIcons.tsx (13 named SVG icon components)
 * - src/types/coverLetter.ts -> cover-letter/types/coverLetter.ts (cover-letter contract types, type-only)
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes
 * exactly the runtime export names the file had before the move (types are erased; the type-only names are
 * checked with expectTypeOf, which only tsc enforces), that every runtime export is the very same object as the
 * module front door's export, and that each bridge file has the bridge marker and points at its own leaf (not the
 * front door). Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldFeatureIcons from "@/app/(ai)/chatbot/_components/FeatureIcons";
import * as oldNancyGuideModal from "@/app/(jobs)/jobslogin/_components/chat/NancyGuideModal";
import * as oldPromptCard from "@/app/(jobs)/jobslogin/_components/chat/PromptCard";
import * as oldResumeCustomizePrompt from "@/app/(jobs)/jobslogin/_components/job-cards/ResumeCustomizePrompt";
import * as oldCoverLetterTypes from "@/types/coverLetter";
import type {
  CoverLetterListItem as OldCoverLetterListItem,
  CoverLetterResponse as OldCoverLetterResponse,
  CoverLetterStatus as OldCoverLetterStatus,
  CoverLetterTemplate as OldCoverLetterTemplate,
  CoverLetterWarning as OldCoverLetterWarning,
  GenerateOptions as OldGenerateOptions,
  KeywordReport as OldKeywordReport,
} from "@/types/coverLetter";

import * as coverLetter from "@/modules/b2c/cover-letter";
import type {
  CoverLetterListItem,
  CoverLetterResponse,
  CoverLetterStatus,
  CoverLetterTemplate,
  CoverLetterWarning,
  GenerateOptions,
  KeywordReport,
} from "@/modules/b2c/cover-letter";
import * as newCoverLetterTypes from "@/modules/b2c/cover-letter/types/coverLetter";
import * as jobs from "@/modules/b2c/jobs";
import * as supportChat from "@/modules/b2c/support-chat";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3350";

const ICONS = [
  "AccountOrganizationIcon",
  "BrowserExtensionIcon",
  "ChatbotIcon",
  "CoverLetterIcon",
  "JobMatchIcon",
  "JobSearchIcon",
  "LoginIcon",
  "MockInterviewIcon",
  "MockTestIcon",
  "PaymentBillingIcon",
  "ResumeBuilderIcon",
  "ResumeEnhancerIcon",
  "ResumeParserIcon",
];

// [old path under src/ (with extension), old module, moved leaf under src/modules/b2c/ (with extension),
// front door module, front-door name of the default export]  (both components are "use client")
const COMPONENTS: Array<[string, Mod, string, Mod, string]> = [
  [
    "app/(jobs)/jobslogin/_components/chat/NancyGuideModal.tsx",
    oldNancyGuideModal as Mod,
    "jobs/chat/NancyGuideModal.tsx",
    jobs as Mod,
    "NancyGuideModal",
  ],
  [
    "app/(jobs)/jobslogin/_components/job-cards/ResumeCustomizePrompt.tsx",
    oldResumeCustomizePrompt as Mod,
    "jobs/job-cards/ResumeCustomizePrompt.tsx",
    jobs as Mod,
    "ResumeCustomizePrompt",
  ],
];

const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/${leaf} - delete in Stage 5`;
const spec = (leaf: string) => `@/modules/b2c/${leaf.replace(/\.tsx?$/, "")}`;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/(jobmatch|jobs|cover-letter|support-chat)['"]/;

describe(`b2c leaf batch 5 bridges (${AB})`, () => {
  it.each(COMPONENTS)("%s: exports exactly what it had before the move (default only)", (_p, oldMod) => {
    expect(names(oldMod)).toEqual(["default"]);
    expect(typeof oldMod.default).toBe("function");
  });

  it.each(COMPONENTS)("%s: the default export is the very same component as the front door's", (_p, oldMod, _l, front, name) => {
    expect(front[name]).toBeDefined();
    expect(oldMod.default).toBe(front[name]);
  });

  it.each(COMPONENTS)(
    "%s: the \"use client\" bridge has the directive, the marker and re-exports its own moved leaf's default",
    (oldPath, _m, leaf) => {
      const src = read(oldPath);
      const moved = read(`modules/b2c/${leaf}`);
      const lines = src.split(/\r?\n/);
      expect(moved.split(/\r?\n/)[0]).toBe('"use client";');
      expect(lines[0]).toBe('"use client";');
      expect(lines[1]).toBe(marker(leaf));
      expect(lines[2]).toBe(`export { default } from '${spec(leaf)}';`);
      // Next.js does not allow `export *` in a "use client" module
      expect(src).not.toMatch(/export \*/);
      expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    },
  );

  it("NancyGuideModal still imports ./PromptCard, now the moved leaf next to it (the same component as before)", () => {
    expect(read("modules/b2c/jobs/chat/NancyGuideModal.tsx")).toContain('import PromptCard from "./PromptCard";');
    expect(oldPromptCard.default).toBe(jobs.PromptCard);
  });

  it("FeatureIcons: the old path exports exactly the 13 icons, each the very same component as the front door's", () => {
    expect(names(oldFeatureIcons as Mod)).toEqual(ICONS);
    for (const k of ICONS) {
      expect(typeof (oldFeatureIcons as Mod)[k]).toBe("function");
      expect((oldFeatureIcons as Mod)[k]).toBe((supportChat as Mod)[k]);
    }
  });

  it("FeatureIcons: the bridge has the marker and re-exports its own moved leaf (no directive, as the moved file)", () => {
    const leaf = "support-chat/components/FeatureIcons.tsx";
    const src = read("app/(ai)/chatbot/_components/FeatureIcons.tsx");
    expect(read(`modules/b2c/${leaf}`)).not.toMatch(/^\s*['"]use client['"]/);
    const lines = src.split(/\r?\n/);
    expect(lines[0]).toBe(marker(leaf));
    expect(lines[1]).toBe(`export * from '${spec(leaf)}';`);
    expect(src).not.toMatch(FRONT_DOOR_IMPORT);
  });

  it("types/coverLetter: type-only, no runtime export before or after the move", () => {
    expect(names(oldCoverLetterTypes as Mod)).toEqual([]);
    expect(names(newCoverLetterTypes as Mod)).toEqual([]);
  });

  it("types/coverLetter: the bridge has the marker and re-exports its own moved leaf, not the front door", () => {
    const leaf = "cover-letter/types/coverLetter.ts";
    const lines = read("types/coverLetter.ts").split(/\r?\n/);
    expect(lines[0]).toBe(marker(leaf));
    expect(lines[1]).toBe(`export * from '${spec(leaf)}';`);
    expect(read("types/coverLetter.ts")).not.toMatch(FRONT_DOOR_IMPORT);
  });

  it("types/coverLetter: the old path and the front door expose the same contract types (checked by tsc)", () => {
    expectTypeOf<OldCoverLetterListItem>().toEqualTypeOf<CoverLetterListItem>();
    expectTypeOf<OldCoverLetterResponse>().toEqualTypeOf<CoverLetterResponse>();
    expectTypeOf<OldCoverLetterStatus>().toEqualTypeOf<CoverLetterStatus>();
    expectTypeOf<OldCoverLetterTemplate>().toEqualTypeOf<CoverLetterTemplate>();
    expectTypeOf<OldCoverLetterWarning>().toEqualTypeOf<CoverLetterWarning>();
    expectTypeOf<OldGenerateOptions>().toEqualTypeOf<GenerateOptions>();
    expectTypeOf<OldKeywordReport>().toEqualTypeOf<KeywordReport>();
    const status: OldCoverLetterStatus = "ready_to_review";
    expect(status).toBe("ready_to_review");
    // the type file adds no runtime name to the cover-letter front door (the moved file has none, see above;
    // the front door's exact runtime name list is asserted in b2cCoverLetterBridges.test.ts)
    expect(names(coverLetter as Mod)).not.toContain("CoverLetterStatus");
  });
});
