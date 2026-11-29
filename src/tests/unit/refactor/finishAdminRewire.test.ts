/**
 * Stage 3 finish b2c/admin (safe imports), import-only rewire. Proves: each rewritten specifier yields the very same
 * values as the old path (Object.is); every rewritten import line is present; no file under src/modules/b2c/admin imports
 * a legacy src/lib, src/components or src/app/admin path except the listed leftovers (the list must shrink, never grow);
 * and no test that mocks one of the old paths the rewired consumers now bypass reaches a rewired consumer.
 * Left alone on purpose (owner 2026-11-24: auth/session/role/credits/billing stay until Stage 5): adminSystemConfigApi,
 * adminAiUsageApi, adminAiSpendApi (their http imports). AB#3807 moved the adminTicketApi client (+ its test) into api/: its ticket
 * components import it relatively, its logger goes through the logger door, its @/lib/http session-client import stays for now.
 * Delete together with the bridges in Stage 5.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldHttp from "@/modules/foundation/http/http"; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as doorHttp from "@/modules/foundation/http/doors/http";
import * as oldLogger from "@/modules/foundation/logger/logger"; // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the leaf stands in
import * as doorLogger from "@/modules/foundation/logger/doors/logger";
import * as oldSwitch from "@/modules/foundation/ui/Switch"; // the components/common/Switch bridge was deleted in Stage 5 D6a (AB#3994): the leaf stands in
import * as doorSwitch from "@/modules/foundation/ui/doors/Switch";
import * as newMonitoringApi from "@/modules/b2c/admin/api/adminMonitoringApi";
import * as newOverviewApi from "@/modules/b2c/admin/api/adminDashboardOverviewApi";
// the 2 api/ bridges were deleted in Stage 5 D6b (AB#3995): the leaves stand in for the old modules
const oldMonitoringApi = newMonitoringApi;
const oldOverviewApi = newOverviewApi;
import { oldSpec, pathOf } from "./stage5Deleted";

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const ADMIN = join(SRC, "modules/b2c/admin");
const CODE_EXT = /\.[cm]?[jt]sx?$/;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : CODE_EXT.test(e.name) ? [join(dir, e.name)] : []);
const rel = (f: string) => relative(SRC, f).split(sep).join("/");

const SAME: Array<[string, Mod, Mod, string[]]> = [
  [oldSpec("lib", "http"), oldHttp as Mod, doorHttp as Mod, ["httpClient", "default"]],
  [oldSpec("lib", "logger"), oldLogger as Mod, doorLogger as Mod, ["logger", "default"]],
  [oldSpec("components", "common", "Switch"), oldSwitch as Mod, doorSwitch as Mod, ["default"]],
  [oldSpec("api", "adminMonitoringApi"), oldMonitoringApi as Mod, newMonitoringApi as Mod,
    ["formatTimestamp", "getLogLevelColor", "getApiRequestMetrics", "getSystemLogs"]],
  [oldSpec("api", "adminDashboardOverviewApi"), oldOverviewApi as Mod, newOverviewApi as Mod, ["toggleAutoRefresh"]],
];

// [file under src/modules/b2c/admin, exact import line that must be present]
const L = "@/modules/foundation/logger/doors/logger";
const REWRITTEN: Array<[string, string]> = [
  ["_hooks/useAdminNotifications.ts", `import { logger } from '${L}'`],
  [pathOf("api", "adminDashboardOverviewApi.ts"), "import { httpClient } from '@/modules/foundation/http/doors/http';"],
  [pathOf("api", "adminSystemConfigApi.ts"), `import logger from '${L}';`],
  [pathOf("api", "adminAiUsageApi.ts"), `import logger from '${L}';`], // K-inst-2 (AB#3998): read as src-relative this would name the deleted src/api bridge
  [pathOf("api", "adminAiSpendApi.ts"), `import logger from '${L}';`],
  [pathOf("api", "adminDashboardOverviewApi.ts"), `import logger from '${L}';`],
  [pathOf("api", "adminFeatureFlagsApi.ts"), "import { httpClient } from '@/modules/foundation/http/doors/http';"],
  [pathOf("api", "adminFeatureFlagsApi.ts"), `import logger from '${L}';`],
  [pathOf("api", "adminMonitoringApi.ts"), "import { httpClient } from '@/modules/foundation/http/doors/http';"],
  [pathOf("api", "adminMonitoringApi.ts"), `import logger from '${L}';`],
  [pathOf("api", "adminNotificationsApi.ts"), "import { httpClient } from '@/modules/foundation/http/doors/http';"],
  [pathOf("api", "adminNotificationsApi.ts"), `import logger from '${L}';`],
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
  [pathOf("api", "adminTicketApi.ts"), `import logger from '${L}';`],
  ["tickets/_components/TicketAttachments.tsx", "import { TicketAttachmentInfo, downloadTicketAttachment } from '../../api/adminTicketApi'"],
];

// Legacy = any "@/" alias whose root is not modules/ (lib, components, app, api, hooks, utils, contexts, ...), in a static import,
// re-export, side-effect import, dynamic import() or vi.mock-style call, on comment-stripped text.
// Small lexical scan: comments are dropped and every string / template literal becomes a placeholder token "S<n>" (its text kept in
// `lits`), so a "//" or "/*" inside a string cannot swallow real code and import-shaped text inside a literal is never read as code.
const scanInto = (text: string, lits: string[]): string => {
  let code = "";
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "/") { while (i < text.length && text[i] !== "\n") i++; continue; }
    if (c === "/" && text[i + 1] === "*") { const e = text.indexOf("*/", i + 2); i = e < 0 ? text.length : e + 2; code += " "; continue; }
    if (c === "'" || c === '"' || c === "`") {
      let j = i + 1;
      const exprs: string[] = [];
      while (j < text.length && text[j] !== c) {
        if (c === "`" && text[j] === "$" && text[j + 1] === "{") {
          // template expression: scan it as code too (balanced braces; nested strings are skipped as units)
          let depth = 1;
          let k = j + 2;
          while (k < text.length && depth > 0) {
            const d = text[k];
            if (d === "'" || d === '"' || d === "`") { k++; while (k < text.length && text[k] !== d) k += text[k] === "\\" ? 2 : 1; }
            else if (d === "/" && text[k + 1] === "*") { const e = text.indexOf("*/", k + 2); k = e < 0 ? text.length : e + 1; }
            else if (d === "/" && text[k + 1] === "/") { while (k < text.length && text[k] !== "\n") k++; }
            else if (d === "{") depth++;
            else if (d === "}") depth--;
            k++;
          }
          exprs.push(text.slice(j + 2, k - 1));
          j = k;
        } else j += text[j] === "\\" ? 2 : 1;
      }
      lits.push(text.slice(i + 1, j));
      code += `"S${lits.length - 1}"` + exprs.map((e) => `;${scanInto(e, lits)};`).join("");
      i = j + 1;
      continue;
    }
    code += c;
    i++;
  }
  return code;
};
const scan = (text: string): { code: string; lits: string[] } => {
  const lits: string[] = [];
  return { code: scanInto(text, lits), lits };
};
const LIT = '"S(\\d+)"';
const LEGACY_SPECS = [
  new RegExp(`\\bfrom\\s*${LIT}`, "g"),
  new RegExp(`(?:^|[;{}\\s])import\\s*${LIT}`, "g"),
  new RegExp(`\\bimport\\s*\\(\\s*${LIT}`, "g"),
  new RegExp(`\\bvi\\s*\\.\\s*(?:mock|doMock|unmock|doUnmock|importActual|importMock)\\s*(?:<[^>]*>)?\\s*\\(\\s*${LIT}`, "g"),
];
const NON_MODULES = /^@\/(?!modules\/)/;
const legacySpecs = (text: string): string[] => {
  const { code, lits } = scan(text);
  return [...new Set(LEGACY_SPECS.flatMap((re) => [...code.matchAll(re)].map((m) => lits[Number(m[1])])).filter((sp) => NON_MODULES.test(sp)))].sort();
};
// the only legacy specifiers still allowed in module files, as "file|specifier" (sensitive scope or unmoved; the list must shrink, never grow:
// no file already in the module may gain one. A file MOVED in brings its kept legacy imports along as entries, in the same PR that removes
// at least as many: AB#3807 moved adminTicketApi + its test in (+2 @/lib/http) and dropped the 8 adminTicketApi entries, 11 -> 5)
// AB#3825 (final rewire pass A, owner lifted the session hold 2026-11-26): the four API clients import the session client through the
// foundation/http door and adminTicketApi.test.ts mocks its leaf; b2c/admin has no leftover (finished, in finished-modules.json).
const LEFT: string[] = [];
const legacyFound = (files: string[]) => files.flatMap((f) => legacySpecs(readFileSync(f, "utf8")).map((sp) => `${rel(f)}|${sp}`)).sort();

