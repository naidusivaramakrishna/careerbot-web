/**
 * Stage 3 b2c/dashboard, remaining used files (AB#3483): 11 files moved by git mv (byte-identical) into src/modules/b2c/dashboard/:
 * - src/api/{dashboardApi,insightsApi}.ts, src/contexts/DashboardContext.tsx -> module root
 * - src/app/(user)/dashboard/ClientLayout.tsx, _components/{FirstTimeDashboard,ProfileFillModal}.tsx -> components/
 * - src/app/(user)/dashboard/support-history/_components/{ConversationHistorySection,MyTicketsSection,TicketBadges,TicketDetailModal}.tsx,
 *   ticketView.ts -> components/support-history/
 * AB#3806 later rewired some of these moved files (owner lifted the DashboardContext/layout hold 2026-11-26): DashboardContext imports
 * ./dashboard.types, ./dashboardApi and the foundation/logger door; ClientLayout and FirstTimeDashboard import ../DashboardContext and
 * ClientLayout the b2c/app-shell Header/Sidebar doors (RELATIVE below records the relative ones; appShellLayoutMove.test.tsx pins the rest).
 * Each old path is a bridge that re-exports its own moved leaf. The moved files keep their relative imports, which now reach the moved
 * siblings (the same modules the old-path bridges re-export). This test proves: every old path exposes exactly the runtime export names the
 * file had before the move and every value is the very same object as the moved leaf's (one DashboardContext); each bridge keeps the
 * "use client" line of its moved file, names its exports (no `export *` in a client module) and points at its own leaf; no test mocks an
 * old path that the moved files now bypass; no product file imports the new leaves by their alias path (other modules use split doors,
 * the module's own files relative paths); the front door is unchanged.
 * Delete together with the bridges in Stage 5. Stage 5 D3b (AB#3977) deleted 4 more bridges (FirstTimeDashboard, ConversationHistorySection,
 * MyTicketsSection, ticketView): they are no longer loaded; their rows check the moved leaf and read the bridge text from git history.
 */
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, normalize } from "node:path";
import React from "react";

import { renderHook } from "@testing-library/react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as oldDashboardContext from "@/modules/b2c/dashboard/DashboardContext"; // the contexts/DashboardContext bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import * as oldClientLayout from "@/app/_wiring/DashboardClientLayout"; // the ClientLayout old-path bridge became this app-layer wiring file in Stage 5 (AB#4010): it stands in
// the dashboardApi and insightsApi bridges were deleted in Stage 5 D6b (AB#3995): the moved leaf stands in for the old types
import type {
  ComponentExplanation as OldComponentExplanation,
  EducationExplanation as OldEducationExplanation,
  ExperienceExplanation as OldExperienceExplanation,
  LocationExplanation as OldLocationExplanation,
  MatchExplanationResponse as OldMatchExplanationResponse,
  SkillGapData as OldSkillGapData,
  SkillGapsParams as OldSkillGapsParams,
  SkillGapsResponse as OldSkillGapsResponse,
  SkillsExplanation as OldSkillsExplanation,
  TitleExplanation as OldTitleExplanation,
  TrendingSkillItem as OldTrendingSkillItem,
  TrendingSkillsParams as OldTrendingSkillsParams,
  TrendingSkillsResponse as OldTrendingSkillsResponse,
} from "@/modules/b2c/dashboard/insightsApi";

import * as dashboard from "@/modules/b2c/dashboard";
import * as newDashboardApi from "@/modules/b2c/dashboard/dashboardApi";
import * as newInsightsApi from "@/modules/b2c/dashboard/insightsApi";
import * as newDashboardContext from "@/modules/b2c/dashboard/DashboardContext";
import * as newClientLayout from "@/modules/b2c/dashboard/components/ClientLayout";
import * as newFirstTimeDashboard from "@/modules/b2c/dashboard/components/FirstTimeDashboard";
import * as newProfileFillModal from "@/modules/b2c/dashboard/components/ProfileFillModal";
import * as newConversationHistory from "@/modules/b2c/dashboard/components/support-history/ConversationHistorySection";
import * as newMyTickets from "@/modules/b2c/dashboard/components/support-history/MyTicketsSection";
import * as newTicketBadges from "@/modules/b2c/dashboard/components/support-history/TicketBadges";
import * as newTicketDetailModal from "@/modules/b2c/dashboard/components/support-history/TicketDetailModal";
import * as newTicketView from "@/modules/b2c/dashboard/components/support-history/ticketView";
import type {
  ComponentExplanation as NewComponentExplanation,
  EducationExplanation as NewEducationExplanation,
  ExperienceExplanation as NewExperienceExplanation,
  LocationExplanation as NewLocationExplanation,
  MatchExplanationResponse as NewMatchExplanationResponse,
  SkillGapData as NewSkillGapData,
  SkillGapsParams as NewSkillGapsParams,
  SkillGapsResponse as NewSkillGapsResponse,
  SkillsExplanation as NewSkillsExplanation,
  TitleExplanation as NewTitleExplanation,
  TrendingSkillItem as NewTrendingSkillItem,
  TrendingSkillsParams as NewTrendingSkillsParams,
  TrendingSkillsResponse as NewTrendingSkillsResponse,
} from "@/modules/b2c/dashboard/insightsApi";
import type {
  TimelineState as NewTimelineState,
  TimelineStep as NewTimelineStep,
} from "@/modules/b2c/dashboard/components/support-history/ticketView";

