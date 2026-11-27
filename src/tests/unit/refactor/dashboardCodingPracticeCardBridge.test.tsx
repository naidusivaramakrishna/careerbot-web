/**
 * Stage 3 b2c/dashboard, last file: src/components/dashboard/CodingPracticeCard.tsx (unused, no importers) moved by git mv
 * (byte-identical) to src/modules/b2c/dashboard/components/CodingPracticeCard.tsx. The old path is a default-only bridge that keeps
 * the "use client" line. Delete together with the bridge in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import NewCard from "@/modules/b2c/dashboard/components/CodingPracticeCard";

import { isStage5Deleted, pathOf } from "./stage5Deleted";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("dashboard CodingPracticeCard bridge", () => {
  it("the old path was deleted in Stage 5 D1c (AB#3964; 0 importers); the moved leaf is the default export", () => {
    expect(isStage5Deleted(pathOf("src", "components", "dashboard", "CodingPracticeCard.tsx"))).toBe(true);
    expect(typeof NewCard).toBe("function");
  });
  it("moved leaf keeps use client and has no module-level state", () => {
    const src = read("src/modules/b2c/dashboard/components/CodingPracticeCard.tsx");
    expect(src.split("\n")[0]).toMatch(/^['"]use client['"];?$/);
    expect(src).not.toMatch(/new (Map|Set)\(/);
  });
});
