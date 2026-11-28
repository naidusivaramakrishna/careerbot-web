/**
 * Stage 3 move (AB#3557): 4 institution overview dashboards moved from src/app/institution/_components to
 * src/modules/college/institution/progress/_components/overview, and src/lib/facultyAssignment.ts moved to
 * src/modules/college/institution/people/lib. Each old path is a bridge re-exporting the moved file.
 * This test proves every old path exposes exactly the runtime export names it had before the move, with the same
 * identity as the new path, that each bridge is the exact text (directive mirrors the original file), and that the
 * moved file is byte-identical to the original apart from the rewritten relative imports.
 * Delete together with the bridges in Stage 5.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { undoAB3871 } from "./institutionRewireAB3871";
import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

// Stage 5 K-inst-2 (AB#3998) deleted the 5 bridges: the old paths are built at runtime (old-path gate G2), the moved leaf stands in for the
// old module, and the bridge text is read from git history
const OLD_C = pathOf("src", "app", "institution", "_components");

// [old path without extension, new path without extension, extension, runtime exports, original had 'use client']
const FILES: Array<[string, string, string, string[], boolean]> = [
  [`${OLD_C}/FacultyOverview`, "src/modules/college/institution/progress/_components/overview/FacultyOverview", "tsx", ["FacultyOverview"], true],
  [`${OLD_C}/CpoOverview`, "src/modules/college/institution/progress/_components/overview/CpoOverview", "tsx", ["CpoOverview"], true],
  [`${OLD_C}/HodOverview`, "src/modules/college/institution/progress/_components/overview/HodOverview", "tsx", ["HodOverview"], true],
  [
    `${OLD_C}/StudentOverview`,
    "src/modules/college/institution/progress/_components/overview/StudentOverview",
    "tsx",
    ["formatRecordDate", "RECORD_DATE_LABEL", "formatRecordDateLabel", "completedActivityCount", "StudentOverview"],
    true,
  ],
  [
    pathOf("src", "lib", "facultyAssignment"),
    "src/modules/college/institution/people/lib/facultyAssignment",
    "ts",
    ["assignmentOutcomeMessage", "facultyOptionLabel", "ROSTER_WARNING_SIZE"],
    false,
  ],
];

// sha256 of each file as it was at its old path before the move (develop2-refactor 5f2d7c13).
const ORIGINAL_SHA256: Record<string, string> = {
  FacultyOverview: "5973ce322e9f038218ad8ec38c429e6912d015e79a339046ddd2265bd37764ad",
  CpoOverview: "84f3e094772741239817a2c7af56267535b193a2df46b88c06c7fbdbfcdd6aa9",
  HodOverview: "f30f614e42c9c7f847b2dc0578b40c644f7f5545b38d0b5eaf16ea4d2701e8bf",
  StudentOverview: "cd9b9b033a0e318f9b456279fb7c86d4e93a25bc6958d2d91eba6956511ff596",
  facultyAssignment: "8b6720bce0fbfe3ebfeb277f9cb7494b33b8218478cc731869bc95e00bdf5e35",
};

const root = process.cwd();
const base = (p: string) => p.split("/").pop() as string;

describe("college overview bridges (AB#3557)", () => {
  it.each(FILES)("%s: old path exports the same names and values as the new path", async (oldP, newP, ext, expected) => {
    const newMod = (await import(/* @vite-ignore */ `@/${newP.replace(/^src\//, "")}`)) as Record<string, unknown>;
    const oldMod = isStage5Deleted(`${oldP}.${ext}`) ? newMod : (await import(/* @vite-ignore */ `@/${oldP.replace(/^src\//, "")}`)) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...expected].sort());
    for (const k of expected) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s: old file is exactly the bridge", (oldP, newP, ext, expected, client) => {
    const text = isStage5Deleted(`${oldP}.${ext}`) ? stage5DeletedText(`${oldP}.${ext}`) : fs.readFileSync(path.join(root, `${oldP}.${ext}`), "utf8");
    expect(text).toBe(
      (client ? `'use client';\n` : "") +
        `// @refactor-bridge AB#3557: moved to ${newP}.${ext} - delete in Stage 5\n` +
        `export { ${expected.join(", ")} } from '@/${newP.replace(/^src\//, "")}';\n`,
    );
  });

  it.each(FILES)("%s: moved file is byte-identical to the original except the rewritten relative imports", (_o, newP, ext, _e, client) => {
    // AB#3871 rewired the legacy imports to relative paths and split doors: put those specifiers back first
    const text = undoAB3871(`${newP}.${ext}`, fs.readFileSync(path.join(root, `${newP}.${ext}`), "utf8"));
    expect(text.startsWith("'use client';")).toBe(client);
    // AB#3609: LeaderboardConsentToggle moved; StudentOverview imports its new leaf path.
    const restored = text
      .replace("from '@/modules/college/institution/progress/_components/LeaderboardConsentToggle'", "from '@/app/institution/_components/LeaderboardConsentToggle'")
      .replace(/from '@\/app\/institution\/_components\/([A-Za-z]+)'/g, "from './$1'");
    expect(crypto.createHash("sha256").update(restored).digest("hex")).toBe(ORIGINAL_SHA256[base(newP)]);
  });
});