import { REGISTRATION_LINES } from "./appShellCollegeSlotsAB3893";

// the provider's first fetch never settles: the hook then reports the provider's own initial state (loading: true), which differs from the
// fallback it returns outside any provider (loading: false). Mocked at the moved leaf, so the old-path bridge re-exports the very same
// (mocked) function and the identity checks below still hold.
vi.mock("@/modules/b2c/dashboard/dashboardApi", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getDashboardSummary: vi.fn(() => new Promise(() => {})),
}));

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3483";
const D = "b2c/dashboard/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/dashboard['"]/;
const DQ = '"use client";';
const SH = `${pathOf("app", "(user)", "dashboard", "support-history", "_components")}/`;

// [old path under src/, new leaf under src/modules/, client line 1 (null = no directive -> export *), old module, new module,
//  runtime names at base (TypeScript checker, web-s3-dashboard2-exports-base.json)]
type Item = [string, string, string | null, Mod, Mod, string[]];
const ITEMS: Item[] = [
  // contexts/DashboardContext.tsx: its bridge was deleted in Stage 5 K-inst-2 (AB#3998); the row moved to DELETED and D3B_DELETED
  // the ClientLayout bridge was deleted in Stage 5 app wiring (AB#4010): its path is built at runtime and read() returns its text from git history
  [pathOf("app", "(user)", "dashboard", "ClientLayout.tsx"), `${D}components/ClientLayout.tsx`, DQ, oldClientLayout as Mod, newClientLayout as Mod, ["default"]],
];

// the 3 bridges deleted in Stage 5 D1b (AB#3960; 0 importers): ProfileFillModal, support-history TicketBadges and TicketDetailModal, and the 4 deleted in
// Stage 5 D3b (AB#3977): FirstTimeDashboard, ConversationHistorySection, MyTicketsSection, ticketView. Their moved leaves keep the export-name and
// relative-import checks below.
// and the 2 api bridges (dashboardApi, insightsApi) deleted in Stage 5 D6b (AB#3995), and contexts/DashboardContext deleted in K-inst-2 (AB#3998).
const DELETED: Array<[string, Mod, string[]]> = [
  [`${D}DashboardContext.tsx`, newDashboardContext as Mod, ["DashboardProvider", "useDashboard"]],
  [`${D}dashboardApi.ts`, newDashboardApi as Mod, ["getDashboardSummary"]],
  [`${D}insightsApi.ts`, newInsightsApi as Mod, ["default", "getMatchExplanation", "getSkillGaps", "getTrendingSkills"]],
  [`${D}components/FirstTimeDashboard.tsx`, newFirstTimeDashboard as Mod, ["default"]],
  [`${D}components/support-history/ConversationHistorySection.tsx`, newConversationHistory as Mod, ["default"]],
  [`${D}components/support-history/MyTicketsSection.tsx`, newMyTickets as Mod, ["default"]],
  [`${D}components/support-history/ticketView.ts`, newTicketView as Mod, ["DATE_RANGES", "PAGE_SIZES", "buildTimeline", "formatDate", "formatDateTime",
    "isFromRequester", "pageWindow", "statusBucket", "visibleReplies", "withinLastDays"]],
  [`${D}components/ProfileFillModal.tsx`, newProfileFillModal as Mod, ["default"]],
  [`${D}components/support-history/TicketBadges.tsx`, newTicketBadges as Mod, ["PriorityBadge", "StatusBadge"]],
  [`${D}components/support-history/TicketDetailModal.tsx`, newTicketDetailModal as Mod, ["default"]],
];
// [bridge deleted in D3b (built at runtime), client line 1 of its moved leaf (null = no directive), its leaf under src/modules/]
const D3B_DELETED: Array<[string, string | null, string]> = [
  [`${pathOf("app", "(user)", "dashboard", "_components")}/FirstTimeDashboard.tsx`, DQ, `${D}components/FirstTimeDashboard.tsx`],
  [`${SH}ConversationHistorySection.tsx`, DQ, `${D}components/support-history/ConversationHistorySection.tsx`],
  [`${SH}MyTicketsSection.tsx`, DQ, `${D}components/support-history/MyTicketsSection.tsx`],
  [`${SH}ticketView.ts`, null, `${D}components/support-history/ticketView.ts`],
  // D6b (AB#3995): the 2 api bridges; their text is marker + export * (+ export default for insightsApi)
  [`${pathOf("api")}/dashboardApi.ts`, null, `${D}dashboardApi.ts`],
  [`${pathOf("api")}/insightsApi.ts`, null, `${D}insightsApi.ts`],
  // K-inst-2 (AB#3998): the DashboardContext bridge ("use client" + marker + named re-export)
  [`${pathOf("contexts")}/DashboardContext.tsx`, DQ, `${D}DashboardContext.tsx`],
];
const ALL_LEAVES = [...ITEMS.map(([, leaf]) => leaf), ...DELETED.map(([leaf]) => leaf)];

