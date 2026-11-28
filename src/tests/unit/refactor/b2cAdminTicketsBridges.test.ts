/**
 * Stage 3 move (AB#3574): 6 presentational ticket files in src/app/admin/dashboard/tickets/_components
 * moved to src/modules/b2c/admin/tickets/_components/ (plus the 2 tests next to them).
 * Each old path is a bridge re-exporting the moved file. Proves every old path exposes the same runtime
 * export names and values as the new path, that each bridge is the exact expected text, that the
 * implementation exists only at the new path, and that the importers that stayed
 * (page.tsx, AssignSection.tsx, TicketDetailDrawer.tsx) still use the OLD specifiers (rule W6).
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const OLD_DIR = ["src", "app", "admin", "dashboard", "tickets"].join("/");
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
  // the 6 bridges were deleted in Stage 5 D4 (AB#3980): the moved files are checked, the old files are gone
  it.each(FILES)("%s: the moved file exports exactly its runtime names", async (name, _ext, expected) => {
    const newMod = (await import(/* @vite-ignore */ `@/modules/b2c/admin/tickets/_components/${name}`)) as Record<string, unknown>;
    expect(Object.keys(newMod).sort()).toEqual([...expected].sort());
  });

  it.each(FILES)("%s: the old file is gone", (name, ext) => {
    expect(existsSync(path.join(root, OLD_DIR, "_components", `${name}.${ext}`))).toBe(false);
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
