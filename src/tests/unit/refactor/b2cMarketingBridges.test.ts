/**
 * Stage 3 move P2a-5a (AB#3049): 11 landing page sections from
 * src/app/(landing)/_components moved to src/modules/b2c/marketing/landing/,
 * and src/lib/blog.ts + src/lib/blogFormat.ts moved to src/modules/b2c/marketing/.
 * Each old path is a bridge that re-exports the moved file. This test proves
 * that every old path exposes exactly the runtime export names the file had
 * before the move (printed on the base tree with esbuild's metafile), with
 * the very same values (same identity) as the module front door.
 * Stage 5 D1b (AB#3960) deleted the 9 section bridges with 0 importers; Stage 5 D3b (AB#3977) deleted LandingNavbar and LandingFooter (no longer
 * loaded; the front door still publishes them).
 * Delete together with the bridges in Stage 5.
 */
import { describe, expect, it } from "vitest";

import { isStage5Deleted, pathOf } from "./stage5Deleted";

import * as oldBlog from "@/modules/b2c/marketing/blog";

import * as marketing from "@/modules/b2c/marketing";
import * as marketingServer from "@/modules/b2c/marketing/server";

type Mod = Record<string, unknown>;

// the 2 bridges deleted in Stage 5 D3b (AB#3977): component name = its front-door name
const COMPONENTS = ["LandingNavbar", "LandingFooter"];

// the 9 landing bridges deleted in Stage 5 D1b (AB#3960; 0 importers): the front door keeps publishing their components
// (FeaturesSection also publishes CareerPromoSection and MockTestSection, listed in the front-door name set below)
const DELETED = ["HeroSection", "ProblemStatement", "FeaturesSection", "HowItWorks", "UserSegments", "Testimonials", "PricingTeaser", "FAQSection", "FinalCTASection"];

const BLOG: Array<[string, Mod, string[]]> = [
  ["lib/blog", oldBlog as Mod, ["formatReadTime", "formatUpdated", "getAllArticles", "getArticleBySlug", "getFeaturedGuide"]],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c marketing bridges (AB#3049)", () => {
  it.each(COMPONENTS)("(landing)/_components/%s: the bridge is deleted and the front door still publishes the component", (name) => {
    expect(isStage5Deleted(`src/${pathOf("app", "(landing)", "_components")}/${name}.tsx`)).toBe(true);
    expect(typeof (marketing as Mod)[name]).toBe("function");
  });

  it.each(DELETED)("%s: the front door still publishes the component", (name) => {
    expect(typeof (marketing as Mod)[name]).toBe("function");
  });

  // AB#3494: the blog loader is published by the server-only door (server.ts), not by index.ts; the format helpers by both.
  it.each(BLOG)("%s: exports exactly what it had before the move, same values as the server door", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual(expected);
    for (const k of expected) {
      expect(oldMod[k]).toBe((marketingServer as Mod)[k]);
    }
  });

  it("the server door publishes exactly the blog loader and its format helpers; the main door the same format helpers", () => {
    expect(names(marketingServer as Mod)).toEqual(
      ["formatReadTime", "formatUpdated", "getAllArticles", "getArticleBySlug", "getFeaturedGuide"],
    );
    for (const k of ["formatReadTime", "formatUpdated"]) {
      expect((marketing as Mod)[k]).toBe((marketingServer as Mod)[k]);
    }
    for (const k of ["getAllArticles", "getArticleBySlug", "getFeaturedGuide"]) {
      expect(k in (marketing as Mod)).toBe(false);
    }
  });

  it("the front door exposes exactly the moved components, the new landing pages and the blog format helpers", () => {
    expect(names(marketing as Mod)).toEqual(
      [
        ...COMPONENTS,
        ...DELETED,
        // New landing pages (not moved files, so they have no old-path bridge).
        "MainLandingPage",
        "ResumeLandingPage",
        "CareerPromoSection",
        "MockTestSection",
        "formatReadTime",
        "formatUpdated",
        // getAllArticles / getArticleBySlug / getFeaturedGuide: server.ts only (AB#3494)
        // Moved in P2a-5b (AB#3278), see b2cMarketingBlogBridges.test.ts.
        "TeamAvatar",
        "illustrations",
      ].sort(),
    );
  });
});
