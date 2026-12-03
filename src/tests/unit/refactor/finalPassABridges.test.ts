/**
 * Stage 3 web final rewire pass A (AB#3825; owner lifted the login/session/layout hold 2026-11-26). Import-path rewires only, in
 * b2c/dashboard, b2c/support-chat, b2c/admin, b2c/app-shell and foundation/session-ui: each legacy specifier (src/lib, src/api, src/hooks,
 * src/components, src/types, src/app) is replaced by a small split door of the module that owns the leaf, or a relative path inside the
 * same module. Ten new one-leaf doors + one type-only door (rows in splitDoors.test.ts). b2c/admin reaches 0 findings (finished).
 * Proves: (1) every door / relative path hands out the very same objects as the old path (Object.is) and the auth door carries no
 * signIn / signOut (they run the session cleanup hooks the @/api/authApi bridge, and since AB#3870 the sessionAuth door, wire first); (2) each rewired file is its base blob with
 * only the listed import specifiers changed (sha256); (3) no rewired file names a dropped old path in any import (type-only included);
 * (4) no test that reaches a rewired file mocks an old path that file no longer loads, and the repointed tests mock the leaf (LEAF_MOCKERS);
 * (5) the legacy imports left in the five folders are exactly the listed held / waiting ones (shrink only); (6) the scanners flag a
 * reverted specifier and a vacuous old-path mock (self-check).
 * Delete together with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";

import { HEADER_AB3893, SIDEBAR_AB3893 } from "./appShellCollegeSlotsAB3893";
import { SRC, factsOf, resolveSpec, walkResolve, walkTest } from "./mockWalkAB3690";
import { undoSyncAB3897 } from "./syncAB3897";
import { undoPR744 } from "./featurePR744";

import * as oHttp from "@/modules/foundation/http/http"; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as dHttp from "@/modules/foundation/http/doors/http";
import * as oLogger from "@/modules/foundation/logger/logger"; // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the leaf stands in
import * as dLogger from "@/modules/foundation/logger/doors/logger";
import * as oAuthApi from "@/modules/foundation/auth/authApi"; // the @/api/authApi bridge was deleted in Stage 5 K-auth-2 (AB#4003): the leaf stands in
import * as dAuthApi from "@/modules/foundation/auth/doors/authApi";
import * as nAuthApi from "@/modules/foundation/auth/authApi";
import * as oTicketCategories from "@/modules/b2c/support-chat/ticketCategories";
import * as dTicketCategories from "@/modules/b2c/support-chat/doors/ticketCategories";
import * as nTicketCategories from "@/modules/b2c/support-chat/ticketCategories";
import * as oDashboardApi from "@/modules/b2c/dashboard/dashboardApi"; // the 5 api/ bridges (dashboard, notifications, user, resume, enhancer) were deleted in Stage 5 D6b (AB#3995): the leaves stand in
import * as dDashboardApi from "@/modules/b2c/dashboard/doors/dashboardApi";
import * as oUseNotificationStream from "@/modules/b2c/notifications/useNotificationStream";
import * as dUseNotificationStream from "@/modules/b2c/notifications/doors/useNotificationStream";
import * as oNotificationsApi from "@/modules/b2c/notifications/notificationsApi";
import * as dNotificationsApi from "@/modules/b2c/notifications/doors/notificationsApi";
import * as oNotificationRoute from "@/modules/b2c/notifications/notificationRoute";
import * as dNotificationRoute from "@/modules/b2c/notifications/doors/notificationRoute";
import * as oUserApi from "@/modules/candidate-features/profile/userApi";
import * as dUserApi from "@/modules/candidate-features/profile/doors/userApi";
import * as oResumeApi from "@/modules/candidate-features/resume-core/resumeApi";
import * as oEnhancerApi from "@/modules/candidate-features/enhancer/enhancerApi";
import * as dEnhancerApi from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import * as dResumeApi from "@/modules/candidate-features/resume-core/doors/resumeApi";
import * as oEnterpriseNavIcons from "@/modules/foundation/ui/EnterpriseNavIcons"; // the 3 components/ bridges were deleted in Stage 5 D6a (AB#3994): the leaf stands in
import * as dEnterpriseNavIcons from "@/modules/foundation/ui/doors/EnterpriseNavIcons";
import * as oSidebarIcons from "@/modules/foundation/ui/SidebarIcons";
import * as dSidebarIcons from "@/modules/foundation/ui/doors/SidebarIcons";
import * as oAuthRedirect from "@/modules/foundation/session/authRedirect";
import * as dAuthRedirect from "@/modules/foundation/session/doors/authRedirect";
import * as oPendingVerification from "@/modules/foundation/session/pendingVerification";
import * as dPendingVerification from "@/modules/foundation/session/doors/pendingVerification";
import * as nTicketAttachmentLink from "@/modules/b2c/support-chat/components/TicketAttachmentLink";
import type * as DoorAuthTypes from "@/modules/foundation/session/doors/authTypes";
import type * as LeafAuthTypes from "@/modules/foundation/session/authTypes";
import type { Notification as OldNotification } from "@/modules/b2c/notifications/notificationsApi";
import type { Notification as DoorNotification } from "@/modules/b2c/notifications/doors/notificationsApi";
import { oldSpec } from "./stage5Deleted";
// the walk follows a bridge deleted in a Stage 5 D PR (D5a, AB#3985): its text comes back from git history
import { readFileSync as readFileOrDeleted } from "./stage5Undo";

type Mod = Record<string, unknown>;
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const abs = (p: string) => join(SRC, p);

// ---- (1) one object per name -------------------------------------------------------------------------------------------------------
// [old path, old module, new module (door, or the leaf a relative path lands on), names compared (null: every name of the old path)]
const SAME: Array<[string, Mod, Mod, string[] | null]> = [
  [oldSpec("lib", "http"), oHttp as Mod, dHttp as Mod, null],
  [oldSpec("lib", "logger"), oLogger as Mod, dLogger as Mod, null],
  [oldSpec("lib", "ticketCategories"), oTicketCategories as Mod, dTicketCategories as Mod, null],
  [`${oldSpec("lib", "ticketCategories")} (support-chat relative)`, oTicketCategories as Mod, nTicketCategories as Mod, null],
  [oldSpec("api", "dashboardApi"), oDashboardApi as Mod, dDashboardApi as Mod, null],
  [oldSpec("hooks", "useNotificationStream"), oUseNotificationStream as Mod, dUseNotificationStream as Mod, null],
  [oldSpec("api", "notificationsApi"), oNotificationsApi as Mod, dNotificationsApi as Mod, null],
  [oldSpec("lib", "notificationRoute"), oNotificationRoute as Mod, dNotificationRoute as Mod, null],
  [oldSpec("api", "userApi"), oUserApi as Mod, dUserApi as Mod, null],
  [oldSpec("api", "resumeApi"), oResumeApi as Mod, dResumeApi as Mod, null],
  [`${oldSpec("api", "enhancerApi")} (getEnhancementHistory, added to the partial enhancer door)`, oEnhancerApi as Mod, dEnhancerApi as Mod, ["getEnhancementHistory"]],
  [oldSpec("components", "icons", "EnterpriseNavIcons"), oEnterpriseNavIcons as Mod, dEnterpriseNavIcons as Mod, null],
  [oldSpec("components", "icons", "SidebarIcons"), oSidebarIcons as Mod, dSidebarIcons as Mod, null],
  [oldSpec("lib", "authRedirect"), oAuthRedirect as Mod, dAuthRedirect as Mod, null],
  [oldSpec("lib", "pendingVerification"), oPendingVerification as Mod, dPendingVerification as Mod, null],
  [oldSpec("components", "common", "TicketAttachmentLink"), nTicketAttachmentLink as Mod, nTicketAttachmentLink as Mod, ["default"]],
  // the (ai)/chatbot/_components/ChatApp bridge was deleted in Stage 5 D3b (AB#3977); its row is gone (b2cSupportChatFinishBridges.test.ts checks the moved leaf)
  [oldSpec("api", "authApi"), oAuthApi as Mod, dAuthApi as Mod, ["getGoogleLoginUrl", "getLinkedInLoginUrl", "refreshAccessToken", "resendVerificationEmail"]],
];
const AUTH_DOOR_NAMES = ["getGoogleLoginUrl", "getLinkedInLoginUrl", "refreshAccessToken", "resendVerificationEmail"];

// ---- (2) rewired files: [file under src/, sha256 of the base blob (develop2-refactor 0bcc14ea), [new text, base text] pairs] -----------
const HTTP = "@/modules/foundation/http/doors/http";
const LOG = "@/modules/foundation/logger/doors/logger";
const AUTH = "@/modules/foundation/auth/doors/authApi";
const TC = "@/modules/b2c/support-chat/doors/ticketCategories";
const S = "@/modules/foundation/session/doors/";
const N = "@/modules/b2c/notifications/doors/";
const SH = "modules/b2c/dashboard/components/support-history/";
const SC = "modules/b2c/support-chat/";
const ADMIN = "modules/b2c/admin/api/";
const SHELL = "modules/b2c/app-shell/components/";
const SUI = "modules/foundation/session-ui/";
type Pair = [string, string];
const REWIRED: Array<[string, string, Pair[]]> = [
  [`${SH}TicketBadges.tsx`, "71513ebe1503849a243fdd5a74308867455a53999f839ad493ed0bc4d848c32c", [[`"${TC}"`, '"@/lib/ticketCategories"']]],
  [`${SH}MyTicketsSection.tsx`, "68f557cd3a00af03f805ac13ca248307fc0a1b9660f35d1c68f981cc796ce33a", [[`"${TC}"`, '"@/lib/ticketCategories"']]], // gitleaks:allow (sha256 file pin, not a secret)
  [`${SH}TicketDetailModal.tsx`, "0c5ded754f7d013734ed1f1461ff2794dd875bd1b1f096133d24d4c1aac64338", [[`"${TC}"`, '"@/lib/ticketCategories"']]], // gitleaks:allow (sha256 file pin, not a secret)
  [`${SH}ticketView.ts`, "1bcdcd7512d260f50e52b32e77eadad7bc715b306622471cd935de03a1213d2c", [[`"${TC}"`, '"@/lib/ticketCategories"']]],
  ["modules/b2c/dashboard/dashboardApi.ts", "6d0a15ca4ca41e08a7a0c66847ea40fe24c8d8ba426dc80dbf9bf778cd83c822", [[`'${HTTP}'`, "'@/lib/http'"]]],
  ["modules/b2c/dashboard/insightsApi.ts", "e7c9eb24380c3922147217fcb4e9689e0ba3878bb38d5cdcf01607cf0d44e745", [[`'${HTTP}'`, "'@/lib/http'"]]],
  [`${SC}chatbotApi.ts`, "38eb1576193fd18a5b078153d8ee63496d57ca494303c706389624d18b34f692", [
    [`"${HTTP}"`, '"@/lib/http"'], [`"${LOG}"`, '"@/lib/logger"'], [`"${AUTH}"`, '"@/api/authApi"']]],
  [`${SC}components/ChatApp.tsx`, "d3bc79c15ff6a77f3c3738512e696fb4e2b512271206b6936e7a4d5b68446495", [
    ["CANCELLABLE_TICKET_STATUSES } from '../ticketCategories';", "CANCELLABLE_TICKET_STATUSES } from '@/lib/ticketCategories';"],
    ["import TicketAttachmentLink from './TicketAttachmentLink';", "import TicketAttachmentLink from '@/components/common/TicketAttachmentLink';"],
    ["  stashTicketContext,\n} from '../ticketCategories';", "  stashTicketContext,\n} from '@/lib/ticketCategories';"],
    // AB#3846 (final rewire pass B): the account-change signal through the foundation/session door (#649 added it)
    [`'${S}accountChange'`, "'@/lib/accountChange'"]]],
  [`${SC}components/ChatbotWidget.tsx`, "99ccaebb1199c4de8c0bd79772b6809e27a866a4ca5c5dea07e5b5a35745884d", [
    ["import('./ChatApp')", "import('@/app/(ai)/chatbot/_components/ChatApp')"]]],
  [`${ADMIN}adminAiSpendApi.ts`, "b377c4485721339aadf1a9c7fc6c7b5253637c0e2ae60930e061e2272b496588", [[`'${HTTP}'`, "'@/lib/http'"]]],
  [`${ADMIN}adminAiUsageApi.ts`, "9f7c20fd3ebb72a875d5f34fc88013fcea9cc2143bda021a8668ca2cff04e640", [[`'${HTTP}'`, "'@/lib/http'"]]],
  [`${ADMIN}adminSystemConfigApi.ts`, "db5809590023838dc39431012cef7d07c9512a71bc3fe3dfad94fa56feb257ea", [[`'${HTTP}'`, "'@/lib/http'"]]],
  [`${ADMIN}adminTicketApi.ts`, "7cf67e823a43fc81e8aa68340044ba9d949beb119eb4e71c8689d444a40d98c4", [[`'${HTTP}'`, "'@/lib/http'"]]],
  // re-pinned: credits card widened, progress ring moved right, avatar shows a loader until the profile arrives
  [`${SHELL}Header.tsx`, "acefe606834e125fa06bff54a0e0ad8a1857daf5609707b301f8d63a20c2ce92", [
    ["'@/modules/foundation/ui/doors/EnterpriseNavIcons'", "'@/components/icons/EnterpriseNavIcons'"],
    [`'${N}useNotificationStream'`, "'@/hooks/useNotificationStream'"],
    [`'${N}useUnreadNotificationsCount'`, "'@/hooks/useUnreadNotificationsCount'"],
    ["'@/modules/candidate-features/profile/doors/userApi'", `'${oldSpec("api", "userApi")}'`],
    ["'@/modules/b2c/dashboard/doors/dashboardApi'", `'${oldSpec("api", "dashboardApi")}'`],
    [`'${LOG}'`, "'@/lib/logger'"],
    [`'${N}notificationsApi'`, `'${oldSpec("api", "notificationsApi")}'`],
    [`'${N}notificationRoute'`, "'@/lib/notificationRoute'"]]],
  // base blob of the AB#3806 move (its DashboardContext door line stays)
  [`${SHELL}Sidebar.tsx`, "94fa12881365a7b74510f9109ea8de86c314bf32e40a9ad88f6ca4c64ea0e936", [
    ['"@/modules/candidate-features/resume-core/doors/resumeApi"', `"${oldSpec("api", "resumeApi")}"`],
    ['"@/modules/candidate-features/enhancer/doors/enhancerApi"', `"${oldSpec("api", "enhancerApi")}"`],
    ['"@/modules/foundation/ui/doors/EnterpriseNavIcons"', '"@/components/icons/EnterpriseNavIcons"'],
    ['"@/modules/foundation/ui/doors/SidebarIcons"', '"@/components/icons/SidebarIcons"'],
    // AB#3846 (final rewire pass B): the resume nav memory through the candidate-features/ats door
    ['"@/modules/candidate-features/ats/doors/resumeNavMemory"', '"@/lib/resumeNavMemory"']]],
  [`${SUI}EmailVerificationBanner.tsx`, "85293c4943485c469acddd6fc9df2d6e2d27c8c539f0df7cdf4154a7fedec1f1", [
    [`"${AUTH}"`, '"@/api/authApi"'], [`"${LOG}"`, '"@/lib/logger"']]],
  [`${SUI}OTPVerificationInput.tsx`, "e003a1929c5f66721a4022fbfb7259c93d0e4f0f16a565e2262f2b0f9e931d15", [[`"${LOG}"`, '"@/lib/logger"']]],
  [`${SUI}SignUpModal.tsx`, "56eec4da34d26502ff83c96fa1d342e78f1b42605fa1d3d787ebb38a0708dd59", [
    [`"${S}authTypes"`, '"@/types/authTypes"'], [`"${S}authMessages"`, '"@/lib/authMessages"'], [`"${S}authRedirect"`, '"@/lib/authRedirect"'],
    [`"${S}pendingVerification"`, '"@/lib/pendingVerification"']]],
  [`${SUI}SocialLoginButtons.tsx`, "935e2fa59b8134a3308f6b8af9a2d47e568e75626ddd76d35fcfc055c69eb5e8", [
    [`"${AUTH}"`, '"@/api/authApi"'], [`"${S}authMessages"`, '"@/lib/authMessages"'], [`"${S}authRedirect"`, '"@/lib/authRedirect"']]],
  [`${SUI}VerificationRecovery.tsx`, "2f854d805d9d046974196fcc860b6a9059038c774cd6435ef7aca194b672167e", [
    [`"${S}pendingVerification"`, '"@/lib/pendingVerification"']]],
];
// Files whose behaviour changed on purpose after this rewire (develop2 #656 chatbot redesign, brought in by sync 1128 AB#3983): their bytes
// are no longer the base blob. The byte check pins them to develop2 de0b520c's blob instead (sha256 of the file as on disk); the exact-once
// specifier check, the old-path scans and the mock checks below still run on them.
const CHANGED_SINCE: Record<string, string> = {
  "modules/b2c/support-chat/chatbotApi.ts": "faeb29fe5ed9217c83c3c66ab73ac3fe9a2e08174b415a0728a654a50c49835c", // gitleaks:allow (sha256 pin of develop2's file, not a secret)
  "modules/b2c/support-chat/components/ChatApp.tsx": "6c05d12187d8b8b4cdb6f8e12a4799c28d856ab54e785ae7771bed24edc6a25c", // gitleaks:allow (sha256 pin of develop2's file, not a secret)
  "modules/b2c/support-chat/components/ChatbotWidget.tsx": "aebe535448f139112ab14471ce960f11f33cfcad28eb1cbfd669ee6e0f1f1fb5", // gitleaks:allow (sha256 pin of develop2's file, not a secret)
};
const unquote = (s: string) => s.match(/['"]([^'"]+)['"]/)?.[1] as string;
// AB#3870 (part C, signIn / signOut door): later import rewires of two of the files above, reversed before the base-blob pin only. They
// stay out of BYPASSED_BY: their mock checks live in authSessionDoorAB3870.test.ts, which accepts a test that mocks the old path for
// another importer (the OAuth success pages) as long as it mocks the door too.
// AB#3893 (final pass C2) did the same for the app-shell Header and Sidebar (credits door, sessionAuth door, college slots); their mock checks
// live in appShellBillingFinalAB3893.test.ts.
const LATER_PAIRS: Record<string, Array<[string, string]>> = {
  [`${SUI}OTPVerificationInput.tsx`]: [['"@/modules/foundation/auth/doors/sessionAuth"', '"@/api/authApi"']],
  [`${SUI}SignUpModal.tsx`]: [['"@/modules/foundation/auth/doors/sessionAuth"', '"@/api/authApi"']],
  [`${SHELL}Header.tsx`]: HEADER_AB3893,
  [`${SHELL}Sidebar.tsx`]: SIDEBAR_AB3893,
};
// built from parts so the text scan of finishAdminRewire.test.ts (a vi.mock of an old path next to an admin consumer name) never reads this
// file's probe strings as a real mock
const OLD_HTTP = ["@", "lib", "http"].join("/");

// ---- (3)/(4) rewired file -> old specifiers it named at base and no longer names. SignUpModal's authTypes and the Header's Notification
// imports name types only (erased at build), but they are plain named imports, so the scanner counts them as loads, like the others.
const BYPASSED_BY: Record<string, string[]> = Object.fromEntries(REWIRED.map(([f, , pairs]) => [f, [...new Set(pairs.map(([, old]) => unquote(old)))]]));

// tests whose old-path mocks were repointed to the leaf: [test file under src/, [old specifier it must no longer mock, leaf it mocks]]
type Pairs = ReadonlyArray<readonly [string, string]>;
const HTTP_M = [oldSpec("lib", "http"), "@/modules/foundation/http/http"] as const;
const AUTH_M = [oldSpec("api", "authApi"), "@/modules/foundation/auth/authApi"] as const; // deleted in Stage 5 K-auth-2 (AB#4003)
const RESUME_M = [oldSpec("api", "resumeApi"), "@/modules/candidate-features/resume-core/resumeApi"] as const;
const DASH_M = [oldSpec("api", "dashboardApi"), "@/modules/b2c/dashboard/dashboardApi"] as const;
const USER_M = [oldSpec("api", "userApi"), "@/modules/candidate-features/profile/userApi"] as const;
const STREAM_M = [oldSpec("hooks", "useNotificationStream"),"@/modules/b2c/notifications/useNotificationStream"] as const;
const UNREAD_M = [oldSpec("hooks", "useUnreadNotificationsCount"), "@/modules/b2c/notifications/useUnreadNotificationsCount"] as const;
const REDIRECT_M = [oldSpec("lib", "authRedirect"), "@/modules/foundation/session/authRedirect"] as const;
const T = "tests/unit/";
const LEAF_MOCKERS: Array<[string, Pairs]> = [
  [`${ADMIN}adminTicketApi.test.ts`, [HTTP_M]],
  [`${T}api/chatbotApiAttachments.test.ts`, [AUTH_M]],
  [`${T}api/escalateToSupportIssueType.test.ts`, [AUTH_M]],
  [`${T}components/EmailVerificationBanner.test.tsx`, [AUTH_M]],
  ...["college/CollegeFeatureNav.test.tsx", "components/SidebarPrepRoutes.test.tsx", "components/SidebarResumeRestore.test.tsx",
    "components/SidebarStudentNav.test.ts"].map((n) => [`${T}${n}`, [RESUME_M]] as [string, Pairs]),
  // Codex r1: missed by the walk while a later function-scoped vi.doMock of Sidebar counted as blocking
  [`${T}components/SidebarAndShellByRole.test.tsx`, [RESUME_M]],
  ...["components/HeaderProfileDropdown.test.tsx", "components/HeaderProvidedBy.test.tsx", "features/auth/sessionAvatarAndRefresh401.test.tsx"]
    .map((n) => [`${T}${n}`, [STREAM_M, UNREAD_M, USER_M, DASH_M]] as [string, Pairs]),
  ...["features/auth/AuthModal.test.tsx", "features/auth/AuthModalSignInOnly.test.tsx"].map((n) => [`${T}${n}`, [REDIRECT_M]] as [string, Pairs]),
];

// ---- (5) legacy imports left in the five folders (shrink only) ------------------------------------------------------------------------
// held by the owner 2026-11-26 (institution / college code, frozen credits + quota), the session composition root (signIn / signOut stay on
// the @/api/authApi bridge, WEB_SESSION_ADAPTER_DESIGN.md 2.6), waiting for open PR #649's new doors (resumeNavMemory -> ats/store,
// accountChange -> foundation/session/doors/accountChange): part B. AB#3846 (part B) rewired those three, so they are gone from the lists.
const LEFT: Record<string, string[]> = {
  "b2c/dashboard": [], // AB#3869: quotaApi through the b2c/billing door (finished)
  "b2c/support-chat": [],
  "b2c/admin": [],
  "b2c/app-shell": [], // AB#3893 (final pass C2): credits door, sessionAuth door and college slots (finished)
  "foundation/session-ui": [
    // AB#3870 (part C) moved the three signIn / signOut imports to the foundation/auth sessionAuth door: none left
  ],
};

// every module specifier the file names in an import / export-from declaration, import() or require(), type-only ones included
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
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const legacyIn = (mod: string): string[] =>
  walk(abs(`modules/${mod}`)).filter((f) => /\.(ts|tsx)$/.test(f))
    .flatMap((f) => [...new Set(allImportSpecs(f, readFileSync(f, "utf8")).filter((s) => s.startsWith("@/") && !s.startsWith("@/modules/")))]
      .map((s) => `${rel(f).slice(`modules/${mod}/`.length)}|${s}`))
    .sort();

/** The rewired files (BYPASSED_BY keys) a test loads at runtime (mockWalkAB3690.walkTest). */
const reached = (testFile: string, text: string): string[] => {
  const watch = new Set(Object.keys(BYPASSED_BY).map(abs));
  return [...walkTest(testFile, text).reached].filter((f) => watch.has(f));
};
/** "<test> mocks <old> but reaches <file>" for every bypassed old-path vi.mock / doMock (the test's own or a running helper's). */
const offendersIn = (testFile: string, text: string): string[] => {
  const { reached: all, mocked, computed } = walkTest(testFile, text);
  const hit = Object.keys(BYPASSED_BY).filter((f) => all.has(abs(f)));
  return hit.flatMap((f) => [
    ...BYPASSED_BY[f].filter((old) => mocked.has(walkResolve(abs(f), old) as string)).map((old) => `${rel(testFile)} mocks ${old} but reaches ${f}`),
    ...(computed ? [`${rel(testFile)} has a computed vi.mock id and reaches ${f}`] : []),
  ]);
};
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));

