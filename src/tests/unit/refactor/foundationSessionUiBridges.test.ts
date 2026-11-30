/**
 * Stage 3 P2a-4 S4a (AB#3174): contexts/TenantContext.tsx, hooks/useCurrentUserId.ts,
 * hooks/useEmailForm.ts and components/PasswordRequirements.tsx moved to
 * src/modules/foundation/session-ui; types/authTypes.ts (types only) moved to
 * src/modules/foundation/session. Each old path is a bridge to the moved leaf.
 * This test proves every old path exposes exactly the runtime names the file had
 * on the base (esbuild metafile), with the very same values as the front door;
 * that each bridge targets its leaf; and that cold imports in both orders give
 * one module instance (one React context object for the tenant).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as oldPasswordRequirements from "@/modules/foundation/session-ui/PasswordRequirements"; // the components/PasswordRequirements bridge was deleted in Stage 5 D6a (AB#3994): the leaf stands in
import * as oldTenantContext from "@/modules/foundation/session-ui/TenantContext";
import * as oldUseCurrentUserId from "@/modules/foundation/session-ui/useCurrentUserId"; // the hooks/ bridges were deleted in Stage 5 D5b (AB#3986): the leaf stands in
import * as oldUseEmailForm from "@/modules/foundation/session-ui/useEmailForm";

import * as sessionUi from "@/modules/foundation/session-ui";

type Mod = Record<string, unknown>;

// [old file, old module, base runtime names, moved leaf path]
const OLD: Array<[string, Mod, string[], string]> = [
  // contexts/TenantContext.tsx: deleted in Stage 5 D5a (AB#3985); the leaf stands in, the bridge text is read from git history
  [`${pathOf("contexts")}/TenantContext.tsx`, oldTenantContext as Mod, ["TenantProvider", "useTenant"], "session-ui/TenantContext"],
  [`${pathOf("hooks")}/useCurrentUserId.ts`, oldUseCurrentUserId as Mod, ["useCurrentUserId"], "session-ui/useCurrentUserId"],
  [`${pathOf("hooks")}/useEmailForm.ts`, oldUseEmailForm as Mod, ["useEmailForm"], "session-ui/useEmailForm"],
  [`${pathOf("components")}/PasswordRequirements.tsx`, oldPasswordRequirements as Mod, ["PasswordRequirements"], "session-ui/PasswordRequirements"],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("foundation session-ui bridges (AB#3174)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_f, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the session-ui front door", (_f, oldMod) => {
    for (const k of names(oldMod)) expect(oldMod[k]).toBe((sessionUi as Mod)[k]);
  });

  it("the session-ui front door exposes exactly the 4 moved files' exports", () => {
    expect(names(sessionUi as Mod)).toEqual(OLD.flatMap(([, , e]) => e).sort());
  });

  it.each(OLD.map(([f, , , leaf]) => [f, leaf]))(
    "%s: the bridge targets its moved leaf %s, never a module index",
    (file, leaf) => {
      const src = isStage5Deleted(`src/${file}`) ? stage5DeletedText(`src/${file}`) : readFileSync(path.resolve(process.cwd(), "src", file), "utf8");
      expect(src).toContain(`@/modules/foundation/${leaf}`);
      expect(src).not.toMatch(/from ['"]@\/modules\/foundation\/session(-ui)?['"]/);
    },
  );

  // Any module specifier that would pull React / Next / session-ui into foundation/session
  // (and so into the http client): `from "x"`, bare `import "x"`, `import("x")`, `require("x")`,
  // including subpaths (react/jsx-runtime, react-dom/client, next/navigation) and relative paths.
  const FORBIDDEN =
    /(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"](?:react(?:-dom)?(?:\/[^'"]*)?|next(?:\/[^'"]*)?|@\/modules\/foundation\/session-ui(?:\/[^'"]*)?|(?:\.\.?\/)+session-ui(?:\/[^'"]*)?)['"]/;

  it.each([
    'import "react";',
    'import { useState } from "react";',
    'import type { ReactNode } from "react";',
    'export { useState } from "react";',
    'import { jsx } from "react/jsx-runtime";',
    'import { createRoot } from "react-dom/client";',
    'import Link from "next";',
    'import { useRouter } from "next/navigation";',
    'const r = require("next/navigation");',
    'void import("@/modules/foundation/session-ui");',
    'import { useTenant } from "@/modules/foundation/session-ui/TenantContext";',
    'import { useTenant } from "../session-ui";',
  ])("the guard flags %s", (line) => {
    expect(FORBIDDEN.test(line)).toBe(true);
  });

  it.each([
    'import { getTenantId } from "./tenantStorage";',
    'import { signIn } from "next-auth/react";',
    'import { readable } from "reactive-store";',
    'import x from "@/modules/foundation/session";',
  ])("the guard allows %s", (line) => {
    expect(FORBIDDEN.test(line)).toBe(false);
  });

  it("foundation/session (all files, all subfolders) never imports React, Next or session-ui", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [path.join(dir, e.name)] : [],
      );
    const files = walk(path.resolve(process.cwd(), "src/modules/foundation/session"));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(FORBIDDEN);
    }
  });

  it("cold import, new path first: one module instance", async () => {
    vi.resetModules();
    const fresh = (await import("@/modules/foundation/session-ui")) as Mod;
    const legacy = (await import("@/modules/foundation/session-ui/TenantContext")) as Mod; // the old contexts/TenantContext path was deleted in Stage 5 D5a (AB#3985)
    expect(legacy.TenantProvider).toBe(fresh.TenantProvider);
    expect(legacy.useTenant).toBe(fresh.useTenant);
  });

  it("cold import, legacy path first: one module instance", async () => {
    vi.resetModules();
    const legacy = (await import("@/modules/foundation/session-ui/useCurrentUserId")) as Mod; // the old hooks/useCurrentUserId path was deleted in Stage 5 D5b (AB#3986)
    const fresh = (await import("@/modules/foundation/session-ui")) as Mod;
    expect(legacy.useCurrentUserId).toBe(fresh.useCurrentUserId);
  });
});
