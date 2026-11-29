/**
 * Stage 3 web part A1 (AB#3871; owner lifted the institution hold 2026-11-27): the institution leaf code moves into college/institution (types,
 * messages, permissions, session storage, college feature switches, the institution API client, the membership and data hooks, the session
 * context, ErrorNotice, WriteGuard, RoleGuard) and the seat-renewal screen into the new module college/seats-renewal (seatRenewal helpers,
 * SeatsCard, the renewal table and summary, the renewal page body; the route file src/app/institution/renewal/page.tsx re-exports it).
 * Pure moves: each moved file is its base blob (develop2-refactor cb17da40) with only the listed import specifiers changed; every old path is a
 * bridge. The doors are listed in splitDoors.test.ts.
 * Proves: (1) every old path hands out the very same values as the moved leaf and its door (Object.is), one institution React context, one
 * college-session store; (2) each moved file is its base blob with only the listed specifiers changed (sha256) and names no legacy path;
 * (3) each old path is a pure re-export of its leaf; (4) no test mocks an old path that a moved file no longer loads, the repointed tests
 * mock the leaf, and no leaf mock reaches a module that did not see the old-path mock before; (5) college/seats-renewal is finished (no
 * legacy import, index.ts, finished-modules.json); (6) the scanners flag a reverted specifier and a vacuous old-path mock (self-check).
 * Delete together with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";

import { AB3871_REWIRES } from "./institutionRewireAB3871";
import { SRC, factsOf, resolveSpec, walkResolve, walkTest } from "./mockWalkAB3690";
import { oldSpec, pathOf } from "./stage5Deleted";

// Web Stage 5 K-inst-2 (AB#3998): 14 of these old paths are bridges deleted in Stage 5; their "o_" import is now the moved leaf the bridge
// re-exported (the leaf stands in), so the rows still prove leaf === door. Stage 5 K-auth-2 (AB#4003) deleted lib/institutionSession the
// same way (the leaf stands in). The kept old path (the renewal route file) is still imported through
// the old path; hooks/useInstitutionResource was deleted in Stage 5 (AB#4008) and the leaf stands in for it. Old file paths and old specifiers that
// name a deleted bridge are written masked ("~" before the path, "~/" for "@/") and unmasked at load: no string literal may name a deleted
// path (old-path gate G2); the bridge texts are read from git history (stage5Undo).
import * as o_types_institution from "@/modules/college/institution/types/institution";
import * as n_modules_college_institution_types_institution from "@/modules/college/institution/types/institution";
import * as d_college_institution_doors_types from "@/modules/college/institution/doors/types";
import * as o_lib_institutionMessages from "@/modules/college/institution/lib/institutionMessages";
import * as n_modules_college_institution_lib_institutionMessages from "@/modules/college/institution/lib/institutionMessages";
import * as d_college_institution_doors_institutionMessages from "@/modules/college/institution/doors/institutionMessages";
import * as o_lib_institutionPermissions from "@/modules/college/institution/lib/institutionPermissions";
import * as n_modules_college_institution_lib_institutionPermissions from "@/modules/college/institution/lib/institutionPermissions";
import * as o_lib_institutionSession from "@/modules/college/institution/lib/institutionSession"; // K-auth-2: the leaf stands in
import * as n_modules_college_institution_lib_institutionSession from "@/modules/college/institution/lib/institutionSession";
import * as o_lib_collegeFeatures from "@/modules/college/institution/lib/collegeFeatures";
import * as n_modules_college_institution_lib_collegeFeatures from "@/modules/college/institution/lib/collegeFeatures";
import * as o_api_institutionApi from "@/modules/college/institution/api/institutionApi";
import * as n_modules_college_institution_api_institutionApi from "@/modules/college/institution/api/institutionApi";
import * as d_college_institution_doors_institutionApi from "@/modules/college/institution/doors/institutionApi";
import * as o_hooks_useCollegeMembership from "@/modules/college/institution/hooks/useCollegeMembership";
import * as n_modules_college_institution_hooks_useCollegeMembership from "@/modules/college/institution/hooks/useCollegeMembership";
import * as o_hooks_useInstitutionResource from "@/modules/college/institution/hooks/useInstitutionResource";
import * as n_modules_college_institution_hooks_useInstitutionResource from "@/modules/college/institution/hooks/useInstitutionResource";
import * as d_college_institution_doors_useInstitutionResource from "@/modules/college/institution/doors/useInstitutionResource";
import * as o_contexts_InstitutionContext from "@/modules/college/institution/context/InstitutionContext";
import * as n_modules_college_institution_context_InstitutionContext from "@/modules/college/institution/context/InstitutionContext";
import * as d_college_institution_doors_InstitutionContext from "@/modules/college/institution/doors/InstitutionContext";
import * as o_app_institution__components_ErrorNotice from "@/modules/college/institution/_components/ErrorNotice";
import * as n_modules_college_institution__components_ErrorNotice from "@/modules/college/institution/_components/ErrorNotice";
import * as d_college_institution_doors_ErrorNotice from "@/modules/college/institution/doors/ErrorNotice";
import * as o_app_institution__components_WriteGuard from "@/modules/college/institution/_components/WriteGuard";
import * as n_modules_college_institution__components_WriteGuard from "@/modules/college/institution/_components/WriteGuard";
import * as o_app_institution__components_RoleGuard from "@/modules/college/institution/_components/RoleGuard";
import * as n_modules_college_institution__components_RoleGuard from "@/modules/college/institution/_components/RoleGuard";
import * as d_college_institution_doors_RoleGuard from "@/modules/college/institution/doors/RoleGuard";
import * as o_lib_seatRenewal from "@/modules/college/seats-renewal/seatRenewal";
import * as n_modules_college_seats_renewal_seatRenewal from "@/modules/college/seats-renewal/seatRenewal";
import * as d_college_seats_renewal from "@/modules/college/seats-renewal";
import * as o_app_institution__components_SeatsCard from "@/modules/college/institution/progress/_components/SeatsCard";
import * as n_modules_college_institution_progress__components_SeatsCard from "@/modules/college/institution/progress/_components/SeatsCard";
import * as o_app_institution_renewal__components_RenewalStudentTable from "@/modules/college/seats-renewal/_components/RenewalStudentTable";
import * as n_modules_college_seats_renewal__components_RenewalStudentTable from "@/modules/college/seats-renewal/_components/RenewalStudentTable";
import * as o_app_institution_renewal__components_RenewalSummary from "@/modules/college/seats-renewal/_components/RenewalSummary";
import * as n_modules_college_seats_renewal__components_RenewalSummary from "@/modules/college/seats-renewal/_components/RenewalSummary";
import * as o_app_institution_renewal_page from "@/app/institution/renewal/page";
import * as n_modules_college_seats_renewal_RenewalPage from "@/modules/college/seats-renewal/RenewalPage";

type Mod = Record<string, unknown>;
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const abs = (p: string) => join(SRC, p);

// ---- (1) one object per name: [old file, old path module, moved leaf module, door module (or null: no door)] ---------------------------
const SAME: Array<[string, Mod, Mod, Mod | null]> = [
  ["~src/types/institution.ts", o_types_institution as Mod, n_modules_college_institution_types_institution as Mod, d_college_institution_doors_types as Mod],
  ["~src/lib/institutionMessages.ts", o_lib_institutionMessages as Mod, n_modules_college_institution_lib_institutionMessages as Mod, d_college_institution_doors_institutionMessages as Mod],
  ["~src/lib/institutionPermissions.ts", o_lib_institutionPermissions as Mod, n_modules_college_institution_lib_institutionPermissions as Mod, null],
  ["~src/lib/institutionSession.ts", o_lib_institutionSession as Mod, n_modules_college_institution_lib_institutionSession as Mod, null],
  // Stage 5 B-final deleted the collegeFeatures and useCollegeMembership doors (no importer: the app-layer registrations import the leaves)
  ["~src/lib/collegeFeatures.ts", o_lib_collegeFeatures as Mod, n_modules_college_institution_lib_collegeFeatures as Mod, null],
  ["~src/api/institutionApi.ts", o_api_institutionApi as Mod, n_modules_college_institution_api_institutionApi as Mod, d_college_institution_doors_institutionApi as Mod],
  ["~src/hooks/useCollegeMembership.ts", o_hooks_useCollegeMembership as Mod, n_modules_college_institution_hooks_useCollegeMembership as Mod, null],
  ["~src/hooks/useInstitutionResource.ts", o_hooks_useInstitutionResource as Mod, n_modules_college_institution_hooks_useInstitutionResource as Mod, d_college_institution_doors_useInstitutionResource as Mod],
  ["~src/contexts/InstitutionContext.tsx", o_contexts_InstitutionContext as Mod, n_modules_college_institution_context_InstitutionContext as Mod, d_college_institution_doors_InstitutionContext as Mod],
  ["~src/app/institution/_components/ErrorNotice.tsx", o_app_institution__components_ErrorNotice as Mod, n_modules_college_institution__components_ErrorNotice as Mod, d_college_institution_doors_ErrorNotice as Mod],
  ["~src/app/institution/_components/WriteGuard.tsx", o_app_institution__components_WriteGuard as Mod, n_modules_college_institution__components_WriteGuard as Mod, null],
  ["~src/app/institution/_components/RoleGuard.tsx", o_app_institution__components_RoleGuard as Mod, n_modules_college_institution__components_RoleGuard as Mod, d_college_institution_doors_RoleGuard as Mod],
  ["~src/lib/seatRenewal.ts", o_lib_seatRenewal as Mod, n_modules_college_seats_renewal_seatRenewal as Mod, d_college_seats_renewal as Mod],
  ["~src/app/institution/_components/SeatsCard.tsx", o_app_institution__components_SeatsCard as Mod, n_modules_college_institution_progress__components_SeatsCard as Mod, null],
  ["~src/app/institution/renewal/_components/RenewalStudentTable.tsx", o_app_institution_renewal__components_RenewalStudentTable as Mod, n_modules_college_seats_renewal__components_RenewalStudentTable as Mod, null],
  ["~src/app/institution/renewal/_components/RenewalSummary.tsx", o_app_institution_renewal__components_RenewalSummary as Mod, n_modules_college_seats_renewal__components_RenewalSummary as Mod, null],
  ["~src/app/institution/renewal/page.tsx", o_app_institution_renewal_page as Mod, n_modules_college_seats_renewal_RenewalPage as Mod, null],
];

// ---- (2) moved files: [new file under src/, old file under src/, sha256 of the old file at base cb17da40, [new specifier, old specifier]]
// (K-inst-2: a deleted old file is written "~<path>", a deleted old specifier "~/<path>"; MOVED below unmasks them)
type MovedRow = [string, string, string, Array<[string, string]>];
const MOVED_MASKED: MovedRow[] = [
  ["modules/college/institution/types/institution.ts", "~types/institution.ts", "cf87b63a1ee65eb2a8e9c419b936ddaf4ae67de810214d859b6cc4dbaa6cc8c2", []], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/lib/institutionMessages.ts", "~lib/institutionMessages.ts", "a32e419a69da05ac34a3e85c7fba360ca595d92c19e7efca763e85916f38b498", [["../types/institution", "~/types/institution"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/lib/institutionPermissions.ts", "~lib/institutionPermissions.ts", "744949aa8816f802fac382de1c0b11203d198e6d3bb12fa7033233c461263cd2", [["../types/institution", "~/types/institution"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/lib/institutionSession.ts", "~lib/institutionSession.ts", "c2a3423b802ec94ce784545a9cb96510a427a4810b25452ed5e463c1290baba6", [["../types/institution", "~/types/institution"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/lib/collegeFeatures.ts", "~lib/collegeFeatures.ts", "bf0e3472fd20b5575472480a3027c3b52ad3b107db0ae814fe287879f8d500ca", []], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/api/institutionApi.ts", "~api/institutionApi.ts", "1be908119b757f9dddfa64c02d798ae9466b4fee6d51883eee857e7e5c0a1617", [["@/modules/foundation/http/doors/http", "~/lib/http"], ["@/modules/foundation/session/doors/accountChange", "~/lib/accountChange"], ["../lib/institutionSession", "~/lib/institutionSession"], ["../lib/institutionMessages", "~/lib/institutionMessages"], ["../types/institution", "~/types/institution"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/hooks/useCollegeMembership.ts", "~hooks/useCollegeMembership.ts", "c5d6dac12bb7fc1517f5a3685aff57fd6a433e3dca9940e0080829c19f1f719a", [["../api/institutionApi", "~/api/institutionApi"], ["../lib/institutionSession", "~/lib/institutionSession"], ["@/modules/foundation/session/doors/accountChange", "~/lib/accountChange"], ["../types/institution", "~/types/institution"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/hooks/useInstitutionResource.ts", "~hooks/useInstitutionResource.ts", "edb81b2e16a528dacce5f1f0254e800264c5218304e6dfa3ae35718e096343f6", [["../api/institutionApi", "~/api/institutionApi"], ["../lib/institutionSession", "~/lib/institutionSession"], ["../types/institution", "~/types/institution"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/context/InstitutionContext.tsx", "~contexts/InstitutionContext.tsx", "62e09ff353a43cf25f104a785f8b44f175b951c93898275db79a157ad5ae51c9", [["../api/institutionApi", "~/api/institutionApi"], ["../lib/institutionSession", "~/lib/institutionSession"], ["../hooks/useCollegeMembership", "~/hooks/useCollegeMembership"], ["../lib/institutionPermissions", "~/lib/institutionPermissions"], ["../types/institution", "~/types/institution"], ["../lib/institutionMessages", "~/lib/institutionMessages"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/_components/ErrorNotice.tsx", "~app/institution/_components/ErrorNotice.tsx", "0aafa170b92aed8cdcaae2eb9016ddfec0f2b099773fd862b18253e2693f4513", [["@/modules/foundation/ui/doors/Alert", "~/components/ui/Alert"], ["@/modules/foundation/ui/doors/Button", "~/components/ui/Button"], ["../api/institutionApi", "~/api/institutionApi"], ["../lib/institutionMessages", "~/lib/institutionMessages"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/_components/WriteGuard.tsx", "~app/institution/_components/WriteGuard.tsx", "8d84b114b28198e87a432fc605891d782f8c548579d611be5af394741b626cab", [["@/modules/foundation/utils/doors/cn", "~/lib/utils"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/_components/RoleGuard.tsx", "~app/institution/_components/RoleGuard.tsx", "622bd7395dc9bacf239f203b5b8d842f78afd5b7745aa071465129f54d22d5dd", [["@/modules/foundation/ui/doors/Button", "~/components/ui/Button"], ["../context/InstitutionContext", "~/contexts/InstitutionContext"], ["../lib/institutionPermissions", "~/lib/institutionPermissions"], ["@/modules/college/app-shell/doors/EmptyState", "./EmptyState"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/seats-renewal/seatRenewal.ts", "~lib/seatRenewal.ts", "fbb8aaf673a32fb646de00638f3f3f7495b6ba1053170623d1034dbe8d4d0790", [["@/modules/college/institution/doors/types", "~/types/institution"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/institution/progress/_components/SeatsCard.tsx", "~app/institution/_components/SeatsCard.tsx", "0f4ff34b59e8fa857d739f4bcac66c7d0565586c9adf653adb60b0b5944cc927", [["../../types/institution", "~/types/institution"], ["@/modules/foundation/ui/doors/Typography", "./Typography"], ["@/modules/foundation/ui/doors/tokens", "./tokens"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/seats-renewal/_components/RenewalStudentTable.tsx", "~app/institution/renewal/_components/RenewalStudentTable.tsx", "2f6092c45f591335fb45e8b2fb0772e65d8af8abf59e47bf000a048500342816", [["@/modules/foundation/ui/doors/Button", "~/components/ui/Button"], ["@/modules/college/institution/doors/institutionMessages", "~/lib/institutionMessages"], ["../seatRenewal", "~/lib/seatRenewal"], ["@/modules/college/institution/doors/types", "~/types/institution"], ["@/modules/college/app-shell/doors/DataTable", "../../_components/DataTable"], ["@/modules/college/app-shell/doors/StatusPill", "../../_components/StatusPill"], ["@/modules/foundation/ui/doors/tokens", "../../_components/tokens"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/seats-renewal/_components/RenewalSummary.tsx", "~app/institution/renewal/_components/RenewalSummary.tsx", "af5b9f56fe059f730a0d246a03092e910616c84cec926c692a9c7cec51a2bbc2", [["@/modules/college/institution/doors/institutionMessages", "~/lib/institutionMessages"], ["../seatRenewal", "~/lib/seatRenewal"], ["@/modules/college/institution/doors/types", "~/types/institution"], ["@/modules/college/app-shell/doors/FormField", "../../_components/FormField"], ["@/modules/foundation/ui/doors/Typography", "../../_components/Typography"], ["@/modules/foundation/ui/doors/tokens", "../../_components/tokens"]]], // gitleaks:allow (sha256 file pin, not a secret)
  ["modules/college/seats-renewal/RenewalPage.tsx", "app/institution/renewal/page.tsx", "3e091a24fcf7eac51e12486bf657f9bab2c2a38e3fd8ae8732a34d5c457a5307", [["@/modules/foundation/ui/doors/Button", "~/components/ui/Button"], ["@/modules/college/institution/doors/institutionApi", "~/api/institutionApi"], ["@/modules/college/institution/doors/InstitutionContext", "~/contexts/InstitutionContext"], ["@/modules/college/institution/doors/useInstitutionResource", "~/hooks/useInstitutionResource"], ["@/modules/college/institution/doors/institutionMessages", "~/lib/institutionMessages"], ["./seatRenewal", "~/lib/seatRenewal"], ["@/modules/college/institution/doors/types", "~/types/institution"], ["@/modules/college/app-shell/doors/EmptyState", "../_components/EmptyState"], ["@/modules/college/institution/doors/ErrorNotice", "../_components/ErrorNotice"], ["@/modules/college/institution/doors/RoleGuard", "../_components/RoleGuard"], ["@/modules/college/app-shell/doors/Skeletons", "../_components/Skeletons"], ["@/modules/foundation/ui/doors/Typography", "../_components/Typography"], ["@/modules/foundation/ui/doors/tokens", "../_components/tokens"]]], // gitleaks:allow (sha256 file pin, not a secret)
];
const MOVED: MovedRow[] = MOVED_MASKED.map(([n, o, s, pairs]) =>
  [n, o.replace(/^~/, ""), s, pairs.map(([now, then]): [string, string] => [now, then.replace(/^~\//, "@/")])]);

// every module specifier a file names in an import / export-from declaration, import() or require(), type-only ones included
const allImportSpecs = (file: string, text: string): string[] => {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) {
      out.push(n.moduleSpecifier.text);
    } else if (ts.isCallExpression(n) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])
      && (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === "require"))) {
      out.push(n.arguments[0].text);
    } else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteralLike(n.argument.literal)) {
      out.push(n.argument.literal.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
};
const legacySpecs = (file: string, text: string) => allImportSpecs(file, text).filter((s) => s.startsWith("@/") && !s.startsWith("@/modules/"));
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

// ---- (3) bridges: the old file is a pure re-export of its leaf (a 'use client' leaf keeps the directive and named lists, no export *)
const isClient = (text: string) => /^['"]use client['"];/.test(text);
const reexportTargets = (file: string, text: string): string[] => {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  return sf.statements.map((st) => {
    if (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression) && st.expression.text === "use client") return "<directive>";
    if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteralLike(st.moduleSpecifier)) {
      return `${st.exportClause ? "named" : "star"}:${st.moduleSpecifier.text}`;
    }
    return `<other:${ts.SyntaxKind[st.kind]}>`;
  });
};

// ---- (4) moved file -> old-path FILES it loaded at base and no longer loads (its old specifiers resolved from the OLD location)
// (walkResolve: an old path deleted in Stage 5 still resolves to its file, as the mock walk does)
const BYPASSED_BY: Record<string, string[]> = Object.fromEntries(MOVED.map(([n, o, , pairs]) => [n,
  [...new Set(pairs.map(([, old]) => rel(walkResolve(abs(o), old) as string)))]]));

// tests whose old-path mocks were repointed to the leaf: [test file under src/, [[old specifier, leaf specifier]]]
type Pairs = ReadonlyArray<readonly [string, string]>;
const LEAF_MOCKERS: Array<[string, Pairs]> = [
  ["tests/unit/api/institutionConflict.test.ts", [[oldSpec("lib", "institutionSession"), "@/modules/college/institution/lib/institutionSession"]]],
  ["tests/unit/api/institutionExpiredCollegeToken.test.ts", [[oldSpec("lib", "institutionSession"), "@/modules/college/institution/lib/institutionSession"]]],
  ["tests/unit/api/institutionLeaderboardConsent.test.ts", [[oldSpec("lib", "institutionSession"), "@/modules/college/institution/lib/institutionSession"]]],
  ["tests/unit/api/institutionRenewalApi.test.ts", [[oldSpec("lib", "institutionSession"), "@/modules/college/institution/lib/institutionSession"]]],
  ["tests/unit/api/institutionScopeErrors.test.ts", [[oldSpec("lib", "institutionSession"), "@/modules/college/institution/lib/institutionSession"]]],
  ["tests/unit/api/institutionSeatOverview.test.ts", [[oldSpec("lib", "institutionSession"), "@/modules/college/institution/lib/institutionSession"]]],
  ["tests/unit/components/CollegeJoinNewStudent.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/components/CollegeJoinRealModalFlow.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/components/CollegeJoinWithAccount.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/components/LeaderboardConsent.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/components/SidebarAndShellByRole.test.tsx", [[oldSpec("hooks", "useCollegeMembership"), "@/modules/college/institution/hooks/useCollegeMembership"]]],
  ["tests/unit/components/TasksAndPeople.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/components/addPeopleByRole.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"], [oldSpec("contexts", "InstitutionContext"), "@/modules/college/institution/context/InstitutionContext"]]],
  ["tests/unit/components/collegeSwitchSilentFailures.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/components/editStudentDialog.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/components/facultyAssignmentsRoster.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"], [oldSpec("contexts", "InstitutionContext"), "@/modules/college/institution/context/InstitutionContext"]]],
  ["tests/unit/components/institutionStudentMePages.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/components/inviteEmailThisCode.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/components/noSeatsLeft.test.tsx", [[oldSpec("lib", "institutionSession"), "@/modules/college/institution/lib/institutionSession"]]],
  ["tests/unit/components/seatRenewalPage.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"], [oldSpec("contexts", "InstitutionContext"), "@/modules/college/institution/context/InstitutionContext"], [oldSpec("hooks", "useInstitutionResource"), "@/modules/college/institution/hooks/useInstitutionResource"]]],
  ["tests/unit/components/studentSignupStatus.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"], [oldSpec("contexts", "InstitutionContext"), "@/modules/college/institution/context/InstitutionContext"]]],
  ["tests/unit/components/studentsRosterExport.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"], [oldSpec("contexts", "InstitutionContext"), "@/modules/college/institution/context/InstitutionContext"]]],
  ["tests/unit/components/trialEndedReadOnly.test.tsx", [[oldSpec("lib", "institutionSession"), "@/modules/college/institution/lib/institutionSession"]]],
  ["tests/unit/components/trialEndingBanner.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/contexts/InstitutionSessionOwnership.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/hooks/collegeCachesAccountSwitch.test.ts", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/hooks/useCollegeMembership.studentCollege.test.ts", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
  ["tests/unit/hooks/useStudentsPagedSection.test.tsx", [[oldSpec("api", "institutionApi"), "@/modules/college/institution/api/institutionApi"]]],
];
// modules a leaf mock now reaches that the old-path mock did not (none expected: before the move every importer used the old path)
const EXPOSED_OK: string[] = [

];

/** "<test> mocks <old file> but reaches <moved file>" for every bypassed old-path vi.mock / doMock (the test's own or a running helper's). */
const offendersIn = (testFile: string, text: string): string[] => {
  const { reached, mocked, computed } = walkTest(testFile, text);
  return Object.keys(BYPASSED_BY).filter((f) => reached.has(abs(f))).flatMap((f) => [
    ...BYPASSED_BY[f].filter((old) => mocked.has(abs(old))).map((old) => `${rel(testFile)} mocks ${old} but reaches ${f}`),
    ...(computed ? [`${rel(testFile)} has a computed vi.mock id and reaches ${f}`] : []),
  ]);
};
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));

