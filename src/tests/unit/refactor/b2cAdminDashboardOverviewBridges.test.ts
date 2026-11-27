/**
 * Stage 3 move (AB#3556): the 8 components in src/app/admin/dashboard/_components and
 * _constants/mockData.ts moved to src/modules/b2c/admin/dashboard-overview/.
 * Each old path is a bridge re-exporting the moved file. Proves every old path exposes
 * the same runtime export names and values as the new path, that each bridge is the
 * exact expected text, and that the implementation exists at the new path.
 * Delete together with the bridges in Stage 5.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const OLD_DIR = "src/app/admin/dashboard";
const NEW_DIR = "src/modules/b2c/admin/dashboard-overview";

// [relative path, ext, runtime export names, type-only export names]
const FILES: Array<[string, string, string[], string[]]> = [
  ["_components/DashboardChart", "tsx", ["DashboardChart", "default"], []],
  ["_components/ErrorState", "tsx", ["ErrorState", "default"], []],
  ["_components/LoadingSpinner", "tsx", ["LoadingSpinner", "default"], []],
  ["_components/MetricCard", "tsx", ["MetricCard", "default"], []],
  ["_components/MetricsGrid", "tsx", ["MetricsGrid", "default"], ["Metric"]],
  ["_components/RealtimeStats", "tsx", ["RealtimeStats", "default"], []],
  ["_components/RealtimestatsCard", "tsx", ["RealtimeStatsCard", "default"], []],
  ["_components/RecentActivityList", "tsx", ["RecentActivityList", "default"], ["ActivityItem"]],
  ["_constants/mockData", "ts", ["CHART_COLORS", "PERIOD_MAP"], []],
];

// bridges deleted in Stage 5 D1b (AB#3960; 0 importers): only the moved file's exports and existence are checked
const DELETED = new Set(["_components/MetricCard", "_components/RealtimestatsCard"]);

const root = process.cwd();

describe("b2c admin dashboard-overview bridges (AB#3556)", () => {
  it.each(FILES)("%s: old path exports the same names and values as the new path", async (rel, _ext, expected) => {
    const newMod = (await import(/* @vite-ignore */ `@/modules/b2c/admin/dashboard-overview/${rel}`)) as Record<string, unknown>;
    if (DELETED.has(rel)) {
      expect(Object.keys(newMod).sort()).toEqual([...expected].sort());
      return;
    }
    const oldMod = (await import(/* @vite-ignore */ `@/app/admin/dashboard/${rel}`)) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...expected].sort());
    for (const k of expected) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s: old file is exactly the bridge text", (rel, ext, expected, types) => {
    if (DELETED.has(rel)) {
      expect(fs.existsSync(path.join(root, OLD_DIR, `${rel}.${ext}`))).toBe(false);
      return;
    }
    const text = fs.readFileSync(path.join(root, OLD_DIR, `${rel}.${ext}`), "utf8");
    const target = `@/modules/b2c/admin/dashboard-overview/${rel}`;
    const runtime = expected.filter((n) => n !== "default");
    const names = expected.includes("default") ? [...runtime, "default"] : runtime;
    let want =
      `// @refactor-bridge AB#3556: moved to ${NEW_DIR}/${rel}.${ext} - delete in Stage 5\n` +
      `export { ${names.join(", ")} } from '${target}';\n`;
    if (types.length) want += `export type { ${types.join(", ")} } from '${target}';\n`;
    expect(text).toBe(want);
  });

  it.each(FILES)("%s: implementation exists at the new path", (rel, ext) => {
    expect(fs.existsSync(path.join(root, NEW_DIR, `${rel}.${ext}`))).toBe(true);
  });
});
