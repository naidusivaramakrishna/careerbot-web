/**
 * web-finish-kit-practice (AB#3637): candidate-features/practice and assessment-runner/kit import no legacy path any more.
 * Proves (1) no legacy specifier is left in either module, (2) every rewired specifier resolves to the very same runtime object
 * as the legacy bridge it replaced (identity), so behaviour is unchanged.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldSanitize from "@/modules/foundation/utils/sanitizeHtml";
import * as doorSanitize from "@/modules/foundation/utils/doors/sanitizeHtml";
import * as oldVideo from "@/modules/assessment-runner/kit/VideoRecordingContext";
import * as doorVideo from "@/modules/assessment-runner/kit/doors/VideoRecordingContext";
import * as oldHttp from "@/modules/foundation/http/http"; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as doorHttp from "@/modules/foundation/http/doors/http";
import oldLogger from "@/modules/foundation/logger/logger"; // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the leaf stands in
import newLogger from "@/modules/foundation/logger";
import * as oldConsts from "@/modules/candidate-features/practice/mockTestConstants";
import * as newConsts from "@/modules/candidate-features/practice/mockTestConstants";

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
  // TextToSpeechPlayer now imports the partial kit door (AB#3656), so nothing is kept any more.
  const KEPT: string[] = [];
  it.each(["assessment-runner/kit", "candidate-features/practice"])("%s imports no legacy path ", (m) => {
    const bad = walk(join(process.cwd(), "src/modules", m)).flatMap((f) =>
      [...readFileSync(f, "utf8").matchAll(SPEC)].map((x) => x[1]).filter((s) => LEGACY.test(s)).map((s) => `${f}: ${s}`));
    expect(bad).toEqual(m === "candidate-features/practice" ? KEPT : []);
  });

  it("identity: old bridges and the new targets are the very same exports", () => {
    // the api/communicationApi, api/interviewPrepApi, api/mockInterviewApi and api/userApi bridges were deleted in Stage 5 D6b (AB#3995); their rows are gone
    same(oldSanitize as Mod, doorSanitize as Mod);
    same(oldVideo as Mod, doorVideo as Mod);
    same(oldHttp as Mod, doorHttp as Mod);
    same(oldConsts as Mod, newConsts as Mod);
    // the utils/seenQuestionIds bridge was deleted in Stage 5 D5b (AB#3986); its row is gone
    // the coding-test/_lib/runApi bridge was deleted in Stage 5 D4 (AB#3980); its door is checked in splitDoors.test.ts
    expect(oldLogger).toBe(newLogger);
  });
});
