// finish b2c/cover-letter (AB#3636): the module's legacy-path imports were rewired to in-module relative paths
// (the http, messages and hook specifiers listed below were NOT rewired: page-size rule). Each rewired specifier must resolve to the SAME runtime object as the old bridge path.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const PAIRS: Array<[string, () => Promise<Record<string, unknown>>, () => Promise<Record<string, unknown>>]> = [
  ["types/coverLetter", () => import("@/types/coverLetter"), () => import("@/modules/b2c/cover-letter/types/coverLetter")],
  ["coverLetterMessages", () => import("@/lib/coverLetterMessages"), () => import("@/modules/b2c/cover-letter/coverLetterMessages")],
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
  // Blockers recorded in the PR: layout Header + Sidebar (still real at the old path), DashboardContext (no dashboard door),
  // and 3 specifier groups reverted because rewiring them changed the page chunk graph of /cover-letter pages (size rule):
  // @/lib/http (adds the foundation/http door module), @/lib/coverLetterMessages (runtime uses, adds a re-export module),
  // @/hooks/* used by CoverLetterView + CoverLetterDetailPanel (page chunk regrouping, +146 B body).
  const ALLOWED = new Set([
    "@/components/layout/Header", "@/components/layout/Sidebar", "@/contexts/DashboardContext",
    "@/lib/http", "@/lib/coverLetterMessages",
    "@/hooks/useCoverLetter", "@/hooks/useCoverLetterTemplates", "@/hooks/useDefaultCoverLetterTemplate",
    "@/hooks/useDownloadCoverLetter", "@/hooks/useUpdateCoverLetter",
  ]);
  it("only the documented blocker specifiers remain", () => {
    const left = new Set<string>();
    for (const f of src)
      for (const m of readFileSync(f, "utf8").matchAll(/(?:from\s*|import\s*\(\s*|import\s+)["'](@\/(?:lib|api|hooks|types|components|contexts|app|utils)\/[^"']+)["']/g))
        left.add(m[1]);
    expect([...left].filter((s) => !ALLOWED.has(s))).toEqual([]);
    expect([...left].sort()).toEqual([...ALLOWED].sort());
  });
});
