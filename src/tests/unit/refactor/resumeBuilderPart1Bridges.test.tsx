/**
 * Stage 3 resume-builder part 1 (AB#3492): 30 used files moved by git mv (byte-identical) into src/modules/candidate-features/resume-builder/:
 * - src/app/(resume)/builder/start/_components/{AddResumeModal,DownloadModal,EmptyState,ResumeThumbnail,SortSelect,UploadResumeModal,
 *   ViewModeSelect,enhancedReadQueue,resumeCompletion} -> start/_components/
 * - src/app/(resume)/builder/creation/_utils/templateStyles.ts, _lib/normalizeResumeData.ts -> creation/_utils, creation/_lib
 * - src/app/(resume)/templates/_components/{CategorySidebar,DomainCard,DomainTemplatesModal}, _utils/{activeTemplateDomain,cataloguePersister,
 *   careerLevel} -> templates/
 * - src/app/browse-templates/_components/CatalogueThumbnail + thumbnails/* (10 + _shared), _data/constants -> browse-templates/
 * Each old path is a bridge that re-exports its own moved leaf. This test proves: every old path exposes exactly the runtime export names
 * the file had before the move and every value is the very same object as the moved leaf's (one enhancedReadBudget, one STYLE_CATALOGUES);
 * each client bridge keeps the directive line of its moved file, names its exports (no `export *` in a client module) and points at its own
 * leaf; exported types are identical at both paths; the moved files keep their relative imports; CatalogueThumbnail and its thumbnails
 * (an import cycle) render the same through the old and the new path; no test mocks an old path the moved files bypass, except the pinned
 * tests that do not load the bypassing file; no product file imports the new leaves directly; the resume-builder front door is unchanged.
 * Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, normalize } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { describe, expect, expectTypeOf, it } from "vitest";

import { undoAB3663 } from "./resumeBuilderRewireAB3663";
import * as oldAddResumeModal from "@/app/(resume)/builder/start/_components/AddResumeModal";
import * as oldDownloadModal from "@/app/(resume)/builder/start/_components/DownloadModal";
import * as oldEmptyState from "@/app/(resume)/builder/start/_components/EmptyState";
import * as oldResumeThumbnail from "@/app/(resume)/builder/start/_components/ResumeThumbnail";
import * as oldSortSelect from "@/app/(resume)/builder/start/_components/SortSelect";
import * as oldUploadResumeModal from "@/app/(resume)/builder/start/_components/UploadResumeModal";
import * as oldViewModeSelect from "@/app/(resume)/builder/start/_components/ViewModeSelect";
import * as oldEnhancedReadQueue from "@/app/(resume)/builder/start/_components/enhancedReadQueue";
import * as oldResumeCompletion from "@/app/(resume)/builder/start/_components/resumeCompletion";
import * as oldTemplateStyles from "@/app/(resume)/builder/creation/_utils/templateStyles";
import * as oldNormalizeResumeData from "@/app/(resume)/builder/creation/_lib/normalizeResumeData";
import * as oldCategorySidebar from "@/app/(resume)/templates/_components/CategorySidebar";
import * as oldDomainCard from "@/app/(resume)/templates/_components/DomainCard";
import * as oldDomainTemplatesModal from "@/app/(resume)/templates/_components/DomainTemplatesModal";
import * as oldActiveTemplateDomain from "@/app/(resume)/templates/_utils/activeTemplateDomain";
import * as oldCataloguePersister from "@/app/(resume)/templates/_utils/cataloguePersister";
import * as oldCareerLevel from "@/app/(resume)/templates/_utils/careerLevel";
import * as oldCatalogueThumbnail from "@/app/browse-templates/_components/CatalogueThumbnail";
import * as oldAetherThumbnail from "@/app/browse-templates/_components/thumbnails/AetherThumbnail";
import * as oldAmberThumbnail from "@/app/browse-templates/_components/thumbnails/AmberThumbnail";
import * as oldCrimsonThumbnail from "@/app/browse-templates/_components/thumbnails/CrimsonThumbnail";
import * as oldEclipseThumbnail from "@/app/browse-templates/_components/thumbnails/EclipseThumbnail";
import * as oldEmberThumbnail from "@/app/browse-templates/_components/thumbnails/EmberThumbnail";
import * as oldForestThumbnail from "@/app/browse-templates/_components/thumbnails/ForestThumbnail";
import * as oldGalaxyThumbnail from "@/app/browse-templates/_components/thumbnails/GalaxyThumbnail";
import * as oldOceanThumbnail from "@/app/browse-templates/_components/thumbnails/OceanThumbnail";
import * as oldPillarThumbnail from "@/app/browse-templates/_components/thumbnails/PillarThumbnail";
import * as oldSlateThumbnail from "@/app/browse-templates/_components/thumbnails/SlateThumbnail";
import * as oldThumbShared from "@/app/browse-templates/_components/thumbnails/_shared";
import * as oldBrowseConstants from "@/app/browse-templates/_data/constants";

import * as newAddResumeModal from "@/modules/candidate-features/resume-builder/start/_components/AddResumeModal";
import * as newDownloadModal from "@/modules/candidate-features/resume-builder/start/_components/DownloadModal";
import * as newEmptyState from "@/modules/candidate-features/resume-builder/start/_components/EmptyState";
import * as newResumeThumbnail from "@/modules/candidate-features/resume-builder/start/_components/ResumeThumbnail";
import * as newSortSelect from "@/modules/candidate-features/resume-builder/start/_components/SortSelect";
import * as newUploadResumeModal from "@/modules/candidate-features/resume-builder/start/_components/UploadResumeModal";
import * as newViewModeSelect from "@/modules/candidate-features/resume-builder/start/_components/ViewModeSelect";
import * as newEnhancedReadQueue from "@/modules/candidate-features/resume-builder/start/_components/enhancedReadQueue";
import * as newResumeCompletion from "@/modules/candidate-features/resume-builder/start/_components/resumeCompletion";
import * as newTemplateStyles from "@/modules/candidate-features/resume-builder/creation/_utils/templateStyles";
import * as newNormalizeResumeData from "@/modules/candidate-features/resume-builder/creation/_lib/normalizeResumeData";
import * as newCategorySidebar from "@/modules/candidate-features/resume-builder/templates/_components/CategorySidebar";
import * as newDomainCard from "@/modules/candidate-features/resume-builder/templates/_components/DomainCard";
import * as newDomainTemplatesModal from "@/modules/candidate-features/resume-builder/templates/_components/DomainTemplatesModal";
import * as newActiveTemplateDomain from "@/modules/candidate-features/resume-builder/templates/_utils/activeTemplateDomain";
import * as newCataloguePersister from "@/modules/candidate-features/resume-builder/templates/_utils/cataloguePersister";
import * as newCareerLevel from "@/modules/candidate-features/resume-builder/templates/_utils/careerLevel";
import * as newCatalogueThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/CatalogueThumbnail";
import * as newAetherThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/AetherThumbnail";
import * as newAmberThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/AmberThumbnail";
import * as newCrimsonThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/CrimsonThumbnail";
import * as newEclipseThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/EclipseThumbnail";
import * as newEmberThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/EmberThumbnail";
import * as newForestThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/ForestThumbnail";
import * as newGalaxyThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/GalaxyThumbnail";
import * as newOceanThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/OceanThumbnail";
import * as newPillarThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/PillarThumbnail";
import * as newSlateThumbnail from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/SlateThumbnail";
import * as newThumbShared from "@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/_shared";
import * as newBrowseConstants from "@/modules/candidate-features/resume-builder/browse-templates/_data/constants";
import * as resumeBuilder from "@/modules/candidate-features/resume-builder";
import type { SortOption as OldSortOption } from "@/app/(resume)/builder/start/_components/SortSelect";
import type { ViewMode as OldViewMode } from "@/app/(resume)/builder/start/_components/ViewModeSelect";
import type { AtsTone as OldAtsTone } from "@/app/(resume)/builder/start/_components/resumeCompletion";
import type { HeaderLayout as OldHeaderLayout } from "@/app/(resume)/builder/creation/_utils/templateStyles";
import type { NormalizedResumeData as OldNormalizedResumeData } from "@/app/(resume)/builder/creation/_lib/normalizeResumeData";
import type { AppliedCareerTemplate as OldAppliedCareerTemplate } from "@/app/(resume)/templates/_utils/activeTemplateDomain";
import type { CareerLevel as OldCareerLevel } from "@/app/(resume)/templates/_utils/careerLevel";
import type { SortOption as NewSortOption } from "@/modules/candidate-features/resume-builder/start/_components/SortSelect";
import type { ViewMode as NewViewMode } from "@/modules/candidate-features/resume-builder/start/_components/ViewModeSelect";
import type { AtsTone as NewAtsTone } from "@/modules/candidate-features/resume-builder/start/_components/resumeCompletion";
import type { HeaderLayout as NewHeaderLayout } from "@/modules/candidate-features/resume-builder/creation/_utils/templateStyles";
import type { NormalizedResumeData as NewNormalizedResumeData } from "@/modules/candidate-features/resume-builder/creation/_lib/normalizeResumeData";
import type { AppliedCareerTemplate as NewAppliedCareerTemplate } from "@/modules/candidate-features/resume-builder/templates/_utils/activeTemplateDomain";
import type { CareerLevel as NewCareerLevel } from "@/modules/candidate-features/resume-builder/templates/_utils/careerLevel";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3492";
const RB = "candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;

// [old path under src/, new leaf under src/modules/, client line 1 (null = no directive), bridge kind (c = client named re-exports,
//  d = export * + export { default }, n = export *), old module, new module, runtime names at base 81f3b572, exported type names
//  (client bridges re-export them with `export type`)]
type Item = [string, string, string | null, "c" | "d" | "n", Mod, Mod, string[], string[]];
const ITEMS: Item[] = [
  ["app/(resume)/builder/start/_components/AddResumeModal.tsx", "candidate-features/resume-builder/start/_components/AddResumeModal.tsx", null, "d", oldAddResumeModal as Mod, newAddResumeModal as Mod,
    ["default"], []],
  ["app/(resume)/builder/start/_components/DownloadModal.tsx", "candidate-features/resume-builder/start/_components/DownloadModal.tsx", null, "d", oldDownloadModal as Mod, newDownloadModal as Mod,
    ["default"], []],
  ["app/(resume)/builder/start/_components/EmptyState.tsx", "candidate-features/resume-builder/start/_components/EmptyState.tsx", null, "d", oldEmptyState as Mod, newEmptyState as Mod,
    ["default"], []],
  ["app/(resume)/builder/start/_components/ResumeThumbnail.tsx", "candidate-features/resume-builder/start/_components/ResumeThumbnail.tsx", "\"use client\";", "c", oldResumeThumbnail as Mod, newResumeThumbnail as Mod,
    ["default"], []],
  ["app/(resume)/builder/start/_components/SortSelect.tsx", "candidate-features/resume-builder/start/_components/SortSelect.tsx", "\"use client\";", "c", oldSortSelect as Mod, newSortSelect as Mod,
    ["default"], ["SortOption"]],
  ["app/(resume)/builder/start/_components/UploadResumeModal.tsx", "candidate-features/resume-builder/start/_components/UploadResumeModal.tsx", "\"use client\";", "c", oldUploadResumeModal as Mod, newUploadResumeModal as Mod,
    ["default"], []],
  ["app/(resume)/builder/start/_components/ViewModeSelect.tsx", "candidate-features/resume-builder/start/_components/ViewModeSelect.tsx", "\"use client\";", "c", oldViewModeSelect as Mod, newViewModeSelect as Mod,
    ["default"], ["ViewMode"]],
  ["app/(resume)/builder/start/_components/enhancedReadQueue.ts", "candidate-features/resume-builder/start/_components/enhancedReadQueue.ts", null, "n", oldEnhancedReadQueue as Mod, newEnhancedReadQueue as Mod,
    ["ENHANCED_READS_PER_MINUTE", "createReadBudget", "enhancedReadBudget"], []],
  ["app/(resume)/builder/start/_components/resumeCompletion.ts", "candidate-features/resume-builder/start/_components/resumeCompletion.ts", null, "n", oldResumeCompletion as Mod, newResumeCompletion as Mod,
    ["ATS_TONE_CLASSES", "CORE_SECTIONS", "atsTone", "computeEnhancedCompletion", "computeResumeCompletion", "readEnhancedTargetRole"], []],
  ["app/(resume)/builder/creation/_utils/templateStyles.ts", "candidate-features/resume-builder/creation/_utils/templateStyles.ts", null, "n", oldTemplateStyles as Mod, newTemplateStyles as Mod,
    ["CATALOGUE_LAYOUT_MAP", "STYLE_CATALOGUES", "TEMPLATE_DEFAULT_STYLES", "catalogueDegreeBold"], []],
  ["app/(resume)/builder/creation/_lib/normalizeResumeData.ts", "candidate-features/resume-builder/creation/_lib/normalizeResumeData.ts", null, "n", oldNormalizeResumeData as Mod, newNormalizeResumeData as Mod,
    ["normalizeResumeData"], []],
  ["app/(resume)/templates/_components/CategorySidebar.tsx", "candidate-features/resume-builder/templates/_components/CategorySidebar.tsx", null, "d", oldCategorySidebar as Mod, newCategorySidebar as Mod,
    ["default"], []],
  ["app/(resume)/templates/_components/DomainCard.tsx", "candidate-features/resume-builder/templates/_components/DomainCard.tsx", "\"use client\";", "c", oldDomainCard as Mod, newDomainCard as Mod,
    ["default"], []],
  ["app/(resume)/templates/_components/DomainTemplatesModal.tsx", "candidate-features/resume-builder/templates/_components/DomainTemplatesModal.tsx", "\"use client\";", "c", oldDomainTemplatesModal as Mod, newDomainTemplatesModal as Mod,
    ["default"], []],
  ["app/(resume)/templates/_utils/activeTemplateDomain.ts", "candidate-features/resume-builder/templates/_utils/activeTemplateDomain.ts", null, "n", oldActiveTemplateDomain as Mod, newActiveTemplateDomain as Mod,
    ["getAccountEmail", "getActiveTemplateDomain", "getAppliedCareerTemplate", "getSkillsEditorDomain", "getStoredUserEmail", "resolveAccountEmail", "useAccountEmail"], []],
  ["app/(resume)/templates/_utils/cataloguePersister.ts", "candidate-features/resume-builder/templates/_utils/cataloguePersister.ts", null, "n", oldCataloguePersister as Mod, newCataloguePersister as Mod,
    ["createCataloguePersister"], []],
  ["app/(resume)/templates/_utils/careerLevel.ts", "candidate-features/resume-builder/templates/_utils/careerLevel.ts", null, "n", oldCareerLevel as Mod, newCareerLevel as Mod,
    ["CAREER_LEVELS", "detectCareerLevel"], []],
  ["app/browse-templates/_components/CatalogueThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/CatalogueThumbnail.tsx", "\"use client\"", "c", oldCatalogueThumbnail as Mod, newCatalogueThumbnail as Mod,
    ["AETHER_DEFAULT_ACCENT", "AETHER_PALETTE", "AMBER_DEFAULT_ACCENT", "AMBER_PALETTE", "CATALOGUE_PALETTES", "CODE_THUMBNAIL_CATALOGUES", "CRIMSON_DEFAULT_ACCENT", "CRIMSON_PALETTE", "ECLIPSE_DEFAULT_SECTION_BG", "ECLIPSE_PALETTE", "EMBER_DEFAULT_ACCENT", "EMBER_PALETTE", "FOREST_DEFAULT_ACCENT", "FOREST_PALETTE", "GALAXY_DEFAULT_ACCENT", "GALAXY_PALETTE", "OCEAN_DEFAULT_ACCENT", "OCEAN_PALETTE", "PILLAR_DEFAULT_ACCENT", "PILLAR_PALETTE", "SLATE_DEFAULT_ACCENT", "SLATE_PALETTE", "default"], []],
  ["app/browse-templates/_components/thumbnails/AetherThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/AetherThumbnail.tsx", null, "n", oldAetherThumbnail as Mod, newAetherThumbnail as Mod,
    ["AetherThumbnail"], []],
  ["app/browse-templates/_components/thumbnails/AmberThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/AmberThumbnail.tsx", null, "n", oldAmberThumbnail as Mod, newAmberThumbnail as Mod,
    ["AmberThumbnail"], []],
  ["app/browse-templates/_components/thumbnails/CrimsonThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/CrimsonThumbnail.tsx", null, "n", oldCrimsonThumbnail as Mod, newCrimsonThumbnail as Mod,
    ["CrimsonThumbnail"], []],
  ["app/browse-templates/_components/thumbnails/EclipseThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/EclipseThumbnail.tsx", null, "n", oldEclipseThumbnail as Mod, newEclipseThumbnail as Mod,
    ["EclipseThumbnail"], []],
  ["app/browse-templates/_components/thumbnails/EmberThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/EmberThumbnail.tsx", null, "n", oldEmberThumbnail as Mod, newEmberThumbnail as Mod,
    ["EmberThumbnail"], []],
  ["app/browse-templates/_components/thumbnails/ForestThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/ForestThumbnail.tsx", null, "n", oldForestThumbnail as Mod, newForestThumbnail as Mod,
    ["ForestThumbnail"], []],
  ["app/browse-templates/_components/thumbnails/GalaxyThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/GalaxyThumbnail.tsx", null, "n", oldGalaxyThumbnail as Mod, newGalaxyThumbnail as Mod,
    ["GalaxyThumbnail"], []],
  ["app/browse-templates/_components/thumbnails/OceanThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/OceanThumbnail.tsx", null, "n", oldOceanThumbnail as Mod, newOceanThumbnail as Mod,
    ["OceanThumbnail"], []],
  ["app/browse-templates/_components/thumbnails/PillarThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/PillarThumbnail.tsx", null, "n", oldPillarThumbnail as Mod, newPillarThumbnail as Mod,
    ["PillarThumbnail"], []],
  ["app/browse-templates/_components/thumbnails/SlateThumbnail.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/SlateThumbnail.tsx", null, "n", oldSlateThumbnail as Mod, newSlateThumbnail as Mod,
    ["SlateThumbnail"], []],
  ["app/browse-templates/_components/thumbnails/_shared.tsx", "candidate-features/resume-builder/browse-templates/_components/thumbnails/_shared.tsx", null, "n", oldThumbShared as Mod, newThumbShared as Mod,
    ["COLOR_DIVIDER", "COLOR_NAME", "COLOR_TEXT", "SkillRow"], []],
  ["app/browse-templates/_data/constants.ts", "candidate-features/resume-builder/browse-templates/_data/constants.ts", null, "n", oldBrowseConstants as Mod, newBrowseConstants as Mod,
    ["CAREER_LEVELS", "DOMAIN_DISPLAY_NAMES", "DOMAIN_NAMES", "FALLBACK_IMAGE", "FAMILY_DOMAINS", "FAMILY_TEMPLATES"], []],
];

// the relative imports each moved file had at its old path (byte-identical, so unchanged); missing = none
const RELATIVE: Record<string, string[]> = {
  [`${RB}start/_components/EmptyState.tsx`]: ["./UploadResumeModal", "./UploadResumeModal"],
  [`${RB}start/_components/ResumeThumbnail.tsx`]: ["../../creation/_utils/templateStyles"],
  [`${RB}start/_components/resumeCompletion.ts`]: ["../../creation/_lib/normalizeResumeData"],
  [`${RB}templates/_components/DomainTemplatesModal.tsx`]: ["../_utils/domainSectionOrder", "../_utils/careerLevel", "../_constants/templateImages"],
  [`${RB}browse-templates/_components/CatalogueThumbnail.tsx`]: ["./thumbnails/EclipseThumbnail", "./thumbnails/CrimsonThumbnail", "./thumbnails/GalaxyThumbnail", "./thumbnails/ForestThumbnail", "./thumbnails/SlateThumbnail", "./thumbnails/PillarThumbnail", "./thumbnails/AmberThumbnail", "./thumbnails/OceanThumbnail", "./thumbnails/AetherThumbnail", "./thumbnails/EmberThumbnail"],
  [`${RB}browse-templates/_components/thumbnails/AetherThumbnail.tsx`]: ["./_shared", "../CatalogueThumbnail"],
  [`${RB}browse-templates/_components/thumbnails/AmberThumbnail.tsx`]: ["./_shared", "../CatalogueThumbnail"],
  [`${RB}browse-templates/_components/thumbnails/CrimsonThumbnail.tsx`]: ["./_shared", "../CatalogueThumbnail"],
  [`${RB}browse-templates/_components/thumbnails/EclipseThumbnail.tsx`]: ["./_shared", "../CatalogueThumbnail"],
  [`${RB}browse-templates/_components/thumbnails/EmberThumbnail.tsx`]: ["./_shared", "../CatalogueThumbnail"],
  [`${RB}browse-templates/_components/thumbnails/ForestThumbnail.tsx`]: ["./_shared", "../CatalogueThumbnail"],
  [`${RB}browse-templates/_components/thumbnails/GalaxyThumbnail.tsx`]: ["./_shared", "../CatalogueThumbnail"],
  [`${RB}browse-templates/_components/thumbnails/OceanThumbnail.tsx`]: ["./_shared", "../CatalogueThumbnail"],
  [`${RB}browse-templates/_components/thumbnails/PillarThumbnail.tsx`]: ["./_shared", "../CatalogueThumbnail"],
  [`${RB}browse-templates/_components/thumbnails/SlateThumbnail.tsx`]: ["./_shared", "../CatalogueThumbnail"],
};

// old paths a moved file now bypasses (its relative import reaches the moved sibling or an already-moved leaf). A vi.mock of one of these
// would silently stop replacing what the moved file loads. Tests that mock them today are pinned: none of them loads the bypassing file
// (checked per test import closure at base), e.g. the catalogue tests mock CatalogueThumbnail itself, so the thumbnails never load.
const THUMBS = ["Aether", "Amber", "Crimson", "Eclipse", "Ember", "Forest", "Galaxy", "Ocean", "Pillar", "Slate"];
const TC = "src/tests/unit/features/templates-catalogues/";
const RBE = "src/tests/unit/features/resume-builder-enhancer/";
const CATALOGUE_TESTS = ["CatalogueApiOnlyKeys", "CatalogueTab", "CatalogueTabApiCatalogues", "CatalogueTabApply", "CatalogueTabEnhanced",
  "CatalogueTabNoStyle", "StyleLayoutSettings", "TemplatesPageCatalogueSelect", "TemplatesPageRegion"].map((n) => `${TC}${n}.test.tsx`);
const BYPASSED_MOCKERS: Record<string, string[]> = {
  // part 5a (AB#3530) repointed the 7 catalogue tests that load the moved CatalogueTab (it imports the leaf relatively), part 5b-2 (AB#3598)
  // the TemplatesTab tests, part 6 (AB#3665) the last 3 (ResumeContext.test, TemplatesPageCatalogueSelect, TemplatesPageRegion): the moved
  // ResumeContext imports the leaf relatively
  "@/app/(resume)/builder/creation/_utils/templateStyles": [],
  // finish pass 2 (AB#3717) made CatalogueTab and TemplatesTab import these leaves relatively and repointed the 7 catalogue tests that load
  // CatalogueTab and the 2 TemplatesTab tests to the leaves; the 2 TemplatesPage tests load neither and keep the old CatalogueThumbnail path
  "@/app/browse-templates/_components/CatalogueThumbnail": CATALOGUE_TESTS.filter((t) => t.includes("/TemplatesPage")),
  "@/app/(resume)/templates/_utils/domainSectionOrder": [],
  "@/app/(resume)/templates/_constants/templateImages": [],
  // EmptyState.test mocks the moved leaf instead (repointed in this PR); the list page imports the old path, so its mock still applies
  "@/app/(resume)/builder/start/_components/UploadResumeModal": [`${RBE}ResumeListPage.test.tsx`],
  "@/app/(resume)/builder/creation/_lib/normalizeResumeData": [],
  "@/app/(resume)/templates/_utils/careerLevel": [],
  "@/app/browse-templates/_components/thumbnails/_shared": [],
  ...Object.fromEntries(THUMBS.map((t) => [`@/app/browse-templates/_components/thumbnails/${t}Thumbnail`, [] as string[]])),
};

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

// resume-builder front door names at base 81f3b572 (this PR changes only its header comment)
const DOOR_NAMES = [
  "COMPLETION_SECTIONS", "DOMAIN_FAMILY_IMAGES", "FALLBACK_TEMPLATE_IMAGE", "REQUIRED_ENTRY_FIELDS", "RESUME_BODY_FONT_SIZE", "RESUME_NAME_FONT_SIZE",
  "RESUME_SECTION_HEADING_FONT_SIZE", "SECTION_KEY_TO_DISPLAY_NAME", "SECTION_STATE_KEYS", "SUMMARY_MAX_LENGTH", "SUMMARY_MAX_STORED_LENGTH", "SUMMARY_WARN_AT",
  "addCareerLevelSections", "buildBuilderSectionPayload", "canonicalSectionIcons", "clipTextToRoom", "companies", "countryCodes",
  "detectCareerLevel", "domainRequiredPersonalInfoKeys", "getDomainSectionOrder", "getScoreSectionAction", "getSectionOrder", "getSectionOrderByDomainAndCareer",
  "getSectionOrderFromTemplate", "initialSections", "isSectionKnownEmpty", "joinDateRange", "locations", "markPreviewSection",
  "previewSectionKey", "roles", "sectionCompletionStatus", "sectionHasAnyContent", "sectionHasSavedData", "sectionIconAliases",
  "sectionIcons", "sectionRequiredFields", "sectionsForOrderList", "summaryVisibleLength", "technologies", "toBuilderPayloadKey",
  "withResumeTypeScale",
];

// develop2 sync 2026-11-23 (AB#3593, develop2 269cc04a = PRs #558-#562): develop2 changed the files in SYNCED after they moved here; the sync
// ported each change into the moved leaf, so each leaf now equals the develop2 file at 269cc04a (+ FIXES, + toOldAlias) and the
// runtime-name and relative-import lists below include what develop2 added (old path still the bridge exactly as before)
const SYNC_D2 = "269cc04a";
// develop2 sync 2026-11-25 (AB#3660, develop2 cbb5bef3 = PRs #602 + #604): develop2 changed UploadResumeModal again (5 MB upload limit); the
// sync ported that change into the moved leaf too, so this leaf now equals the develop2 file at cbb5bef3 (+ toOldAlias)
const SYNC_D2_OF: Record<string, string> = { "app/(resume)/builder/start/_components/UploadResumeModal.tsx": "cbb5bef3" };
const syncD2 = (oldPath: string) => SYNC_D2_OF[oldPath] ?? SYNC_D2;
const SYNCED = new Set<string>([
  "app/(resume)/builder/start/_components/UploadResumeModal.tsx",
  "app/(resume)/builder/creation/_utils/templateStyles.ts",
  "app/(resume)/templates/_components/DomainTemplatesModal.tsx",
]);
// the 10 files develop2 ADDED at old paths stay where develop2 put them (a sync moves nothing). Where develop2's file imported one of
// them relatively, the ported leaf imports it by its old '@/app/...' alias instead (no layout shim, so no extra module in the page JS;
// AB#3593 fix round); toOldAlias makes exactly that edit to develop2's text. sync1123OldPathImports.test pins every such import.
const D2_LEFT_AT_OLD_PATH = [
  "creation/_components/editor/AddEntryButton", "creation/_components/editor/sections/SummaryDetailsModal", "creation/_lib/suggestionOptions",
  "creation/_lib/summaryDetails", "creation/_utils/adoptResumeEntries", "creation/_utils/changedTextBaselines", "creation/_utils/entryOrder",
  "creation/_utils/safeStorage", "creation/_utils/sectionDeleteRules", "start/_components/importProgress",
].map((p) => `app/(resume)/builder/${p}`);
const toOldAlias = (oldPath: string, text: string) =>
  text.replace(/(\bfrom\s*|\bimport\s*\(\s*)(['"])(\.{1,2}\/[^'"]+)\2/g, (m, pre: string, q: string, rel: string) => {
    const target = normalize(join(dirname(oldPath), rel)).replace(/\\/g, "/").replace(/\.(tsx?|jsx?)$/, "");
    return D2_LEFT_AT_OLD_PATH.includes(target) ? `${pre}${q}@/${target}${q}` : m;
  });

describe("resume-builder part 1 bridges: start components, templates page, catalogue thumbnails (AB#3492)", () => {
  it("covers all 30 moved files", () => {
    expect(ITEMS).toHaveLength(30);
  });

  // the runtime name lists above were taken from the TypeScript checker at base 81f3b572; this pins them to the base tree itself
  // (the moved leaves must stay byte-identical to their base blobs in this PR, so a removal from both leaf and bridge cannot pass)
  it.each(ITEMS)("%s: the moved leaf is byte-identical to the file at base 81f3b572 (develop2 269cc04a / cbb5bef3 + toOldAlias for SYNCED)", (oldPath, leaf) => {
    let base: string;
    try {
      base = execFileSync("git", ["rev-parse", `${SYNCED.has(oldPath) ? syncD2(oldPath) : "81f3b572"}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8" }).trim();
    } catch {
      return; // base commit not in this clone (shallow CI checkout): the name lists above still pin the exports
    }
    if (SYNCED.has(oldPath)) {
      const d2 = execFileSync("git", ["show", `${syncD2(oldPath)}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8" });
      expect(undoAB3663(leaf, read(`modules/${leaf}`))).toBe(toOldAlias(oldPath, d2));
      return;
    }
    const now = execFileSync("git", ["hash-object", "--stdin", "--path", join("src/modules", leaf)], { cwd: process.cwd(), encoding: "utf8", input: undoAB3663(leaf, read(`modules/${leaf}`)) }).trim(); // AB#3663 import rewires put back (resumeBuilderRewireAB3663.ts)
    expect(now).toBe(base);
  });

  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_o, _l, _c, _k, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_o, _l, _c, _k, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-export of its own leaf", (oldPath, leaf, line1, kind, _o, _n, expected, types) => {
    const firstLine = read(`modules/${leaf}`).split(/\r?\n/, 1)[0];
    const s = spec(leaf);
    const lines: string[] = [];
    if (kind === "c") {
      expect(line1).not.toBeNull();
      expect(firstLine).toBe(line1);
      lines.push(line1 as string, marker(leaf));
      const ordered = [...(expected.includes("default") ? ["default"] : []), ...[...expected].filter((n) => n !== "default").sort()];
      lines.push(`export { ${ordered.join(", ")} } from '${s}';`);
      if (types.length) lines.push(`export type { ${[...types].sort().join(", ")} } from '${s}';`);
    } else {
      expect(line1).toBeNull();
      expect(firstLine).not.toMatch(/^\s*["']use client["']/);
      lines.push(marker(leaf), `export * from '${s}';`);
      if (kind === "d") {
        expect(expected).toContain("default");
        lines.push(`export { default } from '${s}';`);
      } else {
        expect(expected).not.toContain("default");
      }
    }
    const bridge = read(oldPath);
    expect(bridge).toBe(lines.join("\n") + "\n");
    if (kind === "c") expect(bridge).not.toMatch(/export \*/);
  });

  it("exported types are the same at the old and the new path", () => {
    expectTypeOf<OldSortOption>().toEqualTypeOf<NewSortOption>();
    expectTypeOf<OldViewMode>().toEqualTypeOf<NewViewMode>();
    expectTypeOf<OldAtsTone>().toEqualTypeOf<NewAtsTone>();
    expectTypeOf<OldHeaderLayout>().toEqualTypeOf<NewHeaderLayout>();
    expectTypeOf<OldNormalizedResumeData>().toEqualTypeOf<NewNormalizedResumeData>();
    expectTypeOf<OldAppliedCareerTemplate>().toEqualTypeOf<NewAppliedCareerTemplate>();
    expectTypeOf<OldCareerLevel>().toEqualTypeOf<NewCareerLevel>();
  });

  it("the moved files keep exactly their relative imports", () => {
    for (const [, leaf] of ITEMS) {
      const rel = [...undoAB3663(leaf, read(`modules/${leaf}`)).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(RELATIVE[leaf] ?? []);
    }
  });

  it("CatalogueThumbnail renders every code thumbnail the same through the old and the new path (thumbnail import cycle intact)", () => {
    const Old = oldCatalogueThumbnail.default as React.ComponentType<{ catalogueKey: string; customColor?: string }>;
    const New = newCatalogueThumbnail.default as React.ComponentType<{ catalogueKey: string; customColor?: string }>;
    for (const key of THUMBS.map((t) => t.toLowerCase())) {
      expect(oldCatalogueThumbnail.CODE_THUMBNAIL_CATALOGUES).toBe(newCatalogueThumbnail.CODE_THUMBNAIL_CATALOGUES);
      const a = renderToStaticMarkup(<Old catalogueKey={key} />);
      const b = renderToStaticMarkup(<New catalogueKey={key} />);
      expect(a.length, key).toBeGreaterThan(100);
      expect(a, key).toBe(b);
      expect(renderToStaticMarkup(<Old catalogueKey={key} customColor="#123456" />)).toContain("#123456");
    }
  });

  it("the enhanced-read budget is one instance behind the bridge", () => {
    expect(oldEnhancedReadQueue.enhancedReadBudget).toBe(newEnhancedReadQueue.enhancedReadBudget);
    expect(oldEnhancedReadQueue.ENHANCED_READS_PER_MINUTE).toBe(newEnhancedReadQueue.ENHANCED_READS_PER_MINUTE);
  });

  it("the resume-builder front door publishes the same names and none of the moved files", () => {
    expect(names(resumeBuilder as Mod)).toEqual(DOOR_NAMES);
    const movedValues = new Set(ITEMS.flatMap(([, , , , , newMod, expected]) => expected.map((k) => newMod[k])));
    for (const v of Object.values(resumeBuilder as Mod)) {
      if (typeof v === "function" || (typeof v === "object" && v !== null)) expect(movedValues.has(v)).toBe(false);
    }
    expect(read(`modules/${RB}index.ts`)).not.toMatch(/['"]\.\/(start|browse-templates|templates\/_components)\//);
  });

  it("old paths the moved files bypass are mocked only by the pinned tests (none of which loads the bypassing file)", () => {
    for (const [p, allowed] of Object.entries(BYPASSED_MOCKERS)) {
      expect(mockers(p).sort(), p).toEqual([...allowed].sort());
    }
  });

  it("EmptyState.test mocks the moved UploadResumeModal leaf that the moved EmptyState imports", () => {
    const t = readFileSync(join(process.cwd(), `${RBE}EmptyState.test.tsx`), "utf8");
    expect(mockCall(`@/modules/${RB}start/_components/UploadResumeModal`).test(t)).toBe(true);
    expect(mockCall("@/app/(resume)/builder/start/_components/UploadResumeModal").test(t)).toBe(false);
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = "@/app/browse-templates/_components/thumbnails/_shared";
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.tsx')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/${RB}browse-templates/_components/thumbnails/_shared")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
    expect(resolveSpec("src/app/browse-templates/_components/x.test.tsx", "./thumbnails/_shared")).toBe(
      "src/app/browse-templates/_components/thumbnails/_shared");
    expect(resolveSpec("src/tests/unit/x.test.ts", "../../app/(resume)/templates/_utils/careerLevel.ts")).toBe(
      "src/app/(resume)/templates/_utils/careerLevel");
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
    // relative old-path mocks are found too (ResumeListPage.test uses '../../../../app/...')
    expect(mockers("@/app/(resume)/builder/start/_components/AddResumeModal")).toContain(`${RBE}ResumeListPage.test.tsx`);
  });

  it("no product file imports the moved leaves directly (importers keep the old paths)", () => {
    const leafSpecs = ITEMS.map(([, leaf]) => spec(leaf));
    // quoted specifier with or without an explicit .ts / .tsx / .js extension
    const quoted = (s: string) => ["", ".ts", ".tsx", ".js"].flatMap((ext) => ["-e", `'${s}${ext}'`, "-e", `"${s}${ext}"`]);
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap(quoted), "--", "src")
      .filter((f) => !f.includes("/tests/") && !ITEMS.some(([oldPath]) => f === `src/${oldPath}`));
    expect(direct).toEqual([]);
  });
});
