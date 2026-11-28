/**
 * Stage 3 move P2a-8a (AB#3074): src/lib/creditHistory.ts,
 * src/types/quota.types.ts, src/types/subscription.types.ts and
 * src/hooks/usePaymentToast.ts moved to src/modules/b2c/billing/. Each old path
 * is a bridge that re-exports the moved file. This test proves that every old
 * path exposes exactly the runtime export names the file had before the move
 * (printed on the base tree with esbuild's metafile; types are erased), with
 * the very same values (same identity) as the module front door.
 * Delete together with the bridges in Stage 5.
 */
import { describe, expect, it } from "vitest";

// the four old-path bridges were deleted in Stage 5 K-pay-2 (AB#4001): the leaves stand in (exact names, same values as the front door)
import * as oldUsePaymentToast from "@/modules/b2c/billing/usePaymentToast";
import * as oldCreditHistory from "@/modules/b2c/billing/creditHistory";
import * as oldQuotaTypes from "@/modules/b2c/billing/quota.types";
import * as oldSubscriptionTypes from "@/modules/b2c/billing/subscription.types";

import * as billing from "@/modules/b2c/billing";

type Mod = Record<string, unknown>;

const OLD: Array<[string, Mod, string[]]> = [
  [
    "lib/creditHistory",
    oldCreditHistory as Mod,
    ["adminCreditTypeLabel", "formatCreditDate", "formatSignedCredits", "totalPagesOf", "userCreditTypeLabel"],
  ],
  [
    "types/quota.types",
    oldQuotaTypes as Mod,
    [
      "CREDIT_COSTS", "FIRST_USE_STORAGE_KEY", "isFirstTimeUsingAnyFeature", "isFirstTimeUsingFeature", "markFeatureAsUsed",
      "shouldShowCreditModal",
    ],
  ],
  ["types/subscription.types", oldSubscriptionTypes as Mod, ["SUBSCRIPTION_PLANS", "getFeatureLimit", "getPlanById", "isUpgrade"]],
  ["hooks/usePaymentToast", oldUsePaymentToast as Mod, ["usePaymentToast"]],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c billing bridges (AB#3074)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBe((billing as Mod)[k]);
    }
  });

  it("the front door exposes exactly the 4 moved files' exports", () => {
    expect(names(billing as Mod)).toEqual(OLD.flatMap(([, , e]) => e).sort());
  });
});
