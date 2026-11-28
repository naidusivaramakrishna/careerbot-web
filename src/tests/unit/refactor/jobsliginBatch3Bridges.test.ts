/**
 * Stage 3 b2c/jobs jobslogin batch 3 (AB#3575): 9 jobslogin UI files moved into src/modules/b2c/jobs/. Each old path is a
 * bridge: same runtime export names, same objects, 'use client' kept, bridge marker, points at its own leaf.
 * The rows of the 4 bridges deleted in Stage 5 D1a (AB#3956: JobCard, JobPreviewModal, JobList, JobsRightSidebar) are gone.
 * The 5 remaining bridges were deleted in Stage 5 D3a (AB#3975): they are no longer loaded; names are checked on the moved leaf, bridge text from git history.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import { describe, expect, it } from "vitest";

import * as newJobDetailsInline from "@/modules/b2c/jobs/components/JobDetailsInline";
import * as newJobsContents from "@/modules/b2c/jobs/components/JobsContents";
import * as newJobsFilterSidebar from "@/modules/b2c/jobs/components/JobsFilterSidebar";
import * as newNancyChat from "@/modules/b2c/jobs/chat/NancyChat";
import * as newTrendingSkillsCard from "@/modules/b2c/jobs/sidebar/TrendingSkillsCard";

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const OLD_DIR = pathOf("app", "(jobs)", "jobslogin", "_components");

// [old file, new file, old module, new module, runtime export names before the move]
const CASES: Array<[string, string, Mod, Mod, string[]]> = [
  ["JobDetailsInline", "components/JobDetailsInline", newJobDetailsInline, newJobDetailsInline, ["default"]],
  ["JobsContents", "components/JobsContents", newJobsContents, newJobsContents, ["default", "jobMatchesSearchQuery", "normalizeJob"]],
  ["JobsFilterSidebar", "components/JobsFilterSidebar", newJobsFilterSidebar, newJobsFilterSidebar, ["default"]],
  ["chat/NancyChat", "chat/NancyChat", newNancyChat, newNancyChat, ["default"]],
  ["sidebar/TrendingSkillsCard", "sidebar/TrendingSkillsCard", newTrendingSkillsCard, newTrendingSkillsCard, ["default"]],
];

describe("b2c/jobs jobslogin batch 3 bridges (AB#3575)", () => {
  it.each(CASES)("%s: the old path is deleted", (o) => {
    expect(isStage5Deleted(`src/${OLD_DIR}/${o}.tsx`)).toBe(true);
  });

  it.each(CASES)("%s: old path exposes the same runtime names and objects", (_o, _n, oldMod, newMod, names) => {
    expect(Object.keys(oldMod).sort()).toEqual([...names].sort());
    for (const k of names) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(CASES)("%s: bridge keeps 'use client', has the marker and points at its own leaf", (o, n) => {
    const bridge = stage5DeletedText(`src/${OLD_DIR}/${o}.tsx`);
    expect(bridge.startsWith('"use client";')).toBe(true);
    expect(bridge).toContain("@refactor-bridge AB#3575");
    expect(bridge).toContain(`'@/modules/b2c/jobs/${n}'`);
    const leaf = readFileSync(join(SRC, "modules/b2c/jobs", `${n}.tsx`), "utf8").replace(/^﻿/, "");
    expect(leaf.startsWith('"use client";')).toBe(true);
  });
});
