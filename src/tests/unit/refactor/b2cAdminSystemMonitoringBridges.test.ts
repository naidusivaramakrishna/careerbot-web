/**
 * Stage 3 move (AB#3533): the 11 components in
 * src/app/admin/dashboard/system-monitoring/_components and
 * hooks/useSystemMonitoring.ts moved to src/modules/b2c/admin/system-monitoring/.
 * Each old path is a bridge re-exporting the moved file. This test proves every
 * old path exposes exactly the runtime export names it had before the move
 * (types are erased), with the same identity as the new path, that each bridge
 * is the exact two-line text, and that no implementation stayed at the old path.
 * Delete together with the bridges in Stage 5.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const OLD_DIR = "src/app/admin/dashboard/system-monitoring";
const NEW_DIR = "src/modules/b2c/admin/system-monitoring";

const FILES: Array<[string, string[]]> = [
  ["_components/ApiRequestsSection", ["ApiRequestsSection"]],
  ["_components/ComparisonToggle", ["ComparisonToggle"]],
  ["_components/CpuUsageSection", ["CpuUsageSection"]],
  ["_components/HealthCards", ["HealthCards"]],
  ["_components/InsightBox", ["InsightBox"]],
  ["_components/MemoryUsageSection", ["MemoryUsageSection"]],
  ["_components/MetricCard", ["MetricCard"]],
  ["_components/MonitoringChart", ["MonitoringChart"]],
  ["_components/PerformanceMetrics", ["PerformanceMetrics"]],
  ["_components/ResourceUsageSection", ["ResourceUsageSection"]],
  ["_components/SystemLogsSection", ["SystemLogsSection"]],
  ["hooks/useSystemMonitoring", ["useSystemMonitoring"]],
];

// bridges deleted in Stage 5 D1b (AB#3960; 0 importers): only the moved file's exports and existence are checked
const DELETED = new Set(["_components/ComparisonToggle", "_components/InsightBox", "_components/MetricCard", "_components/MonitoringChart", "_components/ResourceUsageSection"]);

const ext = (rel: string) => (rel.startsWith("hooks/") ? "ts" : "tsx");
const root = process.cwd();

describe("b2c admin system-monitoring bridges (AB#3533)", () => {
  it.each(FILES)("%s: old path exports the same names and values as the new path", async (rel, expected) => {
    const newMod = (await import(/* @vite-ignore */ `@/modules/b2c/admin/system-monitoring/${rel}`)) as Record<string, unknown>;
    if (DELETED.has(rel)) {
      expect(Object.keys(newMod).sort()).toEqual([...expected].sort());
      return;
    }
    const oldMod = (await import(/* @vite-ignore */ `@/app/admin/dashboard/system-monitoring/${rel}`)) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...expected].sort());
    for (const k of expected) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s: old file is exactly the two-line bridge", (rel) => {
    if (DELETED.has(rel)) {
      expect(fs.existsSync(path.join(root, OLD_DIR, `${rel}.${ext(rel)}`))).toBe(false);
      return;
    }
    const text = fs.readFileSync(path.join(root, OLD_DIR, `${rel}.${ext(rel)}`), "utf8");
    expect(text).toBe(
      `// @refactor-bridge AB#3533: moved to ${NEW_DIR}/${rel}.${ext(rel)} - delete in Stage 5\n` +
        `export * from '@/modules/b2c/admin/system-monitoring/${rel}';\n`,
    );
  });

  it.each(FILES)("%s: implementation exists at the new path", (rel) => {
    expect(fs.existsSync(path.join(root, NEW_DIR, `${rel}.${ext(rel)}`))).toBe(true);
  });
});
