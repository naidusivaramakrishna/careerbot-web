/**
 * Dashboard refresh signal (AB#3498, owner decision (d) option (b), 2026-11-21).
 *
 * candidate-features/profile used `useDashboard().refreshDashboard` from b2c/dashboard (wall W3). It now uses
 * `useDashboardRefresh()` from foundation/dashboard-refresh, which DashboardProvider fills with the same function.
 * Proves the behaviour is identical:
 *  - inside a provider the hook returns exactly the provider's refreshDashboard (a re-fetch of the summary);
 *  - outside any provider it is a safe no-op (as DASHBOARD_FALLBACK.refreshDashboard was);
 *  - nested providers: the nearest one wins for both hooks;
 *  - a real profile save (SkillsSection add) re-fetches the summary exactly once, after its 300 ms timer and not before;
 *    outside a provider the same save works and fetches nothing;
 *  - a save timer that fires after the tree unmounted still calls the provider's refresh (unchanged behaviour);
 *  - the 9 profile files use the door, none imports @/contexts/DashboardContext any more.
 */
import React from "react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render, renderHook, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DashboardProvider, useDashboard } from "@/modules/b2c/dashboard/DashboardContext"; // the contexts/DashboardContext bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import { useDashboardRefresh } from "@/modules/foundation/dashboard-refresh/doors/dashboardRefresh";
import * as door from "@/modules/foundation/dashboard-refresh/doors/dashboardRefresh";
import * as frontDoor from "@/modules/foundation/dashboard-refresh";
import * as leaf from "@/modules/foundation/dashboard-refresh/DashboardRefreshContext";
import { getDashboardSummary } from "@/modules/b2c/dashboard/dashboardApi"; // the api/dashboardApi bridge was deleted in Stage 5 D6b (AB#3995): the leaf (mocked below) stands in
import type { DashboardSummary } from "@/modules/b2c/dashboard/dashboard.types";

