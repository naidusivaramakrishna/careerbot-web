/**
 * Stage 3 b2c/dashboard, last file: src/components/dashboard/CodingPracticeCard.tsx (unused, no importers) moved by git mv
 * (byte-identical) to src/modules/b2c/dashboard/components/CodingPracticeCard.tsx. The old path is a default-only bridge that keeps
 * the "use client" line. Delete together with the bridge in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import OldCard from "@/components/dashboard/CodingPracticeCard";
import NewCard from "@/modules/b2c/dashboard/components/CodingPracticeCard";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("dashboard CodingPracticeCard bridge", () => {
  it("old path re-exports the very same component as the moved leaf", () => {
    expect(OldCard).toBe(NewCard);
  });
  it("bridge is default-only, keeps use client and points at its own leaf", () => {
    const src = read("src/components/dashboard/CodingPracticeCard.tsx");
    expect(src.split("\n")[0]).toMatch(/^["']use client["'];?$/);
    expect(src).toContain("export { default } from '@/modules/b2c/dashboard/components/CodingPracticeCard';");
    expect(src).not.toContain("export *");
  });
  it("moved leaf keeps use client and has no module-level state", () => {
    const src = read("src/modules/b2c/dashboard/components/CodingPracticeCard.tsx");
    expect(src.split("\n")[0]).toMatch(/^['"]use client['"];?$/);
    expect(src).not.toMatch(/new (Map|Set)\(/);
  });
});
