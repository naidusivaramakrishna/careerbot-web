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
 * still closes the dialog. Delete together with the bridges in Stage 5. Stage 5 D3b (AB#3977) deleted the 4 component bridges (CoverLetterStatusPill,
 * FailureCard, WarningBanner, DeleteConfirmModal): they are no longer loaded; their rows check the moved leaf and read the bridge text from git history.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as oldDashboardShell from "@/app/_wiring/CoverLetterShell"; // the shell's old-path bridge became this app-layer wiring file in Stage 5 (AB#4010): it stands in
import * as oldDetailPanel from "@/modules/b2c/cover-letter/components/CoverLetterDetailPanel"; // the 2 components/cover-letter bridges were deleted in Stage 5 D6a (AB#3994): the leaf stands in
import * as oldSidebar from "@/modules/b2c/cover-letter/components/CoverLetterSidebar";
import * as oldUseCoverLetter from "@/modules/b2c/cover-letter/hooks/useCoverLetter";
import type { UseCoverLetterResult as OldUseCoverLetterResult } from "@/modules/b2c/cover-letter/hooks/useCoverLetter";
import * as oldUseCoverLetterList from "@/modules/b2c/cover-letter/hooks/useCoverLetterList";
import type { UseCoverLetterListResult as OldUseCoverLetterListResult } from "@/modules/b2c/cover-letter/hooks/useCoverLetterList";
import * as oldUseCoverLetterTemplates from "@/modules/b2c/cover-letter/hooks/useCoverLetterTemplates";
import type { UseCoverLetterTemplatesResult as OldUseCoverLetterTemplatesResult } from "@/modules/b2c/cover-letter/hooks/useCoverLetterTemplates";
import * as oldUseDefaultResume from "@/modules/b2c/cover-letter/hooks/useDefaultCoverLetterResume";
import type { UseDefaultCoverLetterResumeResult as OldUseDefaultResumeResult } from "@/modules/b2c/cover-letter/hooks/useDefaultCoverLetterResume";
import * as oldUseDefaultTemplate from "@/modules/b2c/cover-letter/hooks/useDefaultCoverLetterTemplate";
import * as oldUseDelete from "@/modules/b2c/cover-letter/hooks/useDeleteCoverLetter";
import type {
  UseDeleteCoverLetterOptions as OldUseDeleteOptions,
  UseDeleteCoverLetterResult as OldUseDeleteResult,
} from "@/modules/b2c/cover-letter/hooks/useDeleteCoverLetter";
import * as oldUseDownload from "@/modules/b2c/cover-letter/hooks/useDownloadCoverLetter";
import type {
  UseDownloadCoverLetterOptions as OldUseDownloadOptions,
  UseDownloadCoverLetterResult as OldUseDownloadResult,
} from "@/modules/b2c/cover-letter/hooks/useDownloadCoverLetter";
import * as oldUseGenerate from "@/modules/b2c/cover-letter/hooks/useGenerateCoverLetter";
import type {
  GenerateAttempt as OldGenerateAttempt,
  UseGenerateCoverLetterOptions as OldUseGenerateOptions,
  UseGenerateCoverLetterResult as OldUseGenerateResult,
} from "@/modules/b2c/cover-letter/hooks/useGenerateCoverLetter";
import * as oldUseUpdate from "@/modules/b2c/cover-letter/hooks/useUpdateCoverLetter";
import type {
  UseUpdateCoverLetterOptions as OldUseUpdateOptions,
  UseUpdateCoverLetterResult as OldUseUpdateResult,
} from "@/modules/b2c/cover-letter/hooks/useUpdateCoverLetter";
import * as oldNavCache from "@/modules/b2c/cover-letter/coverLetterNavigationCache";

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
import type { CoverLetterResponse } from "@/modules/b2c/cover-letter/types/coverLetter";