// a file that only re-exports (a door, index or plain bridge, optionally with a directive): it hands a mock through, so its importers count
const reexportCache = new Map<string, boolean>();
const reexportOnly = (f: string): boolean => {
  if (!reexportCache.has(f)) {
    const sf = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true);
    reexportCache.set(f, sf.statements.length > 0 && sf.statements.every((st) =>
      (ts.isExportDeclaration(st) && st.moduleSpecifier !== undefined) || (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression))));
  }
  return reexportCache.get(f) as boolean;
};
const depsOf = (f: string): string[] =>
  factsOf(f, readFileSync(f, "utf8")).loads.map((s) => resolveSpec(f, s)).filter((d): d is string => d !== null);
const reachesLeaf = (d: string, leaf: string, bridge: string | null, seen = new Set<string>()): boolean => {
  if (d === leaf) return true;
  if (d === bridge || seen.has(d) || !reexportOnly(d)) return false;
  seen.add(d);
  return depsOf(d).some((x) => reachesLeaf(x, leaf, bridge, seen));
};
// AB#3871 part A2 (stacked on this move) later rewired the college/institution and college/app-shell files away from the old bridges they
// loaded at base, so they saw the old-path mock before as well: [file under src/, old-path files it no longer loads]
const LATER_BYPASSED_BY: Record<string, string[]> = Object.fromEntries(AB3871_REWIRES.map(([f, , pairs]) =>
  [`modules/college/${f}`, pairs.map(([, old]) => rel(walkResolve(abs(`modules/college/${f}`), old) as string))]));