vi.mock("@/modules/b2c/dashboard/dashboardApi", () => ({ getDashboardSummary: vi.fn() }));
vi.mock("@/modules/b2c/billing/quotaApi", () => ({ getQuotaBalance: vi.fn() })); // AB#3869: the leaf (DashboardContext uses its door)
vi.mock("@/modules/foundation/logger/logger", () => {
  const m = { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() };
  return { default: m, logger: m };
});
const mockGetSkills = vi.fn();
vi.mock("@/modules/candidate-features/profile/userApi", () => ({
  getSkills: (...a: unknown[]) => mockGetSkills(...a),
  deleteSkill: vi.fn(),
}));
const mockAddSkillItem = vi.fn();
vi.mock("@/modules/candidate-features/profile/_utils/autoFillHelper", () => ({
  addSkillItem: (...a: unknown[]) => mockAddSkillItem(...a),
}));
vi.mock("@/modules/candidate-features/profile/context/ProfileContext", () => ({
  useProfileContext: () => ({ setProfileData: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/modules/candidate-features/profile/_utils/skillsData", () => ({ suggestedSkills: ["React"] }));

import SkillsSection from "@/modules/candidate-features/profile/_components/SkillsSection";

const mockSummary = vi.mocked(getDashboardSummary);
const summary = { user: { id: "u1" }, plan: { credits_remaining: 5 } } as unknown as DashboardSummary;
const provider = ({ children }: { children: React.ReactNode }) => <DashboardProvider>{children}</DashboardProvider>;
const skillsProps = { tempProfile: { personalInformation: { fullName: "", email: "" }, skills: [] }, setTempProfile: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  mockSummary.mockResolvedValue(summary);
  mockGetSkills.mockResolvedValue([]);
  mockAddSkillItem.mockResolvedValue({ id: "9", name: "Vue" });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("dashboard refresh signal (AB#3498)", () => {
  it("front door, split door and leaf publish the very same context and hook", () => {
    expect(door.useDashboardRefresh).toBe(leaf.useDashboardRefresh);
    expect(door.DashboardRefreshContext).toBe(leaf.DashboardRefreshContext);
    expect(frontDoor.useDashboardRefresh).toBe(leaf.useDashboardRefresh);
    expect(frontDoor.DashboardRefreshContext).toBe(leaf.DashboardRefreshContext);
  });

  it("inside DashboardProvider it is exactly useDashboard().refreshDashboard and re-fetches the summary", async () => {
    const { result } = renderHook(() => ({ signal: useDashboardRefresh(), dash: useDashboard() }), { wrapper: provider });
    await waitFor(() => expect(mockSummary).toHaveBeenCalledTimes(1));
    expect(result.current.signal).toBe(result.current.dash.refreshDashboard);
    await act(async () => { result.current.signal(); });
    expect(mockSummary).toHaveBeenCalledTimes(2);
  });

  it("outside any provider it is a stable no-op (like the old fallback): no throw, no fetch", () => {
    const { result, rerender } = renderHook(() => ({ signal: useDashboardRefresh(), dash: useDashboard() }));
    const first = result.current.signal;
    expect(() => result.current.signal()).not.toThrow();
    expect(() => result.current.dash.refreshDashboard()).not.toThrow();
    rerender();
    expect(result.current.signal).toBe(first);
    expect(mockSummary).not.toHaveBeenCalled();
  });

  it("nested providers: the nearest provider wins, the same one useDashboard sees", async () => {
    const seen: Array<{ signal: () => void; dash: () => void }> = [];
    const Probe = () => {
      const signal = useDashboardRefresh();
      const { refreshDashboard } = useDashboard();
      seen.push({ signal, dash: refreshDashboard });
      return null;
    };
    const OuterProbe = () => {
      const { refreshDashboard } = useDashboard();
      seen.push({ signal: refreshDashboard, dash: refreshDashboard });
      return null;
    };
    render(<DashboardProvider><OuterProbe /><DashboardProvider><Probe /></DashboardProvider></DashboardProvider>);
    await waitFor(() => expect(mockSummary).toHaveBeenCalledTimes(2));
    const outer = seen[0].dash;
    const inner = seen[seen.length - 1];
    expect(inner.signal).toBe(inner.dash);
    expect(inner.signal).not.toBe(outer);
  });

  it("a profile save inside the provider re-fetches once, after its 300 ms timer and not before", async () => {
    render(<DashboardProvider><SkillsSection {...skillsProps} /></DashboardProvider>);
    await waitFor(() => expect(mockSummary).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockGetSkills).toHaveBeenCalled());
    const input = await screen.findByPlaceholderText("Search or type a skill...");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.change(input, { target: { value: "Vue" } });
    await act(async () => { fireEvent.click(screen.getByTestId("add-skill-btn")); });
    expect(mockAddSkillItem).toHaveBeenCalledTimes(1);
    await act(async () => { vi.advanceTimersByTime(299); });
    expect(mockSummary).toHaveBeenCalledTimes(1);
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(mockSummary).toHaveBeenCalledTimes(2);
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(mockSummary).toHaveBeenCalledTimes(2);
  });

  it("the same save outside any provider works and fetches nothing (safe no-op)", async () => {
    render(<SkillsSection {...skillsProps} />);
    await waitFor(() => expect(mockGetSkills).toHaveBeenCalled());
    const input = await screen.findByPlaceholderText("Search or type a skill...");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.change(input, { target: { value: "Vue" } });
    await act(async () => { fireEvent.click(screen.getByTestId("add-skill-btn")); });
    expect(mockAddSkillItem).toHaveBeenCalledTimes(1);
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(mockSummary).not.toHaveBeenCalled();
  });

  it("a save timer that fires after the tree unmounted still calls the provider's refresh (unchanged behaviour)", async () => {
    const { unmount } = render(<DashboardProvider><SkillsSection {...skillsProps} /></DashboardProvider>);
    await waitFor(() => expect(mockSummary).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockGetSkills).toHaveBeenCalled());
    const input = await screen.findByPlaceholderText("Search or type a skill...");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.change(input, { target: { value: "Vue" } });
    await act(async () => { fireEvent.click(screen.getByTestId("add-skill-btn")); });
    unmount();
    await act(async () => { vi.advanceTimersByTime(300); });
    expect(mockSummary).toHaveBeenCalledTimes(2);
  });

  it("the 9 profile files use the refresh door; none imports the dashboard context (old path, b2c/dashboard leaf or door) any more", () => {
    const root = join(process.cwd(), "src/modules/candidate-features/profile");
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []);
    const texts = walk(root).map((f) => [f, readFileSync(f, "utf8")] as const);
    expect(texts.filter(([, t]) => /contexts\/DashboardContext|modules\/b2c\/dashboard|useDashboard\s*\(/.test(t)).map(([f]) => f)).toEqual([]);
    const users = texts.filter(([, t]) => t.includes("const refreshDashboard = useDashboardRefresh();"));
    expect(users).toHaveLength(9);
    for (const [f, t] of users) {
      expect(t, f).toMatch(/import \{ useDashboardRefresh \} from (['"])@\/modules\/foundation\/dashboard-refresh\/doors\/dashboardRefresh\1;/);
    }
  });
});