// a file that only re-exports (a door, index or plain bridge, optionally with a directive): it hands a mock through, so its importers count
const reexportCache = new Map<string, boolean>();
const reexportOnly = (f: string): boolean => {
  if (!reexportCache.has(f)) {
    const sf = ts.createSourceFile(f, readFileOrDeleted(f, "utf8"), ts.ScriptTarget.Latest, true);
    reexportCache.set(f, sf.statements.length > 0 && sf.statements.every((st) =>
      (ts.isExportDeclaration(st) && st.moduleSpecifier !== undefined) || (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression))));
  }
  return reexportCache.get(f) as boolean;
};
const depsOf = (f: string): string[] =>
  factsOf(f, readFileOrDeleted(f, "utf8")).loads.map((s) => walkResolve(f, s)).filter((d): d is string => d !== null);
const reachesLeaf = (d: string, leaf: string, bridge: string | null, seen = new Set<string>()): boolean => {
  if (d === leaf) return true;
  if (d === bridge || seen.has(d) || !reexportOnly(d)) return false;
  seen.add(d);
  return depsOf(d).some((x) => reachesLeaf(x, leaf, bridge, seen));
};
/** A leaf mock reaches every importer of the leaf, so a repoint must not expose the mock to a module that did not see it before: each loaded
 * module that imports the leaf (directly or through re-export-only files, not through the old bridge) must be a file rewired away from that
 * old bridge in this PR. */