/** each loaded module that imports the leaf (directly or through re-export-only files, not through the old bridge) must be a moved file
 * (or an A2-rewired file) that loaded the old bridge at base: those are the only importers that see the leaf mock but not the old-path one */
const newlyExposed = (testFile: string, text: string, pairs: Pairs): string[] => {
  const loaded = walkTest(testFile, text).reached;
  return pairs.flatMap(([old, leafSpec]) => {
    const leaf = resolveSpec(testFile, leafSpec) as string;
    const bridge = walkResolve(testFile, old) as string;
    return [...loaded]
      .filter((f) => f !== testFile && f !== bridge && !reexportOnly(f) && !(BYPASSED_BY[rel(f)] ?? []).includes(rel(bridge))
        && !(LATER_BYPASSED_BY[rel(f)] ?? []).includes(rel(bridge))
        && depsOf(f).some((d) => reachesLeaf(d, leaf, bridge)))
      .map((f) => `${rel(testFile)}: ${rel(f)} now sees the ${leafSpec} mock`);
  });
};

describe("web institution move A1 (AB#3871): one object per name", () => {
  it.each(SAME)("%s hands out the moved leaf's very values (and its door's)", (_f, oldM, newM, door) => {
    const list = names(newM);
    expect(list.length).toBeGreaterThan(0);
    expect(names(oldM)).toEqual(list);
    for (const k of list) {
      expect(Object.is(oldM[k], newM[k]), k).toBe(true);
      if (door) expect(Object.is(door[k], newM[k]), `door ${k}`).toBe(true);
    }
  });

  it("one institution React context: the provider and the hook are the same functions on every path, and only the leaf creates it", () => {
    const leafText = read("modules/college/institution/context/InstitutionContext.tsx");
    expect(leafText.split("createContext<").length - 1).toBe(1);
    for (const p of [pathOf("contexts", "InstitutionContext.tsx"), "modules/college/institution/doors/InstitutionContext.ts"]) { // the deleted bridge: git history
      expect(read(p)).not.toMatch(/createContext/);
    }
    expect(Object.is(o_contexts_InstitutionContext.InstitutionProvider, d_college_institution_doors_InstitutionContext.InstitutionProvider)).toBe(true);
    expect(Object.is(o_contexts_InstitutionContext.useInstitution, n_modules_college_institution_context_InstitutionContext.useInstitution)).toBe(true);
  });

  describe("one college-session store", () => {
    afterEach(() => n_modules_college_institution_lib_institutionSession.clearInstitutionSession());
    it("a session set through the old path is read through the leaf, and a clear through the leaf is seen through the old path", () => {
      const s = { access_token: "t", token_type: "bearer", institution_id: "inst-1", role: "cpo" as const, membership_id: "m-1" };
      let fired = 0;
      const off = n_modules_college_institution_lib_institutionSession.subscribeToInstitutionSession(() => { fired += 1; });
      o_lib_institutionSession.setInstitutionSession(s);
      expect(n_modules_college_institution_lib_institutionSession.getInstitutionSession()).toEqual(s);
      expect(n_modules_college_institution_lib_institutionSession.getActiveInstitutionId()).toBe("inst-1");
      n_modules_college_institution_lib_institutionSession.clearInstitutionSession();
      expect(o_lib_institutionSession.getInstitutionSession()).toBeNull();
      off();
      expect(fired).toBeGreaterThan(0);
    });
  });

  it("the renewal route file stays a client page that re-exports the moved page body (same default export)", () => {
    expect(Object.is(o_app_institution_renewal_page.default, n_modules_college_seats_renewal_RenewalPage.default)).toBe(true);
    expect(typeof n_modules_college_seats_renewal_RenewalPage.default).toBe("function");
    // Stage 5 B-final dropped the bridge marker (a route file stays; the comment line names the page instead)
    expect(read("app/institution/renewal/page.tsx")).toBe("'use client';\n"
      + "// Next.js route /institution/renewal (AB#3871): the route file stays here; the page is src/modules/college/seats-renewal/RenewalPage.tsx.\n"
      + "export { default } from '@/modules/college/seats-renewal/RenewalPage';\n");
  });

  it("the server layout takes the provider through a 'use client' bridge with named exports only (no export * in a client boundary)", () => {
    // the layout as Stage 3 left it (stage5Undo puts the K-inst-1 row back); the bridge text comes from git history (deleted in K-inst-2)
    expect(allImportSpecs(abs("app/institution/layout.tsx"), read("app/institution/layout.tsx"))).toContain(oldSpec("contexts", "InstitutionContext"));
    const bridge = read(pathOf("contexts", "InstitutionContext.tsx"));
    expect(bridge.startsWith("'use client';\n")).toBe(true);
    expect(bridge).not.toMatch(/export \*/);
  });
});

