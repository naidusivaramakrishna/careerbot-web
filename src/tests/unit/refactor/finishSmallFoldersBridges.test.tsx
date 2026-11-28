/**
 * Stage 3 finish small folders (AB#3487): 10 used leftovers moved by git mv (byte-identical) into src/modules/:
 * - src/app/blog/_components/{BlogChrome,BlogPageClient}.tsx -> b2c/marketing/
 * - src/components/coding-test/OnboardingModal.tsx, src/components/interview/CodingStep.tsx, src/utils/audioUtils.ts -> assessment-runner/kit/
 * - src/app/coding-test/_lib/{api,gradingApi,runApi,sessionApi,streamSse}.ts -> assessment-runner/coding/ (module root, so their type-only
 *   './types' import reaches the real coding/types.ts)
 * Each old path is a bridge that re-exports its own moved leaf. This test proves: every old path exposes exactly the runtime export names
 * the file had before the move and every value is the very same object as the moved leaf's (one BlogChrome context, one audioUtils state,
 * the same error classes for instanceof); each client bridge keeps the directive line of its moved file, names its exports (no `export *`
 * in a client module) and points at its own leaf; exported types are identical at both paths; no test mocks an old path that the moved
 * files now bypass; no product file imports the new leaves directly; the kit, coding and marketing front doors are unchanged.
 * Delete together with the bridges in Stage 5. Stage 5 D3b (AB#3977) deleted the 2 blog bridges (BlogChrome, BlogPageClient): they are no longer
 * loaded; their rows check the moved leaf and read the bridge text from git history.
 */
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, normalize } from "node:path";
import React from "react";

import { renderHook } from "@testing-library/react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { isStage5Deleted, oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as oldOnboardingModal from "@/components/coding-test/OnboardingModal";
import * as oldCodingStep from "@/components/interview/CodingStep";
import * as oldAudioUtils from "@/utils/audioUtils";
import * as oldApi from "@/app/coding-test/_lib/api";
import * as oldGradingApi from "@/app/coding-test/_lib/gradingApi";
import * as oldRunApi from "@/app/coding-test/_lib/runApi";
import * as oldSessionApi from "@/app/coding-test/_lib/sessionApi";
import * as oldStreamSse from "@/app/coding-test/_lib/streamSse";
import type { OnboardingModalProps as OldOnboardingModalProps } from "@/components/coding-test/OnboardingModal";
import type {
  CodeGraded as OldCodeGraded,
  CodingStepProps as OldCodingStepProps,
  FollowupGraded as OldFollowupGraded,
} from "@/components/interview/CodingStep";
import type { AudioValidationResult as OldAudioValidationResult } from "@/utils/audioUtils";
import type {
  AssessmentSession as OldAssessmentSession,
  AssessmentSessionStatus as OldAssessmentSessionStatus,
} from "@/app/coding-test/_lib/sessionApi";
import type { SseEvent as OldSseEvent } from "@/app/coding-test/_lib/streamSse";

import * as kit from "@/modules/assessment-runner/kit";
import * as coding from "@/modules/assessment-runner/coding";
import * as newBlogChrome from "@/modules/b2c/marketing/BlogChrome";
import * as newBlogPageClient from "@/modules/b2c/marketing/BlogPageClient";
import * as newOnboardingModal from "@/modules/assessment-runner/kit/OnboardingModal";
import * as newCodingStep from "@/modules/assessment-runner/kit/CodingStep";
import * as newAudioUtils from "@/modules/assessment-runner/kit/audioUtils";
import * as newApi from "@/modules/assessment-runner/coding/api";
import * as newGradingApi from "@/modules/assessment-runner/coding/gradingApi";
import * as newRunApi from "@/modules/assessment-runner/coding/runApi";
import * as newSessionApi from "@/modules/assessment-runner/coding/sessionApi";
import * as newStreamSse from "@/modules/assessment-runner/coding/streamSse";
import type { OnboardingModalProps as NewOnboardingModalProps } from "@/modules/assessment-runner/kit/OnboardingModal";
import type {
  CodeGraded as NewCodeGraded,
  CodingStepProps as NewCodingStepProps,
  FollowupGraded as NewFollowupGraded,
} from "@/modules/assessment-runner/kit/CodingStep";
import type { AudioValidationResult as NewAudioValidationResult } from "@/modules/assessment-runner/kit/audioUtils";
import type {
  AssessmentSession as NewAssessmentSession,
  AssessmentSessionStatus as NewAssessmentSessionStatus,
} from "@/modules/assessment-runner/coding/sessionApi";
import type { SseEvent as NewSseEvent } from "@/modules/assessment-runner/coding/streamSse";

