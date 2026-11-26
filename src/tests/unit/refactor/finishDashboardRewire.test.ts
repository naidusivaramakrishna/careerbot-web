/**
 * Stage 3 b2c/dashboard import rewire (AB#3634, follow-up of AB#3483). Only the rewires that do not grow any page bundle are done:
 * the dashboard files reach their own dashboard.types by a relative path. Everything else stays: barrel front-door rewires (utils, ui,
 * shell, support-chat) grew /dashboard by ~111 kB, the http split door (foundation/http/doors/http) added one module (+78 B) to
 * /dashboard, /profile and the communication layout, so '@/lib/http' stays; the other legacy imports wait for homes/owner decisions
 * (list below - it must shrink, never grow).
 * AB#3806 (owner lifted the DashboardContext/layout hold 2026-11-26): DashboardContext imports its own types and dashboardApi relatively
 * and the logger through the foundation/logger door (quotaApi frozen); ClientLayout and FirstTimeDashboard reach the context relatively
 * and the layout through the b2c/app-shell doors.
 * Proves: the old types bridge points at the module file; no module file still imports '@/types/dashboard.types'; the remaining legacy imports are exactly the listed ones; and the scan detects a reverted specifier
 * (revert proof).
 * Delete together with the bridges in Stage 5.
 * Later finish passes rewired more through one-leaf split doors: AB#3801 (FirstTimeDashboard, ProfileFillModal, ClientLayout,
 * TicketDetailModal) and AB#3807 (the four support-history files reach the chat/ticket client through b2c/support-chat/doors/chatbotApi
 * instead of the old '@/api/chatbotApi' bridge).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
const ROOT = join(SRC, "modules/b2c/dashboard");

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const rel = (p: string) => relative(ROOT, p).split(sep).join("/");
const specifiers = (src: string) =>
  [...src.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)["']([^"']+)["']/g)].map((m) => m[1]);
const LEGACY = /^@\/(api|lib|utils|hooks|contexts|components|app|types)\//;
const legacyOf = (src: string) => specifiers(src).filter((s) => LEGACY.test(s));
const files = walk(ROOT).filter((f) => /\.(ts|tsx)$/.test(f));

// legacy specifiers that remain, per file (homes missing, barrel-only homes that grow pages, frozen, or owner hold)
const REMAINING: Record<string, string[]> = {
  "dashboardApi.ts": ["@/lib/http"],
  "insightsApi.ts": ["@/lib/http"],
  "DashboardContext.tsx": ["@/api/quotaApi"], // frozen (credits)
  "components/FirstTimeDashboard.tsx": [
    // session code (resumeNavMemory; develop2 sync AB#3660), moved by the session step (AB#3806 rewired the context relatively)
    "@/lib/resumeNavMemory",
  ],
  // AB#3807: support-history reaches the chat/ticket client through b2c/support-chat/doors/chatbotApi; ticketCategories waits for the
  // support-chat finish
  "components/support-history/MyTicketsSection.tsx": ["@/lib/ticketCategories"],
  "components/support-history/TicketBadges.tsx": ["@/lib/ticketCategories"],
  "components/support-history/TicketDetailModal.tsx": ["@/lib/ticketCategories"],
  "components/support-history/ticketView.ts": ["@/lib/ticketCategories"],
};

describe("b2c/dashboard import rewire (AB#3634)", () => {
  it("the old types path is a bridge to the module's own dashboard.types", () => {
    const bridge = readFileSync(join(SRC, "types/dashboard.types.ts"), "utf8");
    expect(bridge).toContain("@/modules/b2c/dashboard/dashboard.types");
  });

  it("the rewired files import dashboard.types relatively", () => {
    expect(specifiers(readFileSync(join(ROOT, "dashboardApi.ts"), "utf8"))).toContain("./dashboard.types");
    expect(specifiers(readFileSync(join(ROOT, "components/FirstTimeDashboard.tsx"), "utf8"))).toContain("../dashboard.types");
    expect(specifiers(readFileSync(join(ROOT, "DashboardContext.tsx"), "utf8"))).toContain("./dashboard.types"); // AB#3806
    for (const f of files) {
      expect(specifiers(readFileSync(f, "utf8")), rel(f)).not.toContain("@/types/dashboard.types");
    }
  });

  it("the remaining legacy imports are exactly the listed ones (shrink only)", () => {
    const actual: Record<string, string[]> = {};
    for (const f of files) {
      const l = legacyOf(readFileSync(f, "utf8"));
      if (l.length) actual[rel(f)] = l.sort();
    }
    const expected = Object.fromEntries(Object.entries(REMAINING).map(([k, v]) => [k, [...v].sort()]));
    expect(actual).toEqual(expected);
  });

  it("the finish AB#3801 doors are used (one-leaf split doors, never an index front door)", () => {
    const m = "@/modules/";
    const expected: Record<string, string[]> = {
      "components/FirstTimeDashboard.tsx": [
        `${m}candidate-features/profile/doors/useResumeProfileFill`, `${m}candidate-features/ats/doors/resumeatsapi`,
        `${m}candidate-features/ats/doors/TargetRolePrompt`, `${m}foundation/utils/doors/apiErrorCode`,
        `${m}candidate-features/resume-core/doors/targetRole`, `${m}foundation/ui/doors/EnterpriseNavIcons`],
      "components/ProfileFillModal.tsx": [`${m}candidate-features/profile/doors/useResumeProfileFill`],
      "components/ClientLayout.tsx": [`${m}foundation/shell/doors/Footer`],
      "components/support-history/TicketDetailModal.tsx": [`${m}b2c/support-chat/doors/TicketAttachmentLink`],
    };
    for (const [f, want] of Object.entries(expected)) {
      const got = specifiers(readFileSync(join(ROOT, f), "utf8"));
      for (const w of want) expect(got, `${f} ${w}`).toContain(w);
    }
  });

  it("revert proof: the scan flags a reverted specifier", () => {
    const typesReverted = readFileSync(join(ROOT, "dashboardApi.ts"), "utf8").replace("./dashboard.types", "@/types/dashboard.types");
    expect(legacyOf(typesReverted)).toContain("@/types/dashboard.types");
  });
});
