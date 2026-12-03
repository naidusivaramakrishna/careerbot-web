/**
 * Stage 3 move (AB#3580): 7 admin api clients, 5 shared admin UI files and 1 hook moved to
 * src/modules/b2c/admin/{api,_components,_hooks}/ (plus AdminNotificationBell.test.tsx).
 * Each old path is a bridge. Proves old/new export names + identity, exact bridge text, implementation only at the
 * new path, and that outside importers keep the OLD specifiers (rule W6).
 * Delete together with the bridges in Stage 5. The 4 src/app/admin/_components bridges (AdminNotificationBell, AdvancedFiltersPanel, Pagination, SlidePanel)
 * were deleted in Stage 5 D4 (AB#3980): only the moved file's exports and implementation are checked.
 */
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const NEW = "src/modules/b2c/admin";
// [old path without ext, new dir, name, ext, runtime export names, first line of old+new file or ""]
const FILES: Array<[string, string, string, string, string[], string]> = [
  ["src/api", "api", "adminAiSpendApi", "ts", ["getAiSpend"], ""],
  ["src/api", "api", "adminAiUsageApi", "ts", ["featureLabel", "formatTokens", "getInstitutionAiUsage", "getUserAiUsage"], ""],
  ["src/api", "api", "adminDashboardOverviewApi", "ts", ["calculateGrowth", "formatCurrency", "formatMetricValue", "getActiveUsersMetric", "getDashboardOverview", "getGrowthColor", "getGrowthTrend", "getRealtimeStats", "getRecentActivity", "getRevenueMetric", "getSubscriptionBreakdown", "getTotalUsersMetric", "toggleAutoRefresh"], ""],
  ["src/api", "api", "adminFeatureFlagsApi", "ts", ["FeatureFlagKey", "disableFeature", "disableMultipleFeatures", "enableFeature", "enableMultipleFeatures", "formatLastUpdated", "getDisabledFeatures", "getEnabledFeatures", "getFeatureFlagByKey", "getFeatureFlags", "getFeatureFlagsCount", "isFeatureEnabled", "resetFeaturesToDefault", "searchFeatureFlags", "toggleFeature", "updateFeatureFlags"], ""],
  ["src/api", "api", "adminMonitoringApi", "ts", ["formatBytesToGB", "formatTimestamp", "getApiRequestMetrics", "getCpuUsage", "getCriticalLogs", "getHealthStatusByComponent", "getLogLevelColor", "getMemoryUsage", "getRecentLogs", "getStatusBadgeColor", "getStorageUsageColor", "getSystemLogs", "getSystemOverview", "isSystemHealthy"], ""],
  ["src/api", "api", "adminNotificationsApi", "ts", ["getAdminUnreadCount", "listAdminNotifications", "markAdminNotificationRead", "markAllAdminNotificationsRead"], ""],
  ["src/api", "api", "adminSystemConfigApi", "ts", ["AllowedFileType", "LoginMethod", "addFileType", "addLoginMethod", "disableMaintenanceMode", "enableMaintenanceMode", "formatFileSize", "formatRateLimit", "getConfigSummary", "getSystemConfig", "getSystemLimits", "isFileTypeAllowed", "isLoginMethodAllowed", "isMaintenanceModeActive", "isValidEmail", "removeFileType", "removeLoginMethod", "resetSystemConfig", "setAllowedFileTypes", "setAllowedLoginMethods", "updatePlatformInfo", "updateSystemConfig", "updateSystemLimits"], ""],
  ["src/app/admin/_components", "_components", "AdminNotificationBell", "tsx", ["default"], '"use client"'],
  ["src/app/admin/_components", "_components", "AdvancedFiltersPanel", "tsx", ["AdvancedFiltersPanel"], '"use client";'],
  ["src/app/admin/_components", "_components", "Pagination", "tsx", ["Pagination"], '"use client";'],
  ["src/app/admin/_components", "_components", "SlidePanel", "tsx", ["SlidePanel"], '"use client";'],
  ["src/app/admin/_components", "_components", "TimeTabs", "tsx", ["default"], ""],
  ["src/app/admin/_hooks", "_hooks", "useAdminNotifications", "ts", ["NOTIFICATION_POLL_MS", "adminNotificationsEnabled", "useAdminNotifications"], '"use client"'],
];

