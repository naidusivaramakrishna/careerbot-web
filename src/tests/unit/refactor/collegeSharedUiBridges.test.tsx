/**
 * Stage 3 move (AB#3553): 8 institution components moved from src/app/institution/_components to
 * src/modules/college/{app-shell,institution/students,institution/org}/_components.
 * Each old path is a bridge re-exporting the moved file. This test proves every old path exposes
 * exactly the runtime export names it had before the move, with the same identity as the new path,
 * that each bridge is the exact text (directive mirrors the original file), and that the moved file
 * is byte-identical to the original apart from the rewritten relative imports.
 * Delete together with the bridges in Stage 5.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { undoAB3871 } from "./institutionRewireAB3871";
import { isStage5Deleted, stage5DeletedText } from "./stage5Deleted";

const OLD_DIR = "src/app/institution/_components";
// Stage 5 K-inst-2 (AB#3998) deleted these 8 bridges: for a deleted one the moved leaf must still export exactly the old names, and the
// bridge text is read from git history (stage5Deleted.ts)
const deleted = (name: string) => isStage5Deleted(`${OLD_DIR}/${name}.tsx`);

// [new folder under src/modules/college, name, runtime exports, type exports, original had 'use client']
const FILES: Array<[string, string, string[], string[], boolean]> = [
  ["app-shell", "EmptyState", ["EmptyState"], [], false],
  ["app-shell", "DataTable", ["DataTable", "StackedCell", "NumberCell", "OptionalCell"], ["Column"], true],
  ["app-shell", "StatCard", ["StatCard"], [], false],
  ["app-shell", "StatusPill", ["Pill", "StudentStatusPill", "ProgressStatusPill", "ScoreCell"], [], true],
  ["app-shell", "Skeletons", ["TableSkeleton", "StatGridSkeleton", "CardListSkeleton", "LoadingAnnouncement"], [], false],
  ["app-shell", "FormField", ["TextField", "SelectField", "fieldErrorMap"], ["TextFieldProps", "SelectOption", "SelectFieldProps"], true],
  ["institution/students", "DownloadRosterButton", ["DownloadRosterButton"], [], true],
  ["institution/org", "EnabledFeaturesCard", ["EnabledFeaturesCard"], [], true],
];

// sha256 of each file as it was at src/app/institution/_components before the move (develop2-refactor df629304).
const ORIGINAL_SHA256: Record<string, string> = {
  EmptyState: "d4e0cf3ba719e6d3203902635056e1024ec51d1e168273ace66f436b8b78ed73",
  DataTable: "b365863804c5fea65b945d16dc99c091d6b0f0082f110d660db39842b436b9ac",
  StatCard: "f1192fd8c799b4417a11fff9e7fc3b3020a59a5e0c9e58299e54312e24d8e3eb",
  StatusPill: "3d349807e57d53a26a686b4c33a4b243e23265f947fad2a0c24c989f5819bbbd",
  Skeletons: "ba2aa0fc04751b6742fc566796627c67a8f6376a70ca042247d11fb3ac530a97",
  FormField: "9694030f22c5d6bf40291702be1ae14fca3c79750d0739860d5529cbbace21f0",
  DownloadRosterButton: "7dbe8e0f8576d18db10ea9fd347ba7f0162521889704870b6796b25d5a67f6fe",
  EnabledFeaturesCard: "0dbf7643c49ef8fd410b73ef094d10112ac23b10771471df2a760c92af6fa6a9",
};

const root = process.cwd();

describe("college shared UI bridges (AB#3553)", () => {
  it.each(FILES)("%s/%s: old path exports the same names and values as the new path", async (sub, name, expected) => {
    const newMod = (await import(/* @vite-ignore */ `@/modules/college/${sub}/_components/${name}`)) as Record<string, unknown>;
    const oldMod = deleted(name) ? newMod : (await import(/* @vite-ignore */ `@/app/institution/_components/${name}`)) as Record<string, unknown>;
    expect(Object.keys(oldMod).sort()).toEqual([...expected].sort());
    for (const k of expected) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(FILES)("%s/%s: old file is exactly the bridge", (sub, name, expected, types, client) => {
    const text = deleted(name) ? stage5DeletedText(`${OLD_DIR}/${name}.tsx`) : fs.readFileSync(path.join(root, OLD_DIR, `${name}.tsx`), "utf8");
    const target = `@/modules/college/${sub}/_components/${name}`;
    expect(text).toBe(
      (client ? `'use client';\n` : "") +
        `// @refactor-bridge AB#3553: moved to src/modules/college/${sub}/_components/${name}.tsx - delete in Stage 5\n` +
        `export { ${expected.join(", ")} } from '${target}';\n` +
        (types.length ? `export type { ${types.join(", ")} } from '${target}';\n` : ""),
    );
  });

  it.each(FILES)("%s/%s: moved file is byte-identical to the original except the rewritten relative imports", (sub, name, _e, _t, client) => {
    // AB#3871 rewired the legacy imports to split doors: put those specifiers back first
    const file = path.join("src/modules/college", sub, "_components", `${name}.tsx`);
    const text = undoAB3871(file, fs.readFileSync(path.join(root, file), "utf8"));
    expect(text.startsWith("'use client';")).toBe(client);
    // AB#3802 finish pass: '@/lib/utils' -> the foundation/utils cn door, SkeletonLoader bridge -> the foundation/ui door; undo both here
    const restored = text
      .replace(/from '@\/app\/institution\/_components\/([A-Za-z]+)'/g, "from './$1'")
      .replace("from '@/modules/foundation/utils/doors/cn'", "from '@/lib/utils'")
      .replace("from '@/modules/foundation/ui/doors/SkeletonLoader'", "from '@/components/common/SkeletonLoader'");
    expect(crypto.createHash("sha256").update(restored).digest("hex")).toBe(ORIGINAL_SHA256[name]);
  });
});
