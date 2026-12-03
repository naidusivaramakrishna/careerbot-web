/**
 * assessment-runner/kit legacy imports (AB#3542, moved, not finished). The kit's legacy imports now go through module front doors, but three:
 * - the coding-test shapes/constants and UI helpers through 2 new split doors of assessment-runner/coding (doors/types, doors/ui -
 *   each re-exports one leaf, pinned in splitDoors.test.ts);
 * - NOT the run client and NOT the two lazily loaded components: kit/CodingStep.tsx keeps `@/app/coding-test/_lib/runApi`,
 *   `import("@/app/coding-test/_components/CodeEditor")` and `import("@/app/coding-test/_components/OutputPanel")`. A run-client door made webpack keep that bridge as a module in
 *   /coding-test/playground and /coding-test/[slug]; a CodeEditor door added a re-export module to the async editor chunk (+45 B raw) and
 *   to the playground / [slug] editor chunk (+51 B raw) (owner rule: no growth); the OutputPanel door was reverted the same way to keep
 *   the lazy imports uniform, so kit stays off the finished-modules list until those three imports can move without growth;
 * - the logger through the foundation/logger front door (audioUtils imports it but never calls it);
 * - the type declarations LiveCodingProblem, AnswerEvaluation and WsServerMessage moved (text unchanged) from
 *   candidate-features/practice/mockInterviewApi.ts into kit/liveInterviewTypes.ts (wall W2: the kit may not import practice); practice
 *   re-exports them type-only through the kit front door, so every old import keeps working.
 * Proves: each old specifier the kit used and its new one give the very same runtime value; the moved types are identical at every path; practice/mockInterviewApi keeps its runtime names and holds no second
 * copy of the moved types; no kit file imports a legacy path or a zone it may not import (type-only imports included); no test mocks an
 * old path the kit now bypasses; the legacy imports left are exactly the run client, the editor and the output panel, and kit is not on the finished list yet.
 * Delete together with the bridges in Stage 5. The coding-test/_lib types and ui bridges were deleted in Stage 5 D4 (AB#3980): the doors are compared with
 * their moved leaves.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { oldSpec, pathOf } from "./stage5Deleted";

import type {
  AnswerEvaluation as OldAnswerEvaluation,
  LiveCodingProblem as OldLiveCodingProblem,
  WsServerMessage as OldWsServerMessage,
} from "@/modules/candidate-features/practice/mockInterviewApi"; // the api/mockInterviewApi bridge was deleted in Stage 5 D6b (AB#3995): the practice leaf stands in
import * as leafTypes from "@/modules/assessment-runner/coding/types";
import * as leafUi from "@/modules/assessment-runner/coding/ui";
import * as oldLogger from "@/modules/foundation/logger/logger"; // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the leaf stands in
import * as codingTestBarrel from "@/modules/candidate-features/practice/types/codingTest";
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
  oldSpec("app", "coding-test", "_lib", "ui"),
  oldSpec("app", "coding-test", "_lib", "types"),
  oldSpec("types", "codingTest"),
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
    expect(doorTypes.CRITERION_ORDER).toBe(leafTypes.CRITERION_ORDER);
    expect(doorTypes.CRITERION_ORDER).toBe(codingTestBarrel.CRITERION_ORDER);
    expect(doorUi.normalizeScore).toBe(leafUi.normalizeScore);
    expect(foundationLogger.default).toBe(oldLogger.default);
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
    // no legacy import is left: kit is finished (AB#3542 + the finish PR)
    expect(offenders).toEqual([]);
  });

  it("CodingStep reaches the run client, the editor and the output panel only through the coding split doors (finish PR)", () => {
    const refs = [...stripComments(read(`${KIT}/CodingStep.tsx`)).matchAll(SPEC)].map((m) => m[0].replace(/\s+/g, "")).filter((x) => /coding\/doors\/(runApi|CodeEditor|OutputPanel)/.test(x));
    expect(refs).toEqual([
      'from"@/modules/assessment-runner/coding/doors/runApi"',
      'import("@/modules/assessment-runner/coding/doors/CodeEditor"',
      'import("@/modules/assessment-runner/coding/doors/OutputPanel"',
    ]);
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

  it("the tests that stub the editor and the run client mock the paths the kit loads (self-check of the scan)", () => {
    // CodingStep loads the editor and the run client through the coding split doors, so its tests mock those paths
    expect(mockers("@/modules/assessment-runner/coding/doors/CodeEditor").sort()).toEqual([
      "src/tests/unit/components/interview/CodingStep.test.tsx",
      "src/tests/unit/features/mock-interview/SimliAvatar.test.tsx",
      "src/tests/unit/features/mock-interview/mockInterviewPageHarness.tsx",
    ]);
    expect(mockers("@/modules/assessment-runner/coding/doors/runApi")).toEqual(["src/tests/unit/components/interview/CodingStep.test.tsx"]);
    expect(resolveSpec("src/tests/unit/x.test.ts", `../../${pathOf("app", "coding-test", "_lib")}/ui.ts`)).toBe(`src/${pathOf("app", "coding-test", "_lib")}/ui`);
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
  });

  it("kit is on the finished-modules list (no legacy import left, finish PR)", () => {
    const list = JSON.parse(read("scripts/boundaries/finished-modules.json")) as { finished: string[] };
    expect(list.finished).toContain(KIT);
  });
});
