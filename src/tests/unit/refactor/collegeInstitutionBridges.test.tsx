/**
 * Stage 3 move (AB#3552): 10 presentational components of the institution app moved from
 * src/app/institution/_components to src/modules/college/institution/{tasks,people,progress}/_components.
 * Each old path is a bridge re-exporting the moved file. This test proves every old path exposes
 * exactly the runtime export names it had before the move, with the same identity as the new path,
 * that each bridge is the exact three-line text, and that the implementation is at the new path.
 * Delete together with the bridges in Stage 5.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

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

const root = process.cwd();

describe("college institution bridges (AB#3552)", () => {
  it.each(FILES)("%s/%s: old path exports the same names and values as the new path", async (sub, name, expected) => {
    const oldMod = (await import(/* @vite-ignore */ `@/app/institution/_components/${name}`)) as Record<string, unknown>;
    const newMod = (await import(/* @vite-ignore */ `@/modules/college/institution/${sub}/_components/${name}`)) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...expected].sort());
    for (const k of expected) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s/%s: old file is exactly the bridge", (sub, name, expected) => {
    const text = fs.readFileSync(path.join(root, OLD_DIR, `${name}.tsx`), "utf8");
    expect(text).toBe(
      `'use client';\n` +
        `// @refactor-bridge AB#3552: moved to ${NEW_ROOT}/${sub}/_components/${name}.tsx - delete in Stage 5\n` +
        `export { ${expected.join(", ")} } from '@/modules/college/institution/${sub}/_components/${name}';\n`,
    );
  });

  it.each(FILES)("%s/%s: implementation is at the new path and keeps 'use client'", (sub, name) => {
    const text = fs.readFileSync(path.join(root, NEW_ROOT, sub, "_components", `${name}.tsx`), "utf8");
    expect(text.startsWith("'use client';")).toBe(true);
  });
});
