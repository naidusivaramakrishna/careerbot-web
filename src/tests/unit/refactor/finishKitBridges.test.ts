/**
 * assessment-runner/kit legacy imports (AB#3542, moved, not finished). The kit's legacy imports now go through module front doors, but one:
 * - the coding-test shapes/constants, UI helpers and the lazily loaded editor / output panel through 4 new split doors of
 *   assessment-runner/coding (doors/types, doors/ui, doors/CodeEditor, doors/OutputPanel - each re-exports one leaf, pinned in
 *   splitDoors.test.ts);
 * - NOT the run client: kit/CodingStep.tsx keeps `@/app/coding-test/_lib/runApi`. A run-client door made webpack keep that bridge as a
 *   module in /coding-test/playground and /coding-test/[slug] (page JS grew; owner rule: no page-JS growth), so kit stays off the
 *   finished-modules list until that import can move without growth;
 * - the logger through the foundation/logger front door (audioUtils imports it but never calls it);
 * - the type declarations LiveCodingProblem, AnswerEvaluation and WsServerMessage moved (text unchanged) from
 *   candidate-features/practice/mockInterviewApi.ts into kit/liveInterviewTypes.ts (wall W2: the kit may not import practice); practice
 *   re-exports them type-only through the kit front door, so every old import keeps working.
 * Proves: each old specifier the kit used and its new one give the very same runtime value (also through dynamic import, which
 * next/dynamic uses); the moved types are identical at every path; practice/mockInterviewApi keeps its runtime names and holds no second
 * copy of the moved types; no kit file imports a legacy path or a zone it may not import (type-only imports included); no test mocks an
 * old path the kit now bypasses; the one legacy import left is exactly the run client, and kit is not on the finished list yet.
 * Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldMockInterviewApi from "@/api/mockInterviewApi";
import type {
  AnswerEvaluation as OldAnswerEvaluation,
  LiveCodingProblem as OldLiveCodingProblem,
  WsServerMessage as OldWsServerMessage,
} from "@/api/mockInterviewApi";
import * as oldTypes from "@/app/coding-test/_lib/types";
import * as oldUi from "@/app/coding-test/_lib/ui";
import * as oldLogger from "@/lib/logger";
import * as codingTestBarrel from "@/types/codingTest";
import * as doorTypes from "@/modules/assessment-runner/coding/doors/types";
import * as doorUi from "@/modules/assessment-runner/coding/doors/ui";
import * as kit from "@/modules/assessment-runner/kit";
import type {
  AnswerEvaluation as KitAnswerEvaluation,
  LiveCodingProblem as KitLiveCodingProblem,
  WsServerMessage as KitWsServerMessage,
} from "@/modules/assessment-runner/kit";
import type { CodeGraded, FollowupGraded } from "@/modules/assessment-runner/kit/CodingStep";
import * as liveInterviewTypes from "@/modules/assessment-runner/kit/liveInterviewTypes";
import type {
  AnswerEvaluation as LeafAnswerEvaluation,
  LiveCodingProblem as LeafLiveCodingProblem,
  WsServerMessage as LeafWsServerMessage,
} from "@/modules/assessment-runner/kit/liveInterviewTypes";
import * as practiceMockInterviewApi from "@/modules/candidate-features/practice/mockInterviewApi";
import type {
  AnswerEvaluation as PracticeAnswerEvaluation,
  LiveCodingProblem as PracticeLiveCodingProblem,
  WsServerMessage as PracticeWsServerMessage,
} from "@/modules/candidate-features/practice/mockInterviewApi";
import * as foundationLogger from "@/modules/foundation/logger";

type Mod = Record<string, unknown>;
const names = (m: Mod) => Object.keys(m).sort();
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const KIT = "src/modules/assessment-runner/kit";
const PRACTICE_API = "src/modules/candidate-features/practice/mockInterviewApi.ts";
const MOVED = ["AnswerEvaluation", "LiveCodingProblem", "WsServerMessage"];

// old paths the kit files used to import and now bypass (their new door reaches the same leaf): a vi.mock of one of these would silently
// stop replacing what the kit loads. @/lib/logger is not listed: audioUtils imports the logger but never calls it (checked below), and
// @/api/mockInterviewApi gave the kit types only (erased at build).
const BYPASSED = [
  "@/app/coding-test/_components/CodeEditor",
  "@/app/coding-test/_components/OutputPanel",
  "@/app/coding-test/_lib/ui",
  "@/app/coding-test/_lib/types",
  "@/types/codingTest",
  "@/modules/candidate-features/practice/types/codingTest",
];

const ANY_MOCK = /\bvi\s*\.\s*(?:mock|doMock|importActual|importMock)\s*(?:<[^>]*>)?\s*\(\s*['"`]([^'"`]+)['"`]/g;
const gitFilesOrNone = (...args: string[]) => {
  try {
    return execFileSync("git", ["grep", "-l", "--untracked", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
  } catch (err) {
    // git grep exits 1 when nothing matches; any other failure (no repository, no git) must fail the guard, not pass it
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
};
// '@/x' -> 'src/x'; './x' or '../x' -> resolved against the test file's folder; extension and a trailing /index dropped
const resolveSpec = (file: string, s: string) => {
  const raw = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? join(file, "..", s) : null;
  return raw === null ? null : raw.replace(/\\/g, "/").replace(/\.(tsx?|jsx?)$/, "").replace(/\/index$/, "");
};
// files under src/ (tracked or untracked) with a vi.mock / doMock / importActual / importMock whose specifier (alias or relative) is p
const mockers = (p: string) =>
  gitFilesOrNone("-F", p.split("/").pop() as string, "--", "src").filter((f) =>
    [...read(f).matchAll(ANY_MOCK)].some((m) => resolveSpec(f, m[1]) === `src/${p.slice(2)}`));

// every import / export-from / dynamic import / require specifier in a file, type-only ones included
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
const stripComments = (text: string) =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? " ");

describe("finish assessment-runner/kit (AB#3542)", () => {
  it("each old specifier the kit used gives the very same value as its new front door", async () => {
    expect(doorTypes.CRITERION_ORDER).toBe(oldTypes.CRITERION_ORDER);
    expect(doorTypes.CRITERION_ORDER).toBe(codingTestBarrel.CRITERION_ORDER);
    expect(doorUi.normalizeScore).toBe(oldUi.normalizeScore);
    expect(foundationLogger.default).toBe(oldLogger.default);
    // next/dynamic loads the editor and the output panel with import(); the door and the old bridge hand out the same component
    const [oldEditor, doorEditor, oldOutput, doorOutput] = await Promise.all([
      import("@/app/coding-test/_components/CodeEditor"),
      import("@/modules/assessment-runner/coding/doors/CodeEditor"),
      import("@/app/coding-test/_components/OutputPanel"),
      import("@/modules/assessment-runner/coding/doors/OutputPanel"),
    ]);
    expect(typeof doorEditor.default).toBe("function");
    expect(doorEditor.default).toBe(oldEditor.default);
    expect(typeof doorOutput.default).toBe("function");
    expect(doorOutput.default).toBe(oldOutput.default);
  });

  it("the moved types are identical at the old paths, the kit door and the leaf", () => {
    expectTypeOf<OldLiveCodingProblem>().toEqualTypeOf<LeafLiveCodingProblem>();
    expectTypeOf<PracticeLiveCodingProblem>().toEqualTypeOf<LeafLiveCodingProblem>();
    expectTypeOf<KitLiveCodingProblem>().toEqualTypeOf<LeafLiveCodingProblem>();
    expectTypeOf<OldAnswerEvaluation>().toEqualTypeOf<LeafAnswerEvaluation>();
    expectTypeOf<PracticeAnswerEvaluation>().toEqualTypeOf<LeafAnswerEvaluation>();
    expectTypeOf<KitAnswerEvaluation>().toEqualTypeOf<LeafAnswerEvaluation>();
    expectTypeOf<OldWsServerMessage>().toEqualTypeOf<LeafWsServerMessage>();
    expectTypeOf<PracticeWsServerMessage>().toEqualTypeOf<LeafWsServerMessage>();
    expectTypeOf<KitWsServerMessage>().toEqualTypeOf<LeafWsServerMessage>();
    // the coding round's frame types still come out of the same union
    expectTypeOf<CodeGraded>().toEqualTypeOf<Extract<OldWsServerMessage, { type: "code_graded" }>>();
    expectTypeOf<FollowupGraded>().toEqualTypeOf<Extract<OldWsServerMessage, { type: "followup_graded" }>>();
    // types only: nothing new at runtime
    expect(names(liveInterviewTypes as Mod)).toEqual([]);
    for (const n of MOVED) expect(n in (kit as Mod)).toBe(false);
  });

  it("practice/mockInterviewApi keeps its runtime names and re-exports the moved types type-only (no second copy)", () => {
    const runtime = ["buildWsUrl", "createLiveSession", "deleteSessionAudio", "deleteUserData", "downloadReportPdf",
      "evaluateLiveSessionVideo", "exportUserData", "getLiveHistory", "getLiveSessions", "getReadiness", "getReport", "getUserProgress",
      "recoverSession"];
    expect(names(practiceMockInterviewApi as Mod)).toEqual(runtime);
    expect(names(oldMockInterviewApi as Mod)).toEqual(runtime);
    const src = read(PRACTICE_API);
    const reexports = src.split("\n").filter((l) => /\bassessment-runner\b/.test(l) && !l.startsWith("//"));
    expect(reexports).toEqual([`export type { ${MOVED.join(", ")} } from '@/modules/assessment-runner/kit';`]);
    for (const n of MOVED) expect(src).not.toMatch(new RegExp(`^export\\s+(?:interface|type)\\s+${n}\\b`, "m"));
    const leaf = read(`${KIT}/liveInterviewTypes.ts`);
    const declared = [...leaf.matchAll(/^export\s+(?:interface|type)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
    expect(declared.sort()).toEqual(MOVED);
    expect(leaf).not.toMatch(/^\s*import\b/m);
    expect(leaf).not.toMatch(/^export\s+(?!interface\b|type\b)/m);
  });

  it("no kit file imports a legacy path (but the run client), another module's internals or a zone the kit may not import (type-only included)", () => {
    const files = readdirSync(join(process.cwd(), KIT)).filter((f) => /\.[cm]?[jt]sx?$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(13);
    const offenders: string[] = [];
    for (const f of files) {
      for (const m of stripComments(read(`${KIT}/${f}`)).matchAll(SPEC)) {
        const s = m[1];
        if (s.startsWith(".") || !s.startsWith("@/")) continue; // same module, or a package
        const door = /^@\/modules\/(foundation|assessment-runner)\/[^/]+(?:\/doors\/[^/]+)?$/.test(s);
        if (!door) offenders.push(`${f}: ${s}`);
      }
    }
    // the only legacy import left (kept on purpose, see the header): moving it is the last step before kit can be finished
    expect(offenders).toEqual(["CodingStep.tsx: @/app/coding-test/_lib/runApi"]);
  });

  it("product code loads the editor and output panel doors only lazily (import(), as next/dynamic needs; no static import of Monaco)", () => {
    const users = gitFilesOrNone("-E", "-e", "coding/doors/(CodeEditor|OutputPanel)", "--", "src").filter((f) => !f.startsWith("src/tests/"));
    expect(users).toEqual([`${KIT}/CodingStep.tsx`]);
    for (const f of users) {
      const refs = [...stripComments(read(f)).matchAll(SPEC)].filter((m) => /coding\/doors\/(CodeEditor|OutputPanel)$/.test(m[1]));
      expect(refs.map((m) => m[0].replace(/\s+/g, ""))).toEqual([
        'import("@/modules/assessment-runner/coding/doors/CodeEditor"',
        'import("@/modules/assessment-runner/coding/doors/OutputPanel"',
      ]);
    }
  });

  it("audioUtils imports the logger but never calls it, so the @/lib/logger mocks never mattered to it", () => {
    const src = stripComments(read(`${KIT}/audioUtils.ts`));
    const IMPORT = "import logger from '@/modules/foundation/logger';";
    expect(src.split(IMPORT)).toHaveLength(2);
    expect(src.replace(IMPORT, "")).not.toMatch(/\blogger\b/);
  });

  it("no test vi.mock / doMock / importActual / importMock targets an old path the kit now bypasses", () => {
    expect(BYPASSED.flatMap(mockers)).toEqual([]);
  });

  it("the tests that stub the editor and the run client mock the coding doors the kit loads (self-check of the scan)", () => {
    expect(mockers("@/modules/assessment-runner/coding/doors/CodeEditor").sort()).toEqual([
      "src/tests/unit/components/interview/CodingStep.test.tsx",
      "src/tests/unit/features/mock-interview/SimliAvatar.test.tsx",
      "src/tests/unit/features/mock-interview/mockInterviewPageHarness.tsx",
    ]);
    // CodingStep still loads the run client through the old bridge, so its test mocks that path
    expect(mockers("@/app/coding-test/_lib/runApi")).toEqual(["src/tests/unit/components/interview/CodingStep.test.tsx"]);
    expect(resolveSpec("src/tests/unit/x.test.ts", "../../app/coding-test/_lib/ui.ts")).toBe("src/app/coding-test/_lib/ui");
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
  });

  it("kit is not on the finished-modules list while the run-client import is legacy (add it when that import moves)", () => {
    const list = JSON.parse(read("scripts/boundaries/finished-modules.json")) as { finished: string[] };
    expect(list.finished).not.toContain(KIT);
  });
});