const newlyExposed = (testFile: string, text: string, pairs: Pairs): string[] => {
  const loaded = walkTest(testFile, text).reached;
  return pairs.flatMap(([old, leafSpec]) => {
    const leaf = resolveSpec(testFile, leafSpec) as string;
    const bridge = walkResolve(testFile, old); // a bridge deleted in Stage 5 D6b still resolves (virtual file)
    return [...loaded]
      .filter((f) => f !== testFile && f !== bridge && !reexportOnly(f) && !(BYPASSED_BY[rel(f)] ?? []).includes(old)
        && depsOf(f).some((d) => reachesLeaf(d, leaf, bridge)))
      .map((f) => `${rel(testFile)}: ${rel(f)} now sees the ${leafSpec} mock`);
  });
};

describe("web final rewire pass A (AB#3825): one object per name", () => {
  it.each(SAME)("%s: the new path hands out the very same values", (_p, oldM, newM, only) => {
    const list = only ?? names(oldM);
    expect(list.length).toBeGreaterThan(0);
    for (const k of list) {
      expect(k in newM, k).toBe(true);
      expect(Object.is(oldM[k], newM[k]), k).toBe(true);
    }
  });

  it("the HTTP door and the old path hand out one client instance (default and named, plus the admin session refresh)", () => {
    expect(dHttp.default).toBe(oHttp.default);
    expect(dHttp.httpClient).toBe(oHttp.httpClient);
    expect(dHttp.refreshAdminSession).toBe(oHttp.refreshAdminSession);
  });

  it("the auth door exports exactly the four non-session calls, each the leaf's; signIn / signOut stay on the composition-root bridge", () => {
    expect(names(dAuthApi as Mod)).toEqual(AUTH_DOOR_NAMES);
    for (const k of AUTH_DOOR_NAMES) expect((dAuthApi as Mod)[k]).toBe((nAuthApi as Mod)[k]);
    expect("signIn" in dAuthApi).toBe(false);
    expect("signOut" in dAuthApi).toBe(false);
    // only signIn / signOut run the session cleanup hooks, so a page that reaches the four calls without the bridge loses nothing
    const leaf = read("modules/foundation/auth/authApi.ts");
    const fnOf = (i: number) => [...leaf.slice(0, i).matchAll(/^export const (\w+) = async/gm)].pop()?.[1];
    const runners = [...leaf.matchAll(/runSessionCleanup\(/g)].map((m) => fnOf(m.index as number));
    expect(runners.length).toBeGreaterThan(0);
    expect([...new Set(runners)].sort()).toEqual(["signIn", "signOut"]);
  });

  it("the type door re-exports the very same auth form types; the Header's Notification type is the same through its door", () => {
    // the old @/types/authTypes bridge was deleted in Stage 5 D1c (AB#3964); the door is compared with the leaf it re-exports
    expectTypeOf<DoorAuthTypes.SignUpForm>().toEqualTypeOf<LeafAuthTypes.SignUpForm>();
    expectTypeOf<DoorAuthTypes.LoginForm>().toEqualTypeOf<LeafAuthTypes.LoginForm>();
    expectTypeOf<DoorAuthTypes.ErrorState>().toEqualTypeOf<LeafAuthTypes.ErrorState>();
    expectTypeOf<DoorAuthTypes.LoadingState>().toEqualTypeOf<LeafAuthTypes.LoadingState>();
    expectTypeOf<DoorAuthTypes.FormType>().toEqualTypeOf<LeafAuthTypes.FormType>();
    expectTypeOf<DoorAuthTypes.ValidationError>().toEqualTypeOf<LeafAuthTypes.ValidationError>();
    expectTypeOf<DoorNotification>().toEqualTypeOf<OldNotification>();
  });
});

describe("web final rewire pass A (AB#3825): byte identity and specifiers", () => {
  it.each(REWIRED)("%s is its base blob (or its pinned develop2 blob) with only the listed import specifiers changed", (file, base, pairs) => {
    const disk = read(file);
    // sync AB#3897: develop2 #657 changed dashboardApi.ts; the helper proves it is develop2's file and returns the pre-sync text
    let text = undoSyncAB3897(file, undoPR744(file, disk)); // develop2 PR #744's Sidebar prefetch put back first (featurePR744.ts)
    for (const [now, then] of [...pairs, ...(LATER_PAIRS[file] ?? [])]) {
      expect(text.split(now).length - 1, `${file}: ${now}`).toBe(1);
      text = text.replace(now, then);
    }
    // sync AB#3983: a CHANGED_SINCE file is develop2 de0b520c's blob byte for byte; every other file is its base blob after the reversal
    if (file in CHANGED_SINCE) expect(sha(disk), `${file} is develop2 de0b520c's blob`).toBe(CHANGED_SINCE[file]);
    else expect(sha(text)).toBe(base);
  });

  it("no rewired file loads an old path it bypasses, or names a dropped old path in any import (type-only included)", () => {
    for (const [f, olds] of Object.entries(BYPASSED_BY)) {
      expect(factsOf(abs(f), read(f)).loads.filter((s) => olds.includes(s)), f).toEqual([]);
    }
    for (const [f, olds] of Object.entries(BYPASSED_BY)) {
      expect(allImportSpecs(abs(f), read(f)).filter((s) => olds.includes(s)), f).toEqual([]);
    }
  });

  it.each(Object.entries(LEFT))("src/modules/%s keeps exactly the listed legacy imports (held or waiting; shrink only)", (mod, left) => {
    expect(legacyIn(mod)).toEqual([...left].sort());
  });
});

describe("web final rewire pass A (AB#3825): test mocks follow the leaves", () => {
  it("no test that reaches a rewired file mocks an old path that file bypasses", () => {
    const offenders = testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  }, 120_000);

  it.each(LEAF_MOCKERS.length ? LEAF_MOCKERS : [["(none)", []] as [string, Pairs]])("%s mocks the leaf, not the old bridge path", (file, pairs) => {
    if (file === "(none)") return;
    const text = read(file);
    const mocked = factsOf(abs(file), text).mocks.map((m) => m.id);
    for (const [old, leaf] of pairs) {
      expect(mocked, `${file} still mocks ${old}`).not.toContain(old);
      expect(mocked, `${file} must mock ${leaf}`).toContain(leaf);
    }
    expect(reached(abs(file), text).length, `${file} reaches a rewired file`).toBeGreaterThan(0);
  });

  it("a leaf mock reaches no module that did not see the old-path mock before (only the rewired files moved off the old path)", () => {
    expect(LEAF_MOCKERS.flatMap(([file, pairs]) => newlyExposed(abs(file), read(file), pairs))).toEqual([]);
  }, 120_000);

  it("revert proof: the scanners flag a reverted specifier and a vacuous old-path mock", () => {
    const api = `${SC}chatbotApi.ts`;
    const reverted = read(api).replace(`from "${HTTP}"`, `from "${OLD_HTTP}"`);
    expect(factsOf(abs(api), reverted).loads).toContain(OLD_HTTP);
    const fake = join(SRC, "tests/unit/synthetic.test.ts");
    const useApi = `import { getSupportTickets } from "@/${api.replace(/\.ts$/, "")}";`;
    const vacuous = `vi.mock("${OLD_HTTP}", () => ({}));\n${useApi}`;
    expect(offendersIn(fake, vacuous)).toEqual([`tests/unit/synthetic.test.ts mocks ${OLD_HTTP} but reaches ${api}`]);
    expect(offendersIn(fake, vacuous.replace(`"${OLD_HTTP}"`, '"@/modules/foundation/http/http"'))).toEqual([]);
    // a vi.doMock (scoped to where it runs) of the static importer does not hide the earlier static import (Codex r1, SidebarAndShellByRole)
    const sidebar = "@/app/_wiring/CollegeSidebar"; // the Sidebar old-path bridge became this app-layer wiring file in Stage 5 (AB#4010)
    const OLD_RESUME = oldSpec("api", "resumeApi"); // built from parts: a probe string, not a mock of the deleted bridge
    const scopedDoMock = `vi.mock("${OLD_RESUME}", () => ({}));\nimport S from "${sidebar}";\n` +
      `it("x", () => { vi.doMock("${sidebar}", () => ({ default: () => null })); });`;
    expect(offendersIn(fake, scopedDoMock)).toEqual([`tests/unit/synthetic.test.ts mocks ${OLD_RESUME} but reaches ${SHELL}Sidebar.tsx`]);
    expect(offendersIn(fake, scopedDoMock.replace(`vi.mock("${OLD_RESUME}"`, 'vi.mock("@/modules/candidate-features/resume-core/resumeApi"')))
      .toEqual([]);
    // a full (hoisted) mock of the rewired file stops the walk; a type-only import loads nothing
    expect(offendersIn(fake, `vi.mock("@/${api.replace(/\.ts$/, "")}", () => ({}));\n${vacuous}`)).toEqual([]);
    expect(reached(fake, `import type { SupportTicket } from "@/${api.replace(/\.ts$/, "")}";`)).toEqual([]);
    // a computed vi.mock id is reported, not trusted
    expect(offendersIn(fake, `const id = "${OLD_HTTP}";\nvi.mock(id, () => ({}));\n${useApi}`))
      .toContain(`tests/unit/synthetic.test.ts has a computed vi.mock id and reaches ${api}`);
    // a type-only import loads nothing but the all-imports scan still names it
    const typeOnly = 'import type { SignUpForm } from "@/types/authTypes";';
    expect(factsOf(fake, typeOnly).loads).toEqual([]);
    expect(allImportSpecs(fake, typeOnly)).toEqual([oldSpec("types", "authTypes")]);
    // the exposure check: a module outside this PR's rewires that imports the leaf through a door is reported (BuildResumeButton reads
    // isAuthenticated through the foundation/auth door); the rewired consumer and a module on the old bridge are not
    const leafMock = `vi.mock("${AUTH_M[1]}", () => ({}));\n`;
    expect(newlyExposed(fake, `${leafMock}import B from "@/modules/b2c/marketing/landing/BuildResumeButton";`, [AUTH_M]))
      .toEqual(["tests/unit/synthetic.test.ts: modules/b2c/marketing/landing/BuildResumeButton.tsx now sees the @/modules/foundation/auth/authApi mock"]);
    expect(newlyExposed(fake, `${leafMock}import E from "@/${SUI}EmailVerificationBanner";`, [AUTH_M])).toEqual([]);
    // AB#3870: useAuth now takes signOut through the sessionAuth door, which is not a pure re-export (it loads the session cleanup
    // registrations first), so the scan reports the door as a new leaf-mock consumer; a module still on the old bridge is not reported
    expect(newlyExposed(fake, `${leafMock}import { useAuth } from "@/${SUI}useAuth";`, [AUTH_M]))
      .toEqual(["tests/unit/synthetic.test.ts: modules/foundation/auth/doors/sessionAuth.ts now sees the @/modules/foundation/auth/authApi mock"]);
    expect(newlyExposed(fake, `${leafMock}import O from "@/components/auth/OAuthSuccessPage";`, [AUTH_M])).toEqual([]);
    const chatApp = oldSpec("app", "(ai)", "chatbot", "_components", "ChatApp");
    expect(allImportSpecs(fake, `const C = dynamic(() => import('${chatApp}'));`)).toEqual([chatApp]);
    // the AST scan ignores this file's own probe strings
    expect(factsOf(abs("tests/unit/refactor/finalPassABridges.test.ts"), read("tests/unit/refactor/finalPassABridges.test.ts")).mocks).toEqual([]);
  });
});
