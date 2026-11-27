/**
 * Stage 3 move P2a-5b (AB#3278): src/app/blog/_components/ArticleIllustrations.tsx
 * moved to src/modules/b2c/marketing/ArticleIllustrations.tsx. The old path is a
 * bridge that re-exports the moved file. This test proves the old path exposes
 * exactly the runtime export names the file had before the move, with the very
 * same values (same identity) as the new path and the module front door, also
 * on a cold load in either order (no double load).
 * Delete together with the bridge in Stage 5.
 */
import { describe, expect, it, vi } from "vitest";

import * as oldIllustrations from "@/app/blog/_components/ArticleIllustrations";
import * as newIllustrations from "@/modules/b2c/marketing/ArticleIllustrations";
import * as marketing from "@/modules/b2c/marketing";

type Mod = Record<string, unknown>;

// Runtime export names of the original file on base d33b0770.
const NAMES = ["TeamAvatar", "illustrations"];

describe("b2c/marketing ArticleIllustrations bridge (AB#3278)", () => {
  it("old path exposes exactly the pre-move export names", () => {
    expect(Object.keys(oldIllustrations as Mod).sort()).toEqual(NAMES);
    expect(Object.keys(newIllustrations as Mod).sort()).toEqual(NAMES);
  });

  it.each(NAMES)("%s has the same identity on old path, new path and front door", (name) => {
    const oldV = (oldIllustrations as Mod)[name];
    expect(oldV).toBeDefined();
    expect(oldV).toBe((newIllustrations as Mod)[name]);
    expect(oldV).toBe((marketing as Mod)[name]);
  });

  it("illustrations covers the 4 article illustration kinds", () => {
    expect(Object.keys(newIllustrations.illustrations).sort()).toEqual(
      ["ats", "cover-letter", "interview", "resume"],
    );
  });

  it("cold load new path first, then old path: same identities", async () => {
    vi.resetModules();
    const n = (await import("@/modules/b2c/marketing/ArticleIllustrations")) as Mod;
    const o = (await import("@/app/blog/_components/ArticleIllustrations")) as Mod;
    for (const k of NAMES) expect(o[k]).toBe(n[k]);
  });

  it("cold load old path first, then new path: same identities", async () => {
    vi.resetModules();
    const o = (await import("@/app/blog/_components/ArticleIllustrations")) as Mod;
    const n = (await import("@/modules/b2c/marketing/ArticleIllustrations")) as Mod;
    for (const k of NAMES) expect(o[k]).toBe(n[k]);
  });
});