// bridges deleted in Stage 5 D1b (AB#3960), D1c (AB#3964: adminNotificationsApi; 0 importers) and D6b (AB#3995: the AiSpend, DashboardOverview, FeatureFlags,
// Monitoring and SystemConfig api bridges) and K-inst-2 (AB#3998: adminAiUsageApi): only the moved file's exports and implementation are checked
const DELETED = new Set(["TimeTabs", "useAdminNotifications", "adminNotificationsApi", "AdminNotificationBell", "AdvancedFiltersPanel", "Pagination", "SlidePanel",
  "adminAiSpendApi", "adminDashboardOverviewApi", "adminFeatureFlagsApi", "adminMonitoringApi", "adminSystemConfigApi", "adminAiUsageApi"]);

const root = process.cwd();
const read = (p: string) => readFileSync(path.join(root, p), "utf8");
const oldSpec = (o: string, name: string) => "@/" + o.replace(/^src\//, "") + "/" + name;
const newSpec = (d: string, name: string) => `@/modules/b2c/admin/${d}/${name}`;

describe("b2c admin slice 4 bridges (AB#3580)", () => {
  it.each(FILES)("%s/%s: old path exports the same names and values as the new path", async (o, d, name, _e, expected) => {
    const newMod = (await import(/* @vite-ignore */ newSpec(d, name))) as Record<string, unknown>;
    if (DELETED.has(name)) {
      expect(Object.keys(newMod).sort()).toEqual([...expected].sort());
      return;
    }
    const oldMod = (await import(/* @vite-ignore */ oldSpec(o, name))) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...expected].sort());
    for (const k of expected) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s/%s: old file is a bridge (use client only if original had it)", (o, d, name, ext, _x, client) => {
    if (DELETED.has(name)) {
      expect(existsSync(path.join(root, o, `${name}.${ext}`))).toBe(false);
      return;
    }
    const text = read(`${o}/${name}.${ext}`);
    const lines = text.split("\n");
    const hasClient = client !== "";
    if (hasClient) expect(lines[0]).toBe(client);
    expect(lines[hasClient ? 1 : 0]).toBe(`// @refactor-bridge AB#3580: moved to ${NEW}/${d}/${name}.${ext} - delete in Stage 5`);
    expect(text).toContain(`from '${newSpec(d, name)}';`);
    expect(text.split("\n").length).toBeLessThanOrEqual(5);
  });

  it.each(FILES)("%s/%s: implementation exists only at the new path", (_o, d, name, ext, _x, client) => {
    const text = read(`${NEW}/${d}/${name}.${ext}`);
    if (client) expect(text.split("\n")[0]).toBe(client);
    expect(text).not.toContain("@refactor-bridge");
    expect(text.split("\n").length).toBeGreaterThan(15);
  });

  it("outside importers keep the old specifiers (no deep @/modules import, rule W6)", () => {
    const pages: Array<[string, string[]]> = [
      ["src/app/admin/dashboard/header/page.tsx", [["@", "app", "admin", "_components", "AdminNotificationBell"].join("/")]],
      // the page as Stage 3 left it (stage5Undo puts the Stage 5 rows back); the bridge was deleted in K-inst-2 (AB#3998), so its specifier is built at runtime
      ["src/app/admin/dashboard/ai-usage/page.tsx", [["@", "api", "adminAiUsageApi"].join("/"), "../../_components/UsageTable"]],
      // ai-spend, feature-flags, system-config and overview pages: their bridges were deleted in Stage 5 D6b (AB#3995) and the pages import the leaf
    ];
    for (const [file, specs] of pages) {
      const t = read(file);
      for (const s of specs) expect(t).toContain(`'${s}'`);
      expect(t).not.toMatch(/from ['"]@\/modules\/b2c\/admin\/(api|_components|_hooks)/);
    }
  });
});