// the relative imports each moved file has: the ones it had at its old path (byte-identical move), plus the rewires marked AB#3634 /
// AB#3806; empty = none
const RELATIVE: Record<string, string[]> = {
  [`${D}dashboardApi.ts`]: ["./dashboard.types"], // AB#3634 rewire
  [`${D}components/FirstTimeDashboard.tsx`]: ["../dashboard.types", "../DashboardContext", "./ProfileFillModal"], // AB#3806: + context
  [`${D}DashboardContext.tsx`]: ["./dashboard.types", "./dashboardApi"], // AB#3806 finish
  [`${D}components/ClientLayout.tsx`]: ["../DashboardContext"], // AB#3806 rewire
  // chatbot redesign: the history section gained its delete dialog, in-page conversation view and filters
  [`${D}components/support-history/ConversationHistorySection.tsx`]: ["./ticketView", "./ConfirmDeleteDialog", "./ConversationDetail", "./historyFilters"],
  [`${D}components/support-history/MyTicketsSection.tsx`]: ["./TicketBadges", "./TicketDetailModal", "./ticketView"],
  [`${D}components/support-history/TicketBadges.tsx`]: ["./ticketView"],
  [`${D}components/support-history/TicketDetailModal.tsx`]: ["./TicketBadges", "./ticketView"],
};

// old paths that a moved file now bypasses (its relative import reaches the moved sibling): a vi.mock of one of these would silently stop
// replacing what the moved files load. FirstTimeDashboard.test.tsx mocks ProfileFillModal by its new leaf path instead (repointed by AB#3483).
// (the old paths of ProfileFillModal, TicketBadges and TicketDetailModal are deleted: the stage5-deleted gate G2 bans any use of them)
const BYPASSED_NEVER_MOCKED = [`@/${SH}ticketView`];

