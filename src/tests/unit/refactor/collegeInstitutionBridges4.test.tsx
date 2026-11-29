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
import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

const NEW = "src/modules/college/institution";
const root = process.cwd();
// Stage 5 K-inst-2 (AB#3998) deleted the 3 bridges: the old paths are built at runtime (old-path gate G2), the moved leaf stands in for the
// old module, and the bridge text is read from git history
const OLD_C = pathOf("src", "app", "institution", "_components");

// [old path, new path (no ext), export names, 'use client'?, original sha256 on develop2-refactor da93de09]
const FILES: Array<[string, string, string[], boolean, string]> = [
  [
    `${OLD_C}/EditStudentDialog.tsx`,
    `${NEW}/students/_components/EditStudentDialog.tsx`,
    ["EditStudentDialog"],
    true,
    "ec389b43371c73fd8ae0c9fcbeb5bd38a5f18c82530a4fbe7f318eba7eb2ef13",
  ],
  [
    `${OLD_C}/LeaderboardConsentToggle.tsx`,
    `${NEW}/progress/_components/LeaderboardConsentToggle.tsx`,
    ["LeaderboardConsentToggle"],
    true,
    "783ec9adae40dce51c509a8767d257661ca751118d18ee3711d8d6dc83333bc2",
  ],
  [
    pathOf("src", "lib", "batchYearHint.ts"),
    `${NEW}/people/lib/batchYearHint.ts`,
    ["batchYearHint"],
    false,
    "4612c720b915a0d91cb73479253854ec3e2c9509937a45a64cde5656ceb40965",
  ],
];

const alias = (p: string) => "@/" + p.replace(/^src\//, "").replace(/\.tsx?$/, "");

describe("college institution bridges 4 (AB#3609)", () => {
  it.each(FILES)("%s: same export names and values as the new path", async (oldP, newP, names) => {
    const newMod = (await import(/* @vite-ignore */ alias(newP))) as Record<string, unknown>;
    const oldMod = isStage5Deleted(oldP) ? newMod : (await import(/* @vite-ignore */ alias(oldP))) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...names].sort());
    for (const k of names) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s: old file is exactly the bridge", (oldP, newP, names, client) => {
    const text = isStage5Deleted(oldP) ? stage5DeletedText(oldP) : fs.readFileSync(path.join(root, oldP), "utf8");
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
