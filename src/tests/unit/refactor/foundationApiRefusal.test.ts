/**
 * Stage 3 P2a-4 S2 (AB#3124): the API refusal protocol moved, unchanged, from
 * src/lib/collegeFeatures.ts to src/modules/foundation/api-refusal
 * (owner-approved R3 exception, WEB_SESSION_ADAPTER_DESIGN.md 2.2).
 * This test proves:
 *  - lib/collegeFeatures still exports exactly the runtime names it had on the
 *    base (esbuild metafile), and the 6 moved names are the very same values as
 *    the api-refusal front door, which exports exactly those 6;
 *  - cold imports in both orders give the same identities (no double load);
 *  - neither api-refusal nor collegeFeatures can reach the http client
 *    (static import walk), so college UI does not load http.ts.
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

// the lib/collegeFeatures bridge was deleted in Stage 5 K-inst-2 (AB#3998): its leaf (college/institution, AB#3871) stands in below
import * as collegeFeatures from "@/modules/college/institution/lib/collegeFeatures";
import * as apiRefusal from "@/modules/foundation/api-refusal";

import { pathOf } from "./stage5Deleted";

type Mod = Record<string, unknown>;

const MOVED = [
  "COLLEGE_FEATURE_DISABLED", "ENGINE_FEATURES", "collegeFeatureFromError", "isEngineFeature",
  "notifyCollegeFeatureRefused", "onCollegeFeatureRefused",
];
const COLLEGE_FEATURES_BASE = [
  "COLLEGE_FEATURE_DISABLED", "ENGINE_FEATURES", "ENGINE_FEATURE_LABELS", "NAV_ITEM_FEATURE", "collegeFeatureFromError",
  "collegeFeatureMessage", "isEngineFeature", "isGatedPage", "normaliseDisabledFeatures", "notifyCollegeFeatureRefused",
  "onCollegeFeatureRefused", "withoutDisabledFeatures",
];

const names = (m: Mod) => Object.keys(m).sort();

describe("foundation/api-refusal split (AB#3124)", () => {
  it("lib/collegeFeatures exports exactly the names it had before the split", () => {
    expect(names(collegeFeatures as Mod)).toEqual([...COLLEGE_FEATURES_BASE].sort());
  });

  it("the api-refusal front door exports exactly the 6 moved names", () => {
    expect(names(apiRefusal as Mod)).toEqual([...MOVED].sort());
  });

  it.each(MOVED)("%s is the very same value through lib/collegeFeatures and the front door", (k) => {
    expect((collegeFeatures as Mod)[k]).toBe((apiRefusal as Mod)[k]);
  });

  it("the protocol values are unchanged", () => {
    expect(apiRefusal.COLLEGE_FEATURE_DISABLED).toBe("COLLEGE_FEATURE_DISABLED");
    expect([...apiRefusal.ENGINE_FEATURES]).toEqual(["mock_test", "coding_test", "mock_interview", "english_assessment"]);
  });

  it("cold import, new path first: same identities", async () => {
    vi.resetModules();
    const fresh = (await import("@/modules/foundation/api-refusal")) as Mod;
    const legacy = (await import("@/modules/college/institution/lib/collegeFeatures")) as Mod;
    for (const k of MOVED) expect(legacy[k]).toBe(fresh[k]);
  });

  it("cold import, legacy path first: same identities", async () => {
    vi.resetModules();
    const legacy = (await import("@/modules/college/institution/lib/collegeFeatures")) as Mod;
    const fresh = (await import("@/modules/foundation/api-refusal")) as Mod;
    for (const k of MOVED) expect(legacy[k]).toBe(fresh[k]);
  });

  it("static import walk: api-refusal and lib/collegeFeatures never reach the http client", () => {
    const root = path.resolve(process.cwd(), "src");
    const resolve = (from: string, spec: string): string | null => {
      let base: string;
      if (spec.startsWith("@/")) base = path.join(root, spec.slice(2));
      else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
      else return null; // package import
      for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
        if (existsSync(c) && c.match(/\.tsx?$/)) return c;
      }
      return null;
    };
    const seen = new Set<string>();
    // the walk starts at the collegeFeatures leaf: its lib/ bridge was deleted in Stage 5 K-inst-2 (AB#3998)
    const stack = [
      path.join(root, "modules/college/institution/lib/collegeFeatures.ts"),
      path.join(root, "modules/foundation/api-refusal/index.ts"),
      path.join(root, "modules/foundation/api-refusal/apiRefusal.ts"),
    ];
    while (stack.length) {
      const f = stack.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s+['"]([^'"]+)['"]/gm)) {
        const r = resolve(f, m[1] ?? m[2] ?? m[3]);
        if (r) stack.push(r);
      }
    }
    const rel = [...seen].map((f) => path.relative(root, f)).sort();
    expect(rel).toEqual([
      // AB#3871 moved lib/collegeFeatures.ts into college/institution; its old-path bridge was deleted in Stage 5 K-inst-2 (AB#3998)
      "modules/college/institution/lib/collegeFeatures.ts",
      "modules/foundation/api-refusal/apiRefusal.ts",
      "modules/foundation/api-refusal/index.ts",
    ]);
    // (the lib/http bridge was deleted in Stage 5 K-pay-2, AB#4001: its path is built at runtime)
    expect(rel.some((f) => f === pathOf("lib", "http.ts") || f.startsWith("modules/foundation/http/"))).toBe(false);
  });
});
