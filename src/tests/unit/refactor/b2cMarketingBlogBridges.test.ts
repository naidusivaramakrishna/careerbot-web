/**
 * Stage 3 move P2a-5b (AB#3278): src/app/blog/_components/ArticleIllustrations.tsx
 * moved to src/modules/b2c/marketing/ArticleIllustrations.tsx. The old path is a
 * bridge that re-exports the moved file. This test proves the old path exposes
 * exactly the runtime export names the file had before the move, with the very
 * same values (same identity) as the new path and the module front door, also
 * on a cold load in either order (no double load).
 * Delete together with the bridge in Stage 5. The bridge was deleted in Stage 5 D3b (AB#3977): it is no longer loaded; the new path and the
 * front door are checked, the bridge text is read from git history.
 */
import { describe, expect, it } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as newIllustrations from "@/modules/b2c/marketing/ArticleIllustrations";
import * as marketing from "@/modules/b2c/marketing";

type Mod = Record<string, unknown>;

// Runtime export names of the original file on base d33b0770.
const NAMES = ["TeamAvatar", "illustrations"];
const OLD_PATH = `src/${pathOf("app", "blog", "_components")}/ArticleIllustrations.tsx`;

describe("b2c/marketing ArticleIllustrations bridge (AB#3278)", () => {
  it("the old path is deleted and its text (git history) was a bridge to the moved file", () => {
    expect(isStage5Deleted(OLD_PATH)).toBe(true);
    expect(stage5DeletedText(OLD_PATH)).toContain("@/modules/b2c/marketing/ArticleIllustrations");
  });

  it("new path exposes exactly the pre-move export names", () => {
    expect(Object.keys(newIllustrations as Mod).sort()).toEqual(NAMES);
  });

  it.each(NAMES)("%s has the same identity on new path and front door", (name) => {
    const newV = (newIllustrations as Mod)[name];
    expect(newV).toBeDefined();
    expect(newV).toBe((marketing as Mod)[name]);
  });

  it("illustrations covers the 4 article illustration kinds", () => {
    expect(Object.keys(newIllustrations.illustrations).sort()).toEqual(
      ["ats", "cover-letter", "interview", "resume"],
    );
  });
});