const gitFiles = (...args: string[]) =>
  stage5GitGrep(["-l", "--untracked", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
// git grep exits 1 when nothing matches; any other failure (no repository, no git) must fail the guard, not pass it
const gitFilesOrNone = (...args: string[]) => {
  try {
    return gitFiles(...args);
  } catch (err) {
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
};
const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// whole-file scan: allows whitespace / newlines between `vi`, `.`, the call, a type argument and the quoted specifier (self-check only;
// the guard itself resolves every mocked specifier below)
const mockCall = (p: string) =>
  new RegExp(`\\bvi\\s*\\.\\s*(mock|doMock|importActual|importMock)\\s*(<[^>]*>)?\\s*\\(\\s*['"\`]${esc(p)}(\\.tsx?)?['"\`]`);
const ANY_MOCK = /\bvi\s*\.\s*(?:mock|doMock|importActual|importMock)\s*(?:<[^>]*>)?\s*\(\s*['"`]([^'"`]+)['"`]/g;
// '@/x' -> 'src/x'; './x' or '../x' -> resolved against the test file's folder; extension and a trailing /index dropped
const resolveSpec = (file: string, s: string) => {
  const raw = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? normalize(join(dirname(file), s)) : null;
  return raw === null ? null : raw.replace(/\\/g, "/").replace(/\.(tsx?|jsx?)$/, "").replace(/\/index$/, "");
};
// files (tracked or untracked, under src/) whose vi.mock / doMock / importActual / importMock specifier - alias OR relative - resolves to p
const mockers = (p: string) => {
  const target = `src/${p.slice(2)}`;
  return gitFilesOrNone("-F", p.split("/").pop() as string, "--", "src").filter((f) =>
    [...readFileSync(join(process.cwd(), f), "utf8").matchAll(ANY_MOCK)].some((m) => resolveSpec(f, m[1]) === target));
};

describe("b2c/dashboard remaining files bridges (AB#3483)", () => {
  it("covers all 11 moved files (1 with a bridge left, 10 bridges deleted in Stage 5 D1b, D3b, D6b and K-inst-2)", () => {
    expect(ITEMS).toHaveLength(1);
    expect(DELETED).toHaveLength(10);
  });

  it.each(DELETED)("%s: the moved leaf of a deleted bridge keeps its runtime exports", (_leaf, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
  });

  it.each(D3B_DELETED)("%s: deleted in D3b; its text (git history) was directive + marker + re-export of its own leaf", (oldPath, line1, leaf) => {
    expect(isStage5Deleted(`src/${oldPath}`)).toBe(true);
    const s = spec(leaf);
    const text = stage5DeletedText(`src/${oldPath}`);
    expect(text).toContain(marker(leaf));
    expect(text).toContain(`from '${s}';`);
    expect(text).not.toMatch(FRONT_DOOR_IMPORT);
    if (line1 !== null) {
      expect(text.split(/\r?\n/)[0]).toBe(line1);
      expect(text).not.toMatch(/export \*/);
    } else {
      expect(text).toContain(`export * from '${s}';`);
    }
  });

  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_o, _l, _c, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_o, _l, _c, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-export of its own leaf", (oldPath, leaf, line1, _o, _n, expected) => {
    const firstLine = read(`modules/${leaf}`).split(/\r?\n/, 1)[0];
    const s = spec(leaf);
    const lines: string[] = [];
    if (line1 !== null) {
      expect(firstLine).toBe(line1);
      // AB#3893: the ClientLayout bridge also loads the app-shell college slot registrations, right after the marker
      lines.push(line1, marker(leaf), ...(REGISTRATION_LINES[oldPath] ?? []));
      const ordered = [...(expected.includes("default") ? ["default"] : []), ...[...expected].filter((n) => n !== "default").sort()];
      lines.push(`export { ${ordered.join(", ")} } from '${s}';`);
    } else {
      expect(firstLine).not.toMatch(/^["']use client["']/);
      lines.push(marker(leaf), `export * from '${s}';`);
      if (expected.includes("default")) lines.push(`export { default } from '${s}';`);
    }
    const bridge = read(oldPath);
    expect(bridge).toBe(lines.join("\n") + "\n");
    expect(bridge).not.toMatch(FRONT_DOOR_IMPORT);
    if (line1 !== null) expect(bridge).not.toMatch(/export \*/);
  });

  it("the insights API default object (the deleted bridge re-exported it) holds the same functions as the named exports", () => {
    const d = newInsightsApi.default as unknown as Mod;
    expect(d).toBe(newInsightsApi.default);
    expect(stage5DeletedText(`${pathOf("src", "api")}/insightsApi.ts`)).toContain("export { default } from '@/modules/b2c/dashboard/insightsApi';");
    expect(d.getMatchExplanation).toBe(newInsightsApi.getMatchExplanation);
    expect(d.getSkillGaps).toBe(newInsightsApi.getSkillGaps);
    expect(d.getTrendingSkills).toBe(newInsightsApi.getTrendingSkills);
  });

  // K-inst-2 (AB#3998): the old-path bridge is deleted, so "old" is the leaf here; the provider / hook / fallback checks stay
  it("one dashboard context: a provider from the old path feeds the hook from the new leaf, and vice versa", () => {
    const viaOld = renderHook(() => newDashboardContext.useDashboard(), {
      wrapper: ({ children }) => React.createElement(oldDashboardContext.DashboardProvider, null, children),
    });
    expect(viaOld.result.current.loading).toBe(true);
    const viaNew = renderHook(() => oldDashboardContext.useDashboard(), {
      wrapper: ({ children }) => React.createElement(newDashboardContext.DashboardProvider, null, children),
    });
    expect(viaNew.result.current.loading).toBe(true);
    // outside any provider the hook returns its fallback (loading: false)
    expect(renderHook(() => oldDashboardContext.useDashboard()).result.current.loading).toBe(false);
  });

  it("exported types are the same at the old and the new path", () => {
    expectTypeOf<OldComponentExplanation>().toEqualTypeOf<NewComponentExplanation>();
    expectTypeOf<OldEducationExplanation>().toEqualTypeOf<NewEducationExplanation>();
    expectTypeOf<OldExperienceExplanation>().toEqualTypeOf<NewExperienceExplanation>();
    expectTypeOf<OldLocationExplanation>().toEqualTypeOf<NewLocationExplanation>();
    expectTypeOf<OldMatchExplanationResponse>().toEqualTypeOf<NewMatchExplanationResponse>();
    expectTypeOf<OldSkillGapData>().toEqualTypeOf<NewSkillGapData>();
    expectTypeOf<OldSkillGapsParams>().toEqualTypeOf<NewSkillGapsParams>();
    expectTypeOf<OldSkillGapsResponse>().toEqualTypeOf<NewSkillGapsResponse>();
    expectTypeOf<OldSkillsExplanation>().toEqualTypeOf<NewSkillsExplanation>();
    expectTypeOf<OldTitleExplanation>().toEqualTypeOf<NewTitleExplanation>();
    expectTypeOf<OldTrendingSkillItem>().toEqualTypeOf<NewTrendingSkillItem>();
    expectTypeOf<OldTrendingSkillsParams>().toEqualTypeOf<NewTrendingSkillsParams>();
    expectTypeOf<OldTrendingSkillsResponse>().toEqualTypeOf<NewTrendingSkillsResponse>();
    // the ticketView bridge is deleted (Stage 5 D3b): the moved leaf still exports the 2 timeline types the bridge named
    expectTypeOf<NewTimelineState>().not.toBeAny();
    expectTypeOf<NewTimelineStep>().not.toBeAny();
  });

  it("the moved files keep exactly their relative imports", () => {
    for (const leaf of ALL_LEAVES) {
      const rel = [...read(`modules/${leaf}`).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(RELATIVE[leaf] ?? []);
    }
  });

  it("the front door still has no runtime export (types only) and publishes none of the moved files", () => {
    expect(names(dashboard as Mod)).toEqual([]);
    expect(read(`modules/${D}index.ts`)).toMatch(/^export \* from '\.\/dashboard\.types';$/m);
    expect(read(`modules/${D}index.ts`).match(/^export /gm)).toHaveLength(1);
  });

  it("no test vi.mock / doMock / importActual / importMock targets an old path the moved files now bypass", () => {
    expect(BYPASSED_NEVER_MOCKED.flatMap(mockers)).toEqual([]);
  });

  it("the ProfileFillModal stub in FirstTimeDashboard.test.tsx targets the moved leaf", () => {
    expect(mockers(spec(`${D}components/ProfileFillModal.tsx`))).toContain("src/tests/unit/features/dashboard/FirstTimeDashboard.test.tsx");
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = BYPASSED_NEVER_MOCKED[0];
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.tsx')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/b2c/dashboard/components/support-history/ticketView")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
    // the guard resolves relative specifiers too
    expect(resolveSpec(`src/${SH}x.test.tsx`, "./ticketView")).toBe(`src/${SH}ticketView`);
    expect(resolveSpec("src/tests/unit/x.test.ts", `../../${SH}ticketView.ts`)).toBe(`src/${SH}ticketView`);
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
  });

  // alias specifiers only: inside the module the moved files reach each other relatively, and other modules use split doors (AB#3806)
  it("no product file imports the moved leaves by their alias path (importers use the old paths, a split door or a relative path)", () => {
    const leafSpecs = ALL_LEAVES.map((leaf) => spec(leaf));
    // Stage 5 app wiring (AB#4010): the ClientLayout old-path bridge became src/app/_wiring/DashboardClientLayout.tsx, which re-exports the
    // leaf by its alias path exactly as the bridge did (stage5AppWiring.test.ts pins its text)
    const WIRING = ["src/app/_wiring/DashboardClientLayout.tsx"];
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap((s) => ["-e", `'${s}'`, "-e", `"${s}"`]), "--", "src")
      .filter((f) => !f.includes("/tests/") && !ITEMS.some(([oldPath]) => f === `src/${oldPath}`) && !WIRING.includes(f));
    expect(direct).toEqual([]);
  });
});
