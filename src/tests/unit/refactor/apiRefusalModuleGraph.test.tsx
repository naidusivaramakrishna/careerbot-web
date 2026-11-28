/**
 * Stage 3 P2a-4 S2 (AB#3124), runtime module-graph check: importing the college
 * feature code (lib/collegeFeatures and the CollegeFeatureNotice component)
 * must not evaluate the http client, neither through the legacy path nor
 * through the foundation/http front door. Both are mocked with factories that
 * record evaluation; neither may run.
 */
import { describe, expect, it, vi } from "vitest";

const evaluated = vi.hoisted(() => ({ legacyHttp: false, foundationHttp: false }));

// the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): its leaf is mocked instead (any load of the client, through any path)
vi.mock("@/modules/foundation/http/http", () => {
  evaluated.legacyHttp = true;
  return { httpClient: {}, default: {} };
});
vi.mock("@/modules/foundation/http", () => {
  evaluated.foundationHttp = true;
  return {};
});

describe("api-refusal module graph (AB#3124)", () => {
  it("lib/collegeFeatures and CollegeFeatureNotice do not load the http client", async () => {
    await import("@/modules/college/institution/lib/collegeFeatures"); // the lib/collegeFeatures bridge was deleted in Stage 5 K-inst-2 (AB#3998): its leaf
    await import("@/components/college/CollegeFeatureNotice");
    expect(evaluated.legacyHttp).toBe(false);
    expect(evaluated.foundationHttp).toBe(false);
  });
});
