/**
 * Stage 3 finish b2c/marketing (AB#3543): no file moves; all legacy (W5) import lines inside src/modules/b2c/marketing now name
 * the module's own files, split doors or the isAuthenticated split door of foundation (0 stay legacy since AB#3639). The old bridge paths the moved files used to import
 * through are untouched. This test proves: the two new split doors hand out the very same values as the old bridges the
 * marketing files used; no legacy imports remain (isAuthenticated and imageUtils included, Object.is checked); the old marketing paths are still bridges. Delete together with the bridges in Stage 5.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldTenantContext from "@/contexts/TenantContext";
import * as oldAuthRedirect from "@/lib/authRedirect";
import * as oldImageUtils from "@/lib/imageUtils";
import * as oldAuthApi from "@/api/authApi";
import * as doorIsAuthenticated from "@/modules/foundation/auth/doors/isAuthenticated";
import * as authLeaf from "@/modules/foundation/auth/authApi";
import * as doorImageUtils from "@/modules/foundation/utils/doors/imageUtils";
import * as doorTenantContext from "@/modules/foundation/session-ui/doors/TenantContext";
import * as doorAuthRedirect from "@/modules/foundation/session/doors/authRedirect";
import * as oldBlogFormat from "@/lib/blogFormat";
import * as blogFormat from "@/modules/b2c/marketing/blogFormat";

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const MARKETING = join(SRC, "modules", "b2c", "marketing");
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.[cm]?[jt]sx?$/.test(e.name) ? [join(dir, e.name)] : []);
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']([^"']+)["']/g;

describe("finish b2c/marketing (AB#3543)", () => {
  it.each([
    ["TenantContext", oldTenantContext, doorTenantContext],
    ["authRedirect", oldAuthRedirect, doorAuthRedirect],
    ["imageUtils", oldImageUtils, doorImageUtils],
  ] as Array<[string, Mod, Mod]>)("the %s door exports the very same values as the old bridge", (_n, oldMod, door) => {
    expect(names(door)).toEqual(names(oldMod));
    for (const k of names(door)) expect(door[k]).toBe(oldMod[k]);
    expect(names(door).length).toBeGreaterThan(0);
  });

  it("isAuthenticated is the very same function through the split door, the leaf and the old @/api/authApi bridge (Object.is)", () => {
    const d = (doorIsAuthenticated as Mod).isAuthenticated;
    expect(typeof d).toBe("function");
    expect(Object.is(d, (authLeaf as Mod).isAuthenticated)).toBe(true);
    expect(Object.is(d, (oldAuthApi as Mod).isAuthenticated)).toBe(true);
    expect(names(doorIsAuthenticated as Mod)).toEqual(["isAuthenticated"]);
  });

  it("the two landing files import isAuthenticated through the split door, never the auth front door", () => {
    for (const f of ["BuildResumeButton.tsx", "TemplateShowcase.tsx"]) {
      const text = readFileSync(join(MARKETING, "landing", f), "utf8");
      expect(text, f).toContain("'@/modules/foundation/auth/doors/isAuthenticated'");
      expect(text, f).not.toMatch(/from ['"]@\/modules\/foundation\/auth['"]/);
    }
  });

  it("blogFormat is the same module through the module path and the old lib bridge", () => {
    expect(names(oldBlogFormat as Mod)).toEqual(names(blogFormat as Mod));
    for (const k of names(blogFormat as Mod)) expect((oldBlogFormat as Mod)[k]).toBe((blogFormat as Mod)[k]);
  });

  // AB#3639: the last four legacy imports were rewired (auth front door, imageUtils split door). Marketing has 0 legacy imports.
  const KEPT_LEGACY: string[] = [];

  it("the module has no legacy (non src/modules) imports left (AB#3639)", () => {
    const offenders: string[] = [];
    for (const f of walk(MARKETING)) {
      const text = readFileSync(f, "utf8");
      for (const m of text.matchAll(SPEC)) {
        const s = m[1];
        if (s.startsWith("@/") && !s.startsWith("@/modules/")) offenders.push(`${relative(SRC, f).split(sep).join("/")}: ${s}`);
      }
    }
    expect(offenders.sort()).toEqual([...KEPT_LEGACY].sort());
  });

  it("the module imports foundation only through front doors (index or doors/<topic>)", () => {
    const bad: string[] = [];
    for (const f of walk(MARKETING)) {
      for (const m of readFileSync(f, "utf8").matchAll(SPEC)) {
        const s = m[1];
        if (/^@\/modules\/foundation\//.test(s) && !/^@\/modules\/foundation\/[^/]+(\/doors\/[^/]+)?$/.test(s)) bad.push(s);
      }
    }
    expect(bad).toEqual([]);
  });

  it("the old marketing paths are still bridges with their marker", () => {
    const bridges = [
      "app/(landing)/_components/LandingNavbar.tsx", "app/(landing)/_components/LandingFooter.tsx",
      "app/blog/_components/BlogChrome.tsx", "app/blog/_components/BlogPageClient.tsx",
      "app/blog/_components/ArticleIllustrations.tsx", "lib/blog.ts", "lib/blogFormat.ts",
    ];
    for (const b of bridges) expect(readFileSync(join(SRC, b), "utf8").slice(0, 400), b).toContain("@refactor-bridge");
  });
});
