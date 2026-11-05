/**
 * Stage 3 P2a-4 S3 (AB#3154): src/lib/http.ts moved to
 * src/modules/foundation/http/http.ts (web session adapter,
 * WEB_SESSION_ADAPTER_DESIGN.md 2.3/2.5). The old path is a bridge
 * (export * + export { default }) to the moved leaf. This test proves:
 *  - @/lib/http exposes exactly the runtime names the file had on the base
 *    (esbuild metafile), with the very same values incl. default;
 *  - the foundation/http front door is a superset with identical values;
 *  - the bridge targets the leaf file, not the index;
 *  - cold imports in both orders give one module instance (one axios client).
 * It imports the module only through its front door (no W6 finding); the
 * front door re-exports the moved leaf itself, so its values ARE the leaf's.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import * as oldHttp from "@/lib/http";
import * as frontDoor from "@/modules/foundation/http";

type Mod = Record<string, unknown>;

const BASE_NAMES = ["default", "httpClient", "isAiServiceUnavailable", "refreshAdminSession"];
const names = (m: Mod) => Object.keys(m).sort();

describe("foundation/http client bridge (AB#3154)", () => {
  it("@/lib/http exports exactly the names http.ts had before the move", () => {
    expect(names(oldHttp as Mod)).toEqual(BASE_NAMES);
  });

  it.each(BASE_NAMES)("%s is the very same value via @/lib/http and the front door", (k) => {
    expect(k in frontDoor).toBe(true);
    expect((oldHttp as Mod)[k]).toBe((frontDoor as Mod)[k]);
  });

  it("default is still the httpClient object", () => {
    expect(oldHttp.default).toBe(oldHttp.httpClient);
  });

  it("the bridge targets the moved leaf file, not the module index", () => {
    const src = readFileSync(path.resolve(process.cwd(), "src/lib/http.ts"), "utf8");
    expect(src).toContain("export * from '@/modules/foundation/http/http';");
    expect(src).toContain("export { default } from '@/modules/foundation/http/http';");
    expect(src).not.toMatch(/from '@\/modules\/foundation\/http';/);
  });

  it("cold import, new path first: one module instance", async () => {
    vi.resetModules();
    const fresh = (await import("@/modules/foundation/http")) as Mod;
    const legacy = (await import("@/lib/http")) as Mod;
    for (const k of BASE_NAMES) expect(legacy[k]).toBe(fresh[k]);
  });

  it("cold import, legacy path first: one module instance", async () => {
    vi.resetModules();
    const legacy = (await import("@/lib/http")) as Mod;
    const fresh = (await import("@/modules/foundation/http")) as Mod;
    for (const k of BASE_NAMES) expect(legacy[k]).toBe(fresh[k]);
  });
});
