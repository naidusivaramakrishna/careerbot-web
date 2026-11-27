/**
 * Stage 3 finish-2 (AB#3418): 17 used b2c/cover-letter leftovers moved into src/modules/b2c/cover-letter/:
 * - app/cover-letter/_components/{CoverLetterStatusPill,FailureCard,WarningBanner,DeleteConfirmModal,CoverLetterDashboardShell}.tsx
 *   and components/cover-letter/{CoverLetterDetailPanel,CoverLetterSidebar}.tsx -> components/
 * - the 9 cover-letter hooks (hooks/use*CoverLetter*.ts) -> hooks/
 * - lib/coverLetterNavigationCache.ts -> coverLetterNavigationCache.ts
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes exactly the
 * runtime export names the file had before the move, that every value is the very same object as the moved leaf's (and the
 * front door's where published), that each bridge keeps the directive of its moved file, names each export (no `export *` in a
 * "use client" module) and points at its own leaf, that the type-only names are unchanged (expectTypeOf, enforced by tsc), that
 * the in-memory navigation cache is one instance behind the bridge (and not published in the front door), and that DeleteConfirmModal's document keydown listener
 * still closes the dialog. Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import * as oldDashboardShell from "@/app/cover-letter/_components/CoverLetterDashboardShell";
import * as oldDeleteConfirmModal from "@/app/cover-letter/_components/DeleteConfirmModal";
import type { DeleteConfirmModalProps as OldDeleteConfirmModalProps } from "@/app/cover-letter/_components/DeleteConfirmModal";
import * as oldFailureCard from "@/app/cover-letter/_components/FailureCard";
import type { FailureCardProps as OldFailureCardProps } from "@/app/cover-letter/_components/FailureCard";
import * as oldStatusPill from "@/app/cover-letter/_components/CoverLetterStatusPill";
import type { CoverLetterStatusPillProps as OldStatusPillProps } from "@/app/cover-letter/_components/CoverLetterStatusPill";
import * as oldWarningBanner from "@/app/cover-letter/_components/WarningBanner";
import type { WarningBannerProps as OldWarningBannerProps } from "@/app/cover-letter/_components/WarningBanner";
import * as oldDetailPanel from "@/components/cover-letter/CoverLetterDetailPanel";
import * as oldSidebar from "@/components/cover-letter/CoverLetterSidebar";
import * as oldUseCoverLetter from "@/hooks/useCoverLetter";
import type { UseCoverLetterResult as OldUseCoverLetterResult } from "@/hooks/useCoverLetter";
import * as oldUseCoverLetterList from "@/hooks/useCoverLetterList";
import type { UseCoverLetterListResult as OldUseCoverLetterListResult } from "@/hooks/useCoverLetterList";
import * as oldUseCoverLetterTemplates from "@/hooks/useCoverLetterTemplates";
import type { UseCoverLetterTemplatesResult as OldUseCoverLetterTemplatesResult } from "@/hooks/useCoverLetterTemplates";
import * as oldUseDefaultResume from "@/hooks/useDefaultCoverLetterResume";
import type { UseDefaultCoverLetterResumeResult as OldUseDefaultResumeResult } from "@/hooks/useDefaultCoverLetterResume";
import * as oldUseDefaultTemplate from "@/hooks/useDefaultCoverLetterTemplate";
import * as oldUseDelete from "@/hooks/useDeleteCoverLetter";
import type {
  UseDeleteCoverLetterOptions as OldUseDeleteOptions,
  UseDeleteCoverLetterResult as OldUseDeleteResult,
} from "@/hooks/useDeleteCoverLetter";
import * as oldUseDownload from "@/hooks/useDownloadCoverLetter";
import type {
  UseDownloadCoverLetterOptions as OldUseDownloadOptions,
  UseDownloadCoverLetterResult as OldUseDownloadResult,
} from "@/hooks/useDownloadCoverLetter";
import * as oldUseGenerate from "@/hooks/useGenerateCoverLetter";
import type {
  GenerateAttempt as OldGenerateAttempt,
  UseGenerateCoverLetterOptions as OldUseGenerateOptions,
  UseGenerateCoverLetterResult as OldUseGenerateResult,
} from "@/hooks/useGenerateCoverLetter";
import * as oldUseUpdate from "@/hooks/useUpdateCoverLetter";
import type {
  UseUpdateCoverLetterOptions as OldUseUpdateOptions,
  UseUpdateCoverLetterResult as OldUseUpdateResult,
} from "@/hooks/useUpdateCoverLetter";
import * as oldNavCache from "@/lib/coverLetterNavigationCache";

import * as coverLetter from "@/modules/b2c/cover-letter";
import * as newDashboardShell from "@/modules/b2c/cover-letter/components/CoverLetterDashboardShell";
import * as newDetailPanel from "@/modules/b2c/cover-letter/components/CoverLetterDetailPanel";
import * as newSidebar from "@/modules/b2c/cover-letter/components/CoverLetterSidebar";
import * as newStatusPill from "@/modules/b2c/cover-letter/components/CoverLetterStatusPill";
import type { CoverLetterStatusPillProps } from "@/modules/b2c/cover-letter/components/CoverLetterStatusPill";
import * as newDeleteConfirmModal from "@/modules/b2c/cover-letter/components/DeleteConfirmModal";
import type { DeleteConfirmModalProps } from "@/modules/b2c/cover-letter/components/DeleteConfirmModal";
import * as newFailureCard from "@/modules/b2c/cover-letter/components/FailureCard";
import type { FailureCardProps } from "@/modules/b2c/cover-letter/components/FailureCard";
import * as newWarningBanner from "@/modules/b2c/cover-letter/components/WarningBanner";
import type { WarningBannerProps } from "@/modules/b2c/cover-letter/components/WarningBanner";
import * as newNavCache from "@/modules/b2c/cover-letter/coverLetterNavigationCache";
import * as newUseCoverLetter from "@/modules/b2c/cover-letter/hooks/useCoverLetter";
import type { UseCoverLetterResult } from "@/modules/b2c/cover-letter/hooks/useCoverLetter";
import * as newUseCoverLetterList from "@/modules/b2c/cover-letter/hooks/useCoverLetterList";
import type { UseCoverLetterListResult } from "@/modules/b2c/cover-letter/hooks/useCoverLetterList";
import * as newUseCoverLetterTemplates from "@/modules/b2c/cover-letter/hooks/useCoverLetterTemplates";
import type { UseCoverLetterTemplatesResult } from "@/modules/b2c/cover-letter/hooks/useCoverLetterTemplates";
import * as newUseDefaultResume from "@/modules/b2c/cover-letter/hooks/useDefaultCoverLetterResume";
import type { UseDefaultCoverLetterResumeResult } from "@/modules/b2c/cover-letter/hooks/useDefaultCoverLetterResume";
import * as newUseDefaultTemplate from "@/modules/b2c/cover-letter/hooks/useDefaultCoverLetterTemplate";
import * as newUseDelete from "@/modules/b2c/cover-letter/hooks/useDeleteCoverLetter";
import type {
  UseDeleteCoverLetterOptions,
  UseDeleteCoverLetterResult,
} from "@/modules/b2c/cover-letter/hooks/useDeleteCoverLetter";
import * as newUseDownload from "@/modules/b2c/cover-letter/hooks/useDownloadCoverLetter";
import type {
  UseDownloadCoverLetterOptions,
  UseDownloadCoverLetterResult,
} from "@/modules/b2c/cover-letter/hooks/useDownloadCoverLetter";
import * as newUseGenerate from "@/modules/b2c/cover-letter/hooks/useGenerateCoverLetter";
import type {
  GenerateAttempt,
  UseGenerateCoverLetterOptions,
  UseGenerateCoverLetterResult,
} from "@/modules/b2c/cover-letter/hooks/useGenerateCoverLetter";
import * as newUseUpdate from "@/modules/b2c/cover-letter/hooks/useUpdateCoverLetter";
import type {
  UseUpdateCoverLetterOptions,
  UseUpdateCoverLetterResult,
} from "@/modules/b2c/cover-letter/hooks/useUpdateCoverLetter";
import type { CoverLetterResponse } from "@/types/coverLetter";

import { REGISTRATION_LINES } from "./appShellCollegeSlotsAB3893";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3418";
const USE_CLIENT = /^["']use client["'];/;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/cover-letter['"]/;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/b2c/cover-letter/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/cover-letter/${leaf} - delete in Stage 5`;

// [old path under src/, old module, new leaf module, runtime names at base, leaf under src/modules/b2c/cover-letter/,
//  type-only names at base, front-door name of the default export (null = not published in the front door)]
const ITEMS: Array<[string, Mod, Mod, string[], string, string[], string | null]> = [
  ["app/cover-letter/_components/CoverLetterStatusPill.tsx", oldStatusPill as Mod, newStatusPill as Mod, ["default"],
    "components/CoverLetterStatusPill.tsx", ["CoverLetterStatusPillProps"], "CoverLetterStatusPill"],
  ["app/cover-letter/_components/FailureCard.tsx", oldFailureCard as Mod, newFailureCard as Mod, ["default"],
    "components/FailureCard.tsx", ["FailureCardProps"], "FailureCard"],
  ["app/cover-letter/_components/WarningBanner.tsx", oldWarningBanner as Mod, newWarningBanner as Mod, ["default"],
    "components/WarningBanner.tsx", ["WarningBannerProps"], "WarningBanner"],
  ["app/cover-letter/_components/DeleteConfirmModal.tsx", oldDeleteConfirmModal as Mod, newDeleteConfirmModal as Mod, ["default"],
    "components/DeleteConfirmModal.tsx", ["DeleteConfirmModalProps"], "DeleteConfirmModal"],
  ["app/cover-letter/_components/CoverLetterDashboardShell.tsx", oldDashboardShell as Mod, newDashboardShell as Mod, ["default"],
    "components/CoverLetterDashboardShell.tsx", [], null],
  ["components/cover-letter/CoverLetterDetailPanel.tsx", oldDetailPanel as Mod, newDetailPanel as Mod, ["default"],
    "components/CoverLetterDetailPanel.tsx", [], null],
  ["components/cover-letter/CoverLetterSidebar.tsx", oldSidebar as Mod, newSidebar as Mod, ["default"],
    "components/CoverLetterSidebar.tsx", [], "CoverLetterSidebar"],
  ["hooks/useCoverLetter.ts", oldUseCoverLetter as Mod, newUseCoverLetter as Mod, ["useCoverLetter"],
    "hooks/useCoverLetter.ts", ["UseCoverLetterResult"], null],
  ["hooks/useCoverLetterList.ts", oldUseCoverLetterList as Mod, newUseCoverLetterList as Mod, ["useCoverLetterList"],
    "hooks/useCoverLetterList.ts", ["UseCoverLetterListResult"], null],
  ["hooks/useCoverLetterTemplates.ts", oldUseCoverLetterTemplates as Mod, newUseCoverLetterTemplates as Mod,
    ["FALLBACK_COVER_LETTER_TEMPLATES", "useCoverLetterTemplates"], "hooks/useCoverLetterTemplates.ts", ["UseCoverLetterTemplatesResult"], null],
  ["hooks/useDefaultCoverLetterResume.ts", oldUseDefaultResume as Mod, newUseDefaultResume as Mod, ["useDefaultCoverLetterResume"],
    "hooks/useDefaultCoverLetterResume.ts", ["UseDefaultCoverLetterResumeResult"], null],
  ["hooks/useDefaultCoverLetterTemplate.ts", oldUseDefaultTemplate as Mod, newUseDefaultTemplate as Mod, ["useDefaultCoverLetterTemplate"],
    "hooks/useDefaultCoverLetterTemplate.ts", [], null],
  ["hooks/useDeleteCoverLetter.ts", oldUseDelete as Mod, newUseDelete as Mod, ["useDeleteCoverLetter"],
    "hooks/useDeleteCoverLetter.ts", ["UseDeleteCoverLetterOptions", "UseDeleteCoverLetterResult"], null],
  ["hooks/useDownloadCoverLetter.ts", oldUseDownload as Mod, newUseDownload as Mod, ["useDownloadCoverLetter"],
    "hooks/useDownloadCoverLetter.ts", ["UseDownloadCoverLetterOptions", "UseDownloadCoverLetterResult"], null],
  ["hooks/useGenerateCoverLetter.ts", oldUseGenerate as Mod, newUseGenerate as Mod, ["useGenerateCoverLetter"],
    "hooks/useGenerateCoverLetter.ts", ["GenerateAttempt", "UseGenerateCoverLetterOptions", "UseGenerateCoverLetterResult"], null],
  ["hooks/useUpdateCoverLetter.ts", oldUseUpdate as Mod, newUseUpdate as Mod, ["useUpdateCoverLetter"],
    "hooks/useUpdateCoverLetter.ts", ["UseUpdateCoverLetterOptions", "UseUpdateCoverLetterResult"], null],
  ["lib/coverLetterNavigationCache.ts", oldNavCache as Mod, newNavCache as Mod,
    ["cacheGeneratedCoverLetter", "clearCachedGeneratedCoverLetter", "getCachedGeneratedCoverLetter"],
    "coverLetterNavigationCache.ts", [], null],
];

// names the front door gained in this move, derived from the table (default exports with a front-door name)
const DOOR_ADDED = ITEMS.flatMap(([, , , , , , doorName]) => (doorName ? [doorName] : [])).sort();

const letter = (over: Partial<CoverLetterResponse> = {}): CoverLetterResponse =>
  ({
    letter_id: "cl-finish2",
    created_at: "2026-11-19T00:00:00Z",
    status: "failed",
    cover_letter: null,
    plain_text: null,
    generation_status: {},
    jd_match_matrix: [],
    grounding: {},
    metadata: {},
    warnings: [],
    reason: null,
    cache_source: "fresh",
    ...over,
  }) as unknown as CoverLetterResponse;

describe("b2c cover-letter finish-2 bridges (AB#3418)", () => {
  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_p, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_p, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: front-door publication is exactly as planned", (_p, oldMod, _n, expected, _l, _t, doorName) => {
    const door = coverLetter as Mod;
    if (expected.includes("default")) {
      if (doorName) expect(door[doorName]).toBe(oldMod.default);
      else expect(Object.values(door)).not.toContain(oldMod.default);
    } else {
      for (const k of expected) expect(door[k]).toBeUndefined();
    }
  });

  it.each(ITEMS)(
    "%s: the bridge has the marker, keeps the directive, names each export and points at its own leaf",
    (oldPath, _o, _n, expected, leaf, types) => {
      const src = read(oldPath);
      const moved = read(`modules/b2c/cover-letter/${leaf}`);
      const lines = src.split(/\r?\n/).filter((l) => l !== "");
      if (USE_CLIENT.test(moved)) {
        const directive = moved.split(/\r?\n/)[0];
        const exportLines = expected.map((n) => `export { ${n} } from '${spec(leaf)}';`);
        if (types.length) exportLines.push(`export type { ${types.join(", ")} } from '${spec(leaf)}';`);
        // AB#3893: the shell's bridge also loads the app-shell college slot registrations, right after the marker
        expect(lines).toEqual([directive, marker(leaf), ...(REGISTRATION_LINES[oldPath] ?? []), ...exportLines]);
        expect(src).not.toMatch(/export \*/);
      } else {
        expect(lines).toEqual([marker(leaf), `export * from '${spec(leaf)}';`]);
      }
      expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    },
  );

  it("every moved file except the navigation cache is a client module (unchanged by the move)", () => {
    const client = ITEMS.filter(([, , , , leaf]) => USE_CLIENT.test(read(`modules/b2c/cover-letter/${leaf}`))).map(([, , , , leaf]) => leaf);
    expect(client).toEqual(ITEMS.map(([, , , , leaf]) => leaf).filter((l) => l !== "coverLetterNavigationCache.ts"));
  });

  it("the front door gained exactly the planned names", () => {
    // the full door name set is pinned in b2cCoverLetterBridges.test.ts; here: the export lines that reach any moved leaf
    // are exactly the planned default re-exports (nothing else of the 17 files is published)
    expect(DOOR_ADDED).toEqual(["CoverLetterSidebar", "CoverLetterStatusPill", "DeleteConfirmModal", "FailureCard", "WarningBanner"]);
    const leafSpecs = ITEMS.map(([, , , , leaf]) => `./${leaf.replace(/\.tsx?$/, "")}`);
    const doorLines = read("modules/b2c/cover-letter/index.ts")
      .split(/\r?\n/)
      .filter((l) => l.startsWith("export ") && leafSpecs.some((sp) => l.includes(`'${sp}'`)));
    const planned = ITEMS.flatMap(([, , , , leaf, , doorName]) =>
      doorName ? [`export { default as ${doorName} } from './${leaf.replace(/\.tsx?$/, "")}';`] : [],
    );
    expect(doorLines).toEqual(planned);
    for (const n of DOOR_ADDED) expect((coverLetter as Mod)[n]).toBeDefined();
  });

  it("the old paths keep the same type-only names (checked by tsc)", () => {
    expectTypeOf<OldStatusPillProps>().toEqualTypeOf<CoverLetterStatusPillProps>();
    expectTypeOf<OldFailureCardProps>().toEqualTypeOf<FailureCardProps>();
    expectTypeOf<OldWarningBannerProps>().toEqualTypeOf<WarningBannerProps>();
    expectTypeOf<OldDeleteConfirmModalProps>().toEqualTypeOf<DeleteConfirmModalProps>();
    expectTypeOf<OldUseCoverLetterResult>().toEqualTypeOf<UseCoverLetterResult>();
    expectTypeOf<OldUseCoverLetterListResult>().toEqualTypeOf<UseCoverLetterListResult>();
    expectTypeOf<OldUseCoverLetterTemplatesResult>().toEqualTypeOf<UseCoverLetterTemplatesResult>();
    expectTypeOf<OldUseDefaultResumeResult>().toEqualTypeOf<UseDefaultCoverLetterResumeResult>();
    expectTypeOf<OldUseDeleteOptions>().toEqualTypeOf<UseDeleteCoverLetterOptions>();
    expectTypeOf<OldUseDeleteResult>().toEqualTypeOf<UseDeleteCoverLetterResult>();
    expectTypeOf<OldUseDownloadOptions>().toEqualTypeOf<UseDownloadCoverLetterOptions>();
    expectTypeOf<OldUseDownloadResult>().toEqualTypeOf<UseDownloadCoverLetterResult>();
    expectTypeOf<OldGenerateAttempt>().toEqualTypeOf<GenerateAttempt>();
    expectTypeOf<OldUseGenerateOptions>().toEqualTypeOf<UseGenerateCoverLetterOptions>();
    expectTypeOf<OldUseGenerateResult>().toEqualTypeOf<UseGenerateCoverLetterResult>();
    expectTypeOf<OldUseUpdateOptions>().toEqualTypeOf<UseUpdateCoverLetterOptions>();
    expectTypeOf<OldUseUpdateResult>().toEqualTypeOf<UseUpdateCoverLetterResult>();
    expect(oldUseCoverLetterTemplates.FALLBACK_COVER_LETTER_TEMPLATES.length).toBeGreaterThan(0);
  });

  it("the navigation cache is one instance behind the bridge (shared Map)", () => {
    const l = letter({ letter_id: "cl-shared", status: "ready_to_review" } as Partial<CoverLetterResponse>);
    try {
      oldNavCache.cacheGeneratedCoverLetter(l);
      expect(newNavCache.getCachedGeneratedCoverLetter("cl-shared")).toBe(l);
      newNavCache.clearCachedGeneratedCoverLetter("cl-shared");
      expect(oldNavCache.getCachedGeneratedCoverLetter("cl-shared")).toBeNull();
      expect(oldNavCache.getCachedGeneratedCoverLetter(null)).toBeNull();
    } finally {
      newNavCache.clearCachedGeneratedCoverLetter("cl-shared");
    }
  });

  it("DeleteConfirmModal via the old path: Escape on the document calls onCancel", () => {
    const onCancel = vi.fn();
    const Modal = oldDeleteConfirmModal.default;
    const { unmount } = render(
      <Modal open item={null} isDeleting={false} onCancel={onCancel} onConfirm={vi.fn()} />,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    unmount();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("FailureCard via the old path renders the failure heading", () => {
    const Card = oldFailureCard.default;
    render(<Card letter={letter()} />);
    expect(screen.getByText("No draft could be made")).toBeInTheDocument();
  });
});
