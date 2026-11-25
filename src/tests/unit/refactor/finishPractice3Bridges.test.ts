/**
 * Stage 3 candidate-features/practice, finish slice 3 (AB#3546): api/mockTestApi.ts, the own-avatar lib (mock-interview/_lib/ownAvatar.ts)
 * and OwnAvatarChoice.tsx moved into src/modules/candidate-features/practice/ by git mv (byte-identical, except that mockTestApi.ts gains a one-line
 * eslint-disable header because the CI new-error gate treats a moved file as new). Each old path is a
 * bridge that re-exports its own moved leaf. Proves: every old path exposes exactly the runtime names the file had before the move and
 * each value is the very same object as the moved leaf's; the bridge text is exactly the repo bridge style; the one client bridge keeps
 * its "use client" line. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldMockTestApi from "@/api/mockTestApi";
import * as oldOwnAvatar from "@/app/(interview)/mock-interview/_lib/ownAvatar";
import * as oldOwnAvatarChoice from "@/app/(interview)/mock-interview/_components/OwnAvatarChoice";

import * as newMockTestApi from "@/modules/candidate-features/practice/mockTestApi";
import * as newOwnAvatar from "@/modules/candidate-features/practice/mock-interview/_lib/ownAvatar";
import * as newOwnAvatarChoice from "@/modules/candidate-features/practice/mock-interview/_components/OwnAvatarChoice";

type Mod = Record<string, unknown>;
const AB = "AB#3546";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const names = (m: Mod) => Object.keys(m).sort();

const I = "app/(interview)/";
// [old path under src/, new leaf under src/modules/candidate-features/practice/, "use client" first line (null = none -> export *),
//  old module, new module, runtime names at base]
const ITEMS: [string, string, string | null, Mod, Mod, string[]][] = [
  ["api/mockTestApi.ts", "mockTestApi.ts", null, oldMockTestApi as Mod, newMockTestApi as Mod, [
    "MAX_QUESTIONS_PER_GENERATE", "MOCK_TEST_DIFFICULTIES", "MOCK_TEST_VIDEO_EXTENSIONS", "MOCK_TEST_VIDEO_MAX_BYTES", "MockTestResultError",
    // collapseDuplicateSectionScores: develop2 sync 2026-11-25b (develop2 6a4ade21 = PR #617) added this export to mockTestApi.ts
    "VideoTooLargeError", "collapseDuplicateSectionScores", "generateMockTest", "generateQuestionExplanation", "getActiveSession", "getCompanyAttempts", "getLeaderboard",
    "getMockTestCompanies", "getMockTestCompanyById", "getMockTestHistory", "getParentSessionResult", "getParentSessionResultFromSubmit",
    "getProgressAnalytics", "getSectionQuestions", "getSessionById", "getSessionVideoEvaluation", "getTestResult", "getWeakAreasAnalytics",
    "isMockTestDifficulty", "parseMockTestError", "reportIssue", "setMyMockTestLeaderboardConsent", "submitAnswer", "submitParentSession",
    "submitSection", "submitTest", "uploadSessionVideo", "validateAttemptVideo"]],
  [`${I}mock-interview/_lib/ownAvatar.ts`, "mock-interview/_lib/ownAvatar.ts", null, oldOwnAvatar as Mod, newOwnAvatar as Mod, [
    "OWN_AVATAR_BASE", "clearAvatarChoices", "decideAvatarStart", "fetchOwnAvatarEligibility", "fetchOwnAvatarEligibilityState",
    "getAvatarChoice", "getSessionAvatarChoice", "interviewerAudioIdle", "micRmsToLevel", "mountOwnAvatar", "ownAvatarAudioDelaySec",
    "setAvatarChoice", "setSessionAvatarChoice", "unmountOwnAvatar"]],
  [`${I}mock-interview/_components/OwnAvatarChoice.tsx`, "mock-interview/_components/OwnAvatarChoice.tsx", '"use client";',
    oldOwnAvatarChoice as Mod, newOwnAvatarChoice as Mod, ["OwnAvatarChoice"]],
];

describe("candidate-features/practice finish slice 3 bridges (AB#3546)", () => {
  it("covers the 3 moved files", () => {
    expect(ITEMS).toHaveLength(3);
  });

  it.each(ITEMS)("%s exposes the same runtime names as the moved leaf (same objects)", (_old, _leaf, _client, oldMod, newMod, base) => {
    expect(names(oldMod)).toEqual(base);
    expect(names(newMod)).toEqual(base);
    for (const n of base) expect(oldMod[n]).toBe(newMod[n]);
  });

  it.each(ITEMS)("%s is a bridge in the repo style and the leaf is real code", (oldPath, leaf, client) => {
    const marker = `// @refactor-bridge ${AB}: moved to src/modules/candidate-features/practice/${leaf} - delete in Stage 5`;
    const spec = `@/modules/candidate-features/practice/${leaf.replace(/\.tsx?$/, "")}`;
    const lines = read(oldPath).trimEnd().split("\n");
    const body = client ? lines.slice(1) : lines;
    if (client) expect(lines[0]).toBe(client);
    expect(body[0]).toBe(marker);
    expect(body).toHaveLength(2);
    expect(body[1]).toContain(`from '${spec}'`);
    expect(body[1]).toMatch(client ? /^export \{ OwnAvatarChoice \} from / : /^export \* from /);
    expect(read(`modules/candidate-features/practice/${leaf}`).length).toBeGreaterThan(500);
  });

  it("no product or test file imports or mocks the old @/api/mockTestApi path any more (only its bridge test)", () => {
    const hits = execFileSync("git", ["grep", "-l", "-F", "@/api/mockTestApi", "--", "src"], { cwd: process.cwd(), encoding: "utf8" })
      .split("\n").filter(Boolean);
    expect(hits).toEqual(["src/tests/unit/refactor/finishPractice3Bridges.test.ts"]);
  });

  it("mockTestApi.ts imports no legacy path (finish PR AB#3637, owner 2026-11-24: page growth up to +1 KB allowed)", () => {
    const src = read("modules/candidate-features/practice/mockTestApi.ts");
    expect(src).toContain("import { httpClient } from '@/modules/foundation/http/doors/http';");
    expect(src).toContain("from '@/modules/candidate-features/practice/mockTestConstants';");
    expect(src).toContain("from '@/modules/candidate-features/practice/seenQuestionIds';");
    expect(src).not.toMatch(/from '@\/(lib|utils)\//);
  });
});
