/**
 * Finish of assessment-runner/coding (AB#3538): codingTest config moved practice -> coding (bridge left), and the
 * coding module reaches http / tenantStorage through split doors. Same exports at old and new paths.
 */
import { describe, it, expect } from "vitest";
// the practice/config/codingTest chain shim was deleted in Stage 5 D5a (AB#3985): the moved config and the practice front door are compared
import * as moved from "@/modules/assessment-runner/coding/config/codingTest";
import * as practice from "@/modules/candidate-features/practice";
import * as doorTenant from "@/modules/foundation/session/doors/tenantStorage";
import * as session from "@/modules/foundation/session";

describe("finish coding bridges", () => {
  it("codingTest config is the same object at every path", () => {
    expect(practice.CODING_TEST_API).toBe(moved.CODING_TEST_API);
  });
  it("tenantStorage door exposes the same functions as the session front door", () => {
    for (const k of ["getTenantId", "setTenantId", "clearTenantId", "generateTenantId"] as const) {
      expect(doorTenant[k]).toBe(session[k]);
    }
  });
});
