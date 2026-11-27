/**
 * Stage 3 move (AB#3609): EditStudentDialog, LeaderboardConsentToggle and batchYearHint moved into
 * src/modules/college/institution/{students,progress,people}. Each old path is a bridge. This test proves
 * the same export names and identity, the exact bridge text, and that the moved file equals the original
 * except for the rewritten relative imports. Delete together with the bridges in Stage 5.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { undoAB3871 } from "./institutionRewireAB3871";

const NEW = "src/modules/college/institution";
const root = process.cwd();

// [old path, new path (no ext), export names, 'use client'?, original sha256 on develop2-refactor da93de09]
const FILES: Array<[string, string, string[], boolean, string]> = [
  [
    "src/app/institution/_components/EditStudentDialog.tsx",
    `${NEW}/students/_components/EditStudentDialog.tsx`,
    ["EditStudentDialog"],
    true,
    "ec389b43371c73fd8ae0c9fcbeb5bd38a5f18c82530a4fbe7f318eba7eb2ef13",
  ],
  [
    "src/app/institution/_components/LeaderboardConsentToggle.tsx",
    `${NEW}/progress/_components/LeaderboardConsentToggle.tsx`,
    ["LeaderboardConsentToggle"],
    true,
    "783ec9adae40dce51c509a8767d257661ca751118d18ee3711d8d6dc83333bc2",
  ],
  [
    "src/lib/batchYearHint.ts",
    `${NEW}/people/lib/batchYearHint.ts`,
    ["batchYearHint"],
    false,
    "4612c720b915a0d91cb73479253854ec3e2c9509937a45a64cde5656ceb40965",
  ],
];

const alias = (p: string) => "@/" + p.replace(/^src\//, "").replace(/\.tsx?$/, "");

describe("college institution bridges 4 (AB#3609)", () => {
  it.each(FILES)("%s: same export names and values as the new path", async (oldP, newP, names) => {
    const oldMod = (await import(/* @vite-ignore */ alias(oldP))) as Record<string, unknown>;
    const newMod = (await import(/* @vite-ignore */ alias(newP))) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...names].sort());
    for (const k of names) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s: old file is exactly the bridge", (oldP, newP, names, client) => {
    const text = fs.readFileSync(path.join(root, oldP), "utf8");
    expect(text).toBe(
      (client ? `'use client';\n` : "") +
        `// @refactor-bridge AB#3609: moved to ${newP} - delete in Stage 5\n` +
        `export { ${names.join(", ")} } from '${alias(newP)}';\n`,
    );
  });

  it.each(FILES)("%s: moved file equals the original except rewritten imports", (_o, newP, _n, client, sha) => {
    // AB#3871 rewired the legacy imports to relative paths and split doors: put those specifiers back first
    const text = undoAB3871(newP, fs.readFileSync(path.join(root, newP), "utf8"));
    expect(text.startsWith("'use client';")).toBe(client);
    const restored = text.replace(/from '@\/app\/institution\/_components\/([A-Za-z]+)'/g, "from './$1'");
    expect(crypto.createHash("sha256").update(restored).digest("hex")).toBe(sha);
  });
});