// BlogChrome's own collaborators (not moved here) are stubbed so the provider can render in jsdom; the moved values themselves are real.
vi.mock("@/modules/foundation/session-ui/doors/TenantContext", () => ({ useTenant: () => ({ setActiveTenant: vi.fn() }) }));
vi.mock("@/modules/foundation/session-ui/doors/SignUpModal", () => ({ default: () => null }));
vi.mock("@/modules/b2c/marketing/landing/LandingNavbar", () => ({ default: () => null }));
vi.mock("@/modules/b2c/marketing/landing/LandingFooter", () => ({ default: () => null }));

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3487";
const K = "assessment-runner/kit/";
const C = "assessment-runner/coding/";
const M = "b2c/marketing/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
// the bridge text: a bridge deleted in Stage 5 is read from git history, the others from the work tree
const bridgeText = (p: string) => (isStage5Deleted(`src/${p}`) ? stage5DeletedText(`src/${p}`) : read(p));
const BLOG = pathOf("app", "blog", "_components");
const spec = (leaf: string) => `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;
const SQ = "'use client';";
const DQ = '"use client";';

// [old path under src/ (built at runtime when deleted), new leaf under src/modules/, client line 1 (null = no directive -> export *), old module (null: deleted in D3b), new module,
//  runtime names at base 0c9a544e, exported type names (client bridges re-export them with `export type`)]
type Item = [string, string, string | null, Mod | null, Mod, string[], string[]];
const ITEMS: Item[] = [
  [`${BLOG}/BlogChrome.tsx`, `${M}BlogChrome.tsx`, SQ, null, newBlogChrome as Mod,
    ["default", "useBlogChrome"], []],
  [`${BLOG}/BlogPageClient.tsx`, `${M}BlogPageClient.tsx`, SQ, null, newBlogPageClient as Mod,
    ["default"], []],
  ["components/coding-test/OnboardingModal.tsx", `${K}OnboardingModal.tsx`, SQ, oldOnboardingModal as Mod, newOnboardingModal as Mod,
    ["default"], ["OnboardingModalProps"]],
  ["components/interview/CodingStep.tsx", `${K}CodingStep.tsx`, DQ, oldCodingStep as Mod, newCodingStep as Mod,
    ["CodingStep"], ["CodeGraded", "CodingStepProps", "FollowupGraded"]],
  ["utils/audioUtils.ts", `${K}audioUtils.ts`, null, oldAudioUtils as Mod, newAudioUtils as Mod,
    ["base64ToBlob", "blobToBase64", "blobToFile", "clearAllAudioRecordings", "clearUploadStatuses", "convertWebmToMp3",
      "convertWebmToMp4", "formatDuration", "formatFileSize", "getAllAudioRecordings", "getAllTextAnswers", "getAllUploadStatuses",
      "getAudioRecording", "getAudioRecordingsCount", "getAvailableVoices", "getTextAnswer", "getUploadCounts", "getUploadStatus",
      "hasAudioRecording", "isSpeechSynthesisSupported", "prepareAudioForAPI", "saveAudioRecording", "saveTextAnswer",
      "setUploadStatus", "stopSpeech", "textToSpeech", "validateAudioBlob"], []],
  ["app/coding-test/_lib/api.ts", `${C}api.ts`, null, oldApi as Mod, newApi as Mod,
    ["CodingTestApiError", "fetchProblem", "fetchProblems", "fetchTopics"], []],
  ["app/coding-test/_lib/gradingApi.ts", `${C}gradingApi.ts`, null, oldGradingApi as Mod, newGradingApi as Mod,
    ["GradingApiError", "fetchProblemsAnnotated", "fetchProgress", "fetchQuota", "fetchSubmissions", "mockGrade"], []],
  ["app/coding-test/_lib/runApi.ts", `${C}runApi.ts`, null, oldRunApi as Mod, newRunApi as Mod,
    ["RunApiError", "executeCode", "pollExecuteResult", "runAsync", "runCode", "submitCode"], []],
  ["app/coding-test/_lib/sessionApi.ts", `${C}sessionApi.ts`, null, oldSessionApi as Mod, newSessionApi as Mod,
    ["SessionApiError", "createSession", "getSession", "patchDraft", "submitSession"], []],
  ["app/coding-test/_lib/streamSse.ts", `${C}streamSse.ts`, null, oldStreamSse as Mod, newStreamSse as Mod, ["streamSse"], []],
];

// the relative imports each moved file has (AB#3543 rewired the marketing legacy imports to module-relative paths); empty = none
const RELATIVE: Record<string, string[]> = {
  [`${M}BlogChrome.tsx`]: ["./landing/LandingNavbar", "./landing/LandingFooter"],
  [`${M}BlogPageClient.tsx`]: ["./blogFormat", "./blogFormat", "./ArticleIllustrations", "./BlogChrome"],
  [`${C}api.ts`]: ["./config/codingTest", "./types"],
  [`${C}gradingApi.ts`]: ["./types"],
  [`${C}runApi.ts`]: ["./types"],
  [`${C}sessionApi.ts`]: ["./types"],
  // AB#3542 (finish kit): the live interview types CodingStep reads moved type-only next to it
  [`${K}CodingStep.tsx`]: ["./liveInterviewTypes"],
};

// old paths that a moved file now bypasses (its relative import reaches the moved sibling or the already-moved real file): a vi.mock of
// one of these would silently stop replacing what the moved files load
const BYPASSED_NEVER_MOCKED = [
  oldSpec("app", "blog", "_components", "BlogChrome"),
  oldSpec("app", "blog", "_components", "ArticleIllustrations"),
  "@/app/coding-test/_lib/types",
];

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

describe("finish small folders bridges: b2c/marketing blog, assessment-runner kit + coding (AB#3487)", () => {
  it("covers all 10 moved files", () => {
    expect(ITEMS).toHaveLength(10);
  });

  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base (a deleted bridge: the moved leaf does)", (o, _l, _c, oldMod, newMod, expected) => {
    if (oldMod === null) expect(isStage5Deleted(`src/${o}`)).toBe(true);
    else expect(names(oldMod)).toEqual([...expected].sort());
    expect(names(newMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_o, _l, _c, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(newMod[k]).toBeDefined();
      if (oldMod !== null) expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-export of its own leaf", (oldPath, leaf, line1, _o, _n, expected, types) => {
    const firstLine = read(`modules/${leaf}`).split(/\r?\n/, 1)[0];
    const s = spec(leaf);
    const lines: string[] = [];
    if (line1 !== null) {
      expect(firstLine).toBe(line1);
      lines.push(line1, marker(leaf));
      const ordered = [...(expected.includes("default") ? ["default"] : []), ...[...expected].filter((n) => n !== "default").sort()];
      lines.push(`export { ${ordered.join(", ")} } from '${s}';`);
      if (types.length) lines.push(`export type { ${[...types].sort().join(", ")} } from '${s}';`);
    } else {
      expect(firstLine).not.toMatch(/^["']use client["']/);
      lines.push(marker(leaf), `export * from '${s}';`);
    }
    const bridge = bridgeText(oldPath);
    expect(bridge).toBe(lines.join("\n") + "\n");
    if (line1 !== null) expect(bridge).not.toMatch(/export \*/);
  });

  it("one blog chrome context: the provider feeds the hook of the same module", () => {
    const footerCta = { title: "t", description: "d", href: "/x", label: "l" };
    const NewChrome = newBlogChrome.default;
    const viaNew = renderHook(() => newBlogChrome.useBlogChrome(), {
      wrapper: ({ children }) => <NewChrome footerCta={footerCta}>{children}</NewChrome>,
    });
    expect(typeof viaNew.result.current.openSignup).toBe("function");
    expect(typeof viaNew.result.current.openSignin).toBe("function");
    // outside the chrome the hook throws (no fallback context)
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => newBlogChrome.useBlogChrome())).toThrow(/must be used within <BlogChrome>/);
    quiet.mockRestore();
  });

  it("one audioUtils module state: an upload status set through the old path is read through the new leaf", () => {
    oldAudioUtils.clearUploadStatuses();
    oldAudioUtils.setUploadStatus("q-bridge", "completed");
    expect(newAudioUtils.getUploadStatus("q-bridge")).toEqual(oldAudioUtils.getUploadStatus("q-bridge"));
    expect(newAudioUtils.getUploadStatus("q-bridge").status).toBe("completed");
    newAudioUtils.clearUploadStatuses();
    expect(oldAudioUtils.getAllUploadStatuses()).toEqual({});
  });

  it("errors thrown by the moved clients are instances of the classes the old paths export", () => {
    expect(new newGradingApi.GradingApiError("x")).toBeInstanceOf(oldGradingApi.GradingApiError);
    expect(new newRunApi.RunApiError("x")).toBeInstanceOf(oldRunApi.RunApiError);
    expect(new newSessionApi.SessionApiError("x")).toBeInstanceOf(oldSessionApi.SessionApiError);
    expect(new newApi.CodingTestApiError("x")).toBeInstanceOf(oldApi.CodingTestApiError);
  });

  it("exported types are the same at the old and the new path", () => {
    expectTypeOf<OldOnboardingModalProps>().toEqualTypeOf<NewOnboardingModalProps>();
    expectTypeOf<OldCodeGraded>().toEqualTypeOf<NewCodeGraded>();
    expectTypeOf<OldFollowupGraded>().toEqualTypeOf<NewFollowupGraded>();
    expectTypeOf<OldCodingStepProps>().toEqualTypeOf<NewCodingStepProps>();
    expectTypeOf<OldAudioValidationResult>().toEqualTypeOf<NewAudioValidationResult>();
    expectTypeOf<OldAssessmentSession>().toEqualTypeOf<NewAssessmentSession>();
    expectTypeOf<OldAssessmentSessionStatus>().toEqualTypeOf<NewAssessmentSessionStatus>();
    expectTypeOf<OldSseEvent>().toEqualTypeOf<NewSseEvent>();
  });

  it("the moved files keep exactly their relative imports", () => {
    for (const [, leaf] of ITEMS) {
      const rel = [...read(`modules/${leaf}`).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(RELATIVE[leaf] ?? []);
    }
  });

  it("CodingStep still loads the editor and output panel lazily (both by their unchanged specifiers, AB#3542)", () => {
    const src = read(`modules/${K}CodingStep.tsx`);
    expect(src).toContain('import("@/modules/assessment-runner/coding/doors/CodeEditor")');
    expect(src).toContain('import("@/modules/assessment-runner/coding/doors/OutputPanel")');
  });

  it("the front doors publish none of the moved files", () => {
    const movedValues = ITEMS.flatMap(([, , , , newMod, expected]) => expected.map((k) => newMod[k]));
    for (const door of [kit as Mod, coding as Mod]) {
      for (const v of Object.values(door)) expect(movedValues).not.toContain(v);
    }
    for (const leaf of ["kit/index.ts", "coding/index.ts"]) {
      const t = read(`modules/assessment-runner/${leaf}`);
      expect(t).not.toMatch(/['"]\.\/(OnboardingModal|CodingStep|audioUtils|api|gradingApi|runApi|sessionApi|streamSse)['"]/);
    }
    expect(read(`modules/${M}index.ts`)).not.toMatch(/['"]\.\/(BlogChrome|BlogPageClient)['"]/);
  });

  it("no test vi.mock / doMock / importActual / importMock targets an old path the moved files now bypass", () => {
    expect(BYPASSED_NEVER_MOCKED.flatMap(mockers)).toEqual([]);
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = BYPASSED_NEVER_MOCKED[0];
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.tsx')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/b2c/marketing/BlogChrome")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
    // the guard resolves relative specifiers too
    expect(resolveSpec(`src/${BLOG}/x.test.tsx`, "./BlogChrome")).toBe(`src/${BLOG}/BlogChrome`);
    expect(resolveSpec("src/tests/unit/x.test.ts", "../../app/coding-test/_lib/types.ts")).toBe("src/app/coding-test/_lib/types");
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
    // and the existing old-path mocks of non-bypassed files are still found (the scan works on real files)
    expect(mockers("@/modules/assessment-runner/coding/doors/runApi")).toContain("src/tests/unit/components/interview/CodingStep.test.tsx");
  });

  it("no product file imports the moved leaves directly (importers keep the old paths)", () => {
    // the 2 blog bridges are deleted (Stage 5 D3b), so their leaves are imported directly now; only the live bridges are checked
    const live = ITEMS.filter(([, , , oldMod]) => oldMod !== null);
    const leafSpecs = live.map(([, leaf]) => spec(leaf));
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap((s) => ["-e", `'${s}'`, "-e", `"${s}"`]), "--", "src")
      .filter((f) => !f.includes("/tests/") && !live.some(([oldPath]) => f === `src/${oldPath}`));
    expect(direct).toEqual([]);
  });
});
