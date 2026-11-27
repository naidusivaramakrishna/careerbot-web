/**
 * Stage 3 candidate-features/practice, remaining used files (AB#3473): 27 files moved into src/modules/candidate-features/practice/
 * by git mv (byte-identical): the communication, interview-prep and mock-interview API clients, utils/seenQuestionIds.ts and the
 * types/codingTest.ts barrel (API/helpers flat at the module root, the barrel under types/), and the app/(interview) screen parts with
 * their route-folder shape kept: communication/components/*, mock-interview/_components|_context|_lib/*, mock-test/_components/*,
 * prep/_components/*. Each old path is a bridge that re-exports its own moved leaf. This test proves: every old path exposes exactly
 * the runtime export names the file had before the move and every value is the very same object as the moved leaf's; each bridge
 * keeps the "use client" line of its moved file, names its exports (no `export *` in a client module) and points at its own leaf;
 * the moved MockSidebar still imports the context relatively (the moved context); no test mocks an old path that the moved files
 * now bypass; no product file imports the new leaves directly; the front door is unchanged. Delete together with the bridges in Stage 5.
 */
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { SYNC_AB3897_ADDED_NAMES } from "./syncAB3897";

import * as oldCommunicationApi from "@/api/communicationApi";
import * as oldInterviewPrepApi from "@/api/interviewPrepApi";
import * as oldMockInterviewApi from "@/api/mockInterviewApi";
import * as oldSeenQuestionIds from "@/utils/seenQuestionIds";
import * as oldCodingTestTypes from "@/types/codingTest";
import * as oldAssessmentSidebar from "@/app/(interview)/communication/components/AssessmentSidebar";
import * as oldAssessmentSummaryPanel from "@/app/(interview)/communication/components/AssessmentSummaryPanel";
import * as oldAudioRecorder from "@/app/(interview)/communication/components/AudioRecorder";
import * as oldCommunicationHeader from "@/app/(interview)/communication/components/CommunicationHeader";
import * as oldQuestionProgressBar from "@/app/(interview)/communication/components/QuestionProgressBar";
import * as oldSectionStartModal from "@/app/(interview)/communication/components/SectionStartModal";
import * as oldTextToSpeechPlayer from "@/app/(interview)/communication/components/TextToSpeechPlayer";
import * as oldFeedbackCard from "@/app/(interview)/mock-interview/_components/FeedbackCard";
import * as oldMockSidebar from "@/app/(interview)/mock-interview/_components/MockSidebar";
import * as oldMockUI from "@/app/(interview)/mock-interview/_components/MockUI";
import * as oldTranscriptDisplay from "@/app/(interview)/mock-interview/_components/TranscriptDisplay";
import * as oldMockInterviewContext from "@/app/(interview)/mock-interview/_context/MockInterviewContext";
import * as oldInterviewers from "@/app/(interview)/mock-interview/_lib/interviewers";
import * as oldLivePreview from "@/app/(interview)/mock-interview/_lib/livePreview";
import * as oldReportScores from "@/app/(interview)/mock-interview/_lib/reportScores";
import * as oldHighlightBox from "@/app/(interview)/mock-test/_components/HighlightBox";
import * as oldLoadingScreen from "@/app/(interview)/mock-test/_components/LoadingScreen";
import * as oldConsentToggle from "@/app/(interview)/mock-test/_components/MockTestLeaderboardConsentToggle";
import * as oldMockTestSidebar from "@/app/(interview)/mock-test/_components/MockTestSidebar";
import * as oldPageBreadcrumb from "@/app/(interview)/mock-test/_components/PageBreadcrumb";
import * as oldNotesSidebar from "@/app/(interview)/prep/_components/NotesSidebar";
import * as oldPracticeLandingPage from "@/app/(interview)/prep/_components/PracticeLandingPage";
import type { FeedbackCardProps as OldFeedbackCardProps } from "@/app/(interview)/mock-interview/_components/FeedbackCard";
import type { MockStageState as OldMockStageState } from "@/app/(interview)/mock-interview/_context/MockInterviewContext";
import type { HighlightTone as OldHighlightTone } from "@/app/(interview)/mock-test/_components/HighlightBox";
import type { BreadcrumbItem as OldBreadcrumbItem } from "@/app/(interview)/mock-test/_components/PageBreadcrumb";
import type { ReportResponse as OldReportResponse } from "@/api/mockInterviewApi";
import type { GradingResult as OldGradingResult } from "@/types/codingTest";

