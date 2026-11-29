/**
 * Stage 3 move P2a-1b (AB#2985): 6 leaf files moved to src/modules/foundation
 * (http: correlationId, idempotencyKey, tracing, api/utils; logger: logger;
 * config: routes). Each old path is a bridge that re-exports the moved file.
 * This test proves, for every file, that the old path exposes exactly the
 * export names the file had before the move (default export included), with
 * the very same values (same identity) as the module front door (index.ts).
 * It imports the modules only through their front doors, so it adds no
 * boundary-report finding (W6). Delete together with the bridges in Stage 5.
 */
import { describe, expect, it } from "vitest";

// the src/api/utils bridge was deleted in Stage 5 D6b (AB#3995): the moved leaf stands in
import * as oldApiUtils from "@/modules/foundation/http/utils";
import * as oldCorrelationId from "@/modules/foundation/tracing/correlationId"; // the lib/correlationId bridge was deleted in Stage 5 B-final: the leaf stands in
import * as oldIdempotencyKey from "@/modules/foundation/http/idempotencyKey"; // the lib/idempotencyKey bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as oldLogger from "@/modules/foundation/logger/logger"; // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the leaf stands in

import * as foundationConfig from "@/modules/foundation/config";
import * as foundationHttp from "@/modules/foundation/http";
import * as foundationLogger from "@/modules/foundation/logger";

type Mod = Record<string, unknown>;

// [name, old-path module, front door it now lives behind]
const OLD: Array<[string, Mod, Mod]> = [
  ["correlationId", oldCorrelationId, foundationHttp],
  ["idempotencyKey", oldIdempotencyKey, foundationHttp],
  ["apiUtils", oldApiUtils, foundationHttp],
  ["logger", oldLogger, foundationLogger],
];

// Runtime exports of the 6 files at the time of the move (types are erased).
const EXPECTED: Record<string, string[]> = {
  correlationId: ["clearCorrelationId", "getCorrelationId", "getCorrelationIdForDisplay", "regenerateCorrelationId"],
  idempotencyKey: ["mintIdempotencyKey", "randomUuid"],
  tracing: [
    "LogLevel", "TraceLogger", "createApiLogger", "displaySessionInfo", "getTraceIdsFromError",
    "logApiError", "logApiRequest", "logApiResponse", "logger",
  ],
  apiUtils: ["buildQueryString"],
  logger: ["default", "logger"],
  routes: ["ROUTES"],
};

const names = (m: Mod) => Object.keys(m).sort();

describe("foundation leaf bridges (AB#2985)", () => {
  it.each(OLD)("%s: the old path exports exactly the names the file had before the move", (name, oldMod) => {
    expect(names(oldMod)).toEqual([...EXPECTED[name]].sort());
  });

  it.each(OLD)("%s: every old-path export is the very same value as in the front door", (_name, oldMod, index) => {
    for (const k of names(oldMod)) {
      expect(k in index).toBe(true);
      expect(oldMod[k]).toBe(index[k]);
    }
  });

  it("logger: the default export is still the named logger object", () => {
    expect((oldLogger as Mod).default).toBe((oldLogger as Mod).logger);
  });

  it("each front door exposes exactly the exports of its moved files", () => {
    const of = (...n: string[]) => n.flatMap((k) => EXPECTED[k]).sort();
    // foundation/http also exports the http client since P2a-4 S3 (AB#3154); its
    // exact export list is asserted in foundationHttpBridge.test.ts.
    expect(names(foundationHttp as Mod)).toEqual(
      expect.arrayContaining(of("correlationId", "idempotencyKey", "tracing", "apiUtils")),
    );
    expect(names(foundationLogger as Mod)).toEqual(of("logger"));
    // foundation/config also holds company + appConfig since P2a-1c (AB#3031); its
    // exact export list is asserted in foundationConfigBridges.test.ts.
    expect(names(foundationConfig as Mod)).toEqual(expect.arrayContaining(of("routes")));
  });
});
