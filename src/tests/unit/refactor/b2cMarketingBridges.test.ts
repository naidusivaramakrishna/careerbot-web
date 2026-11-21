/**
 * Stage 3 move P2a-5a (AB#3049): 11 landing page sections from
 * src/app/(landing)/_components moved to src/modules/b2c/marketing/landing/,
 * and src/lib/blog.ts + src/lib/blogFormat.ts moved to src/modules/b2c/marketing/.
 * Each old path is a bridge that re-exports the moved file. This test proves
 * that every old path exposes exactly the runtime export names the file had
 * before the move (printed on the base tree with esbuild's metafile), with
 * the very same values (same identity) as the module front door.
 * Delete together with the bridges in Stage 5.
 */
import { describe, expect, it } from "vitest";

import * as FAQSection from "@/app/(landing)/_components/FAQSection";
import * as FeaturesSection from "@/app/(landing)/_components/FeaturesSection";
import * as FinalCTASection from "@/app/(landing)/_components/FinalCTASection";
import * as HeroSection from "@/app/(landing)/_components/HeroSection";
import * as HowItWorks from "@/app/(landing)/_components/HowItWorks";
import * as LandingFooter from "@/app/(landing)/_components/LandingFooter";
import * as LandingNavbar from "@/app/(landing)/_components/LandingNavbar";
import * as PricingTeaser from "@/app/(landing)/_components/PricingTeaser";
import * as ProblemStatement from "@/app/(landing)/_components/ProblemStatement";
import * as Testimonials from "@/app/(landing)/_components/Testimonials";
import * as UserSegments from "@/app/(landing)/_components/UserSegments";
import * as oldBlog from "@/lib/blog";
import * as oldBlogFormat from "@/lib/blogFormat";

import * as marketing from "@/modules/b2c/marketing";
import * as marketingServer from "@/modules/b2c/marketing/server";

type Mod = Record<string, unknown>;

// [component name = its front-door name, old-path module]
const COMPONENTS: Array<[string, Mod]> = [
  ["LandingNavbar", LandingNavbar as Mod],
  ["LandingFooter", LandingFooter as Mod],
  ["HeroSection", HeroSection as Mod],
  ["ProblemStatement", ProblemStatement as Mod],
  ["FeaturesSection", FeaturesSection as Mod],
  ["HowItWorks", HowItWorks as Mod],
  ["UserSegments", UserSegments as Mod],
  ["Testimonials", Testimonials as Mod],
  ["PricingTeaser", PricingTeaser as Mod],
  ["FAQSection", FAQSection as Mod],
  ["FinalCTASection", FinalCTASection as Mod],
];

const EXPECTED_COMPONENT_EXPORTS: Record<string, string[]> = {
  FeaturesSection: ["CareerPromoSection", "MockTestSection", "default"],
};

const BLOG: Array<[string, Mod, string[]]> = [
  ["lib/blog", oldBlog as Mod, ["formatReadTime", "formatUpdated", "getAllArticles", "getArticleBySlug", "getFeaturedGuide"]],
  ["lib/blogFormat", oldBlogFormat as Mod, ["formatReadTime", "formatUpdated"]],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c marketing bridges (AB#3049)", () => {
  it.each(COMPONENTS)("(landing)/_components/%s: exports exactly what it had before the move", (name, oldMod) => {
    expect(names(oldMod)).toEqual(EXPECTED_COMPONENT_EXPORTS[name] ?? ["default"]);
  });

  it.each(COMPONENTS)("(landing)/_components/%s: same values as the front door", (name, oldMod) => {
    const m = marketing as Mod;
    expect(typeof oldMod.default).toBe("function");
    expect(oldMod.default).toBe(m[name]);
    for (const k of names(oldMod).filter((k) => k !== "default")) {
      expect(oldMod[k]).toBe(m[k]);
    }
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
