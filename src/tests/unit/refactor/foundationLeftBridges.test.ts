/**
 * Stage 3 move AB#3581 (foundation leftovers): 5 files from src/lib/observability moved to
 * src/modules/foundation/tracing, src/lib/utils.ts (cn) -> foundation/utils/cn.ts and
 * src/lib/aiHealthCheck.ts -> foundation/utils/aiHealthCheck.ts. The old paths are bridges.
 * Proves: old path exposes exactly the runtime names the file had before the move, with the very
 * same values as the module door; every bridge is a marker + `export *` of the exact moved file.
 * Modules are imported through their split doors (server.ts / doors/*) only, so no W6 finding.
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import * as oldKind from "@/lib/observability/clientErrorKind";
import * as oldLimits from "@/lib/observability/clientErrorLimits";
import * as oldRegistry from "@/lib/observability/registry";
import * as oldScrape from "@/lib/observability/scrapeAuth";
import * as oldWithApi from "@/lib/observability/withApiMetrics";
import * as oldAiHealth from "@/lib/aiHealthCheck";
import * as oldUtils from "@/lib/utils";
import * as tracingServer from "@/modules/foundation/tracing/server";
import * as tracingKindDoor from "@/modules/foundation/tracing/doors/clientErrorKind";
import * as utilsAiHealthDoor from "@/modules/foundation/utils/doors/aiHealthCheck";
import * as utilsCnDoor from "@/modules/foundation/utils/doors/cn";

type Mod = Record<string, unknown>;

// [old path, bridge file, moved leaf, module door, runtime names the file had before the move]
const CASES: Array<[string, string, string, Mod, Mod, string[]]> = [
  ["clientErrorKind", "src/lib/observability/clientErrorKind.ts", "src/modules/foundation/tracing/clientErrorKind", oldKind, tracingKindDoor,
    ["CLIENT_ERROR_KINDS", "classifyClientError", "isChunkLoadError", "isClientErrorKind"]],
  ["clientErrorLimits", "src/lib/observability/clientErrorLimits.ts", "src/modules/foundation/tracing/clientErrorLimits", oldLimits, tracingServer,
    ["MAX_BODY_BYTES", "RATE_LIMIT_PER_WINDOW", "RATE_LIMIT_WINDOW_MS", "allowClientErrorReport", "readCappedBody", "resetClientErrorRateLimitForTests"]],
  ["registry", "src/lib/observability/registry.ts", "src/modules/foundation/tracing/registry", oldRegistry, tracingServer,
    ["API_DURATION_BUCKETS", "CLIENT_ERROR_REJECT_REASONS", "buildLabel", "getWebMetrics", "resetWebMetricsForTests"]],
  ["scrapeAuth", "src/lib/observability/scrapeAuth.ts", "src/modules/foundation/tracing/scrapeAuth", oldScrape, tracingServer,
    ["MIN_SCRAPE_TOKEN_LENGTH", "checkScrapeAuth"]],
  ["withApiMetrics", "src/lib/observability/withApiMetrics.ts", "src/modules/foundation/tracing/withApiMetrics", oldWithApi, tracingServer,
    ["statusFromThrown", "withApiMetrics"]],
  ["aiHealthCheck", "src/lib/aiHealthCheck.ts", "src/modules/foundation/utils/aiHealthCheck", oldAiHealth, utilsAiHealthDoor,
    ["evaluateAiServiceStatus"]],
  ["utils(cn)", "src/lib/utils.ts", "src/modules/foundation/utils/cn", oldUtils, utilsCnDoor, ["cn"]],
];

const names = (m: Mod) => Object.keys(m).sort();
const read = (p: string) => readFileSync(path.resolve(process.cwd(), p), "utf8");

describe("foundation leftovers bridges (AB#3581)", () => {
  it.each(CASES)("%s: old path exports exactly the names the file had before the move", (_n, _f, _leaf, oldMod, _door, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(CASES)("%s: old path values are the very same as in the module door", (_n, _f, _leaf, oldMod, door, expected) => {
    for (const k of expected) expect(oldMod[k]).toBe(door[k]);
  });

  it.each(CASES)("%s: bridge is a marker + export * to the exact moved file, implementation only at the new path", (_n, file, leaf) => {
    const src = read(file);
    expect(src.split("\n")[0]).toContain("@refactor-bridge AB#3581");
    expect(src).toContain(`export * from '@/${leaf.replace("src/", "")}';`);
    expect(src.trim().split("\n")).toHaveLength(2);
    expect(read(`${leaf}.ts`).length).toBeGreaterThan(50);
  });
});
