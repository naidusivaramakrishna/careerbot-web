/**
 * Stage 3 move P2a-5a (AB#3049): 11 landing page sections from
 * src/app/(landing)/_components moved to src/modules/b2c/marketing/landing/,
 * and src/lib/blog.ts + src/lib/blogFormat.ts moved to src/modules/b2c/marketing/.
 * Each old path is a bridge that re-exports the moved file. This test proves
 * that every old path exposes exactly the runtime export names the file had
 * before the move (printed on the base tree with esbuild's metafile), with
 * the very same values (same identity) as the module front door.
 * Stage 5 D1b (AB#3960) deleted the 9 section bridges with 0 importers; LandingNavbar and LandingFooter stay.
 * Delete together with the bridges in Stage 5.
 */
import { describe, expect, it } from "vitest";

import * as LandingFooter from "@/app/(landing)/_components/LandingFooter";
import * as LandingNavbar from "@/app/(landing)/_components/LandingNavbar";
import * as oldBlog from "@/lib/blog";
import * as oldBlogFormat from "@/lib/blogFormat";

import * as marketing from "@/modules/b2c/marketing";
import * as marketingServer from "@/modules/b2c/marketing/server";

type Mod = Record<string, unknown>;

// [component name = its front-door name, old-path module]
const COMPONENTS: Array<[string, Mod]> = [
  ["LandingNavbar", LandingNavbar as Mod],
  ["LandingFooter", LandingFooter as Mod],
];

// the 9 landing bridges deleted in Stage 5 D1b (AB#3960; 0 importers): the front door keeps publishing their components
// (FeaturesSection also publishes CareerPromoSection and MockTestSection, listed in the front-door name set below)
const DELETED = ["HeroSection", "ProblemStatement", "FeaturesSection", "HowItWorks", "UserSegments", "Testimonials", "PricingTeaser", "FAQSection", "FinalCTASection"];

const BLOG: Array<[string, Mod, string[]]> = [
  ["lib/blog", oldBlog as Mod, ["formatReadTime", "formatUpdated", "getAllArticles", "getArticleBySlug", "getFeaturedGuide"]],
  ["lib/blogFormat", oldBlogFormat as Mod, ["formatReadTime", "formatUpdated"]],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c marketing bridges (AB#3049)", () => {
  it.each(COMPONENTS)("(landing)/_components/%s: exports exactly what it had before the move", (name, oldMod) => {
    expect(names(oldMod)).toEqual(["default"]);
  });

  it.each(COMPONENTS)("(landing)/_components/%s: same values as the front door", (name, oldMod) => {
    const m = marketing as Mod;
    expect(typeof oldMod.default).toBe("function");
    expect(oldMod.default).toBe(m[name]);
    for (const k of names(oldMod).filter((k) => k !== "default")) {
      expect(oldMod[k]).toBe(m[k]);
    }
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
        ...COMPONENTS.map(([n]) => n),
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
