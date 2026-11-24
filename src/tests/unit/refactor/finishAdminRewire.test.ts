/**
 * Stage 3 finish b2c/admin (safe imports), import-only rewire. Proves: each rewritten specifier yields the very same
 * values as the old path (Object.is); every rewritten import line is present; no file under src/modules/b2c/admin imports
 * a legacy src/lib, src/components or src/app/admin path except the listed leftovers (the list must shrink, never grow);
 * and no test that mocks one of the old paths the rewired consumers now bypass reaches a rewired consumer.
 * Left alone on purpose (owner 2026-11-24: auth/session/role/credits/billing stay until Stage 5): adminSystemConfigApi,
 * adminAiUsageApi, adminAiSpendApi (their http/logger imports) and the unmoved src/api/adminTicketApi clients.
 * Delete together with the bridges in Stage 5.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldHttp from "@/lib/http";
import * as doorHttp from "@/modules/foundation/http/doors/http";
import * as oldLogger from "@/lib/logger";
import * as doorLogger from "@/modules/foundation/logger/doors/logger";
import * as oldSwitch from "@/components/common/Switch";
import * as doorSwitch from "@/modules/foundation/ui/doors/Switch";
import * as oldMonitoringApi from "@/api/adminMonitoringApi";
import * as newMonitoringApi from "@/modules/b2c/admin/api/adminMonitoringApi";
import * as oldOverviewApi from "@/api/adminDashboardOverviewApi";
import * as newOverviewApi from "@/modules/b2c/admin/api/adminDashboardOverviewApi";
import oldTimeTabs from "@/app/admin/_components/TimeTabs";
import newTimeTabs from "@/modules/b2c/admin/_components/TimeTabs";

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const ADMIN = join(SRC, "modules/b2c/admin");
const CODE_EXT = /\.[cm]?[jt]sx?$/;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : CODE_EXT.test(e.name) ? [join(dir, e.name)] : []);
const rel = (f: string) => relative(SRC, f).split(sep).join("/");

const SAME: Array<[string, Mod, Mod, string[]]> = [
  ["@/lib/http", oldHttp as Mod, doorHttp as Mod, ["httpClient", "default"]],
  ["@/lib/logger", oldLogger as Mod, doorLogger as Mod, ["logger", "default"]],
  ["@/components/common/Switch", oldSwitch as Mod, doorSwitch as Mod, ["default"]],
  ["@/api/adminMonitoringApi", oldMonitoringApi as Mod, newMonitoringApi as Mod,
    ["formatTimestamp", "getLogLevelColor", "getApiRequestMetrics", "getSystemLogs"]],
  ["@/api/adminDashboardOverviewApi", oldOverviewApi as Mod, newOverviewApi as Mod, ["toggleAutoRefresh"]],
  ["@/app/admin/_components/TimeTabs", { default: oldTimeTabs }, { default: newTimeTabs }, ["default"]],
];

// [file under src/modules/b2c/admin, exact import line that must be present]
const L = "@/modules/foundation/logger/doors/logger";
const REWRITTEN: Array<[string, string]> = [
  ["_hooks/useAdminNotifications.ts", `import { logger } from '${L}'`],
  ["api/adminDashboardOverviewApi.ts", "import { httpClient } from '@/modules/foundation/http/doors/http';"],
  ["api/adminDashboardOverviewApi.ts", `import logger from '${L}';`],
  ["api/adminFeatureFlagsApi.ts", "import { httpClient } from '@/modules/foundation/http/doors/http';"],
  ["api/adminFeatureFlagsApi.ts", `import logger from '${L}';`],
  ["api/adminMonitoringApi.ts", "import { httpClient } from '@/modules/foundation/http/doors/http';"],
  ["api/adminMonitoringApi.ts", `import logger from '${L}';`],
  ["api/adminNotificationsApi.ts", "import { httpClient } from '@/modules/foundation/http/doors/http';"],
  ["api/adminNotificationsApi.ts", `import logger from '${L}';`],
  ["dashboard-overview/_components/RealtimeStats.tsx", "import Switch from '@/modules/foundation/ui/doors/Switch';"],
  ["dashboard-overview/_components/RealtimeStats.tsx", "import { toggleAutoRefresh } from '../../api/adminDashboardOverviewApi';"],
  ["dashboard-overview/_components/RealtimeStats.tsx", `import { logger } from '${L}';`],
  ["dashboard-overview/_constants/mockData.ts", "import type { DashboardPeriod } from '../../api/adminDashboardOverviewApi';"],
  ["system-monitoring/_components/ApiRequestsSection.tsx", "import type { ApiRequestMetricsResponse } from '../../api/adminMonitoringApi'"],
  ["system-monitoring/_components/ApiRequestsSection.tsx", "import TimeTabs from '../../_components/TimeTabs'"],
  ["system-monitoring/_components/CpuUsageSection.tsx", "import type { CpuUsageResponse } from '../../api/adminMonitoringApi'"],
  ["system-monitoring/_components/HealthCards.tsx", "import type { HealthCard } from '../../api/adminMonitoringApi'"],
  ["system-monitoring/_components/MemoryUsageSection.tsx", "import type { MemoryUsageResponse } from '../../api/adminMonitoringApi'"],
  ["system-monitoring/_components/ResourceUsageSection.tsx", "import type { CpuUsageResponse } from '../../api/adminMonitoringApi'"],
  ["system-monitoring/_components/ResourceUsageSection.tsx", "import TimeTabs from '../../_components/TimeTabs'"],
  ["system-monitoring/_components/SystemLogsSection.tsx", "import { formatTimestamp, getLogLevelColor, type LogLevel, type LogSource } from '../../api/adminMonitoringApi'"],
  ["system-monitoring/_components/SystemLogsSection.tsx", "import type { SystemLog } from '../../api/adminMonitoringApi'"],
  ["system-monitoring/hooks/useSystemMonitoring.ts", "} from '../../api/adminMonitoringApi'"],
  ["system-monitoring/hooks/useSystemMonitoring.ts", `import { logger } from '${L}'`],
  ["tickets/_components/TicketAttachments.tsx", `import { logger } from '${L}'`],
];

// files left on purpose (sensitive scope or unmoved): the only module files that may still import a legacy path
const LEFT = new Set([
  "modules/b2c/admin/api/adminSystemConfigApi.ts", "modules/b2c/admin/api/adminAiUsageApi.ts", "modules/b2c/admin/api/adminAiSpendApi.ts",
  "modules/b2c/admin/tickets/_components/StaffPicker.tsx", "modules/b2c/admin/tickets/_components/TicketAttachments.tsx",
  "modules/b2c/admin/tickets/_components/TicketSearchFilters.tsx", "modules/b2c/admin/tickets/_components/TicketSearchFilters.test.tsx",
  "modules/b2c/admin/tickets/_components/TicketSummaryCards.tsx", "modules/b2c/admin/tickets/_components/TicketTable.tsx",
  "modules/b2c/admin/tickets/_components/staffUtils.ts",
]);
const LEGACY = /from\s*['"]@\/(?:lib|components|app|api)\//;

// old paths the rewired consumers no longer load; (consumer file name fragment) a test mocking one must not load a consumer
const BYPASSED = ["@/lib/http", "@/lib/logger", "@/components/common/Switch", "@/api/adminMonitoringApi", "@/api/adminDashboardOverviewApi", "@/app/admin/_components/TimeTabs"];
const CONSUMERS = ["useAdminNotifications", "RealtimeStats", "useSystemMonitoring", "TicketAttachments", "SystemLogsSection", "ApiRequestsSection",
  "ResourceUsageSection", "adminMonitoringApi", "adminDashboardOverviewApi", "adminFeatureFlagsApi", "adminNotificationsApi", "AdminNotificationBell", "TicketDetailDrawer", "useAdminTickets"];
const mocksOld = (text: string) =>
  BYPASSED.filter((p) => new RegExp(`vi\\s*\\.\\s*(?:mock|doMock|importActual)\\s*(?:<[^>]*>)?\\s*\\(\\s*['"\`]${p.replace(/[/.]/g, "\\$&")}['"\`]`).test(text));
const offending = (text: string) => (mocksOld(text).length > 0 && CONSUMERS.some((c) => text.includes(c)) ? mocksOld(text) : []);

describe("finish b2c/admin import rewire", () => {
  it.each(SAME)("%s: old and new paths hand out the same values", (_s, oldM, newM, names) => {
    for (const k of names) {
      expect(k in newM).toBe(true);
      expect(Object.is(oldM[k], newM[k])).toBe(true);
    }
  });

  it.each(REWRITTEN)("%s has the rewritten import", (file, line) => {
    expect(readFileSync(join(ADMIN, file), "utf8")).toContain(line);
  });

  it("no module file imports a legacy path except the listed leftovers (list never grows)", () => {
    const bad = walk(ADMIN)
      .filter((f) => LEGACY.test(readFileSync(f, "utf8")) && !LEFT.has(rel(f)))
      .map(rel);
    expect(bad).toEqual([]);
  });

  it("every listed leftover still has a legacy import (no stale exemption)", () => {
    for (const f of LEFT) expect(LEGACY.test(readFileSync(join(SRC, f), "utf8"))).toBe(true);
  });

  it("the bypass guard: no test mocks an old path next to a rewired consumer", () => {
    const bad = walk(SRC)
      .filter((f) => /\.test\.[cm]?[jt]sx?$/.test(f) && !rel(f).endsWith("refactor/finishAdminRewire.test.ts"))
      .filter((f) => offending(readFileSync(f, "utf8")).length > 0)
      .map(rel);
    expect(bad).toEqual([]);
  });

  it("revert proof: the guard catches a mock of a bypassed old path next to a consumer", () => {
    expect(offending("import x from './RealtimeStats'; vi.mock('@/lib/logger', () => ({}))")).toEqual(["@/lib/logger"]);
    expect(offending("import x from './RealtimeStats'; vi.mock('@/modules/foundation/logger/logger', () => ({}))")).toEqual([]);
    expect(LEGACY.test("import x from '@/lib/logger'")).toBe(true);
  });
});