// old paths the rewired consumers no longer load; (consumer file name fragment) a test mocking one must not load a consumer
const BYPASSED = [oldSpec("lib", "http"), oldSpec("lib", "logger"), oldSpec("components", "common", "Switch"), oldSpec("api", "adminMonitoringApi"), oldSpec("api", "adminDashboardOverviewApi")];
const CONSUMERS = ["useAdminNotifications", "RealtimeStats", "useSystemMonitoring", "TicketAttachments", "SystemLogsSection", "ApiRequestsSection",
  "ResourceUsageSection", "adminMonitoringApi", "adminDashboardOverviewApi", "adminFeatureFlagsApi", "adminNotificationsApi", "AdminNotificationBell", "TicketDetailDrawer", "useAdminTickets",
  "adminSystemConfigApi", "adminAiUsageApi", "adminAiSpendApi"];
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
    const found = legacyFound(walk(ADMIN));
    expect(found.filter((x) => !LEFT.includes(x))).toEqual([]);
  });

  it("every listed leftover still has its legacy import (no stale exemption)", () => {
    expect(LEFT.filter((x) => !legacyFound(walk(ADMIN)).includes(x))).toEqual([]);
  });

  it("the bypass guard: no test mocks an old path next to a rewired consumer", () => {
    const bad = walk(SRC)
      .filter((f) => /\.test\.[cm]?[jt]sx?$/.test(f) && !rel(f).endsWith("refactor/finishAdminRewire.test.ts"))
      .filter((f) => offending(readFileSync(f, "utf8")).length > 0)
      .map(rel);
    expect(bad).toEqual([]);
  });

  it("revert proof: the guard catches a mock of a bypassed old path next to a consumer", () => {
    // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the expected old specifier is built at runtime (same text)
    expect(offending("import x from './RealtimeStats'; vi.mock('@/lib/logger', () => ({}))")).toEqual([oldSpec("lib", "logger")]);
    expect(offending("import x from './RealtimeStats'; vi.mock('@/modules/foundation/logger/logger', () => ({}))")).toEqual([]);
    expect(legacySpecs("import x from '@/lib/logger'")).toEqual([oldSpec("lib", "logger")]);
    expect(offending("import x from './adminAiUsageApi'; vi.mock('@/lib/logger', () => ({}))")).toEqual([oldSpec("lib", "logger")]);
  });

  it("revert proof: a new import of any non-modules alias root is detected, comments and modules paths are not", () => {
    expect(legacySpecs("import { a } from '@/hooks/useThing';")).toEqual(["@/hooks/useThing"]);
    expect(legacySpecs("import { a } from '@/utils/x';\nimport { b } from '@/contexts/y'")).toEqual(["@/contexts/y", "@/utils/x"]);
    expect(legacySpecs("export * from '@/types/z';")).toEqual(["@/types/z"]);
    expect(legacySpecs("import '@/styles/global.css';")).toEqual(["@/styles/global.css"]);
    expect(legacySpecs("const m = await import('@/config/c');")).toEqual(["@/config/c"]);
    expect(legacySpecs("vi.mock('@/hooks/x', () => ({}));")).toEqual(["@/hooks/x"]);
    expect(legacySpecs("vi.doMock(`@/lib/y`);")).toEqual(["@/lib/y"]);
    expect(legacySpecs("// import a from '@/hooks/x'\n/* import b from '@/utils/y' */\nimport c from '@/modules/foundation/logger/doors/logger';")).toEqual([]);
    // literals: "//" and "/*" inside a string must not hide a later real import; import-shaped text in a string is not an import
    expect(legacySpecs("const u = 'http://x'; import a from '@/hooks/x';")).toEqual(["@/hooks/x"]);
    expect(legacySpecs("const g = '/*'; import a from '@/hooks/x'; const h = '*/';")).toEqual(["@/hooks/x"]);
    expect(legacySpecs("const t = `// not a comment`; import a from '@/utils/y';")).toEqual(["@/utils/y"]);
    expect(legacySpecs("const s = \"import a from '@/hooks/x'\"; const k = 'vi.mock(\"@/lib/y\")';")).toEqual([]);
    expect(legacySpecs("const x = `${await import('@/hooks/x')}`;")).toEqual(["@/hooks/x"]);
    expect(legacySpecs("const x = `a ${ '}' } ${ {a: 1}.a }`; import b from '@/utils/y';")).toEqual(["@/utils/y"]);
    expect(legacySpecs("const x = `${ /* } */ await import('@/hooks/x') }`;")).toEqual(["@/hooks/x"]);
    // a new file with a new legacy import would be reported as not in the allow-list
    expect(["modules/b2c/admin/new/File.ts|@/hooks/x"].filter((x) => !LEFT.includes(x))).toHaveLength(1);
  });
});
