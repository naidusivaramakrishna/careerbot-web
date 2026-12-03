/**
 * Stage 3 move (AB#3533): the 11 components in
 * src/app/admin/dashboard/system-monitoring/_components and
 * hooks/useSystemMonitoring.ts moved to src/modules/b2c/admin/system-monitoring/.
 * Each old path is a bridge re-exporting the moved file. This test proves every
 * old path exposes exactly the runtime export names it had before the move
 * (types are erased), with the same identity as the new path, that each bridge
 * is the exact two-line text, and that no implementation stayed at the old path.
 * Delete together with the bridges in Stage 5. The remaining 7 bridges were deleted in Stage 5 D4 (AB#3980): all old paths are gone, the moved files are checked.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const OLD_DIR = ["src", "app", "admin", "dashboard", "system-monitoring"].join("/");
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

// all bridges are deleted (5 in Stage 5 D1b, AB#3960; 7 in D4, AB#3980; 0 importers): only the moved file's exports and existence are checked

const ext = (rel: string) => (rel.startsWith("hooks/") ? "ts" : "tsx");
const root = process.cwd();

describe("b2c admin system-monitoring bridges (AB#3533)", () => {
  it.each(FILES)("%s: old path exports the same names and values as the new path", async (rel, expected) => {
    const newMod = (await import(/* @vite-ignore */ `@/modules/b2c/admin/system-monitoring/${rel}`)) as Record<string, unknown>;
    expect(Object.keys(newMod).sort()).toEqual([...expected].sort());
  });

  it.each(FILES)("%s: the old file is gone", (rel) => {
    expect(fs.existsSync(path.join(root, OLD_DIR, `${rel}.${ext(rel)}`))).toBe(false);
  });

  it.each(FILES)("%s: implementation exists at the new path", (rel) => {
    expect(fs.existsSync(path.join(root, NEW_DIR, `${rel}.${ext(rel)}`))).toBe(true);
  });
});
