/**
 * Stage 3 web finish step 2: API clients to their module homes (AB#3807; moved, not finished). git mv, bytes identical except import lines:
 * src/api/parserApi.ts -> candidate-features/resume-core/parserApi.ts (only its type-only api.types import changes; it keeps @/lib/http and
 * @/lib/tracing until the session-client rewire wave), src/api/adminTicketApi.ts (+ its co-located test) -> b2c/admin/api/ (its logger import
 * uses the foundation/logger door like the sibling admin clients; @/lib/http stays). The module importers of parserApi use the new 12-name
 * resume-core door, the admin ticket components import the leaf relatively, and b2c/support-chat imports chatbotApi relatively, chatbotAuth
 * through the new foundation/session one-leaf door and userApi through the profile door (chatbotApi and chatbotAuth were moved earlier,
 * AB#3440 / AB#3443); the b2c/dashboard support-history files reach chatbotApi through the new b2c/support-chat one-leaf door. Proves: (1) each old path exposes exactly its base runtime names, every value the very same object as the leaf's;
 * (2) the bridge text is exactly the repo style and each moved file is its base blob with only the listed lines changed (sha256);
 * (3) every rewired file has its new import lines and no import declaration (type-only ones included) of an old specifier it dropped; (4) no test that reaches a moved or
 * rewired file mocks an old path that file no longer loads (BYPASSED_BY, transitive walk that does not enter fully mocked modules), and the
 * repointed tests mock the leaf (LEAF_MOCKERS); (5) the scanners flag a reverted specifier and a vacuous old-path mock (self-check).
 * Delete together with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { SRC, factsOf, resolveSpec, walkResolve, walkTest } from "./mockWalkAB3690";
import { SYNC_AB3897_ADDED_NAMES, undoSyncAB3897 } from "./syncAB3897";
import { isStage5Deleted, oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";

// the parserApi, adminTicketApi, chatbotAuth, userApi and chatbotApi bridges were deleted in Stage 5 D6b (AB#3995): the leaf stands in for each
import * as oParserApi from "@/modules/candidate-features/resume-core/parserApi";
import * as oAdminTicketApi from "@/modules/b2c/admin/api/adminTicketApi";
import * as oChatbotAuth from "@/modules/foundation/session/chatbotAuth";
import * as oUserApi from "@/modules/candidate-features/profile/userApi";
import * as oChatbotApi from "@/modules/b2c/support-chat/chatbotApi";

import * as nParserApi from "@/modules/candidate-features/resume-core/parserApi";
import * as dParserApi from "@/modules/candidate-features/resume-core/doors/parserApi";
import * as nAdminTicketApi from "@/modules/b2c/admin/api/adminTicketApi";
import * as nChatbotAuth from "@/modules/foundation/session/chatbotAuth";
import * as dChatbotAuth from "@/modules/foundation/session/doors/chatbotAuth";
import * as dUserApi from "@/modules/candidate-features/profile/doors/userApi";
import * as nChatbotApi from "@/modules/b2c/support-chat/chatbotApi";
import * as dChatbotApi from "@/modules/b2c/support-chat/doors/chatbotApi";

type Mod = Record<string, unknown>;
const AB = "AB#3807";
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const RC = "modules/candidate-features/resume-core/";
const ADMIN = "modules/b2c/admin/";
const SC = "modules/b2c/support-chat/";
const SH = "modules/b2c/dashboard/components/support-history/";
// built from parts so the text scan of finishAdminRewire.test.ts (vi.mock of an old path next to an admin consumer) never reads
// this file's probe strings as a real mock
const OLD_LOGGER = ["@", "lib", "logger"].join("/");
// old-path bridges deleted in Stage 5 D6b (AB#3995), built at runtime so no literal names a deleted path
const OLD_PARSER = oldSpec("api", "parserApi");
const OLD_TICKETS = oldSpec("api", "adminTicketApi");
const OLD_CHAT_API = oldSpec("api", "chatbotApi");
const OLD_CHAT_AUTH = oldSpec("api", "chatbotAuth");
const OLD_USER_API = oldSpec("api", "userApi");
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/${leaf} - delete in Stage 5`;

const PARSER_NAMES = ["buildExportRequestBody", "default", "deleteResume", "downloadResumeJson", "downloadResumePdf", "enhanceKeywords",
  "getMatchAnalytics", "getParsedJDDetails", "getResume", "listAllMatches", "matchResumeAndJD", "matcherDeleteSection", "matcherEnhanceApply",
  "matcherEnhanceRemove", "matcherUpdateSections", "parseJDByJob", "parseJDFile", "parseJDText", "parseJDUrl", "parseResume",
  "parseResumeFromProfile", "parserApi", "previewResume"];
const ADMIN_TICKET_NAMES = ["addInternalNote", "assignTicket", "closeTicket", "downloadTicketAttachment", "escalateTicket", "exportAdminTickets",
  "getApiErrorMessage", "getAssignableStaff", "getTicketDetails", "getTicketStats", "listAdminTickets", "localDateToUtcIso", "resolveTicket",
  "sendTicketReply", "updateTicketPriority", "updateTicketStatus"];
// the names the module importers of parserApi use (Overview 7, AnalysisContent 5; resumeatsapi and fixResumeForJob use a subset)
const PARSER_DOOR_NAMES = ["downloadResumePdf", "getMatchAnalytics", "getResume", "matchResumeAndJD", "matcherDeleteSection", "matcherEnhanceApply",
  "matcherEnhanceRemove", "matcherUpdateSections", "parseJDFile", "parseJDText", "parseJDUrl", "parseResume"];

// [old path under src/, leaf under src/, bridge lines after the marker, old module, leaf module, runtime names at base]
const ITEMS: Array<[string, string, string[], Mod, Mod, string[]]> = [
  [pathOf("api", "parserApi.ts"), `${RC}parserApi.ts`, [`export * from '@/${RC}parserApi';`, `export { default } from '@/${RC}parserApi';`],
    oParserApi as Mod, nParserApi as Mod, PARSER_NAMES],
  [pathOf("api", "adminTicketApi.ts"), `${ADMIN}api/adminTicketApi.ts`, [`export * from '@/${ADMIN}api/adminTicketApi';`],
    oAdminTicketApi as Mod, nAdminTicketApi as Mod, ADMIN_TICKET_NAMES],
];

// moved files: [file under src/, sha256 of the base blob, [moved text, base text] line pairs]. Mapping the changed lines back must give
// the base bytes exactly (parserApi.ts keeps its CRLF line ends). A develop2 sync that ports a change into a leaf updates its pin.
const MOVED: Array<[string, string, Array<[string, string]>]> = [
  // AB#3850 sync 1126b: develop2 1d4af52b (#636) changed api/parserApi.ts (resumeFileName download name); the pin moved from e3049d62's blob
  // 8f135af4 to 1d4af52b's, and the ported resumeFileName import reaches the leaf moved beside parserApi (old path src/utils/resumeFileName.ts)
  [`${RC}parserApi.ts`, "cfa978e062f4c2aadbd881c681d78094e10c69506b5e1c0e6c9bad90e5328192", [ // gitleaks:allow (sha256 file pin, not a secret)
    ["import type { ParseResumeResponse, ParseFromProfileResponse, ParseJDResponse, ResumeData } from './types/api.types';\r\n",
      "import type { ParseResumeResponse, ParseFromProfileResponse, ParseJDResponse, ResumeData } from '@/types/api.types';\r\n"],
    ['import { resumeFileName } from "./resumeFileName";\r\n', 'import { resumeFileName } from "@/utils/resumeFileName";\r\n'],
    // AB#3837 small finish pass 2: the session client and the tracing logger through the foundation split doors
    ['import httpClient from "@/modules/foundation/http/doors/http";\r\n', 'import httpClient from "@/lib/http";\r\n'],
    ['import { logApiRequest, logApiResponse, logApiError } from "@/modules/foundation/tracing/doors/tracing";\r\n',
      'import { logApiRequest, logApiResponse, logApiError } from "@/lib/tracing";\r\n']]],
  [`${ADMIN}api/adminTicketApi.ts`, "15c2967823702a48aeac2c435ec6e2d446b86f9de06a7d76a73f278b0c93e71d", [
    ["import logger from '@/modules/foundation/logger/doors/logger';\n", "import logger from '@/lib/logger';\n"],
    // AB#3825 final rewire pass A: the session client through the foundation/http door
    ["import { httpClient, refreshAdminSession } from '@/modules/foundation/http/doors/http';\n",
      "import { httpClient, refreshAdminSession } from '@/lib/http';\n"]]],
  [`${ADMIN}api/adminTicketApi.test.ts`, "48d17f9dda2b881630fb5c817ef3c5a00bf6450dbed4ebd7f9be42d4af2092c4", [
    ["vi.mock('@/modules/foundation/logger/logger', () => ({ default: { error: vi.fn(), info: vi.fn() } }))\n",
      `vi.mock('${OLD_LOGGER}', () => ({ default: { error: vi.fn(), info: vi.fn() } }))\n`],
    // AB#3825: the subject loads the http leaf through the door, so the test mocks the leaf
    ["vi.mock('@/modules/foundation/http/http', () => ({ httpClient: http }))\n", `vi.mock('${["@", "lib", "http"].join("/")}', () => ({ httpClient: http }))\n`]]],
];

const PARSER_DOOR = `@/${RC}doors/parserApi`;
const AUTH_DOOR = "@/modules/foundation/session/doors/chatbotAuth";
const CHAT_DOOR = "@/modules/b2c/support-chat/doors/chatbotApi";
// rewired files: [file under src/, exact import lines that must be present]
const REWRITTEN: Array<[string, string[]]> = [
  ["modules/candidate-features/ats/api/resumeatsapi.ts", [`import { getResume } from "${PARSER_DOOR}";`]],
  ["modules/b2c/jobmatch/Overview.tsx", [`} from "${PARSER_DOOR}";`]],
  ["modules/b2c/jobmatch/analysis/AnalysisContent.tsx",
    [`import { matcherEnhanceApply, matcherEnhanceRemove, matcherUpdateSections, matcherDeleteSection, downloadResumePdf } from "${PARSER_DOOR}";`]],
  ["modules/b2c/jobs/fixResumeForJob.ts", [`import { matchResumeAndJD, getResume, getMatchAnalytics, parseJDText } from "${PARSER_DOOR}";`]],
  [`${ADMIN}tickets/_components/staffUtils.ts`, ["import { ActivityLogEntry, StaffMember } from '../../api/adminTicketApi'"]],
  [`${ADMIN}tickets/_components/StaffPicker.tsx`, ["import { StaffMember } from '../../api/adminTicketApi'"]],
  [`${ADMIN}tickets/_components/TicketAttachments.tsx`, ["import { TicketAttachmentInfo, downloadTicketAttachment } from '../../api/adminTicketApi'"]],
  [`${ADMIN}tickets/_components/TicketSearchFilters.tsx`, ["import { TicketListFilters } from '../../api/adminTicketApi'"]],
  [`${ADMIN}tickets/_components/TicketSearchFilters.test.tsx`, ["import type { TicketListFilters } from '../../api/adminTicketApi'"]],
  [`${ADMIN}tickets/_components/TicketSummaryCards.tsx`, ["import { TicketStatsResponse } from '../../api/adminTicketApi'"]],
  [`${ADMIN}tickets/_components/TicketTable.tsx`, ["import { StaffMember, TicketListResponse } from '../../api/adminTicketApi'"]],
  [`${SC}chatbotApi.ts`, [`import { isUserAuthenticated } from "${AUTH_DOOR}";`]],
  [`${SC}components/ChatApp.tsx`, ["} from '../chatbotApi';",
    "import type { SupportTicket, ChatSessionSummary, TicketAttachmentSummary } from '../chatbotApi';",
    `import { isUserAuthenticated, classifyQuery, canGuestAnswer, getAuthRequiredMessage } from '${AUTH_DOOR}';`,
    "import { getProfile } from '@/modules/candidate-features/profile/doors/userApi';"]],
  [`${SC}components/TicketAttachmentLink.tsx`, ['import { openOrDownloadTicketAttachment } from "../chatbotApi";']],
  [`${SH}ConversationHistorySection.tsx`, [`import { getChatSessionHistory, deleteChatSession, type ChatSessionSummary } from "${CHAT_DOOR}";`]],
  [`${SH}MyTicketsSection.tsx`, [`import { getSupportTickets, type SupportTicket } from "${CHAT_DOOR}";`]],
  [`${SH}TicketDetailModal.tsx`, [`import { cancelTicket, getTicketDetails, type SupportTicket } from "${CHAT_DOOR}";`]],
  [`${SH}ticketView.ts`, [`import type { SupportTicket, TicketReply } from "${CHAT_DOOR}";`]],
];

// moved or rewired file -> the old specifiers it loaded at base and no longer loads (a vi.mock of one of these in a test that reaches the
// file would silently stop replacing what the file loads). "@/types/api.types" is type-only (erased), so it is not listed.
const BYPASSED_AT_BASE: Record<string, string[]> = {
  "modules/candidate-features/ats/api/resumeatsapi.ts": [OLD_PARSER],
  "modules/b2c/jobmatch/Overview.tsx": [OLD_PARSER],
  "modules/b2c/jobmatch/analysis/AnalysisContent.tsx": [OLD_PARSER],
  "modules/b2c/jobs/fixResumeForJob.ts": [OLD_PARSER],
  [`${ADMIN}api/adminTicketApi.ts`]: [OLD_LOGGER], // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009)
  ...Object.fromEntries(["staffUtils.ts", "StaffPicker.tsx", "TicketAttachments.tsx", "TicketSearchFilters.tsx", "TicketSummaryCards.tsx",
    "TicketTable.tsx"].map((f) => [`${ADMIN}tickets/_components/${f}`, [OLD_TICKETS]])),
  [`${SC}chatbotApi.ts`]: [OLD_CHAT_AUTH],
  [`${SC}components/ChatApp.tsx`]: [OLD_CHAT_API, OLD_CHAT_AUTH, OLD_USER_API],
  [`${SC}components/TicketAttachmentLink.tsx`]: [OLD_CHAT_API],
  ...Object.fromEntries(["ConversationHistorySection.tsx", "MyTicketsSection.tsx", "TicketDetailModal.tsx"].map((f) => [`${SH}${f}`, [OLD_CHAT_API]])),
};
// Stage 5 D6b (AB#3995): an old specifier whose bridge was deleted cannot be mocked any more (stage5DeletedMocks.test.ts reports such a mock), so
// the mock scan keeps only the old paths that still exist; the file keys stay (they are the set of moved or rewired files a test must reach)
const stillExists = (spec: string): boolean => !isStage5Deleted(`src/${spec.slice(2)}.ts`);
const BYPASSED_BY: Record<string, string[]> = Object.fromEntries(
  Object.entries(BYPASSED_AT_BASE).map(([f, olds]) => [f, olds.filter(stillExists)]));
// every old specifier a moved or rewired file no longer names in ANY import declaration, type-only edges included (those load nothing,
// so they are not in BYPASSED_BY, but a revert to the old path must still be caught); deleted bridges stay listed: this is a text check
const DROPPED: Record<string, string[]> = {
  ...BYPASSED_AT_BASE,
  [`${RC}parserApi.ts`]: [oldSpec("types", "api.types")],
  [`${ADMIN}tickets/_components/TicketSearchFilters.test.tsx`]: [OLD_TICKETS],
  [`${SH}ticketView.ts`]: [OLD_CHAT_API],
};

// tests whose old-path mocks were repointed to the leaf: [test file under src/, [old specifier it must no longer mock, leaf it mocks]]
type Pairs = ReadonlyArray<readonly [string, string]>;
const PARSER = [OLD_PARSER, `@/${RC}parserApi`] as const;
const TICKETS = [OLD_TICKETS, `@/${ADMIN}api/adminTicketApi`] as const;
const TICKETS_REL = [OLD_TICKETS, "../../api/adminTicketApi"] as const;
const LOGGER = [OLD_LOGGER, "@/modules/foundation/logger/logger"] as const;
const CHAT_API = [OLD_CHAT_API, `@/${SC}chatbotApi`] as const;
const CHAT_AUTH = [OLD_CHAT_AUTH, "@/modules/foundation/session/chatbotAuth"] as const;
const USER_API = [OLD_USER_API, "@/modules/candidate-features/profile/userApi"] as const;
const T = "tests/unit/";
const CHATBOT = ["actionLinks", "chatAppBackendSessions", "chatSidebarControls", "dashboardDeepLinks", "guidedConversationFlow",
  "launcherGreetingPopup", "loginAccountAuthStateSwitch", "loginAccountAuthenticatedSuggestions", "productsFeaturesSuggestions",
  "raiseSupportTicketLink", "ticketCancellation", "ticketDetails"];
const LEAF_MOCKERS: Array<[string, Pairs]> = [
  ...["resumeatsapi.apiBase", "resumeatsapi.enhanceGateway", "resumeatsapi.errors", "resumeatsapi.networkFailure", "resumeatsapi.runAtsScan",
    "resumeatsapi.scanStages", "storeAtsAnalysis", "withoutEmbeddedImages"].map((n) => [`${T}api/${n}.test.ts`, [PARSER]] as [string, Pairs]),
  ...["FirstTimeDashboard.scanClaim", "FirstTimeDashboard.targetRole"].map((n) => [`${T}features/dashboard/${n}.test.tsx`, [PARSER]] as [string, Pairs]),
  ...["AnalysisContent", "AnalysisContentAdditiveFixes", "AnalysisContentGalleryRoundTrip", "Overview", "resultsBands"]
    .map((n) => [`${T}features/jobmatch/${n}.test.tsx`, [PARSER]] as [string, Pairs]),
  ["app/admin/dashboard/tickets/_components/TicketDetailDrawer.test.tsx", [TICKETS]],
  [`${ADMIN}tickets/_components/TicketAttachments.test.tsx`, [TICKETS_REL]],
  [`${ADMIN}api/adminTicketApi.test.ts`, [LOGGER]],
  ...CHATBOT.map((n) => [`${T}features/chatbot/${n}.test.tsx`, [CHAT_API, CHAT_AUTH, USER_API]] as [string, Pairs]),
  [`${T}features/chatbot/loginAccountSuggestions.test.tsx`, [CHAT_API, CHAT_AUTH]],
  ...["MyTicketsSection", "SupportHistoryPage", "ConversationHistorySection"].map((n) => [`${T}features/support/${n}.test.tsx`, [CHAT_API]] as [string, Pairs]),
  ...["chatbotApiAttachments", "escalateToSupportIssueType"].map((n) => [`${T}api/${n}.test.ts`, [CHAT_AUTH]] as [string, Pairs]),
];

// runtime loads (type-only erased), from the TypeScript AST
const specifiers = (text: string, file = abs("x.ts")) => factsOf(file, text).loads;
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
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
function abs(p: string) {
  return join(SRC, p);
}

/** The moved/rewired files (BYPASSED_BY keys) a test loads at runtime (mockWalkAB3690.walkTest). */
const reached = (testFile: string, text: string): string[] => {
  const watch = new Set(Object.keys(BYPASSED_BY).map(abs));
  return [...walkTest(testFile, text).reached].filter((f) => watch.has(f));
};
/**
 * "<test> mocks <old> but reaches <file>" for every bypassed old-path vi.mock / doMock (the test's own or a running helper's). The revert proof
 * passes the base map and walkResolve (a deleted bridge lands on its virtual path, as in the walk): Stage 5 S2 (AB#4009) deleted the last old
 * path of BYPASSED_AT_BASE that still existed (lib/logger), so the scanner is self-checked as it ran before the deletions.
 */
