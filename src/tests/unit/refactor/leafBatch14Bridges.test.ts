/**
 * Stage 3 batch 14 (AB#3397): 6 ATS landing components moved from src/app/(resume)/ats/_components/landing/ to
 * src/modules/candidate-features/ats/_components/landing/ (ATSScannerChecks, BeforeAfterSection, CTABand, FAQPage, HeroSection,
 * TestimonialsSection; "use client" components with only a default export).
 * Each old path is a client bridge ("use client" + marker + default re-export of its own moved leaf). This test proves that every old
 * path exposes exactly the runtime export names the file had before the move (only "default"), that the old default is the very same
 * component as the ats front door's named export, that each bridge file is exactly the expected text, that each moved leaf still starts
 * with "use client", that the ats front door exposes exactly the names moved so far, and that the components still render (and the
 * hero / FAQ still react to clicks) through their old paths.
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, forwardRef, type FC, type ReactNode } from "react";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as oldATSScannerChecks from "@/app/(resume)/ats/_components/landing/ATSScannerChecks";
import * as oldBeforeAfterSection from "@/app/(resume)/ats/_components/landing/BeforeAfterSection";
import * as oldCTABand from "@/app/(resume)/ats/_components/landing/CTABand";
import * as oldFAQPage from "@/app/(resume)/ats/_components/landing/FAQPage";
import * as oldHeroSection from "@/app/(resume)/ats/_components/landing/HeroSection";
import * as oldTestimonialsSection from "@/app/(resume)/ats/_components/landing/TestimonialsSection";

import * as ats from "@/modules/candidate-features/ats";

// framer-motion animations need browser layout / IntersectionObserver; render motion.<tag> as the plain tag (motion-only props dropped).
vi.mock("framer-motion", () => {
  const MOTION_PROPS = new Set(["initial", "animate", "exit", "transition", "variants", "whileInView", "whileHover", "whileTap", "viewport", "layout"]);
  const cache = new Map<string, unknown>();
  const motion = new Proxy(
    {},
    {
      get: (_t, tag: string) => {
        if (!cache.has(tag)) {
          cache.set(
            tag,
            forwardRef<unknown, Record<string, unknown> & { children?: ReactNode }>(function MotionTag(props, ref) {
              const rest: Record<string, unknown> = { ref };
              for (const [k, v] of Object.entries(props)) if (!MOTION_PROPS.has(k)) rest[k] = v;
              return createElement(tag, rest);
            }),
          );
        }
        return cache.get(tag);
      },
    },
  );
  return { motion, AnimatePresence: ({ children }: { children?: ReactNode }) => children, useInView: () => true };
});

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3397";
const LEAF_DIR = "modules/candidate-features/ats/_components/landing";
const OLD_DIR = "app/(resume)/ats/_components/landing";
const marker = (name: string) => `// @refactor-bridge ${AB}: moved to src/${LEAF_DIR}/${name}.tsx - delete in Stage 5`;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const lines = (p: string) => read(p).split(/\r?\n/).filter((l) => l !== "");
const USE_CLIENT = /^\s*['"]use client['"]/;

// [file name = front-door name, old module]
const ITEMS: Array<[string, Mod]> = [
  ["ATSScannerChecks", oldATSScannerChecks as Mod],
  ["BeforeAfterSection", oldBeforeAfterSection as Mod],
  ["CTABand", oldCTABand as Mod],
  ["FAQPage", oldFAQPage as Mod],
  ["HeroSection", oldHeroSection as Mod],
  ["TestimonialsSection", oldTestimonialsSection as Mod],
];

// Names the ats front door held before batch 14: batch 9 AB#3376 (networkError) and batch 13 AB#3395 (utils/data).
const ATS_EARLIER = ["NETWORK_FAILURE_MESSAGE", "isNetworkFetchFailure", "breakdownData", "initialAnalysisData"];

afterEach(() => {
  cleanup();
});

describe(`batch 14 ATS landing bridges (${AB})`, () => {
  it.each(ITEMS)("%s: the old path exports exactly default, the same component as the front door", (name, oldMod) => {
    expect(names(oldMod)).toEqual(["default"]);
    expect(typeof oldMod.default).toBe("function");
    expect(oldMod.default).toBe((ats as Mod)[name]);
  });

  it("the ats front door exposes exactly its earlier names plus the batch 14 names", () => {
    expect(names(ats as Mod)).toEqual([...ATS_EARLIER, ...ITEMS.map(([n]) => n)].sort());
  });

  it.each(ITEMS)("%s: the bridge is the directive, the marker and a default re-export of its own moved leaf", (name) => {
    const old = `${OLD_DIR}/${name}.tsx`;
    expect(lines(old)).toEqual(['"use client";', marker(name), `export { default } from '@/${LEAF_DIR}/${name}';`]);
    expect(read(old)).not.toMatch(/from ['"]@\/modules\/candidate-features\/ats['"]/);
    expect(USE_CLIENT.test(read(`${LEAF_DIR}/${name}.tsx`))).toBe(true);
  });

  it("each section renders through its old path", () => {
    const headings: Array<[Mod, RegExp]> = [
      [oldATSScannerChecks as Mod, /Know Exactly Why Your Resume Gets Rejected/],
      [oldBeforeAfterSection as Mod, /Why Qualified Candidates Still Don.t Get Interview Calls/],
      [oldCTABand as Mod, /Ready to Land/],
      [oldTestimonialsSection as Mod, /What Our Users Say/],
      [oldFAQPage as Mod, /Frequently Asked Questions/],
    ];
    for (const [mod, heading] of headings) {
      render(createElement(mod.default as FC));
      expect(screen.getByRole("heading", { level: 2, name: heading })).toBeTruthy();
      cleanup();
    }
  });

  it("CTABand still links to the resume builder", () => {
    render(createElement(oldCTABand.default as FC));
    expect(screen.getByRole("link", { name: /Build a resume from scratch/ }).getAttribute("href")).toBe("/resume/builder");
  });

  it("HeroSection calls onScanClick once when its CTA is clicked (old path)", () => {
    const onScanClick = vi.fn();
    render(createElement(oldHeroSection.default as FC<{ onScanClick?: () => void }>, { onScanClick }));
    fireEvent.click(screen.getByRole("button", { name: "Check Your Resume" }));
    expect(onScanClick).toHaveBeenCalledTimes(1);
  });

  it("FAQPage opens and closes an answer on click (old path)", () => {
    render(createElement(oldFAQPage.default as FC));
    const q = screen.getByRole("button", { name: /Which ATS checker is best\?/ });
    expect(q.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(q);
    expect(q.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(q);
    expect(q.getAttribute("aria-expanded")).toBe("false");
  });
});
