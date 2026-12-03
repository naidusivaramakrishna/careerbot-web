/**
 * Stage 3 b2c/app-shell layout move + b2c/dashboard DashboardContext finish (AB#3806; owner lifted the layout hold 2026-11-26).
 * - src/components/layout/{Header,Sidebar}.tsx -> src/modules/b2c/app-shell/components/ (git mv). Header is byte-identical; Sidebar changes one
 *   import line (its useDashboard comes through the b2c/dashboard door). The old paths are bridges that re-export the moved leaves.
 * - Split doors: b2c/app-shell/doors/{Header,Sidebar}.ts and b2c/dashboard/doors/DashboardContext.ts (one leaf each).
 * - DashboardContext imports its own dashboard.types and dashboardApi relatively and the logger through the foundation/logger door
 *   (@/api/quotaApi was frozen and stayed; AB#3869 later moved it to the b2c/billing door). b2c/cover-letter (CoverLetterDashboardShell) and b2c/dashboard (ClientLayout, FirstTimeDashboard)
 *   import the layout through the app-shell doors and the context through the dashboard door / a relative path.
 * Proves: the old path, the door and the moved leaf hand out the very same objects (Object.is); there is one dashboard context (a provider
 * from any of the three paths feeds the hook from any other); the bridges are the exact text; the moved and finished files equal their base
 * blobs except the planned import lines (sha256); the rewired importers use exactly the planned specifiers; the tests whose subject now
 * bypasses an old path mock the leaf instead; the legacy imports left in b2c/app-shell are exactly the listed ones (shrink only).
 * AB#3893 (final pass C2) later rewired the Header's and the Sidebar's last legacy imports (credits door, sessionAuth door, college slots) and
 * added one side-effect import line to the two bridges (the app layer fills the college slots); the pins below map those edits back
 * (appShellCollegeSlotsAB3893.ts) and b2c/app-shell has no legacy import left (finished; its own guard: appShellBillingFinalAB3893.test.ts).
 * Delete together with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import React from "react";

import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// the Header / Sidebar old-path bridges were deleted in Stage 5 app wiring (AB#4010): their app-layer wiring files stand in (same exports)
import OldHeader from "@/app/_wiring/CollegeHeader";
import * as oldSidebar from "@/app/_wiring/CollegeSidebar";
import * as oldDashboardContext from "@/modules/b2c/dashboard/DashboardContext"; // the contexts/DashboardContext bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import LeafHeader from "@/modules/b2c/app-shell/components/Header";
import * as leafSidebar from "@/modules/b2c/app-shell/components/Sidebar";
import DoorHeader from "@/modules/b2c/app-shell/doors/Header";
import * as doorSidebar from "@/modules/b2c/app-shell/doors/Sidebar";
import * as leafDashboardContext from "@/modules/b2c/dashboard/DashboardContext";
import * as doorDashboardContext from "@/modules/b2c/dashboard/doors/DashboardContext";

import { HEADER_AB3893, REGISTRATION_LINES, SIDEBAR_AB3893 } from "./appShellCollegeSlotsAB3893";
import { oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";
import { undoPR744 } from "./featurePR744";

// the provider's first fetch never settles, so the hook reports the provider's own initial state (loading: true), which differs from the
// fallback it returns outside any provider (loading: false). Mocked at the leaf the context imports ('./dashboardApi').
vi.mock("@/modules/b2c/dashboard/dashboardApi", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getDashboardSummary: vi.fn(() => new Promise(() => {})),
}));

type Mod = Record<string, unknown>;
const AB = "AB#3806";
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
const specifiers = (text: string) => [...text.matchAll(SPEC)].map((m) => m[1]);

const APP_SHELL = "src/modules/b2c/app-shell";
const HEADER_LEAF = `${APP_SHELL}/components/Header.tsx`;
const SIDEBAR_LEAF = `${APP_SHELL}/components/Sidebar.tsx`;
const CONTEXT_LEAF = "src/modules/b2c/dashboard/DashboardContext.tsx";
const CONTEXT_DOOR = "@/modules/b2c/dashboard/doors/DashboardContext";
const HEADER_DOOR = "@/modules/b2c/app-shell/doors/Header";
const SIDEBAR_DOOR = "@/modules/b2c/app-shell/doors/Sidebar";

describe("b2c/app-shell layout move (AB#3806): one object per export", () => {
  it("Header: old path, door and moved leaf are the very same component", () => {
    expect(typeof LeafHeader).toBe("function");
    expect(Object.is(OldHeader, LeafHeader)).toBe(true);
    expect(Object.is(DoorHeader, LeafHeader)).toBe(true);
  });

  it("Sidebar: old path, door and moved leaf export the same names with the very same values", () => {
    expect(names(leafSidebar as Mod)).toEqual(["activeNavId", "default", "studentNavGroups"]);
    for (const m of [oldSidebar, doorSidebar] as Mod[]) {
      expect(names(m)).toEqual(names(leafSidebar as Mod));
      for (const k of names(leafSidebar as Mod)) expect(Object.is(m[k], (leafSidebar as Mod)[k]), k).toBe(true);
    }
  });

  it("DashboardContext: old bridge, door and leaf are the very same provider and hook", () => {
    expect(names(leafDashboardContext as Mod)).toEqual(["DashboardProvider", "useDashboard"]);
    for (const m of [oldDashboardContext, doorDashboardContext] as Mod[]) {
      expect(names(m)).toEqual(["DashboardProvider", "useDashboard"]);
      expect(Object.is(m.DashboardProvider, leafDashboardContext.DashboardProvider)).toBe(true);
      expect(Object.is(m.useDashboard, leafDashboardContext.useDashboard)).toBe(true);
    }
  });

  it("one dashboard context: a provider from any path feeds the hook from any other path", () => {
    const paths = [oldDashboardContext, doorDashboardContext, leafDashboardContext];
    for (const p of paths) {
      for (const h of paths) {
        const r = renderHook(() => h.useDashboard(), {
          wrapper: ({ children }) => React.createElement(p.DashboardProvider, null, children),
        });
        expect(r.result.current.loading).toBe(true);
        r.unmount();
      }
    }
    // outside any provider the hook returns its fallback (loading: false), whatever the path
    for (const h of paths) expect(renderHook(() => h.useDashboard()).result.current.loading).toBe(false);
  });
});

describe("b2c/app-shell layout move (AB#3806): bridges and byte identity", () => {
  // AB#3893: plus the side-effect import of the college slot registrations right after the marker
  it("the old paths are exactly directive + marker + the AB#3893 registrations import + named re-export of the moved leaf", () => {
    // both bridges were deleted in Stage 5 app wiring (AB#4010): their last text, from git history (paths built at runtime, gate G2)
    const header = pathOf("components", "layout", "Header.tsx"), sidebar = pathOf("components", "layout", "Sidebar.tsx");
    expect(stage5DeletedText(`src/${header}`)).toBe(
      "'use client';\n" +
        `// @refactor-bridge ${AB}: moved to ${HEADER_LEAF} - delete in Stage 5\n` +
        REGISTRATION_LINES[header].map((l) => `${l}\n`).join("") +
        "export { default } from '@/modules/b2c/app-shell/components/Header';\n");
    expect(stage5DeletedText(`src/${sidebar}`)).toBe(
      '"use client";\n' +
        `// @refactor-bridge ${AB}: moved to ${SIDEBAR_LEAF} - delete in Stage 5\n` +
        REGISTRATION_LINES[sidebar].map((l) => `${l}\n`).join("") +
        "export { default, activeNavId, studentNavGroups } from '@/modules/b2c/app-shell/components/Sidebar';\n");
    // the AB#3483 context bridge was unchanged until Stage 5 K-inst-2 (AB#3998) deleted it: its last text, from git history
    expect(stage5DeletedText(`${pathOf("src", "contexts")}/DashboardContext.tsx`)).toBe(
      '"use client";\n' +
        "// @refactor-bridge AB#3483: moved to src/modules/b2c/dashboard/DashboardContext.tsx - delete in Stage 5\n" +
        "export { DashboardProvider, useDashboard } from '@/modules/b2c/dashboard/DashboardContext';\n");
  });

  // AB#3825 (final rewire pass A) later changed import specifiers in both files; finalPassABridges.test.ts pins those pairs. Putting them
  // back must still give the AB#3806 base blobs.
  const undoAB3825 = (text: string, pairs: Array<[string, string]>) => pairs.reduce((t, [now, then]) => {
    expect(t.split(now), now).toHaveLength(2);
    return t.replace(now, then);
  }, text);
  const N = "@/modules/b2c/notifications/doors/";
  const HEADER_AB3825: Array<[string, string]> = [
    ["'@/modules/foundation/ui/doors/EnterpriseNavIcons'", "'@/components/icons/EnterpriseNavIcons'"],
    [`'${N}useNotificationStream'`, "'@/hooks/useNotificationStream'"],
    [`'${N}useUnreadNotificationsCount'`, "'@/hooks/useUnreadNotificationsCount'"],
    ["'@/modules/candidate-features/profile/doors/userApi'", `'${oldSpec("api", "userApi")}'`],
    ["'@/modules/b2c/dashboard/doors/dashboardApi'", `'${oldSpec("api", "dashboardApi")}'`],
    ["'@/modules/foundation/logger/doors/logger'", "'@/lib/logger'"],
    [`'${N}notificationsApi'`, `'${oldSpec("api", "notificationsApi")}'`],
    [`'${N}notificationRoute'`, "'@/lib/notificationRoute'"],
  ];
  const SIDEBAR_AB3825: Array<[string, string]> = [
    ['"@/modules/candidate-features/resume-core/doors/resumeApi"', `"${oldSpec("api", "resumeApi")}"`],
    ['"@/modules/candidate-features/enhancer/doors/enhancerApi"', `"${oldSpec("api", "enhancerApi")}"`],
    ['"@/modules/foundation/ui/doors/EnterpriseNavIcons"', '"@/components/icons/EnterpriseNavIcons"'],
    ['"@/modules/foundation/ui/doors/SidebarIcons"', '"@/components/icons/SidebarIcons"'],
    // AB#3846 (final rewire pass B): the resume nav memory through the candidate-features/ats door (finalPassBBridges.test.ts pins it)
    ['"@/modules/candidate-features/ats/doors/resumeNavMemory"', '"@/lib/resumeNavMemory"'],
  ];

  it("Header is byte-identical to its base blob (BOM and 'use client' line included) apart from the AB#3825 and AB#3893 import specifiers", () => {
    // re-pinned: credits card widened, progress ring moved right, avatar shows a loader until the profile arrives
    expect(sha(undoAB3825(read(HEADER_LEAF), [...HEADER_AB3825, ...HEADER_AB3893]))).toBe(
      "acefe606834e125fa06bff54a0e0ad8a1857daf5609707b301f8d63a20c2ce92");
  });

  it("Sidebar equals its base blob except the one DashboardContext import line (and the AB#3825 import specifiers)", () => {
    // develop2 PR #744's /coding-test prefetch is put back first (featurePR744.ts)
    const text = undoAB3825(undoPR744(SIDEBAR_LEAF, read(SIDEBAR_LEAF)), [...SIDEBAR_AB3825, ...SIDEBAR_AB3893]);
    expect(text.split(CONTEXT_DOOR)).toHaveLength(2);
    expect(sha(text.replace(`"${CONTEXT_DOOR}"`, '"@/contexts/DashboardContext"'))).toBe(
      "60d7c4d7c2904ab54c9d2052c13ae4a4cc9465cdca5ea75db40548ce5c67d3d5");
  });

  // AB#3869 (owner lifted the frozen credit import hold 2026-11-27): quotaApi through the b2c/billing door, mapped back here too
  it("DashboardContext equals its base blob except the three rewired import paths and the AB#3869 quotaApi door (credit logic unchanged)", () => {
    const text = read(CONTEXT_LEAF);
    expect(specifiers(text)).toEqual([
      "react", "./dashboard.types", "./dashboardApi", "@/modules/b2c/billing/doors/quotaApi", "@/modules/foundation/logger/doors/logger",
      "@/modules/foundation/dashboard-refresh/doors/dashboardRefresh",
    ]);
    const restored = text
      .replace("from './dashboard.types';", "from '@/types/dashboard.types';")
      .replace("from './dashboardApi';", `from '${oldSpec("api", "dashboardApi")}';`)
      .replace("from '@/modules/b2c/billing/doors/quotaApi';", "from '@/api/quotaApi';")
      .replace("from '@/modules/foundation/logger/doors/logger';", "from '@/lib/logger';");
    expect(sha(restored)).toBe("de85dd9a6bff479973c70befbd5b5a73a59f40055ab7fa0312e1c633e796978d");
  });

  it("CoverLetterDashboardShell equals its base blob except its three layout/context import paths", () => {
    const text = read("src/modules/b2c/cover-letter/components/CoverLetterDashboardShell.tsx");
    expect(specifiers(text)).toEqual(["react", HEADER_DOOR, SIDEBAR_DOOR, CONTEXT_DOOR]);
    const restored = text
      .replace(`'${HEADER_DOOR}'`, "'@/components/layout/Header'")
      .replace(`'${SIDEBAR_DOOR}'`, "'@/components/layout/Sidebar'")
      .replace(`'${CONTEXT_DOOR}'`, "'@/contexts/DashboardContext'");
    expect(sha(restored)).toBe("541d7ef2c4d0c7e0987337c569fcda5f0a9dfa0f398952f02f2665057d1cb625");
  });

  it("the dashboard ClientLayout and FirstTimeDashboard reach the layout through the doors and the context relatively", () => {
    const layout = specifiers(read("src/modules/b2c/dashboard/components/ClientLayout.tsx"));
    expect(layout).toEqual(expect.arrayContaining([HEADER_DOOR, SIDEBAR_DOOR, "../DashboardContext"]));
    const first = specifiers(read("src/modules/b2c/dashboard/components/FirstTimeDashboard.tsx"));
    expect(first).toContain("../DashboardContext");
    for (const s of [...layout, ...first]) {
      expect(s).not.toMatch(/^@\/(components\/layout\/|contexts\/DashboardContext$)/);
      expect(s).not.toBe("@/modules/b2c/dashboard/DashboardContext");
    }
  });
});

// tests whose subject now loads a moved leaf without the old path: they mock the leaf (vi.mock by resolved id covers the bridge too)
const CONTEXT_LEAF_SPEC = "@/modules/b2c/dashboard/DashboardContext";
// the old context path, built at runtime: its bridge was deleted in Stage 5 K-inst-2 (AB#3998, old-path gate G2)
const OLD_CTX = oldSpec("contexts", "DashboardContext");
const LEAF_MOCKERS: Array<[string, Array<[string, string]>]> = [
  ["src/tests/unit/components/SidebarPrepRoutes.test.tsx", [[OLD_CTX, CONTEXT_LEAF_SPEC]]],
  ["src/tests/unit/components/SidebarResumeRestore.test.tsx", [[OLD_CTX, CONTEXT_LEAF_SPEC]]],
  ["src/tests/unit/components/SidebarStudentNav.test.ts", [[OLD_CTX, CONTEXT_LEAF_SPEC]]],
  ["src/tests/unit/components/SidebarAndShellByRole.test.tsx", [[OLD_CTX, CONTEXT_LEAF_SPEC]]],
  ["src/tests/unit/college/CollegeFeatureNav.test.tsx", [[OLD_CTX, CONTEXT_LEAF_SPEC]]],
  ["src/tests/unit/features/dashboard/FirstTimeDashboard.test.tsx", [[OLD_CTX, CONTEXT_LEAF_SPEC]]],
  ["src/tests/unit/features/dashboard/FirstTimeDashboard.targetRole.test.tsx", [[OLD_CTX, CONTEXT_LEAF_SPEC]]],
  ["src/tests/unit/features/dashboard/FirstTimeDashboard.scanClaim.test.tsx", [[OLD_CTX, CONTEXT_LEAF_SPEC]]],
  ["src/tests/unit/components/DashboardClientLayoutFullScreen.test.tsx", [
    [OLD_CTX, CONTEXT_LEAF_SPEC],
    // the Header / Sidebar old paths, built at runtime: their bridges were deleted in Stage 5 app wiring (AB#4010, old-path gate G2)
    [oldSpec("components", "layout", "Header"), "@/modules/b2c/app-shell/components/Header"],
    [oldSpec("components", "layout", "Sidebar"), "@/modules/b2c/app-shell/components/Sidebar"],
  ]],
  // the real provider now loads './dashboardApi' (Codex plan r1 P1)
  ["src/tests/unit/features/dashboard/DashboardContext.test.tsx", [[oldSpec("api", "dashboardApi"), "@/modules/b2c/dashboard/dashboardApi"]]],
  ["src/tests/unit/refactor/dashboardRefreshSignal.test.tsx", [[oldSpec("api", "dashboardApi"), "@/modules/b2c/dashboard/dashboardApi"]]],
];
const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// a hoisted vi.mock (not vi.doMock: SidebarAndShellByRole doMocks the old paths for the legacy InstitutionShell, which still imports them)
const viMock = (p: string) => new RegExp(`\\bvi\\s*\\.\\s*mock\\s*(<[^>]*>)?\\s*\\(\\s*['"\`]${esc(p)}(\\.tsx?)?['"\`]`);

describe("b2c/app-shell layout move (AB#3806): test mocks follow the leaves", () => {
  it.each(LEAF_MOCKERS)("%s mocks the leaf, not the old path, of what its subject now loads directly", (file, pairs) => {
    const text = read(file);
    for (const [oldSpec, leafSpec] of pairs) {
      expect(viMock(oldSpec).test(text), `${file}: ${oldSpec}`).toBe(false);
      expect(viMock(leafSpec).test(text), `${file}: ${leafSpec}`).toBe(true);
    }
  });

  it("no test that loads the moved Sidebar, the dashboard ClientLayout / FirstTimeDashboard or the cover-letter shell vi.mocks an old path they bypass", () => {
    // AB#4010: the Sidebar, dashboard ClientLayout and cover-letter shell old-path bridges became the src/app/_wiring files
    const SUBJECTS = /["'`]@\/(app\/_wiring\/(CollegeSidebar|DashboardClientLayout|CoverLetterShell)|modules\/b2c\/app-shell\/(components|doors)\/Sidebar|app\/\(user\)\/dashboard\/_components\/FirstTimeDashboard|modules\/b2c\/dashboard\/components\/(ClientLayout|FirstTimeDashboard)|modules\/b2c\/cover-letter\/components\/CoverLetterDashboardShell)["'`]/;
    const walk = (dir: string): string[] =>
      readdirSync(join(process.cwd(), dir)).flatMap((n) => {
        const rel = `${dir}/${n}`;
        return statSync(join(process.cwd(), rel)).isDirectory() ? walk(rel) : /\.test\.tsx?$/.test(n) ? [rel] : [];
      });
    const offenders = walk("src/tests").filter((f) => {
      const text = read(f);
      // a subject named only inside a vi.mock / vi.doMock call is stubbed, not loaded
      if (!SUBJECTS.test(text.replace(/\bvi\s*\.\s*(?:mock|doMock)\s*(?:<[^>]*>)?\s*\(\s*["'`][^"'`]+["'`]/g, ""))) return false;
      return viMock(OLD_CTX).test(text);
    });
    expect(offenders).toEqual([]);
  });

  it("no test that runs the real dashboard context vi.mocks an old path the context no longer loads", () => {
    // a test runs the real context when it imports it (any of the 3 paths) and does not vi.mock that path
    const CONTEXT_PATHS = [OLD_CTX, CONTEXT_DOOR, CONTEXT_LEAF_SPEC];
    // the dashboardApi old-path bridge was deleted in Stage 5 D6b (AB#3995): a mock of it is a vacuous mock, caught by stage5DeletedMocks.test.ts
    // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): its specifier is built at runtime (same text)
    const BYPASSED = [oldSpec("lib", "logger"), oldSpec("types", "dashboard.types")];
    const walk = (dir: string): string[] =>
      readdirSync(join(process.cwd(), dir)).flatMap((n) => {
        const rel = `${dir}/${n}`;
        return statSync(join(process.cwd(), rel)).isDirectory() ? walk(rel) : /\.test\.tsx?$/.test(n) ? [rel] : [];
      });
    const runsRealContext = (text: string) =>
      CONTEXT_PATHS.some((p) => new RegExp(`\\bfrom\\s*["'\`]${esc(p)}["'\`]`).test(text) && !viMock(p).test(text));
    const offenders = walk("src/tests").filter((f) => {
      const text = read(f);
      return runsRealContext(text) && BYPASSED.some((p) => viMock(p).test(text));
    });
    expect(offenders).toEqual([]);
    // the scan sees the two tests that run the real provider
    expect(walk("src/tests").filter((f) => runsRealContext(read(f)))).toEqual(expect.arrayContaining([
      "src/tests/unit/features/dashboard/DashboardContext.test.tsx", "src/tests/unit/refactor/dashboardRefreshSignal.test.tsx"]));
  });

  it("the mock scan matches a multi-line vi.mock and ignores vi.doMock (self-check)", () => {
    expect(viMock(OLD_CTX).test("vi.mock(\n  '@/contexts/DashboardContext',\n  () => ({}))")).toBe(true);
    expect(viMock(OLD_CTX).test("vi.doMock('@/contexts/DashboardContext', () => ({}))")).toBe(false);
    expect(viMock(OLD_CTX).test(`vi.mock("${CONTEXT_LEAF_SPEC}")`)).toBe(false);
  });
});

describe("b2c/app-shell layout move (AB#3806): legacy imports left in the module (moved, not finished)", () => {
  const walk = (dir: string): string[] =>
    readdirSync(join(process.cwd(), dir)).flatMap((n) => {
      const rel = `${dir}/${n}`;
      return statSync(join(process.cwd(), rel)).isDirectory() ? walk(rel) : /\.(ts|tsx)$/.test(n) ? [rel] : [];
    });
  const legacy = (mod: string) =>
    walk(`src/modules/${mod}`).flatMap((f) =>
      specifiers(read(f)).filter((s) => s.startsWith("@/") && !s.startsWith("@/modules/")).map((s) => `${f.slice(`src/modules/${mod}/`.length)}|${s}`))
      .sort();

  // AB#3825 (final pass A) rewired icons, logger, notifications, dashboardApi, userApi, resumeApi and enhancerApi through split doors;
  // AB#3846 (final pass B) the resume nav memory; AB#3893 (final pass C2) the last eight (credits door, sessionAuth door, college slots).
  it("b2c/app-shell has no legacy import left (finished, AB#3893)", () => {
    expect(legacy("b2c/app-shell")).toEqual([]);
  });

  it("b2c/cover-letter has none left (finished)", () => expect(legacy("b2c/cover-letter")).toEqual([]));
});