import { REGISTRATION_LINES } from "./appShellCollegeSlotsAB3893";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3418";
const USE_CLIENT = /^["']use client["'];/;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/cover-letter['"]/;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
// the bridge text: a bridge deleted in Stage 5 is read from git history, the others from the work tree
const bridgeText = (p: string) => (isStage5Deleted(`src/${p}`) ? stage5DeletedText(`src/${p}`) : read(p));
const CLC = pathOf("app", "cover-letter", "_components");
const H = pathOf("hooks"); // the 9 hook bridges were deleted in Stage 5 D5b (AB#3986)
const spec = (leaf: string) => `@/modules/b2c/cover-letter/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/cover-letter/${leaf} - delete in Stage 5`;

// [old path under src/ (built at runtime when deleted), old module (null: deleted in D3b), new leaf module, runtime names at base, leaf under src/modules/b2c/cover-letter/,
//  type-only names at base, front-door name of the default export (null = not published in the front door)]
const ITEMS: Array<[string, Mod | null, Mod, string[], string, string[], string | null]> = [
  [`${CLC}/CoverLetterStatusPill.tsx`, null, newStatusPill as Mod, ["default"],
    "components/CoverLetterStatusPill.tsx", ["CoverLetterStatusPillProps"], "CoverLetterStatusPill"],
  [`${CLC}/FailureCard.tsx`, null, newFailureCard as Mod, ["default"],
    "components/FailureCard.tsx", ["FailureCardProps"], "FailureCard"],
  [`${CLC}/WarningBanner.tsx`, null, newWarningBanner as Mod, ["default"],
    "components/WarningBanner.tsx", ["WarningBannerProps"], "WarningBanner"],
  [`${CLC}/DeleteConfirmModal.tsx`, null, newDeleteConfirmModal as Mod, ["default"],
    "components/DeleteConfirmModal.tsx", ["DeleteConfirmModalProps"], "DeleteConfirmModal"],
  [`${CLC}/CoverLetterDashboardShell.tsx`, oldDashboardShell as Mod, newDashboardShell as Mod, ["default"], // bridge deleted in Stage 5 app wiring (AB#4010)
    "components/CoverLetterDashboardShell.tsx", [], null],
  [`${pathOf("components")}/cover-letter/CoverLetterDetailPanel.tsx`, oldDetailPanel as Mod, newDetailPanel as Mod, ["default"],
    "components/CoverLetterDetailPanel.tsx", [], null],
  [`${pathOf("components")}/cover-letter/CoverLetterSidebar.tsx`, oldSidebar as Mod, newSidebar as Mod, ["default"],
    "components/CoverLetterSidebar.tsx", [], "CoverLetterSidebar"],
  [`${H}/useCoverLetter.ts`, oldUseCoverLetter as Mod, newUseCoverLetter as Mod, ["useCoverLetter"],
    `${H}/useCoverLetter.ts`, ["UseCoverLetterResult"], null],
  [`${H}/useCoverLetterList.ts`, oldUseCoverLetterList as Mod, newUseCoverLetterList as Mod, ["useCoverLetterList"],
    `${H}/useCoverLetterList.ts`, ["UseCoverLetterListResult"], null],
  [`${H}/useCoverLetterTemplates.ts`, oldUseCoverLetterTemplates as Mod, newUseCoverLetterTemplates as Mod,
    ["FALLBACK_COVER_LETTER_TEMPLATES", "useCoverLetterTemplates"], `${H}/useCoverLetterTemplates.ts`, ["UseCoverLetterTemplatesResult"], null],
  [`${H}/useDefaultCoverLetterResume.ts`, oldUseDefaultResume as Mod, newUseDefaultResume as Mod, ["useDefaultCoverLetterResume"],
    `${H}/useDefaultCoverLetterResume.ts`, ["UseDefaultCoverLetterResumeResult"], null],
  [`${H}/useDefaultCoverLetterTemplate.ts`, oldUseDefaultTemplate as Mod, newUseDefaultTemplate as Mod, ["useDefaultCoverLetterTemplate"],
    `${H}/useDefaultCoverLetterTemplate.ts`, [], null],
  [`${H}/useDeleteCoverLetter.ts`, oldUseDelete as Mod, newUseDelete as Mod, ["useDeleteCoverLetter"],
    `${H}/useDeleteCoverLetter.ts`, ["UseDeleteCoverLetterOptions", "UseDeleteCoverLetterResult"], null],
  [`${H}/useDownloadCoverLetter.ts`, oldUseDownload as Mod, newUseDownload as Mod, ["useDownloadCoverLetter"],
    `${H}/useDownloadCoverLetter.ts`, ["UseDownloadCoverLetterOptions", "UseDownloadCoverLetterResult"], null],
  [`${H}/useGenerateCoverLetter.ts`, oldUseGenerate as Mod, newUseGenerate as Mod, ["useGenerateCoverLetter"],
    `${H}/useGenerateCoverLetter.ts`, ["GenerateAttempt", "UseGenerateCoverLetterOptions", "UseGenerateCoverLetterResult"], null],
  [`${H}/useUpdateCoverLetter.ts`, oldUseUpdate as Mod, newUseUpdate as Mod, ["useUpdateCoverLetter"],
    `${H}/useUpdateCoverLetter.ts`, ["UseUpdateCoverLetterOptions", "UseUpdateCoverLetterResult"], null],
  [`${pathOf("lib")}/coverLetterNavigationCache.ts`, oldNavCache as Mod, newNavCache as Mod,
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
  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base (a deleted bridge: the moved leaf does)", (p, oldMod, newMod, expected) => {
    if (oldMod === null) expect(isStage5Deleted(`src/${p}`)).toBe(true);
    else expect(names(oldMod)).toEqual([...expected].sort());
    expect(names(newMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_p, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(newMod[k]).toBeDefined();
      if (oldMod !== null) expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: front-door publication is exactly as planned", (_p, _o, newMod, expected, _l, _t, doorName) => {
    const door = coverLetter as Mod;
    if (expected.includes("default")) {
      if (doorName) expect(door[doorName]).toBe(newMod.default);
      else expect(Object.values(door)).not.toContain(newMod.default);
    } else {
      for (const k of expected) expect(door[k]).toBeUndefined();
    }
  });

  it.each(ITEMS)(
    "%s: the bridge has the marker, keeps the directive, names each export and points at its own leaf",
    (oldPath, _o, _n, expected, leaf, types) => {
      const src = bridgeText(oldPath);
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
    // the 4 component bridges are deleted (Stage 5 D3b): the moved leaf still exports the props types the bridges named
    expectTypeOf<CoverLetterStatusPillProps>().not.toBeAny();
    expectTypeOf<FailureCardProps>().not.toBeAny();
    expectTypeOf<WarningBannerProps>().not.toBeAny();
    expectTypeOf<DeleteConfirmModalProps>().not.toBeAny();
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

  it("DeleteConfirmModal: Escape on the document calls onCancel", () => {
    const onCancel = vi.fn();
    const Modal = newDeleteConfirmModal.default;
    const { unmount } = render(
      <Modal open item={null} isDeleting={false} onCancel={onCancel} onConfirm={vi.fn()} />,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    unmount();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("FailureCard renders the failure heading", () => {
    const Card = newFailureCard.default;
    render(<Card letter={letter()} />);
    expect(screen.getByText("No draft could be made")).toBeInTheDocument();
  });
});
