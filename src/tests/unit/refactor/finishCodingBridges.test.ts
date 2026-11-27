/**
 * Finish of assessment-runner/coding (AB#3538): codingTest config moved practice -> coding (bridge left), and the
 * coding module reaches http / tenantStorage through split doors. Same exports at old and new paths.
 */
import { describe, it, expect } from "vitest";
import * as oldPractice from "@/modules/candidate-features/practice/config/codingTest";
import * as oldSrc from "@/config/codingTest";
import * as moved from "@/modules/assessment-runner/coding/config/codingTest";
import * as practice from "@/modules/candidate-features/practice";
import * as doorTenant from "@/modules/foundation/session/doors/tenantStorage";
import * as session from "@/modules/foundation/session";

describe("finish coding bridges", () => {
  it("codingTest config is the same object at every path", () => {
    expect(oldPractice.CODING_TEST_API).toBe(moved.CODING_TEST_API);
    expect(oldSrc.CODING_TEST_API).toBe(moved.CODING_TEST_API);
    expect(practice.CODING_TEST_API).toBe(moved.CODING_TEST_API);
  });
  it("tenantStorage door exposes the same functions as the session front door", () => {
    for (const k of ["getTenantId", "setTenantId", "clearTenantId", "generateTenantId"] as const) {
      expect(doorTenant[k]).toBe(session[k]);
    }
  });
});
