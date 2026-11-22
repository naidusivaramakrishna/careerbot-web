/**
 * Stage 3 b2c/jobs jobslogin batch 3 (AB#3575): 9 jobslogin UI files moved into src/modules/b2c/jobs/. Each old path is a
 * bridge: same runtime export names, same objects, 'use client' kept, bridge marker, points at its own leaf.
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldJobDetailsInline from "@/app/(jobs)/jobslogin/_components/JobDetailsInline";
import * as oldJobsContents from "@/app/(jobs)/jobslogin/_components/JobsContents";
import * as oldJobsFilterSidebar from "@/app/(jobs)/jobslogin/_components/JobsFilterSidebar";
import * as oldNancyChat from "@/app/(jobs)/jobslogin/_components/chat/NancyChat";
import * as oldJobCard from "@/app/(jobs)/jobslogin/_components/job-cards/JobCard";
import * as oldJobPreviewModal from "@/app/(jobs)/jobslogin/_components/job-cards/JobPreviewModal";
import * as oldJobList from "@/app/(jobs)/jobslogin/_components/sidebar/JobList";
import * as oldJobsRightSidebar from "@/app/(jobs)/jobslogin/_components/sidebar/JobsRightSidebar";
import * as oldTrendingSkillsCard from "@/app/(jobs)/jobslogin/_components/sidebar/TrendingSkillsCard";
import * as newJobDetailsInline from "@/modules/b2c/jobs/components/JobDetailsInline";
import * as newJobsContents from "@/modules/b2c/jobs/components/JobsContents";
import * as newJobsFilterSidebar from "@/modules/b2c/jobs/components/JobsFilterSidebar";
import * as newNancyChat from "@/modules/b2c/jobs/chat/NancyChat";
import * as newJobCard from "@/modules/b2c/jobs/job-cards/JobCard";
import * as newJobPreviewModal from "@/modules/b2c/jobs/job-cards/JobPreviewModal";
import * as newJobList from "@/modules/b2c/jobs/sidebar/JobList";
import * as newJobsRightSidebar from "@/modules/b2c/jobs/sidebar/JobsRightSidebar";
import * as newTrendingSkillsCard from "@/modules/b2c/jobs/sidebar/TrendingSkillsCard";

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const OLD_DIR = "app/(jobs)/jobslogin/_components";

// [old file, new file, old module, new module, runtime export names before the move]
const CASES: Array<[string, string, Mod, Mod, string[]]> = [
  ["JobDetailsInline", "components/JobDetailsInline", oldJobDetailsInline, newJobDetailsInline, ["default"]],
  ["JobsContents", "components/JobsContents", oldJobsContents, newJobsContents, ["default", "jobMatchesSearchQuery", "normalizeJob"]],
  ["JobsFilterSidebar", "components/JobsFilterSidebar", oldJobsFilterSidebar, newJobsFilterSidebar, ["default"]],
  ["chat/NancyChat", "chat/NancyChat", oldNancyChat, newNancyChat, ["default"]],
  ["job-cards/JobCard", "job-cards/JobCard", oldJobCard, newJobCard, ["default"]],
  ["job-cards/JobPreviewModal", "job-cards/JobPreviewModal", oldJobPreviewModal, newJobPreviewModal, ["default"]],
  ["sidebar/JobList", "sidebar/JobList", oldJobList, newJobList, ["default"]],
  ["sidebar/JobsRightSidebar", "sidebar/JobsRightSidebar", oldJobsRightSidebar, newJobsRightSidebar, ["default"]],
  ["sidebar/TrendingSkillsCard", "sidebar/TrendingSkillsCard", oldTrendingSkillsCard, newTrendingSkillsCard, ["default"]],
];

describe("b2c/jobs jobslogin batch 3 bridges (AB#3575)", () => {
  it.each(CASES)("%s: old path exposes the same runtime names and objects", (_o, _n, oldMod, newMod, names) => {
    expect(Object.keys(oldMod).sort()).toEqual([...names].sort());
    for (const k of names) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(CASES)("%s: bridge keeps 'use client', has the marker and points at its own leaf", (o, n) => {
    const bridge = readFileSync(join(SRC, OLD_DIR, `${o}.tsx`), "utf8");
    expect(bridge.startsWith('"use client";')).toBe(true);
    expect(bridge).toContain("@refactor-bridge AB#3575");
    expect(bridge).toContain(`'@/modules/b2c/jobs/${n}'`);
    const leaf = readFileSync(join(SRC, "modules/b2c/jobs", `${n}.tsx`), "utf8").replace(/^﻿/, "");
    expect(leaf.startsWith('"use client";')).toBe(true);
  });
});