const offendersIn = (testFile: string, text: string, by: Record<string, string[]> = BYPASSED_BY, res = resolveSpec): string[] => {
  const { reached: all, mocked, computed } = walkTest(testFile, text);
  const hit = Object.keys(by).filter((f) => all.has(abs(f)));
  return hit.flatMap((f) => [
    ...by[f].filter((old) => mocked.has(res(abs(f), old) as string)).map((old) => `${rel(testFile)} mocks ${old} but reaches ${f}`),
    // a vi.mock whose id is not a literal cannot be checked: report it instead of trusting it
    ...(computed ? [`${rel(testFile)} has a computed vi.mock id and reaches ${f}`] : []),
  ]);
};
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));

describe("web API clients to module homes (AB#3807)", () => {
  it.each(ITEMS)("%s exposes its base runtime names, each the very same object as the leaf's", (_o, leaf, _b, oldMod, newMod, baseNames) => {
    // sync AB#3897: develop2 #657 added getParsedResumes to the parserApi leaf; the bridge re-exports it with export *
    const base = [...baseNames, ...(SYNC_AB3897_ADDED_NAMES[leaf] ?? [])].sort();
    expect(names(oldMod)).toEqual(base);
    expect(names(newMod)).toEqual(base);
    for (const n of base) expect(Object.is(oldMod[n], newMod[n]), n).toBe(true);
  });

  it("one parserApi object: default and the named parserApi are the same object on both paths", () => {
    expect(oParserApi.default).toBe(nParserApi.parserApi);
    expect(oParserApi.parserApi).toBe(nParserApi.parserApi);
    expect(nParserApi.default).toBe(nParserApi.parserApi);
  });

  it.each(ITEMS)("%s is a bridge in the repo style", (oldPath, leaf, lines) => {
    // the bridge was deleted in Stage 5 D6b (AB#3995): its text is read from git history
    expect(stage5DeletedText(`src/${oldPath}`).trimEnd().split("\n")).toEqual([marker(leaf), ...lines]);
  });

  it.each(MOVED)("%s is its base blob with only the listed import lines changed", (file, base, pairs) => {
    // sync AB#3897: develop2 #657 changed parserApi.ts in place; the helper proves it is develop2's file and returns the pre-sync text
    let text = undoSyncAB3897(file, read(file));
    for (const [now, then] of pairs) {
      expect(text.split(now).length - 1, `${file}: ${now.trim()}`).toBe(1);
      text = text.replace(now, then);
    }
    expect(sha(text)).toBe(base);
  });

  it("the parserApi door hands out the module importers' 12 names, each the leaf's; the chatbotAuth and userApi doors are the leaves'", () => {
    expect(names(dParserApi as Mod)).toEqual(PARSER_DOOR_NAMES);
    for (const n of PARSER_DOOR_NAMES) expect((dParserApi as Mod)[n]).toBe((nParserApi as Mod)[n]);
    for (const n of names(dChatbotAuth as Mod)) expect((dChatbotAuth as Mod)[n]).toBe((nChatbotAuth as Mod)[n]);
    for (const n of ["isUserAuthenticated", "classifyQuery", "canGuestAnswer", "getAuthRequiredMessage"]) {
      expect((dChatbotAuth as Mod)[n]).toBe((oChatbotAuth as Mod)[n]);
    }
    expect(dUserApi.getProfile).toBe(oUserApi.getProfile);
    expect(names(dChatbotApi as Mod)).toEqual(names(nChatbotApi as Mod));
    for (const n of names(oChatbotApi as Mod)) {
      expect((oChatbotApi as Mod)[n]).toBe((nChatbotApi as Mod)[n]);
      expect((dChatbotApi as Mod)[n]).toBe((nChatbotApi as Mod)[n]);
    }
  });

  it.each(REWRITTEN)("%s has its rewritten import lines", (file, lines) => {
    const text = read(file);
    for (const l of lines) expect(text, l).toContain(l);
  });

  it("no moved or rewired file loads an old path it bypasses, or names a dropped old path in any import (type-only included)", () => {
    for (const [f, olds] of Object.entries(BYPASSED_BY)) {
      expect(specifiers(read(f), abs(f)).filter((s) => olds.includes(s)), f).toEqual([]);
    }
    for (const [f, olds] of Object.entries(DROPPED)) {
      expect(allImportSpecs(abs(f), read(f)).filter((s) => olds.includes(s)), f).toEqual([]);
    }
  });

  it("no test that reaches a moved or rewired file mocks an old path that file bypasses", () => {
    const offenders = testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it.each(LEAF_MOCKERS)("%s mocks the leaf, not the old bridge path", (file, pairs) => {
    const text = read(file);
    const mocked = factsOf(abs(file), text).mocks.map((m) => m.id);
    for (const [old, leaf] of pairs) {
      expect(mocked, `${file} still mocks ${old}`).not.toContain(old);
      expect(mocked, `${file} must mock ${leaf}`).toContain(leaf);
    }
    expect(reached(abs(file), text).length, `${file} reaches a moved or rewired file`).toBeGreaterThan(0);
  });

  it("revert proof: the scanners flag a reverted specifier and a vacuous old-path mock", () => {
    const chat = `${SC}components/ChatApp.tsx`;
    const reverted = read(chat).replace(`from '${AUTH_DOOR}'`, `from '${OLD_CHAT_AUTH}'`);
    expect(specifiers(reverted, abs(chat))).toContain(OLD_CHAT_AUTH);
    const fake = join(SRC, "tests/unit/synthetic.test.ts");
    const useChat = `import ChatApp from "@/${SC}components/ChatApp";`;
    // Stage 5 D6b (AB#3995): the chatbotAuth old path is a deleted bridge, so the vacuous-mock probe uses the logger old path, which the moved
    // admin ticket client dropped (a mock of a deleted bridge is reported by stage5DeletedMocks.test.ts)
    const useTickets = `import { listAdminTickets } from "@/${ADMIN}api/adminTicketApi";`;
    // Stage 5 S2 (AB#4009): the logger bridge is deleted too, so these probes run the scanner on the base map with walkResolve
    const atBase = (text: string) => offendersIn(fake, text, BYPASSED_AT_BASE, walkResolve);
    const vacuous = `vi.mock("${OLD_LOGGER}", () => ({}));\n${useTickets}`;
    expect(atBase(vacuous)).toEqual([`tests/unit/synthetic.test.ts mocks ${OLD_LOGGER} but reaches ${ADMIN}api/adminTicketApi.ts`]);
    expect(atBase(vacuous.replace(OLD_LOGGER, "@/modules/foundation/logger/logger"))).toEqual([]);
    // the deleted logger old path is filtered out of the live map (stage5DeletedMocks.test.ts reports a mock of it instead)
    expect(BYPASSED_BY[`${ADMIN}api/adminTicketApi.ts`]).toEqual([]);
    // the old bridge path leads to the moved leaf, so a vacuous mock is caught through the legacy importer too
    const viaBridge = `vi.mock("${OLD_LOGGER}", () => ({}));\nimport { listAdminTickets } from "${OLD_TICKETS}";`;
    expect(atBase(viaBridge)).toEqual([`tests/unit/synthetic.test.ts mocks ${OLD_LOGGER} but reaches ${ADMIN}api/adminTicketApi.ts`]);
    // a full mock of the module that imports the dropped path stops the walk; a type-only import loads nothing
    expect(atBase(`vi.mock("@/${ADMIN}api/adminTicketApi", () => ({}));\n${vacuous}`)).toEqual([]);
    expect(reached(fake, `import type { SupportTicket } from "${OLD_CHAT_API}";`)).toEqual([]);
    // a computed vi.mock id is reported, not trusted
    expect(offendersIn(fake, `const id = "${OLD_LOGGER}";\nvi.mock(id, () => ({}));\n${useChat}`))
      .toContain(`tests/unit/synthetic.test.ts has a computed vi.mock id and reaches ${chat}`);
    // a reverted type-only import loads nothing (factsOf) but the all-imports scan still names it
    const tsf = `${ADMIN}tickets/_components/TicketSearchFilters.test.tsx`;
    const revertedType = read(tsf).replace("from '../../api/adminTicketApi'", `from '${OLD_TICKETS}'`);
    expect(specifiers(revertedType, abs(tsf))).not.toContain(OLD_TICKETS);
    expect(allImportSpecs(abs(tsf), revertedType)).toContain(OLD_TICKETS);
    expect(allImportSpecs(fake, `type X = import("${OLD_CHAT_API}").SupportTicket;\nexport type { Y } from "${OLD_PARSER}";`))
      .toEqual([OLD_CHAT_API, OLD_PARSER]);
    // the AST scan ignores this file's own probe strings
    expect(factsOf(abs("tests/unit/refactor/finishApiClientsBridges.test.ts"), read("tests/unit/refactor/finishApiClientsBridges.test.ts")).mocks).toEqual([]);
  });
});
