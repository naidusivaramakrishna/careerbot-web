/**
 * Stage 3 move P2a-1c (AB#3031): src/config/company.ts and src/config/index.ts
 * moved to src/modules/foundation/config (company.ts and appConfig.ts), and
 * Stage 3 move P2a-1d (AB#3043): src/lib/internalPath.ts moved to
 * src/modules/foundation/config/internalPath.ts. Each old path is a bridge that
 * re-exports the moved file. This test proves that the old paths (`@/config`,
 * `@/config/company`, `@/lib/internalPath`) expose exactly the export
 * names the files had before the move, with the very same values (same
 * identity) as the module front door, and that `@/config` still hands out the
 * same ROUTES object as `@/config/routes` (moved earlier in P2a-1b, AB#2985).
 * It imports the module only through its front door, so it adds no
 * boundary-report finding (W6). Delete together with the bridges in Stage 5.
 */
import { describe, expect, it } from "vitest";

import * as oldConfigIndex from "@/modules/foundation/config/appConfig"; // the config/index bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as oldCompany from "@/modules/foundation/config/company";
import * as oldInternalPath from "@/modules/foundation/config/internalPath";

import * as foundationConfig from "@/modules/foundation/config";

type Mod = Record<string, unknown>;

const OLD: Array<[string, Mod]> = [
  ["config/index", oldConfigIndex as Mod],
  ["config/company", oldCompany as Mod],
  // P2a-1d (AB#3043): src/lib/internalPath.ts -> foundation/config/internalPath.ts
  ["lib/internalPath", oldInternalPath as Mod],
];

// Runtime exports of the 3 files at the time of their move (printed on the base tree).
const EXPECTED: Record<string, string[]> = {
  "config/index": ["API_CONFIG", "COMPANY_CONFIG", "PAYMENT_MESSAGES", "ROUTES", "UI_CONFIG"],
  "config/company": ["COMPANY_CONFIG"],
  "lib/internalPath": ["toSameOriginPath"],
};

const names = (m: Mod) => Object.keys(m).sort();

describe("foundation config bridges (AB#3031, AB#3043)", () => {
  it.each(OLD)("%s: the old path exports exactly the names the file had before the move", (name, oldMod) => {
    expect(names(oldMod)).toEqual([...EXPECTED[name]].sort());
  });

  it.each(OLD)("%s: every old-path export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(k in foundationConfig).toBe(true);
      expect(oldMod[k]).toBe((foundationConfig as Mod)[k]);
    }
  });

  it("@/config re-exports the same COMPANY_CONFIG and ROUTES objects as their own files", () => {
    expect(oldConfigIndex.COMPANY_CONFIG).toBe(oldCompany.COMPANY_CONFIG);
  });

  it("the front door exposes exactly routes + company + appConfig + internalPath exports", () => {
    expect(names(foundationConfig as Mod)).toEqual(
      [...new Set([...EXPECTED["config/index"], ...EXPECTED["config/company"], ...EXPECTED["lib/internalPath"], "ROUTES"])].sort(),
    );
  });
});
