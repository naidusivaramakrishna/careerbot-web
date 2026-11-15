/**
 * Stage 3 move P2a-2 (AB#3269): 20 feature-free UI files moved from
 * src/components/{ui,icons,common}, src/components/*.tsx and
 * src/app/institution/_components/{tokens,Typography} to src/modules/foundation/ui.
 * Each old path is a bridge that re-exports the moved file ('use client' files
 * use named re-exports, because Next.js rejects `export *` in a client file).
 * This test proves, for every file:
 *  - the old path exposes exactly the runtime export names the file had before
 *    the move (EXPECTED, taken from the files at 8736d585);
 *  - every value is the very same object as in the front door (index.ts), so the
 *    moved module is evaluated once (no double load), whichever path loads first
 *    (cold new-path-first and old-path-first cases, with vi.resetModules);
 *  - exported TYPES are the same through the old path (compile-time checks below,
 *    verified by tsc; types are erased at runtime).
 * It reaches the module only through its front door (no deep import).
 * Delete together with the bridges in Stage 5.
 */
import { describe, expect, it, vi } from "vitest";

import type * as Ui from "@/modules/foundation/ui";
import type { AlertProps } from "@/components/ui/Alert";
import type { BadgeProps } from "@/components/ui/Badge";
import type { ButtonProps } from "@/components/ui/Button";
import type { SkeletonProps } from "@/components/ui/Skeleton";
import type { EnterpriseIconProps, EnterpriseNavIcon } from "@/components/icons/EnterpriseNavIcons";
import type { Tab } from "@/components/common/Tabs";

type Mod = Record<string, unknown>;

// ---- compile-time type parity (old path type === front-door type) ----
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Assert<T extends true> = T;
export type TypeParity = [
  Assert<Equal<AlertProps, Ui.AlertProps>>,
  Assert<Equal<BadgeProps, Ui.BadgeProps>>,
  Assert<Equal<ButtonProps, Ui.ButtonProps>>,
  Assert<Equal<SkeletonProps, Ui.SkeletonProps>>,
  Assert<Equal<EnterpriseIconProps, Ui.EnterpriseIconProps>>,
  Assert<Equal<EnterpriseNavIcon, Ui.EnterpriseNavIcon>>,
  Assert<Equal<Tab, Ui.Tab>>,
];

// ---- runtime: old-path loaders (literal paths so the alias resolves) ----
const OLD: Record<string, () => Promise<Mod>> = {
  Alert: () => import("@/components/ui/Alert"),
  Badge: () => import("@/components/ui/Badge"),
  Button: () => import("@/components/ui/Button"),
  Skeleton: () => import("@/components/ui/Skeleton"),
  EnterpriseNavIcons: () => import("@/components/icons/EnterpriseNavIcons"),
  SidebarIcons: () => import("@/components/icons/SidebarIcons"),
  AutoPaginator: () => import("@/components/common/AutoPaginator"),
  CustomDropdown: () => import("@/components/common/CustomDropdown"),
  LoadingSpinner: () => import("@/components/common/LoadingSpinner"),
  Modal: () => import("@/components/common/Modal"),
  MultiSelectAutocomplete: () => import("@/components/common/MultiSelectAutocomplete"),
  SafeHTML: () => import("@/components/common/SafeHTML"),
  SkeletonLoader: () => import("@/components/common/SkeletonLoader"),
  Switch: () => import("@/components/common/Switch"),
  Tabs: () => import("@/components/common/Tabs"),
  ErrorBoundary: () => import("@/components/ErrorBoundary"),
  ErrorPopupModal: () => import("@/components/ErrorPopupModal"),
  SearchableCombobox: () => import("@/components/SearchableCombobox"),
  tokens: () => import("@/app/institution/_components/tokens"),
  Typography: () => import("@/app/institution/_components/Typography"),
};

