/**
 * Stage 3 move (AB#3552): 10 presentational components of the institution app moved from
 * src/app/institution/_components to src/modules/college/institution/{tasks,people,progress}/_components.
 * Each old path is a bridge re-exporting the moved file. This test proves every old path exposes
 * exactly the runtime export names it had before the move, with the same identity as the new path,
 * that each bridge is the exact three-line text, and that the implementation is at the new path.
 * Delete together with the bridges in Stage 5.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { undoAB3871 } from "./institutionRewireAB3871";
import { isStage5Deleted, stage5DeletedText } from "./stage5Deleted";

const OLD_DIR = "src/app/institution/_components";
const NEW_ROOT = "src/modules/college/institution";

const FILES: Array<[string, string, string[]]> = [
  ["tasks", "MyTasksCard", ["MyTasksCard"]],
  ["tasks", "SetTaskForm", ["SetTaskForm"]],
  ["tasks", "StudentTasksPanel", ["StudentTasksPanel"]],
  ["people", "MyPeopleCard", ["MyPeopleCard"]],
  ["progress", "RecordProgressForm", ["RecordProgressForm"]],
  [
    "progress",
    "StaffReadiness",
    ["useRosterIndex", "ReadinessCell", "formatActivityDate", "LastActivityCell", "rankDepartments", "CurrentReadiness"],
  ],
  ["progress", "ReadinessCard", ["ReadinessCard"]],
  ["progress", "StandingCard", ["StandingCard"]],
  ["progress", "LeaderboardCard", ["LeaderboardCard"]],
  ["progress", "ComparisonCard", ["ComparisonCard"]],
];

// sha256 of each file as it was at src/app/institution/_components before the move (develop2-refactor 4a346e55).
const ORIGINAL_SHA256: Record<string, string> = {
  MyTasksCard: "90d4d1e6b56c96f16c792e963918562f445a6226ce3ca08ce6b072a74d629bbb",
  SetTaskForm: "dc56899b10e21ccda3650e798656804577f110c4ae90205c391a4997c1c703e7",
  StudentTasksPanel: "ff2cd9cdb7c5f6656ad317fc13618ab6768d76081f0424fe1943cf923c56f244",
  MyPeopleCard: "f3572656f029d574b88579e103b5d4ae8191953737fe99106b12a16e4337f853",
  RecordProgressForm: "2af873f25cae94101ebc2fd9a34a688959156c28573414351c51efb2d8f5c871",
  StaffReadiness: "863fd0b35c29161658e1c89a5c3dd7be0efa9b325fe617743e5346fc51a30d13",
  ReadinessCard: "4d64503b2f9dbef6eb3107a8a37c3c5e2078552bc7837d97f2a27972129974cd",
  StandingCard: "7f88e5de19cac23075d626be19671633d3c34ea755253a187b58a2f10118b9d3",
  LeaderboardCard: "5fcb8efc1eb2c55b2a329741a681ea768f8f3ef8e2c7211f890ee150eed7cce9",
  ComparisonCard: "c03806552b74329cb9dd0bca838edd1da9b2a6464bb304c06fa596d650b61033",
};

const root = process.cwd();

// Stage 5 K-inst-2 (AB#3998) deleted these 10 bridges: for a deleted one the moved leaf must still export exactly the old names, and the
// bridge text is read from git history (stage5Deleted.ts)
const deleted = (name: string) => isStage5Deleted(`${OLD_DIR}/${name}.tsx`);

describe("college institution bridges (AB#3552)", () => {
  it.each(FILES)("%s/%s: old path exports the same names and values as the new path", async (sub, name, expected) => {
    const newMod = (await import(/* @vite-ignore */ `@/modules/college/institution/${sub}/_components/${name}`)) as Record<string, unknown>;
    const oldMod = deleted(name) ? newMod : (await import(/* @vite-ignore */ `@/app/institution/_components/${name}`)) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...expected].sort());
    for (const k of expected) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s/%s: old file is exactly the bridge", (sub, name, expected) => {
    const text = deleted(name) ? stage5DeletedText(`${OLD_DIR}/${name}.tsx`) : fs.readFileSync(path.join(root, OLD_DIR, `${name}.tsx`), "utf8");
    expect(text).toBe(
      `'use client';\n` +
        `// @refactor-bridge AB#3552: moved to ${NEW_ROOT}/${sub}/_components/${name}.tsx - delete in Stage 5\n` +
        `export { ${expected.join(", ")} } from '@/modules/college/institution/${sub}/_components/${name}';\n`,
    );
  });

  it.each(FILES)("%s/%s: moved file is byte-identical to the original except the rewritten relative imports", (sub, name) => {
    // AB#3871 rewired these files' legacy imports to relative paths and split doors: put those specifiers back first
    const file = path.join(NEW_ROOT, sub, "_components", `${name}.tsx`);
    const text = undoAB3871(file, fs.readFileSync(path.join(root, file), "utf8"));
    expect(text.startsWith("'use client';")).toBe(true);
    const restored = text.replace(/from '@\/app\/institution\/_components\/([A-Za-z]+)'/g, "from './$1'");
    expect(crypto.createHash("sha256").update(restored).digest("hex")).toBe(ORIGINAL_SHA256[name]);
  });
});
