/**
 * Stage 3 move (AB#3574): 6 presentational ticket files in src/app/admin/dashboard/tickets/_components
 * moved to src/modules/b2c/admin/tickets/_components/ (plus the 2 tests next to them).
 * Each old path is a bridge re-exporting the moved file. Proves every old path exposes the same runtime
 * export names and values as the new path, that each bridge is the exact expected text, that the
 * implementation exists only at the new path, and that the importers that stayed
 * (page.tsx, AssignSection.tsx, TicketDetailDrawer.tsx) still use the OLD specifiers (rule W6).
 * Delete together with the bridges in Stage 5.
 */
import fs from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import path from "node:path";
import { describe, expect, it } from "vitest";

const OLD_DIR = "src/app/admin/dashboard/tickets";
const NEW_DIR = "src/modules/b2c/admin/tickets";

// [name, ext, runtime export names, has "use client"]
const FILES: Array<[string, string, string[], boolean]> = [
  ["StaffPicker", "tsx", ["default"], true],
  ["staffUtils", "ts", ["describeActivity", "roleLabel", "staffName", "statusLabel"], false],
  ["TicketAttachments", "tsx", ["default"], true],
  ["TicketSearchFilters", "tsx", ["default"], true],
  ["TicketSummaryCards", "tsx", ["default"], true],
  ["TicketTable", "tsx", ["default"], true],
];

const root = process.cwd();
const read = (p: string) => readFileSync(path.join(root, p), "utf8");

describe("b2c admin tickets bridges (AB#3574)", () => {
  it.each(FILES)("%s: old path exports the same names and values as the new path", async (name, _ext, expected) => {
    const oldMod = (await import(/* @vite-ignore */ `@/app/admin/dashboard/tickets/_components/${name}`)) as Record<string, unknown>;
    const newMod = (await import(/* @vite-ignore */ `@/modules/b2c/admin/tickets/_components/${name}`)) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...expected].sort());
    for (const k of expected) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s: old file is exactly the bridge text", (name, ext, expected, client) => {
    const target = `@/modules/b2c/admin/tickets/_components/${name}`;
    const names = [...expected.filter((n) => n !== "default"), ...(expected.includes("default") ? ["default"] : [])];
    const want =
      (client ? `"use client"\n` : "") +
      `// @refactor-bridge AB#3574: moved to ${NEW_DIR}/_components/${name}.${ext} - delete in Stage 5\n` +
      `export { ${names.join(", ")} } from '${target}';\n`;
    expect(read(`${OLD_DIR}/_components/${name}.${ext}`)).toBe(want);
  });

  it.each(FILES)("%s: implementation exists at the new path and keeps its use-client line", (name, ext, _e, client) => {
    const text = read(`${NEW_DIR}/_components/${name}.${ext}`);
    expect(/^"use client"/.test(text)).toBe(client);
    expect(text).not.toContain("@refactor-bridge");
  });

  it("stayed importers keep the old specifiers (no deep @/modules import)", () => {
    const page = read(`${OLD_DIR}/page.tsx`);
    const assign = read(`${OLD_DIR}/_components/AssignSection.tsx`);
    const drawer = read(`${OLD_DIR}/_components/TicketDetailDrawer.tsx`);
    for (const n of ["TicketSummaryCards", "TicketSearchFilters", "TicketTable"]) {
      expect(page).toContain(`from './_components/${n}'`);
    }
    expect(assign).toContain(`from './StaffPicker'`);
    expect(assign).toContain(`from './staffUtils'`);
    expect(drawer).toContain(`from './TicketAttachments'`);
    expect(drawer).toContain(`from './staffUtils'`);
    for (const t of [page, assign, drawer]) expect(t).not.toContain("@/modules/b2c/admin/tickets");
  });
});