// Runtime export names of each file before the move. `default` maps to the
// front-door alias in DEFAULT_ALIAS.
const EXPECTED: Record<string, string[]> = {
  Alert: ["Alert", "AlertDescription"],
  Badge: ["Badge"],
  Button: ["Button"],
  Skeleton: ["Skeleton", "SkeletonButton", "SkeletonCard", "SkeletonText"],
  EnterpriseNavIcons: [
    "EnterpriseAiActionIcon", "EnterpriseApplicationTrackerIcon", "EnterpriseAtsScanIcon",
    "EnterpriseBillingHistoryIcon", "EnterpriseChevronRightIcon", "EnterpriseCommunicationIcon",
    "EnterpriseCoverLetterIcon", "EnterpriseDashboardIcon", "EnterpriseInterviewPrepIcon",
    "EnterpriseJobMatchIcon", "EnterpriseJobsIcon", "EnterpriseNotesIcon",
    "EnterpriseNotificationIcon", "EnterprisePlanIcon", "EnterpriseProfileIcon",
    "EnterpriseResumeIcon", "EnterpriseSubscriptionIcon", "EnterpriseSystemNotificationIcon",
    "EnterpriseUpgradeIcon",
  ],
  SidebarIcons: [
    "SidebarAtsScanIcon", "SidebarCodingIcon", "SidebarCommunicationIcon", "SidebarCoverLetterIcon",
    "SidebarJobMatchIcon", "SidebarJobsIcon", "SidebarMockInterviewIcon", "SidebarMockTestIcon",
    "SidebarNotesIcon", "SidebarResumeIcon", "SidebarTemplatesIcon", "SidebarTrackerIcon",
  ],
  AutoPaginator: ["default"],
  CustomDropdown: ["default"],
  LoadingSpinner: ["LoadingSpinner"],
  Modal: ["default"],
  MultiSelectAutocomplete: ["default"],
  SafeHTML: ["default"],
  SkeletonLoader: ["CheckoutSkeleton", "PricingCardSkeleton", "SkeletonLoader", "SubscriptionSkeleton"],
  Switch: ["default"],
  Tabs: ["default"],
  ErrorBoundary: ["default"],
  ErrorPopupModal: ["default"],
  SearchableCombobox: ["SearchableCombobox"],
  tokens: ["BRAND", "CARD", "FOCUS_RING", "INK", "LINE", "SURFACE", "TABULAR", "TRANSITION"],
  Typography: ["Body", "Caption", "MicroLabel", "PageHeader", "PageTitle", "SectionTitle"],
};

const DEFAULT_ALIAS: Record<string, string> = {
  AutoPaginator: "AutoPaginator",
  CustomDropdown: "Dropdown",
  Modal: "Modal",
  MultiSelectAutocomplete: "MultiSelectAutocomplete",
  SafeHTML: "SafeHTML",
  Switch: "Switch",
  Tabs: "Tabs",
  ErrorBoundary: "ErrorBoundary",
  ErrorPopupModal: "ErrorPopupModal",
};

const loadIndex = () => import("@/modules/foundation/ui") as Promise<Mod>;
const frontName = (file: string, key: string) => (key === "default" ? DEFAULT_ALIAS[file] : key);
const NAMES = Object.keys(OLD);

describe("foundation/ui bridges (AB#3269)", () => {
  it.each(NAMES)("%s: old path exposes exactly the pre-move export names", async (name) => {
    const oldMod = await OLD[name]();
    expect(Object.keys(oldMod).sort()).toEqual([...EXPECTED[name]].sort());
  });

  it.each(NAMES)("%s: cold, NEW path (front door) first, then old path - same identities", async (name) => {
    vi.resetModules();
    const ui = await loadIndex();
    const oldMod = await OLD[name]();
    for (const k of EXPECTED[name]) {
      expect(ui[frontName(name, k)]).toBeDefined();
      expect(oldMod[k]).toBe(ui[frontName(name, k)]);
    }
  });

  it.each(NAMES)("%s: cold, OLD path first, then front door - same identities", async (name) => {
    vi.resetModules();
    const oldMod = await OLD[name]();
    const ui = await loadIndex();
    for (const k of EXPECTED[name]) {
      expect(oldMod[k]).toBe(ui[frontName(name, k)]);
    }
  });

  it("the front door exposes exactly the moved names (no extra, no missing)", async () => {
    const ui = await loadIndex();
    const expected = NAMES.flatMap((n) => EXPECTED[n].map((k) => frontName(n, k)));
    expect(Object.keys(ui).sort()).toEqual([...new Set(expected)].sort());
  });
});