import * as practice from "@/modules/candidate-features/practice";
import * as newCommunicationApi from "@/modules/candidate-features/practice/communicationApi";
import * as newInterviewPrepApi from "@/modules/candidate-features/practice/interviewPrepApi";
import * as newMockInterviewApi from "@/modules/candidate-features/practice/mockInterviewApi";
import * as newSeenQuestionIds from "@/modules/candidate-features/practice/seenQuestionIds";
import * as newCodingTestTypes from "@/modules/candidate-features/practice/types/codingTest";
import * as newAssessmentSidebar from "@/modules/candidate-features/practice/communication/components/AssessmentSidebar";
import * as newAssessmentSummaryPanel from "@/modules/candidate-features/practice/communication/components/AssessmentSummaryPanel";
import * as newAudioRecorder from "@/modules/candidate-features/practice/communication/components/AudioRecorder";
import * as newCommunicationHeader from "@/modules/candidate-features/practice/communication/components/CommunicationHeader";
import * as newQuestionProgressBar from "@/modules/candidate-features/practice/communication/components/QuestionProgressBar";
import * as newSectionStartModal from "@/modules/candidate-features/practice/communication/components/SectionStartModal";
import * as newTextToSpeechPlayer from "@/modules/candidate-features/practice/communication/components/TextToSpeechPlayer";
import * as newFeedbackCard from "@/modules/candidate-features/practice/mock-interview/_components/FeedbackCard";
import * as newMockSidebar from "@/modules/candidate-features/practice/mock-interview/_components/MockSidebar";
import * as newMockUI from "@/modules/candidate-features/practice/mock-interview/_components/MockUI";
import * as newTranscriptDisplay from "@/modules/candidate-features/practice/mock-interview/_components/TranscriptDisplay";
import * as newMockInterviewContext from "@/modules/candidate-features/practice/mock-interview/_context/MockInterviewContext";
import * as newInterviewers from "@/modules/candidate-features/practice/mock-interview/_lib/interviewers";
import * as newLivePreview from "@/modules/candidate-features/practice/mock-interview/_lib/livePreview";
import * as newReportScores from "@/modules/candidate-features/practice/mock-interview/_lib/reportScores";
import * as newHighlightBox from "@/modules/candidate-features/practice/mock-test/_components/HighlightBox";
import * as newLoadingScreen from "@/modules/candidate-features/practice/mock-test/_components/LoadingScreen";
import * as newConsentToggle from "@/modules/candidate-features/practice/mock-test/_components/MockTestLeaderboardConsentToggle";
import * as newMockTestSidebar from "@/modules/candidate-features/practice/mock-test/_components/MockTestSidebar";
import * as newPageBreadcrumb from "@/modules/candidate-features/practice/mock-test/_components/PageBreadcrumb";
import * as newNotesSidebar from "@/modules/candidate-features/practice/prep/_components/NotesSidebar";
import * as newPracticeLandingPage from "@/modules/candidate-features/practice/prep/_components/PracticeLandingPage";
import type { FeedbackCardProps as NewFeedbackCardProps } from "@/modules/candidate-features/practice/mock-interview/_components/FeedbackCard";
import type { MockStageState as NewMockStageState } from "@/modules/candidate-features/practice/mock-interview/_context/MockInterviewContext";
import type { HighlightTone as NewHighlightTone } from "@/modules/candidate-features/practice/mock-test/_components/HighlightBox";
import type { BreadcrumbItem as NewBreadcrumbItem } from "@/modules/candidate-features/practice/mock-test/_components/PageBreadcrumb";
import type { ReportResponse as NewReportResponse } from "@/modules/candidate-features/practice/mockInterviewApi";
import type { GradingResult as NewGradingResult } from "@/modules/candidate-features/practice/types/codingTest";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3473";
const NEW_ROOT = "modules/candidate-features/practice/";
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/candidate-features\/practice['"]/;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/candidate-features/practice/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/candidate-features/practice/${leaf} - delete in Stage 5`;
const I = "app/(interview)/";
const SQ = "'use client';";
const DQ = '"use client";';

// [old path under src/, new leaf under src/modules/candidate-features/practice/, client line 1 (null = no directive -> export *),
//  old module, new module, runtime names at base, exported type names at base (client bridges name them)]
type Item = [string, string, string | null, Mod, Mod, string[], string[]];
const ITEMS: Item[] = [
  ["api/communicationApi.ts", "communicationApi.ts", null, oldCommunicationApi as Mod, newCommunicationApi as Mod, [
    "AUDIO_STATUS_UNAVAILABLE_MESSAGE", "AUDIO_STILL_PROCESSING_MESSAGE", "AUDIO_TRANSCRIPTIONS_INCOMPLETE_MESSAGE",
    "RERECORD_ANSWER_MESSAGE", "VIDEO_EVALUATION_TIMEOUT_MS", "audioNotArrivedMessage", "audioStatusQuestionKey", "completeSession",
    "countFinalFailedAudioAnswers", "countNotArrivedAudioAnswers", "countUnusableAudioAnswers", "downloadReportPdf", "evaluateAudio",
    "evaluateMcq", "generateTest", "getAudioStatus", "getCurrentQuestion", "getNextQuestion", "incompleteAudioMessage",
    "isAudioStatusFinishable", "isAudioStatusSettled", "isOnlyUnusableAnswer", "startSession", "submitFinalReport",
    "submitVideoEvaluation", "uploadAudio", "waitForAudioTranscriptions"], []],
  ["api/interviewPrepApi.ts", "interviewPrepApi.ts", null, oldInterviewPrepApi as Mod, newInterviewPrepApi as Mod, [
    "generateHrQuestions", "generateMrTrQuestions", "generateNotes", "generateTechnicalQuestions", "getEnglishEssentials", "getNotes",
    "getPracticeProgress", "rateAnswerFeedback", "startPractice", "submitPracticeAnswer", "updateNotes"], []],
  ["api/mockInterviewApi.ts", "mockInterviewApi.ts", null, oldMockInterviewApi as Mod, newMockInterviewApi as Mod, [
    "buildWsUrl", "createLiveSession", "deleteSessionAudio", "deleteUserData", "downloadReportPdf", "evaluateLiveSessionVideo",
    "exportUserData", "getLiveHistory", "getLiveSessions", "getReadiness", "getReport", "getUserProgress", "recoverSession"], []],
  ["utils/seenQuestionIds.ts", "seenQuestionIds.ts", null, oldSeenQuestionIds as Mod, newSeenQuestionIds as Mod,
    ["addSeenQuestionIds", "clearSeenQuestionIds", "getExcludeQuestionIds", "getSeenQuestionIds"], []],
  ["types/codingTest.ts", "types/codingTest.ts", null, oldCodingTestTypes as Mod, newCodingTestTypes as Mod, ["CRITERION_ORDER"], []],
  [`${I}communication/components/AssessmentSidebar.tsx`, "communication/components/AssessmentSidebar.tsx", SQ,
    oldAssessmentSidebar as Mod, newAssessmentSidebar as Mod, ["default"], []],
  [`${I}communication/components/AssessmentSummaryPanel.tsx`, "communication/components/AssessmentSummaryPanel.tsx", SQ,
    oldAssessmentSummaryPanel as Mod, newAssessmentSummaryPanel as Mod, ["default"], []],
  [`${I}communication/components/AudioRecorder.tsx`, "communication/components/AudioRecorder.tsx", SQ,
    oldAudioRecorder as Mod, newAudioRecorder as Mod, ["default", "NO_SPEECH_DETECTED_MESSAGE"], []],
  [`${I}communication/components/CommunicationHeader.tsx`, "communication/components/CommunicationHeader.tsx", SQ,
    oldCommunicationHeader as Mod, newCommunicationHeader as Mod, ["default"], []],
  [`${I}communication/components/QuestionProgressBar.tsx`, "communication/components/QuestionProgressBar.tsx", SQ,
    oldQuestionProgressBar as Mod, newQuestionProgressBar as Mod, ["default"], []],
  [`${I}communication/components/SectionStartModal.tsx`, "communication/components/SectionStartModal.tsx", SQ,
    oldSectionStartModal as Mod, newSectionStartModal as Mod, ["default"], []],
  [`${I}communication/components/TextToSpeechPlayer.tsx`, "communication/components/TextToSpeechPlayer.tsx", SQ,
    oldTextToSpeechPlayer as Mod, newTextToSpeechPlayer as Mod, ["default"], []],
  [`${I}mock-interview/_components/FeedbackCard.tsx`, "mock-interview/_components/FeedbackCard.tsx", DQ,
    oldFeedbackCard as Mod, newFeedbackCard as Mod, ["default"], ["FeedbackCardProps"]],
  [`${I}mock-interview/_components/MockSidebar.tsx`, "mock-interview/_components/MockSidebar.tsx", DQ,
    oldMockSidebar as Mod, newMockSidebar as Mod, ["default"], []],
  [`${I}mock-interview/_components/MockUI.tsx`, "mock-interview/_components/MockUI.tsx", null,
    oldMockUI as Mod, newMockUI as Mod, ["PageHeading", "PanelHeading"], []],
  [`${I}mock-interview/_components/TranscriptDisplay.tsx`, "mock-interview/_components/TranscriptDisplay.tsx", DQ,
    oldTranscriptDisplay as Mod, newTranscriptDisplay as Mod, ["default"], []],
  [`${I}mock-interview/_context/MockInterviewContext.tsx`, "mock-interview/_context/MockInterviewContext.tsx", DQ,
    oldMockInterviewContext as Mod, newMockInterviewContext as Mod, ["MockInterviewProvider", "useMockInterview"], ["MockStageState"]],
  [`${I}mock-interview/_lib/interviewers.ts`, "mock-interview/_lib/interviewers.ts", null, oldInterviewers as Mod, newInterviewers as Mod, [
    "INTERVIEWER_VOICES_BY_GENDER", "MOCK_INTERVIEWERS", "getInterviewerByIndex", "isValidInterviewerIndex", "isVoiceMatchedToGender",
    "pickInterviewerIndex", "pickRandomInterviewerIndex"], []],
  [`${I}mock-interview/_lib/livePreview.ts`, "mock-interview/_lib/livePreview.ts", null, oldLivePreview as Mod, newLivePreview as Mod,
    ["isMockInterviewPreviewEnabled"], []],
  [`${I}mock-interview/_lib/reportScores.ts`, "mock-interview/_lib/reportScores.ts", null, oldReportScores as Mod, newReportScores as Mod, [
    "QUESTION_SCORE_TICKS", "competencyScoresScale", "getFocusDimension", "getReportDimensions", "humanize", "isPercentScaleReport",
    "mapCompetencyScores", "normalizeOverallScore", "toPercent"], []],
  [`${I}mock-test/_components/HighlightBox.tsx`, "mock-test/_components/HighlightBox.tsx", SQ,
    oldHighlightBox as Mod, newHighlightBox as Mod, ["default"], ["HighlightTone"]],
  [`${I}mock-test/_components/LoadingScreen.tsx`, "mock-test/_components/LoadingScreen.tsx", SQ,
    oldLoadingScreen as Mod, newLoadingScreen as Mod, ["default"], []],
  [`${I}mock-test/_components/MockTestLeaderboardConsentToggle.tsx`, "mock-test/_components/MockTestLeaderboardConsentToggle.tsx", SQ,
    oldConsentToggle as Mod, newConsentToggle as Mod, ["default", "AUDIENCE"], []],
  [`${I}mock-test/_components/MockTestSidebar.tsx`, "mock-test/_components/MockTestSidebar.tsx", SQ,
    oldMockTestSidebar as Mod, newMockTestSidebar as Mod, ["default"], []],
  [`${I}mock-test/_components/PageBreadcrumb.tsx`, "mock-test/_components/PageBreadcrumb.tsx", SQ,
    oldPageBreadcrumb as Mod, newPageBreadcrumb as Mod, ["default"], ["BreadcrumbItem"]],
  [`${I}prep/_components/NotesSidebar.tsx`, "prep/_components/NotesSidebar.tsx", DQ, oldNotesSidebar as Mod, newNotesSidebar as Mod, ["default"], []],
  [`${I}prep/_components/PracticeLandingPage.tsx`, "prep/_components/PracticeLandingPage.tsx", DQ,
    oldPracticeLandingPage as Mod, newPracticeLandingPage as Mod, ["default"], []],
];

// old paths that a moved file now bypasses (MockSidebar imports the context leaf relatively): a vi.mock of one of these would
// silently stop replacing what the moved file loads, so tests mock the new leaf path instead
const BYPASSED = ["@/app/(interview)/mock-interview/_context/MockInterviewContext"];

// the front door's export names before this move (unchanged by it)
const DOOR_NAMES: string[] = [
  "CATEGORY_SUBCATEGORIES", "CODING_TEST_API", "SECTION_CONFIG", "STANDARD_SECTIONS", "STANDARD_TEST_TOTALS", "SUBCATEGORY_TO_DB_TOPIC",
  "isSameCompany", "paginateImage", "parseSubcategoriesParam", "resolveCompanyId", "resolveCompanyInfo", "resolveResumeRoute",
  "sectionConfigFor", "toTestRouteSlug",
  // + collapseByCompany, companyRowAttempts: added to mockTestConstants.ts by develop2 #669 (2026-11-27b sync, AB#3897)
  ...SYNC_AB3897_ADDED_NAMES["modules/candidate-features/practice/mockTestConstants.ts"],
];

const gitFiles = (...args: string[]) =>
  stage5GitGrep(["-l", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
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
// whole-file scan: allows whitespace / newlines between `vi`, `.`, the call, a type argument and the quoted specifier. The specifier
// is escaped (the old paths contain "(interview)") and must match exactly, with an optional extension.
const mockCall = (p: string) =>
  new RegExp(`\\bvi\\s*\\.\\s*(mock|doMock|importActual)\\s*(<[^>]*>)?\\s*\\(\\s*['"\`]${esc(p)}(\\.tsx?)?['"\`]`);

describe("candidate-features/practice remaining files bridges (AB#3473)", () => {
  it("covers all 27 moved files", () => {
    expect(ITEMS).toHaveLength(27);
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

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-export of its own leaf", (oldPath, leaf, line1, _o, _n, expected, types) => {
    const firstLine = read(NEW_ROOT + leaf).split(/\r?\n/, 1)[0];
    const s = spec(leaf);
    const lines: string[] = [];
    if (line1 !== null) {
      expect(firstLine).toBe(line1);
      lines.push(line1, marker(leaf));
      const ordered = [...(expected.includes("default") ? ["default"] : []), ...[...expected].filter((n) => n !== "default").sort()];
      lines.push(`export { ${ordered.join(", ")} } from '${s}';`);
      if (types.length) lines.push(`export type { ${types.join(", ")} } from '${s}';`);
    } else {
      expect(firstLine).not.toMatch(/^["']use client["']/);
      lines.push(marker(leaf), `export * from '${s}';`);
    }
    const bridge = read(oldPath);
    expect(bridge).toBe(lines.join("\n") + "\n");
    expect(bridge).not.toMatch(FRONT_DOOR_IMPORT);
    if (line1 !== null) expect(bridge).not.toMatch(/export \*/);
  });

  it.each(ITEMS)("%s: the expected names are exactly the exports declared in the moved (byte-identical) source", (_o, leaf, line1, _om, _nm, expected, types) => {
    const src = read(NEW_ROOT + leaf);
    if (leaf === "types/codingTest.ts") {
      // the barrel re-exports the coding-test shapes through the coding split door (was the old _lib/types bridge until the finish PR)
      expect(src).toContain("export { CRITERION_ORDER } from '@/modules/assessment-runner/coding/doors/types';");
      expect(src.match(/^export\s*\{/gm)).toHaveLength(1);
      return;
    }
    const declared = [...src.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
    if (/^export\s+default\b/m.test(src)) declared.push("default");
    expect(src).not.toMatch(/^export\s*(\*|\{)/m);
    expect(declared.sort()).toEqual([...expected].sort());
    if (line1 !== null) {
      const declaredTypes = [...src.matchAll(/^export\s+(?:interface|type)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
      expect(declaredTypes.sort()).toEqual([...types].sort());
    }
  });

  it("exported types are the same at the old and the new path", () => {
    expectTypeOf<OldFeedbackCardProps>().toEqualTypeOf<NewFeedbackCardProps>();
    expectTypeOf<OldMockStageState>().toEqualTypeOf<NewMockStageState>();
    expectTypeOf<OldHighlightTone>().toEqualTypeOf<NewHighlightTone>();
    expectTypeOf<OldBreadcrumbItem>().toEqualTypeOf<NewBreadcrumbItem>();
    expectTypeOf<OldReportResponse>().toEqualTypeOf<NewReportResponse>();
    expectTypeOf<OldGradingResult>().toEqualTypeOf<NewGradingResult>();
  });

  it("the moved MockSidebar still imports the context relatively, which resolves to the moved context", () => {
    const src = read(`${NEW_ROOT}mock-interview/_components/MockSidebar.tsx`);
    expect(src).toContain('import { useMockInterview } from "../_context/MockInterviewContext";');
    expect(oldMockInterviewContext.useMockInterview).toBe(newMockInterviewContext.useMockInterview);
  });

  it("the moved files have no other relative import", () => {
    for (const [, leaf] of ITEMS) {
      const rel = [...read(NEW_ROOT + leaf).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(leaf === "mock-interview/_components/MockSidebar.tsx" ? ["../_context/MockInterviewContext"] : []);
    }
  });

  it.each(ITEMS)("%s: nothing of the moved file is published in the front door", (_o, _l, _c, oldMod, _n, expected) => {
    const door = Object.values(practice as Mod);
    for (const k of expected) expect(door).not.toContain(oldMod[k]);
  });

  it("the front door export names are unchanged", () => {
    expect(names(practice as Mod)).toEqual([...DOOR_NAMES].sort());
  });

  it("no test vi.mock / doMock / importActual targets an old path the moved files now bypass", () => {
    const offenders = BYPASSED.flatMap((p) =>
      gitFilesOrNone("-F", p.split("/").pop() as string, "--", "src").filter((f) =>
        mockCall(p).test(readFileSync(join(process.cwd(), f), "utf8")),
      ),
    );
    expect(offenders).toEqual([]);
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = BYPASSED[0];
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.tsx')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/candidate-features/practice/mock-interview/_context/MockInterviewContext")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("@/app/(interview)/mock-interview/_context/MockInterviewContextX")`)).toBe(false);
  });

  it("no product file imports the moved leaves directly (importers keep the old paths)", () => {
    const leafSpecs = ITEMS.map(([, leaf]) => spec(leaf));
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap((s) => ["-e", `'${s}'`, "-e", `"${s}"`]), "--", "src")
      .filter((f) => !f.includes("/tests/") && !ITEMS.some(([oldPath]) => f === `src/${oldPath}`))
      // finish PR (AB#3637): files inside the practice module import their own leaves directly (the old paths were bridges back into the module)
      .filter((f) => !f.startsWith("src/modules/candidate-features/practice/"));
    expect(direct).toEqual([]);
  });
});