describe("web institution move A1 (AB#3871): byte identity, bridges, walls", () => {
  it.each(MOVED)("%s is the base blob of %s with only the listed import specifiers changed", (file, _old, base, pairs) => {
    let text = read(file);
    for (const [now, then] of pairs) {
      expect(text.includes(`'${now}'`), `${file}: ${now}`).toBe(true);
      text = text.split(`'${now}'`).join(`'${then}'`);
    }
    expect(sha(text)).toBe(base);
  });

  it.each(MOVED)("%s names no legacy path in any import (type-only included)", (file) => {
    expect(legacySpecs(abs(file), read(file))).toEqual([]);
  });

  it.each(MOVED)("%s: the old file %s is a pure re-export of the moved leaf", (file, old) => {
    const text = read(old);
    const leaf = `@/${file.replace(/\.tsx?$/, "")}`;
    // Stage 5 B-final: the renewal route file stays (a Next.js route) and lost its bridge marker; its comment names the moved page
    expect(text).toContain(old === "app/institution/renewal/page.tsx" ? `the page is src/${file}.`
      : `// @refactor-bridge AB#3871: moved to src/${file} - delete in Stage 5`);
    const t = reexportTargets(abs(old), text);
    const leafText = read(file);
    if (isClient(leafText)) {
      expect(t[0]).toBe("<directive>");
      expect(t.slice(1).every((x) => x === `named:${leaf}`)).toBe(true);
    } else {
      expect(isClient(text)).toBe(false);
      expect(t.every((x) => x === `star:${leaf}` || x === `named:${leaf}`)).toBe(true);
      expect(t).toContain(`star:${leaf}`);
    }
  });

  it("college/seats-renewal is finished: no legacy import, an index.ts front door, listed in finished-modules.json", () => {
    const files = walk(abs("modules/college/seats-renewal")).filter((f) => /\.(ts|tsx)$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const f of files) expect(legacySpecs(f, readFileSync(f, "utf8")), rel(f)).toEqual([]);
    expect(existsSync(abs("modules/college/seats-renewal/index.ts"))).toBe(true);
    const finished = JSON.parse(readFileSync(join(SRC, "..", "scripts/boundaries/finished-modules.json"), "utf8")).finished as string[];
    expect(finished).toContain("src/modules/college/seats-renewal");
  });

  it("the college front doors publish types or pure helpers only (no API client, session store or React UI)", () => {
    expect(reexportTargets(abs("modules/college/institution/index.ts"), read("modules/college/institution/index.ts"))).toEqual(["star:./types/institution"]);
    expect(read("modules/college/institution/index.ts")).toContain("export type * from './types/institution';");
    expect(reexportTargets(abs("modules/college/seats-renewal/index.ts"), read("modules/college/seats-renewal/index.ts"))).toEqual(["star:./seatRenewal"]);
    expect(allImportSpecs(abs("modules/college/seats-renewal/seatRenewal.ts"), read("modules/college/seats-renewal/seatRenewal.ts"))).toEqual(["@/modules/college/institution/doors/types"]);
    expect(factsOf(abs("modules/college/seats-renewal/seatRenewal.ts"), read("modules/college/seats-renewal/seatRenewal.ts")).loads).toEqual([]);
  });

  it("the session cleanup composition root and the auth pages still load the college session through its old path (untouched here)", () => {
    for (const f of ["lib/sessionCleanupRegistrations.ts", "components/auth/OAuthSuccessPage.tsx"]) {
      expect(allImportSpecs(abs(f), read(f)), f).toContain(oldSpec("lib", "institutionSession"));
    }
  });
});

