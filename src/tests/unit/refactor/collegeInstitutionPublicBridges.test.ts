/**
 * Stage 3 move (AB#3564): src/api/institutionPublicApi.ts moved to
 * src/modules/college/institution/public/api/institutionPublicApi.ts; the old path is a bridge.
 * Proves old/new expose the same runtime exports, the bridge is the exact expected text, and the
 * moved file is byte-identical to the original. Delete together with the bridge in Stage 5.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { undoAB3871 } from "./institutionRewireAB3871";

const NEW_FILE = "src/modules/college/institution/public/api/institutionPublicApi.ts";
const OLD_FILE = "src/api/institutionPublicApi.ts";
const ORIGINAL_SHA256 = "a6bc27e0a701b327412be051dc2213329d89cce57acc7e8e19b7f05066a4f492";
const root = process.cwd();

describe("college institution public bridge (AB#3564)", () => {
  it("old path exports the same runtime exports as the new path", async () => {
    const oldMod = (await import("@/api/institutionPublicApi")) as Record<string, unknown>;
    const newMod = (await import("@/modules/college/institution/public/api/institutionPublicApi")) as Record<string, unknown>;
    expect(Object.keys(oldMod)).toEqual(["getCollegeBranding"]);
    expect(Object.keys(newMod)).toEqual(["getCollegeBranding"]);
    expect(oldMod.getCollegeBranding).toBe(newMod.getCollegeBranding);
  });

  it("old file is exactly the bridge", () => {
    expect(fs.readFileSync(path.join(root, OLD_FILE), "utf8")).toBe(
      `// @refactor-bridge AB#3564: moved to ${NEW_FILE} - delete in Stage 5\n` +
        `export * from '@/modules/college/institution/public/api/institutionPublicApi';\n`,
    );
  });

  it("moved file is byte-identical to the original", () => {
    // AB#3871 pointed the session HTTP client import at the foundation/http split door: put that specifier back first
    const text = undoAB3871(NEW_FILE, fs.readFileSync(path.join(root, NEW_FILE), "utf8"));
    expect(crypto.createHash("sha256").update(text).digest("hex")).toBe(ORIGINAL_SHA256);
  });
});
