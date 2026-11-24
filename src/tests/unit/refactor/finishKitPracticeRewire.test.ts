/**
 * web-finish-kit-practice (AB#3637): candidate-features/practice and assessment-runner/kit import no legacy path any more.
 * Proves (1) no legacy specifier is left in either module, (2) every rewired specifier resolves to the very same runtime object
 * as the legacy bridge it replaced (identity), so behaviour is unchanged.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldComm from "@/api/communicationApi";
import * as newComm from "@/modules/candidate-features/practice/communicationApi";
import * as oldPrep from "@/api/interviewPrepApi";
import * as newPrep from "@/modules/candidate-features/practice/interviewPrepApi";
import * as oldMockInt from "@/api/mockInterviewApi";
import * as newMockInt from "@/modules/candidate-features/practice/mockInterviewApi";
import * as oldUser from "@/api/userApi";
import * as doorUser from "@/modules/candidate-features/profile/doors/userApi";
import * as oldSanitize from "@/lib/sanitizeHtml";
import * as doorSanitize from "@/modules/foundation/utils/doors/sanitizeHtml";
import * as oldVideo from "@/contexts/VideoRecordingContext";
import * as doorVideo from "@/modules/assessment-runner/kit/doors/VideoRecordingContext";
import * as oldHttp from "@/lib/http";
import * as doorHttp from "@/modules/foundation/http/doors/http";
import oldLogger from "@/lib/logger";
import newLogger from "@/modules/foundation/logger";
import * as oldConsts from "@/lib/mockTestConstants";
import * as newConsts from "@/modules/candidate-features/practice/mockTestConstants";
import * as oldSeen from "@/utils/seenQuestionIds";
import * as newSeen from "@/modules/candidate-features/practice/seenQuestionIds";
import * as oldCfg from "@/config/codingTest";
import * as doorCfg from "@/modules/assessment-runner/coding/doors/codingTestConfig";
import * as oldRun from "@/app/coding-test/_lib/runApi";
import * as doorRun from "@/modules/assessment-runner/coding/doors/runApi";

type Mod = Record<string, unknown>;
const same = (a: Mod, b: Mod) => {
  const ks = Object.keys(b).filter((k) => k !== "__esModule");
  expect(ks.length).toBeGreaterThan(0);
  for (const k of ks) expect(a[k], k).toBe(b[k]);
};

const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : /\.[tj]sx?$/.test(e.name) ? [join(d, e.name)] : []));
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*)["']([^"']+)["']/g;
const LEGACY = /^@\/(api|lib|utils|contexts|app|components|hooks|config|types|constants)(\/|$)/;

describe("kit + practice have no legacy import and the rewired specifiers hit the same objects", () => {
  // ONE legacy import stays in practice (owner rule: page JS +1 KB raw max): TextToSpeechPlayer -> @/utils/audioUtils; a kit audioUtils door
  // pushed /communication/start to +1078 B raw (limit 1024). practice is therefore NOT in finished-modules.json.
  const KEPT = ["src/modules/candidate-features/practice/communication/components/TextToSpeechPlayer.tsx: @/utils/audioUtils"].map((x) => x.replace(/^src/, join(process.cwd(), "src")));
  it.each(["assessment-runner/kit", "candidate-features/practice"])("%s imports no legacy path (except the one kept)", (m) => {
    const bad = walk(join(process.cwd(), "src/modules", m)).flatMap((f) =>
      [...readFileSync(f, "utf8").matchAll(SPEC)].map((x) => x[1]).filter((s) => LEGACY.test(s)).map((s) => `${f}: ${s}`));
    expect(bad).toEqual(m === "candidate-features/practice" ? KEPT : []);
  });

  it("identity: old bridges and the new targets are the very same exports", () => {
    same(oldComm as Mod, newComm as Mod);
    same(oldPrep as Mod, newPrep as Mod);
    same(oldMockInt as Mod, newMockInt as Mod);
    same(oldUser as Mod, doorUser as Mod);
    same(oldSanitize as Mod, doorSanitize as Mod);
    same(oldVideo as Mod, doorVideo as Mod);
    same(oldHttp as Mod, doorHttp as Mod);
    same(oldConsts as Mod, newConsts as Mod);
    same(oldSeen as Mod, newSeen as Mod);
    same(oldCfg as Mod, doorCfg as Mod);
    same(oldRun as Mod, doorRun as Mod);
    expect(oldLogger).toBe(newLogger);
  });
});
