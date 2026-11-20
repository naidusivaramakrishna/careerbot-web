/**
 * Stage 3 b2c/jobs import rewire (AB#3489, follow-up of AB#3463 / AB#3471; owner 2026-11-20 "3 yes": moved files may have their
 * imports rewritten to module paths). Only the rewires that do not change any route bundle are done here: own files relative
 * (jobsApi, jobTracking, jobIdHelper) and the shared HTTP layer through the foundation/http and foundation/tracing front doors.
 * Proves: each rewritten import yields the very same values as the old path (same module instance); every import inside
 * src/modules/b2c/jobs is a package, a relative path that stays inside the module, a module front door, or one of the listed
 * legacy imports that wait for owner decisions (see src/modules/b2c/jobs/index.ts) - the list must shrink, never grow.
 * Delete together with the bridges in Stage 5.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldHttp from "@/lib/http";
import * as httpDoor from "@/modules/foundation/http";
import * as oldCorrelation from "@/lib/correlationId";
import * as tracingDoor from "@/modules/foundation/tracing";
import * as oldJobsApi from "@/api/jobsApi";
import * as newJobsApi from "@/modules/b2c/jobs/jobsApi";
import * as oldJobTracking from "@/utils/jobTracking";
import * as newJobTracking from "@/modules/b2c/jobs/jobTracking";
import * as oldJobIdHelper from "@/utils/jobIdHelper";
import * as newJobIdHelper from "@/modules/b2c/jobs/jobIdHelper";

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const JOBS_ROOT = join(SRC, "modules/b2c/jobs");
const read = (p: string) => readFileSync(join(JOBS_ROOT, p), "utf8");

// [old specifier, old module, new module, names the rewritten files import from it]
const SAME: Array<[string, Mod, Mod, string[]]> = [
  ["@/lib/http (default + httpClient)", oldHttp as Mod, httpDoor as Mod, ["default", "httpClient"]],
  ["@/lib/correlationId", oldCorrelation as Mod, tracingDoor as Mod, ["getCorrelationId"]],
  ["@/api/jobsApi", oldJobsApi as Mod, newJobsApi as Mod, ["getJobById"]],
  ["@/utils/jobTracking", oldJobTracking as Mod, newJobTracking as Mod,
    ["getApplicationHistory", "getSavedJobs", "removeApplication", "removeSavedJob"]],
  ["@/utils/jobIdHelper", oldJobIdHelper as Mod, newJobIdHelper as Mod, ["isValidBackendJobId"]],
];

// exact import lines after the rewrite (file -> line that must be present)
const REWRITTEN: Array<[string, string]> = [
  ["extensionApi.ts", 'import httpClient from "@/modules/foundation/http";'],
  ["jobApplication.ts", 'import { httpClient } from "@/modules/foundation/http";'],
  ["jobsApi.ts", "import { httpClient } from '@/modules/foundation/http';"],
  ["jobsApi.ts", "import { getCorrelationId } from '@/modules/foundation/tracing';"],
  ["smartMatchError.ts", 'import type { SmartMatchResponse } from "./jobsApi";'],
  ["fixResumeForJob.ts", 'import { isValidBackendJobId } from "./jobIdHelper";'],
  ["tracker/_components/JobTracker.tsx", '} from "../../jobTracking";'],
  ["tracker/_components/JobTracker.tsx", 'import { getJobById } from "../../jobsApi";'],
];

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []);
// static `from "x"` (imports and re-exports), side-effect `import "x"`, dynamic `import("x")` and `require("x")` specifiers
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
const FRONT_DOOR = /^@\/modules\/(foundation|candidate-features|assessment-runner|b2c|college)\/[a-z0-9-]+$/;
// legacy imports that wait for owner decisions (AB#3471): the marketing door publishes the server-only blog loader; the session-ui,
// foundation/utils, b2c/jobmatch and b2c/billing doors would grow the /jobs, /tracker, /jobs/tracking and /jobslogin bundles
const PENDING = [
  "fixResumeForJob.ts|@/api/parserApi",
  "fixResumeForJob.ts|@/api/premiumApi",
  "fixResumeForJob.ts|@/utils/jobmatchSession",
  "home/JobsHomePage.tsx|@/app/(landing)/_components/LandingFooter",
  "home/JobsHomePage.tsx|@/app/(landing)/_components/LandingNavbar",
  "home/JobsHomePage.tsx|@/components/SignUpModal",
  "home/JobsHomePage.tsx|@/hooks/useAuth",
  "tracker/_components/JobTracker.tsx|@/hooks/useCurrentUserId",
  "tracker/_components/JobTracker.tsx|@/utils/validators",
  "tracking/_components/JobTracker.tsx|@/utils/validators",
];

const scan = () => {
  const offenders: string[] = [];
  const legacy: string[] = [];
  for (const f of walk(JOBS_ROOT)) {
    const rel = relative(JOBS_ROOT, f).split(sep).join("/");
    for (const m of readFileSync(f, "utf8").matchAll(SPEC)) {
      const s = m[1];
      if (s.startsWith(".")) {
        if (relative(JOBS_ROOT, resolve(dirname(f), s)).startsWith("..")) offenders.push(`${rel}: ${s} (leaves the module)`);
      } else if (s.startsWith("@/") && !FRONT_DOOR.test(s)) {
        legacy.push(`${rel}|${s}`);
      }
    }
  }
  return { offenders, legacy: legacy.sort() };
};

describe("b2c/jobs import rewire (AB#3489)", () => {
  it.each(SAME)("%s: the rewritten import yields the very same values", (_s, oldMod, newMod, used) => {
    for (const k of used) {
      expect(oldMod[k]).toBeDefined();
      expect(newMod[k]).toBe(oldMod[k]);
    }
  });

  it.each(REWRITTEN)("%s imports %s", (file, line) => {
    expect(read(file).split(/\r?\n/)).toContain(line);
  });

  it("every other import in src/modules/b2c/jobs is a package, relative inside the module or a front door", () => {
    const { offenders, legacy } = scan();
    expect(offenders).toEqual([]);
    // exactly the pending legacy imports: a new legacy import fails here, and so does a resolved one left on the list
    expect(legacy).toEqual([...PENDING].sort());
  });

  it("the import scan sees aliases, deep module paths, re-exports, dynamic and side-effect imports, relative escapes (self-check)", () => {
    const sample = [
      'import x from "@/lib/http";',
      "import { y } from '@/modules/b2c/jobmatch/parserApi';",
      'const z = await import("@/utils/jobIdHelper");',
      'export * from "@/utils/targetRole"; import "@/lib/side";',
    ].join("\n");
    const specs = [...sample.matchAll(SPEC)].map((m) => m[1]);
    expect(specs).toEqual(["@/lib/http", "@/modules/b2c/jobmatch/parserApi", "@/utils/jobIdHelper", "@/utils/targetRole", "@/lib/side"]);
    expect(specs.filter((s) => FRONT_DOOR.test(s))).toEqual([]);
    expect(FRONT_DOOR.test("@/modules/b2c/jobmatch")).toBe(true);
    expect(relative(JOBS_ROOT, resolve(JOBS_ROOT, "tracker/_components", "../../../jobmatch/x")).startsWith("..")).toBe(true);
  });
});
