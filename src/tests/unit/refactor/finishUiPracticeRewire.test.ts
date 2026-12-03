/**
 * web finish foundation/ui + candidate-features/practice (AB#3656): the six rewired imports.
 * Proves (1) each consumer imports exactly the intended small door, (2) the door export is the very same object as the old bridge's
 * (Object.is), (3) neither module imports a legacy path, (4) no test mocks an old target while loading a rewired consumer (bypass-mock guard),
 * (5) both modules are listed in finished-modules.json.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { oldSpec } from "./stage5Deleted";

import * as oldUtils from "@/modules/foundation/utils/cn"; // the lib/utils bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import * as doorCn from "@/modules/foundation/utils/doors/cn";
import * as oldSanitize from "@/modules/foundation/utils/sanitizeHtml";
import * as doorSanitize from "@/modules/foundation/utils/doors/sanitizeHtml";
import * as doorAudio from "@/modules/assessment-runner/kit/doors/audioUtils";

type Mod = Record<string, unknown>;
const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const specs = (src: string) => [...src.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)["']([^"']+)["']/g)].map((m) => m[1]);

const UI = "src/modules/foundation/ui/";
const CN = "@/modules/foundation/utils/doors/cn";
const SAN = "@/modules/foundation/utils/doors/sanitizeHtml";
const AUD = "@/modules/assessment-runner/kit/doors/audioUtils";
// consumer -> [new specifier, old specifier it replaced]
const ROWS: Array<[string, string, string, string]> = [
  [`${UI}Alert.tsx`, CN, oldSpec("lib", "utils"), "cn"],
  [`${UI}Badge.tsx`, CN, oldSpec("lib", "utils"), "cn"],
  [`${UI}Button.tsx`, CN, oldSpec("lib", "utils"), "cn"],
  [`${UI}Typography.tsx`, CN, oldSpec("lib", "utils"), "cn"],
  [`${UI}SafeHTML.tsx`, SAN, oldSpec("lib", "sanitizeHtml"), "sanitizeHtml"],
  ["src/modules/candidate-features/practice/communication/components/TextToSpeechPlayer.tsx", AUD, oldSpec("utils", "audioUtils"), "textToSpeech, getAvailableVoices"],
];

const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : /\.[tj]sx?$/.test(e.name) ? [join(d, e.name)] : []));
const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const importRe = (names: string, door: string) => new RegExp(`import \\{ ${esc(names)} \\} from ["']${esc(door)}["'];`);
const LEGACY = /^@\/(api|lib|utils|contexts|app|components|hooks|config|types|constants)(\/|$)/;

describe("finish foundation/ui + practice rewires", () => {
  it.each(ROWS)("%s imports the small door %s and no longer the old path", (file, door, old, names) => {
    const src = read(file);
    const s = specs(src);
    expect(s.filter((x) => x === door)).toHaveLength(1);
    expect(s).not.toContain(old);
    // exact import declaration with the expected bindings
    expect(src).toMatch(importRe(names, door));
  });

  it("identity: each door export is the very same object as the old bridge's", () => {
    for (const k of ["cn"]) expect(Object.is((oldUtils as Mod)[k], (doorCn as Mod)[k]), k).toBe(true);
    for (const k of Object.keys(doorSanitize).filter((x) => x !== "__esModule")) expect(Object.is((oldSanitize as Mod)[k], (doorSanitize as Mod)[k]), k).toBe(true);
    expect(Object.keys(doorAudio).sort()).toEqual(["getAvailableVoices", "textToSpeech"]);
    // utils/audioUtils: its bridge was deleted in Stage 5 D5b (AB#3986); the identity row is gone
  });

  it.each(["foundation/ui", "candidate-features/practice"])("%s imports no legacy path and is listed as finished", (m) => {
    const bad = walk(join(root, "src/modules", m)).flatMap((f) => specs(readFileSync(f, "utf8")).filter((s) => LEGACY.test(s)).map((s) => `${f}: ${s}`));
    expect(bad).toEqual([]);
    expect(JSON.parse(read("scripts/boundaries/finished-modules.json")).finished).toContain(`src/modules/${m}`);
  });

  // revert proof: the detectors above do fire on the pre-change source text
  it("revert proof: old specifiers are detected as legacy / missing door", () => {
    for (const [file, door, old, names] of ROWS) {
      expect(read(file)).toMatch(importRe(names, door));
      const reverted = read(file).split(door).join(old);
      expect(reverted).not.toMatch(importRe(names, door));
      expect(specs(reverted)).toContain(old);
      expect(LEGACY.test(old)).toBe(true);
      expect(specs(reverted)).not.toContain(door);
    }
  });

  // bypass-mock guard: a test that vi.mock()s an old target while loading a rewired consumer would silently stop replacing it
  it("no test mocks @/lib/utils, @/lib/sanitizeHtml or @/utils/audioUtils", () => {
    const OLD = /vi\s*\.\s*(?:mock|doMock|unmock|doUnmock|hoisted|importMock|importActual)\s*(?:<[^>]*>)?\s*\(\s*(?:\/\*[\s\S]*?\*\/\s*)*["'`](?:@\/(?:lib\/utils|lib\/sanitizeHtml|utils\/audioUtils)|(?:\.\.?\/)+(?:lib\/utils|lib\/sanitizeHtml|utils\/audioUtils))(?:\/index)?(?:\.[cm]?[jt]sx?)?["'`]/;
    const files = [...walk(join(root, "src")), join(root, "vitest.setup.ts"), join(root, "vitest.config.ts")];
    const hits = files.filter((f) => !f.endsWith("finishUiPracticeRewire.test.ts") && OLD.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
    for (const probe of ['vi.mock("@/utils/audioUtils", () => ({}))', "vi.mock(`@/lib/utils`)", 'vi.mock<typeof import("x")>("@/lib/sanitizeHtml")', 'vi.doMock(/* c */ "@/lib/utils")', 'vi.mock("../../lib/utils")', 'vi.mock("@/lib/utils/index")', 'vi.unmock("@/utils/audioUtils.ts")']) {
      expect(OLD.test(probe), probe).toBe(true);
    }
  });
});
