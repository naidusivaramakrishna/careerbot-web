/**
 * Stage 3 move P2a-3a (AB#3047): the bodies of src/app/Footer/page.tsx,
 * src/app/403/page.tsx and src/app/maintenance/page.tsx moved to
 * src/modules/foundation/shell (Footer.tsx, Forbidden.tsx, MaintenancePage.tsx).
 * The page files stay (Next.js routes must live in src/app) and re-export the
 * pages; Stage 5 B-final dropped their bridge marker (they are route files, not
 * bridges to delete). This test proves each route page still exports exactly
 * one thing, `default`, and that it is the very same component as in the
 * foundation/shell front door. It stays as long as the route files do.
 */
import { describe, expect, it } from "vitest";

import * as oldForbidden from "@/app/403/page";
import * as oldFooter from "@/app/Footer/page";
import * as oldMaintenance from "@/app/maintenance/page";

import * as shell from "@/modules/foundation/shell";

type Mod = Record<string, unknown>;

const PAGES: Array<[string, Mod, string]> = [
  ["app/Footer/page", oldFooter as Mod, "Footer"],
  ["app/403/page", oldForbidden as Mod, "Forbidden"],
  ["app/maintenance/page", oldMaintenance as Mod, "MaintenancePage"],
];

describe("foundation shell bridges (AB#3047)", () => {
  it.each(PAGES)("%s: still exports only `default`, a component", (_name, oldMod) => {
    expect(Object.keys(oldMod)).toEqual(["default"]);
    expect(typeof oldMod.default).toBe("function");
  });

  it.each(PAGES)("%s: the default export is the very same component as in the front door", (_name, oldMod, key) => {
    expect(oldMod.default).toBe((shell as Mod)[key]);
  });

  it("the front door exposes exactly Footer, Forbidden and MaintenancePage", () => {
    expect(Object.keys(shell).sort()).toEqual(["Footer", "Forbidden", "MaintenancePage"]);
  });
});
