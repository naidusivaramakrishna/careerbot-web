/**
 * Stage 3 move AB#3291: correlationId.ts and tracing.ts moved from
 * src/modules/foundation/http/ to their own module src/modules/foundation/tracing/.
 * Bridges stay at the old foundation/http paths (new) and at the older
 * src/lib paths (AB#2985, repointed to the moved files). This test proves:
 *  - each old path exposes exactly the runtime names the file had before the move;
 *  - every name is the very same value as in the new foundation/tracing front door,
 *    and the foundation/http front door (unchanged) still gives the same values;
 *  - every bridge re-exports the exact moved file, never an index;
 *  - cold imports in both orders give one module instance (one `logger` object).
 * It imports modules through front doors / legacy paths only (no W6 finding).
 * Delete together with the bridges in Stage 5.
 * Stage 5 B-final deleted the last of them, src/lib/correlationId.ts (an `export *` of the correlationId leaf): the
 * foundation/tracing correlationId door, the same `export *` of that leaf, stands in for it in the "old path" rows, and
 * the bridge's exact text is read from git history.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

// B-final: the door (an `export *` of the leaf, like the deleted bridge) stands in for src/lib/correlationId.ts
import * as oldCorrelationId from "@/modules/foundation/tracing/doors/correlationId";
import * as foundationHttp from "@/modules/foundation/http";
import * as foundationTracing from "@/modules/foundation/tracing";

type Mod = Record<string, unknown>;

// Runtime exports of the 2 files at the time of the move (types are erased).
const EXPECTED: Record<string, string[]> = {
  correlationId: ["clearCorrelationId", "getCorrelationId", "getCorrelationIdForDisplay", "regenerateCorrelationId"],
  tracing: [
    "LogLevel", "TraceLogger", "createApiLogger", "displaySessionInfo", "getTraceIdsFromError",
    "logApiError", "logApiRequest", "logApiResponse", "logger",
  ],
};
const ALL = [...EXPECTED.correlationId, ...EXPECTED.tracing].sort();

const OLD: Array<[string, Mod]> = [
  ["correlationId", oldCorrelationId as Mod],
];

const names = (m: Mod) => Object.keys(m).sort();
// the 2 foundation/http bridges were deleted in Stage 5 D6a (AB#3994): their text is read from git history
const read = (p: string) => (isStage5Deleted(p) ? stage5DeletedText(p) : readFileSync(path.resolve(process.cwd(), p), "utf8"));
const HTTP_DIR = pathOf("src", "modules", "foundation", "http");

describe("foundation/tracing bridges (AB#3291)", () => {
  it.each(OLD)("%s: @/lib path exports exactly the names the file had before the move", (name, mod) => {
    expect(names(mod)).toEqual([...EXPECTED[name]].sort());
  });

  it.each(OLD)("%s: @/lib path values are the very same as in the tracing front door", (_name, mod) => {
    for (const k of names(mod)) expect(mod[k]).toBe((foundationTracing as Mod)[k]);
  });

  it("the tracing front door exposes exactly the exports of the 2 moved files", () => {
    expect(names(foundationTracing as Mod)).toEqual(ALL);
  });

  it("the foundation/http front door still exports every tracing name with the same value", () => {
    for (const k of ALL) {
      expect(k in foundationHttp).toBe(true);
      expect((foundationHttp as Mod)[k]).toBe((foundationTracing as Mod)[k]);
    }
  });

  it.each([
    [`${HTTP_DIR}/correlationId.ts`, "correlationId"],
    [`${HTTP_DIR}/tracing.ts`, "tracing"],
    [pathOf("src", "lib", "correlationId.ts"), "correlationId"], // deleted in Stage 5 B-final: text from git history
  ])("%s is a marker + export * bridge to the exact moved file", (file, leaf) => {
    // AB#3802: the two bridges inside foundation/http reach the leaf through the foundation/tracing split door (boundary rule W6)
    const target = file.startsWith("src/modules/foundation/http/") ? `doors/${leaf}` : leaf;
    const src = read(file);
    expect(src.split("\n")[0]).toContain("@refactor-bridge");
    expect(src).toContain("AB#3291");
    expect(src).toContain(`export * from '@/modules/foundation/tracing/${target}';`);
    expect(src).not.toMatch(/from '@\/modules\/foundation\/tracing';/);
    expect(src.trim().split("\n")).toHaveLength(2);
  });

  it("cold import, new path first: one module instance", async () => {
    vi.resetModules();
    const fresh = (await import("@/modules/foundation/tracing")) as Mod;
    const viaHttp = (await import("@/modules/foundation/http")) as Mod;
    const legacyC = (await import("@/modules/foundation/tracing/doors/correlationId")) as Mod; // B-final: the door stands in
    for (const k of EXPECTED.correlationId) expect(legacyC[k]).toBe(fresh[k]);
    for (const k of ALL) expect(viaHttp[k]).toBe(fresh[k]);
  }, 300_000);

  it("cold import, legacy paths first: one module instance", async () => {
    vi.resetModules();
    const legacyC = (await import("@/modules/foundation/tracing/doors/correlationId")) as Mod; // B-final: the door stands in
    const viaHttp = (await import("@/modules/foundation/http")) as Mod;
    const fresh = (await import("@/modules/foundation/tracing")) as Mod;
    for (const k of EXPECTED.correlationId) expect(legacyC[k]).toBe(fresh[k]);
    for (const k of ALL) expect(viaHttp[k]).toBe(fresh[k]);
  }, 300_000);
});
