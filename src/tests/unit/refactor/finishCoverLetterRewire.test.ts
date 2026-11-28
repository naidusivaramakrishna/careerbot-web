// finish b2c/cover-letter (AB#3636): the module's legacy-path imports were rewired to in-module relative paths
// (pass 2 AB#3641 re-applied the http door, messages and hook rewires under the owner 2026-11-24 +1 KB rule; AB#3806 moved Header + Sidebar to
// b2c/app-shell and rewired the last three - Header, Sidebar, DashboardContext - to split doors). Each rewired specifier must resolve to the SAME
// runtime object as the old bridge path.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { oldSpec } from "./stage5Deleted";

const PAIRS: Array<[string, () => Promise<Record<string, unknown>>, () => Promise<Record<string, unknown>>]> = [
  ["lib/http (door)", () => import("@/lib/http"), () => import("@/modules/foundation/http/doors/http")],
  ["types/coverLetter", () => import("@/types/coverLetter"), () => import("@/modules/b2c/cover-letter/types/coverLetter")],
  // lib/coverLetterMessages: its bridge was deleted in Stage 5 D5a (AB#3985); the row is gone
  ["coverLetterApi", () => import("@/api/coverLetterApi"), () => import("@/modules/b2c/cover-letter/coverLetterApi")],
  ["hooks/useCoverLetter", () => import("@/hooks/useCoverLetter"), () => import("@/modules/b2c/cover-letter/hooks/useCoverLetter")],
  ["hooks/useCoverLetterList", () => import("@/hooks/useCoverLetterList"), () => import("@/modules/b2c/cover-letter/hooks/useCoverLetterList")],
  ["hooks/useCoverLetterTemplates", () => import("@/hooks/useCoverLetterTemplates"), () => import("@/modules/b2c/cover-letter/hooks/useCoverLetterTemplates")],
  ["hooks/useDefaultCoverLetterResume", () => import("@/hooks/useDefaultCoverLetterResume"), () => import("@/modules/b2c/cover-letter/hooks/useDefaultCoverLetterResume")],
  ["hooks/useDefaultCoverLetterTemplate", () => import("@/hooks/useDefaultCoverLetterTemplate"), () => import("@/modules/b2c/cover-letter/hooks/useDefaultCoverLetterTemplate")],
  ["hooks/useDeleteCoverLetter", () => import("@/hooks/useDeleteCoverLetter"), () => import("@/modules/b2c/cover-letter/hooks/useDeleteCoverLetter")],
  ["hooks/useDownloadCoverLetter", () => import("@/hooks/useDownloadCoverLetter"), () => import("@/modules/b2c/cover-letter/hooks/useDownloadCoverLetter")],
  ["hooks/useGenerateCoverLetter", () => import("@/hooks/useGenerateCoverLetter"), () => import("@/modules/b2c/cover-letter/hooks/useGenerateCoverLetter")],
  ["hooks/useUpdateCoverLetter", () => import("@/hooks/useUpdateCoverLetter"), () => import("@/modules/b2c/cover-letter/hooks/useUpdateCoverLetter")],
];

describe("finish b2c/cover-letter rewire: old bridge path and new specifier are the same runtime objects", () => {
  for (const [name, oldImp, newImp] of PAIRS) {
    it(name, async () => {
      const [o, n] = [await oldImp(), await newImp()];
      const keys = Object.keys(n);
      for (const k of keys) expect(Object.is(o[k], n[k]), `${name}.${k}`).toBe(true);
      for (const k of Object.keys(o)) expect(Object.is(o[k], n[k]), `${name}.${k}`).toBe(true);
    });
  }
});

describe("finish b2c/cover-letter rewire: no old bridge specifier left in module source", () => {
  const ROOT = join(process.cwd(), "src/modules/b2c/cover-letter");
  const walk = (d: string): string[] =>
    readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const src = walk(ROOT).filter((f) => /\.tsx?$/.test(f));
  // none left: AB#3806 rewired the last three (layout Header + Sidebar, DashboardContext) to the b2c/app-shell and b2c/dashboard doors
  const ALLOWED = new Set<string>([]);
  it("no legacy specifier remains (b2c/cover-letter finished, AB#3806)", () => {
    const left = new Set<string>();
    for (const f of src)
      for (const m of readFileSync(f, "utf8").matchAll(/(?:from\s*|import\s*\(\s*|import\s+)["'](@\/(?:lib|api|hooks|types|components|contexts|app|utils)\/[^"']+)["']/g))
        left.add(m[1]);
    expect([...left].filter((s) => !ALLOWED.has(s))).toEqual([]);
    expect([...left].sort()).toEqual([...ALLOWED].sort());
  });
});

describe("finish b2c/cover-letter pass 2: mocks target the rewired ids", () => {
  const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
  it("coverLetterApi and TemplatePreview tests mock and import the http door, not the old bridge", () => {
    for (const f of ["src/tests/unit/api/coverLetterApi.test.ts", "src/tests/unit/components/CoverLetterTemplatePreview.test.tsx"]) {
      const t = read(f);
      expect(t, f).toContain('vi.mock("@/modules/foundation/http/doors/http"');
      expect(t, f).not.toMatch(/["']@\/lib\/http["']/);
    }
  });
  it("WarningBanner test mocks and imports actual from the module file", () => {
    const t = read("src/tests/unit/components/WarningBanner.test.tsx");
    expect(t).not.toContain(oldSpec("lib", "coverLetterMessages"));
  });
});