describe("web institution move A1 (AB#3871): test mocks follow the leaves", () => {
  it("no test that reaches a moved file mocks an old path that file no longer loads", () => {
    expect(testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")))).toEqual([]);
  }, 180_000);

  it.each(LEAF_MOCKERS)("%s mocks the leaf, not the old bridge path", (file, pairs) => {
    const mocked = factsOf(abs(file), read(file)).mocks.map((m) => m.id);
    for (const [old, leaf] of pairs) {
      expect(mocked, `${file} still mocks ${old}`).not.toContain(old);
      expect(mocked, `${file} must mock ${leaf}`).toContain(leaf);
    }
  });

  it("a leaf mock reaches no module that did not see the old-path mock before", () => {
    expect(LEAF_MOCKERS.flatMap(([file, pairs]) => newlyExposed(abs(file), read(file), pairs))).toEqual(EXPOSED_OK);
  }, 180_000);

  it("revert proof: the scanners flag a reverted specifier and a vacuous old-path mock", () => {
    const ctx = "modules/college/institution/context/InstitutionContext.tsx";
    const reverted = read(ctx).replace("from '../api/institutionApi'", "from '@/api/institutionApi'");
    expect(factsOf(abs(ctx), reverted).loads).toContain(oldSpec("api", "institutionApi"));
    expect(legacySpecs(abs(ctx), reverted)).toContain(oldSpec("api", "institutionApi"));
    const fake = join(SRC, "tests/unit/synthetic.test.ts");
    const useCtx = 'import { useInstitution } from "@/contexts/InstitutionContext";';
    const vacuous = `vi.mock("@/api/institutionApi", () => ({}));\n${useCtx}`;
    expect(offendersIn(fake, vacuous)).toContain(`tests/unit/synthetic.test.ts mocks api/institutionApi.ts but reaches ${ctx}`);
    expect(offendersIn(fake, vacuous.replace('"@/api/institutionApi"', '"@/modules/college/institution/api/institutionApi"'))).toEqual([]);
    // a full mock of the moved file stops the walk; a type-only import loads nothing
    expect(offendersIn(fake, `vi.mock("@/${ctx.replace(/\.tsx$/, "")}", () => ({}));\n${vacuous}`)).toEqual([]);
    expect(offendersIn(fake, `vi.mock("@/api/institutionApi", () => ({}));\nimport type { ReadOnlyReason } from "@/contexts/InstitutionContext";`)).toEqual([]);
    // a computed vi.mock id is reported, not trusted
    expect(offendersIn(fake, `const id = "@/api/institutionApi";\nvi.mock(id, () => ({}));\n${useCtx}`))
      .toContain(`tests/unit/synthetic.test.ts has a computed vi.mock id and reaches ${ctx}`);
    // the exposure check: an importer through the old bridge, or a moved file that loaded the old bridge at base, is not new; a module
    // outside the moved files that loads the leaf through a door is reported (profile userApi reads the http client through its door)
    const SESSION: [string, string] = [oldSpec("lib", "institutionSession"), "@/modules/college/institution/lib/institutionSession"];
    const sessionMock = `vi.mock("${SESSION[1]}", () => ({}));\n`;
    expect(newlyExposed(fake, `${sessionMock}import "@/lib/sessionCleanupRegistrations";`, [SESSION])).toEqual([]);
    expect(newlyExposed(fake, `${sessionMock}import { listMemberships } from "@/modules/college/institution/api/institutionApi";`, [SESSION])).toEqual([]);
    const HTTP: [string, string] = [oldSpec("lib", "http"), "@/modules/foundation/http/http"]; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001)
    expect(newlyExposed(fake, `vi.mock("${HTTP[1]}", () => ({}));\nimport { getUserProfile } from "@/modules/candidate-features/profile/userApi";`, [HTTP]))
      .toContain("tests/unit/synthetic.test.ts: modules/candidate-features/profile/userApi.ts now sees the @/modules/foundation/http/http mock");
    // the legacy scan names type-only imports too; this file's own probe strings are not mocks
    expect(legacySpecs(fake, 'import type { Student } from "@/types/institution";')).toEqual([oldSpec("types", "institution")]);
    expect(factsOf(abs("tests/unit/refactor/institutionMoveAB3871.test.ts"), read("tests/unit/refactor/institutionMoveAB3871.test.ts")).mocks).toEqual([]);
  });
});
