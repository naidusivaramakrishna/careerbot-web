/**
 * Stage 3 move (AB#3604): 4 admin files moved to src/modules/b2c/admin/{_utils,settings/_components}/.
 * Each old path is a bridge. Proves old/new export names + identity, exact bridge text, implementation only at the
 * new path, and that outside importers keep the OLD specifiers (rule W6).
 * Delete together with the bridges in Stage 5.
 */
import fs from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import path from "node:path";
import { describe, expect, it } from "vitest";

const NEW = "src/modules/b2c/admin";
// [old dir, new dir, name, ext, runtime export names, first line of old file ("" = none), first line of new file ("" = none)]
const FILES: Array<[string, string, string, string, string[], string]> = [
  ["src/app/admin/_utils", "_utils", "apiError", "ts", ["extractApiError"], ""],
  ["src/app/admin/_utils", "_utils", "formatDate", "ts", ["formatDate", "formatDateTime"], ""],
  ["src/app/admin/dashboard/settings/_components", "settings/_components", "LoadingSpinner", "tsx", ["default"], '"use client";'],
  ["src/app/admin/dashboard/settings/_components", "settings/_components", "SectionHeader", "tsx", ["default"], '"use client";'],
];

const root = process.cwd();
const read = (p: string) => readFileSync(path.join(root, p), "utf8");
const oldSpec = (o: string, name: string) => "@/" + o.replace(/^src\//, "") + "/" + name;
const newSpec = (d: string, name: string) => `@/modules/b2c/admin/${d}/${name}`;

describe("b2c admin slice 3b bridges (AB#3604)", () => {
  it.each(FILES)("%s/%s: old path exports the same names and values as the new path", async (o, d, name, _e, expected) => {
    const oldMod = (await import(/* @vite-ignore */ oldSpec(o, name))) as Record<string, unknown>;
    const newMod = (await import(/* @vite-ignore */ newSpec(d, name))) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...expected].sort());
    for (const k of expected) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s/%s: old file is a bridge (use client only if original had it)", (o, d, name, ext, _x, client) => {
    const text = read(`${o}/${name}.${ext}`);
    const lines = text.split("\n");
    const hasClient = client !== "";
    if (hasClient) expect(lines[0]).toBe(client);
    expect(lines[hasClient ? 1 : 0]).toBe(`// @refactor-bridge AB#3604: moved to ${NEW}/${d}/${name}.${ext} - delete in Stage 5`);
    expect(text).toContain(`from '${newSpec(d, name)}';`);
    expect(lines.length).toBeLessThanOrEqual(5);
  });

  it.each(FILES)("%s/%s: implementation exists only at the new path", (_o, d, name, ext, _x, client) => {
    const text = read(`${NEW}/${d}/${name}.${ext}`);
    if (client) expect(text.split("\n")[0]).toBe(client);
    expect(text).not.toContain("@refactor-bridge");
    expect(text.split("\n").length).toBeGreaterThan(15);
  });

  it("outside importers keep the old specifiers (no deep @/modules import, rule W6)", () => {
    const importers: Array<[string, string[]]> = [
      ["src/app/admin/dashboard/settings/hooks/useFeatureFlags.ts", ["@/app/admin/_utils/apiError"]],
      ["src/app/admin/dashboard/settings/_components/SecurityTab.tsx", ["./LoadingSpinner", "./SectionHeader"]],
      ["src/app/admin/dashboard/admin-management/_components/AdminDetailsModal.tsx", ["@/app/admin/_utils/formatDate"]],
    ];
    for (const [file, specs] of importers) {
      const t = read(file);
      for (const s of specs) expect(t).toMatch(new RegExp(`from ['"]${s.replace(/[./]/g, "\\$&")}['"]`));
      expect(t).not.toMatch(/from ['"]@\/modules\/b2c\/admin\/(_utils|_components|settings)/);
    }
  });
});
