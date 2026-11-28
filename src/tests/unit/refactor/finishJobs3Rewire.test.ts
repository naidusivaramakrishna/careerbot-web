/**
 * Stage 3 b2c/jobs import rewire (AB#3489, follow-up of AB#3463 / AB#3471; owner 2026-11-20 "3 yes": moved files may have their
 * imports rewritten to module paths). Only the rewires that do not change any route bundle are done here: own files relative
 * (jobsApi, jobTracking, jobIdHelper). Front-door rewires (even foundation/http + foundation/tracing) grew route bundles by ~1 kB.
 * Proves: each rewritten import yields the very same values as the old path (same module instance); every import inside
 * src/modules/b2c/jobs is a package, a relative path that stays inside the module, a module front door, or one of the listed
 * legacy imports that wait for owner decisions (see src/modules/b2c/jobs/index.ts) - the list must shrink, never grow; and no test
 * that imports a rewired consumer (tracker JobTracker, fixResumeForJob) mocks one of the three old paths those consumers now
 * bypass (such a mock would no longer replace what the consumer loads, so the test would silently run the real module).
 * AB#3494 (owner decision 2026-11-20 night (b)/(c), split front doors): the remaining legacy imports except the two unmoved API
 * clients now go through small split doors (<module>/doors/<topic>.ts, one leaf each) - they pull only that leaf into a page
 * bundle, unlike the index.ts barrels. The same three proofs cover those rewires.
 * Delete together with the bridges in Stage 5. The LandingNavbar and LandingFooter bridges were deleted in Stage 5 D3b (AB#3977): their rows are gone
 * (the doors are checked below as function components); the old paths stay in CONSUMERS as paths no consumer may load or mock.
 */
import { existsSync, readdirSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, relative, resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

import * as newJobsApi from "@/modules/candidate-features/resume-core/jobsApi"; // the api/jobsApi and b2c/jobs/jobsApi bridges were deleted in Stage 5 D6b (AB#3995): the leaf stands in
import * as newJobTracking from "@/modules/b2c/jobs/jobTracking"; // the utils/jobTracking bridge was deleted in Stage 5 K-auth-2 (AB#4003): the leaf stands in
import * as oldHttp from "@/modules/foundation/http/http"; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as doorHttp from "@/modules/foundation/http/doors/http";
import * as oldCorrelationId from "@/modules/foundation/tracing/correlationId"; // the lib/correlationId bridge was deleted in Stage 5 B-final: the leaf stands in
import * as doorCorrelationId from "@/modules/foundation/tracing/doors/correlationId";
import * as oldSignUpModal from "@/modules/foundation/session-ui/SignUpModal"; // the components/SignUpModal bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import * as doorSignUpModal from "@/modules/foundation/session-ui/doors/SignUpModal";
import * as doorLandingNavbar from "@/modules/b2c/marketing/doors/LandingNavbar";
import * as doorLandingFooter from "@/modules/b2c/marketing/doors/LandingFooter";
import * as oldUseAuth from "@/modules/foundation/session-ui/useAuth"; // the hooks/useAuth bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as doorUseAuth from "@/modules/foundation/session-ui/doors/useAuth";
import * as doorInsightsApi from "@/modules/b2c/dashboard/doors/insightsApi";
import * as oldLogger from "@/modules/foundation/logger/logger"; // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the leaf stands in
import * as newLogger from "@/modules/foundation/logger";
import { oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";

type Mod = Record<string, unknown>;
// the api/jobsApi and api/insightsApi bridges were deleted in Stage 5 D6b (AB#3995): the old specifiers and paths are built at runtime
const JOBS_API_OLD = oldSpec("api", "jobsApi");
const INSIGHTS_API_OLD = oldSpec("api", "insightsApi");
const JOBS_API_P = pathOf("api", "jobsApi");
// the utils/jobTracking bridge was deleted in Stage 5 K-auth-2 (AB#4003): its old specifier is built at runtime too
const JOB_TRACKING_OLD = oldSpec("utils", "jobTracking");
const INSIGHTS_API_P = pathOf("api", "insightsApi");
const SRC = join(process.cwd(), "src");
const JOBS_ROOT = join(SRC, "modules/b2c/jobs");
const read = (p: string) => readFileSync(join(JOBS_ROOT, p), "utf8");

// [old specifier, old module, new module, names the rewritten files import from it]
const SAME: Array<[string, Mod, Mod, string[]]> = [
  [JOBS_API_OLD, newJobsApi as Mod, newJobsApi as Mod, ["getJobById"]],
  [JOB_TRACKING_OLD, newJobTracking as Mod, newJobTracking as Mod,
    ["getApplicationHistory", "getSavedJobs", "removeApplication", "removeSavedJob"]],
  // AB#3494 split doors
  [oldSpec("lib", "http"), oldHttp as Mod, doorHttp as Mod, ["httpClient", "default"]],
  [oldSpec("lib", "correlationId"), oldCorrelationId as Mod, doorCorrelationId as Mod, ["getCorrelationId"]],
  // utils/jobmatchSession, hooks/useCurrentUserId, utils/validators: their bridges were deleted in Stage 5 D5b (AB#3986); the rows are gone
  [oldSpec("components", "SignUpModal"), oldSignUpModal as Mod, doorSignUpModal as Mod, ["default"]],
  [oldSpec("hooks", "useAuth"), oldUseAuth as Mod, doorUseAuth as Mod, ["useAuth"]],
  // AB#3655 finish b2c/jobs rewire
  [INSIGHTS_API_OLD, doorInsightsApi as Mod, doorInsightsApi as Mod, ["getMatchExplanation", "getTrendingSkills", "default"]],
  [oldSpec("lib", "logger"), oldLogger as Mod, newLogger as Mod, ["default"]],
];

// exact import lines after the rewrite (file -> line that must be present)
const REWRITTEN: Array<[string, string]> = [
  ["smartMatchError.ts", 'import type { SmartMatchResponse } from "./jobsApi";'],
  ["fixResumeForJob.ts", 'import { isValidBackendJobId } from "./jobIdHelper";'],
  ["tracker/_components/JobTracker.tsx", '} from "../../jobTracking";'],
  ["tracker/_components/JobTracker.tsx", 'import { getJobById } from "../../jobsApi";'],
  // AB#3494 split doors
  ["extensionApi.ts", 'import httpClient from "@/modules/foundation/http/doors/http";'],
  ["jobApplication.ts", 'import { httpClient } from "@/modules/foundation/http/doors/http";'],
  // jobsApi.ts was re-homed byte-identical to candidate-features/resume-core by AB#3838 (the b2c/jobs path is a bridge now): read it there
  ["../../candidate-features/resume-core/jobsApi.ts", "import { httpClient } from '@/modules/foundation/http/doors/http';"],
  ["../../candidate-features/resume-core/jobsApi.ts", "import { getCorrelationId } from '@/modules/foundation/tracing/doors/correlationId';"],
  ["fixResumeForJob.ts", 'import { writeJobmatchSessionSnapshot } from "@/modules/b2c/jobmatch/doors/jobmatchSession";'],
  ["home/JobsHomePage.tsx", 'import SignUpModal from "@/modules/foundation/session-ui/doors/SignUpModal";'],
  ["home/JobsHomePage.tsx", 'import LandingNavbar from "@/modules/b2c/marketing/doors/LandingNavbar";'],
  ["home/JobsHomePage.tsx", 'import LandingFooter from "@/modules/b2c/marketing/doors/LandingFooter";'],
  ["home/JobsHomePage.tsx", 'import { useAuth } from "@/modules/foundation/session-ui/doors/useAuth";'],
  ["tracker/_components/JobTracker.tsx", 'import { useCurrentUserId } from "@/modules/foundation/session-ui/doors/useCurrentUserId";'],
  ["tracker/_components/JobTracker.tsx", 'import { getSafeExternalUrl } from "@/modules/foundation/utils/doors/validators";'],
  ["tracking/_components/JobTracker.tsx", "import { getSafeExternalUrl } from '@/modules/foundation/utils/doors/validators';"],
  // AB#3655 finish b2c/jobs rewire
  ["chat/NancyChat.tsx", 'import { chatAboutJob } from "../jobsApi";'],
  ["components/JobDetailsInline.tsx", 'import { applyToJob, type ApplicationData } from "../jobApplication";'],
  ["components/JobDetailsInline.tsx", 'import { getMatchExplanation, type MatchExplanationResponse } from "@/modules/b2c/dashboard/doors/insightsApi";'],
  ["components/JobsContents.tsx", 'import { getJobId } from "../jobIdHelper";'],
  ["components/JobsContents.tsx", 'import logger from "@/modules/foundation/logger";'],
  ["job-cards/JobCard.tsx", 'import { applyToJob } from "../jobApplication";'],
  ["job-cards/JobCard.tsx", 'import { getMatchExplanation } from "@/modules/b2c/dashboard/doors/insightsApi";'],
  ["job-cards/JobPreviewModal.tsx", 'import { getSafeExternalUrl } from "@/modules/foundation/utils/doors/validators";'],
  ["sidebar/TrendingSkillsCard.tsx", 'import { getTrendingSkills } from "@/modules/b2c/dashboard/doors/insightsApi";'],
];

// The rewired consumers (old bridge and new leaf, under src/, no extension) and the old paths each one no longer loads: a
// vi.mock / doMock / importActual of such a path in a test that reaches the consumer (directly or through any chain of imports,
// e.g. a route page) would silently stop replacing what the consumer loads.
const CONSUMERS: Array<[string, string[]]> = [
  ["modules/b2c/jobs/tracker/_components/JobTracker", [JOBS_API_P, "utils/jobTracking", "hooks/useCurrentUserId", "utils/validators"]],
  // AB#3869: + api/premiumApi (the b2c/billing door now)
  ["modules/b2c/jobs/fixResumeForJob", ["utils/jobIdHelper", "utils/jobmatchSession", "api/premiumApi"]],
  ["modules/b2c/jobs/job-cards/MatchAnalysisModal", ["api/premiumApi"]],
  // AB#3494 split-door rewires (new leaf paths; every old-path bridge imports its leaf, so a test that reaches the bridge
  // reaches the leaf in the graph too)
  ["modules/b2c/jobs/tracking/_components/JobTracker", ["utils/validators"]],
  // (AB#3838 re-homed jobsApi to candidate-features/resume-core; the b2c/jobs path is a bridge that reaches it through the resume-core door)
  ["modules/candidate-features/resume-core/jobsApi", ["lib/http", "lib/correlationId"]],
  ["modules/b2c/jobs/extensionApi", ["lib/http"]],
  ["modules/b2c/jobs/jobApplication", ["lib/http"]],
  // AB#3575: jobslogin UI files moved; their sibling imports now resolve to the module files, so a mock of the old bridge path
  // would no longer replace what these consumers load
  ["modules/b2c/jobs/components/JobsContents", ["app/(jobs)/jobslogin/_components/sidebar/JobList", "app/(jobs)/jobslogin/_components/sidebar/JobsRightSidebar", "app/(jobs)/jobslogin/_components/chat/NancyChat",
    "app/(jobs)/jobslogin/_components/JobsFilterSidebar", "app/(jobs)/jobslogin/_components/JobDetailsInline", "app/(jobs)/jobslogin/_components/Pagination", "app/(jobs)/jobslogin/_components/JobsTabs", "app/(jobs)/jobslogin/_components/JobSkeleton", "app/(jobs)/jobslogin/_components/filters/filterConstants",
    "app/(jobs)/jobslogin/_components/utils/jobFilterUtils", "app/(jobs)/jobslogin/_components/utils/smartMatchError", JOBS_API_P, "utils/jobTracking", "utils/jobIdHelper", "hooks/useCurrentUserId", "lib/logger"]],
  ["modules/b2c/jobs/components/JobDetailsInline", ["app/(jobs)/jobslogin/_components/job-cards/ApplicationModal", "utils/validators", "utils/jobTracking", "utils/jobApplication", "hooks/useCurrentUserId", INSIGHTS_API_P]],
  ["modules/b2c/jobs/components/JobsFilterSidebar", ["app/(jobs)/jobslogin/_components/filters/filterConstants", "app/(jobs)/jobslogin/_components/utils/jobFilterUtils"]],
  ["modules/b2c/jobs/job-cards/JobCard", ["app/(jobs)/jobslogin/_components/job-cards/ApplicationModal", "app/(jobs)/jobslogin/_components/job-cards/JobPreviewModal",
    "app/(jobs)/jobslogin/_components/job-cards/ResumeCustomizePrompt", "app/(jobs)/jobslogin/_components/utils/matchBand", "app/(jobs)/jobslogin/_components/utils/fixResumeForJob", "utils/jobTracking", "utils/jobApplication", INSIGHTS_API_P, "hooks/useCurrentUserId", "utils/validators"]],
  ["modules/b2c/jobs/job-cards/JobPreviewModal", ["app/(jobs)/jobslogin/_components/utils/matchBand", "utils/validators"]],
  ["modules/b2c/jobs/chat/NancyChat", ["app/(jobs)/jobslogin/_components/chat/NancyGuideModal", JOBS_API_P]],
  // AB#3655 finish b2c/jobs rewire: old paths these consumers no longer load (merged into the entries above, one entry per consumer)
  ["modules/b2c/jobs/sidebar/TrendingSkillsCard", [INSIGHTS_API_P]],
  ["modules/b2c/jobs/sidebar/JobList", ["app/(jobs)/jobslogin/_components/job-cards/JobCard"]],
  ["modules/b2c/jobs/sidebar/JobsRightSidebar", ["app/(jobs)/jobslogin/_components/sidebar/TopPickCard", "app/(jobs)/jobslogin/_components/sidebar/TrendingSkillsCard"]],
  ["modules/b2c/jobs/home/JobsHomePage",
    ["components/SignUpModal", "app/(landing)/_components/LandingNavbar", "app/(landing)/_components/LandingFooter", "hooks/useAuth"]],
];
// one entry per consumer: new Map() would keep only the last duplicate and drop the earlier checks
const DUPLICATE_CONSUMERS = CONSUMERS.map(([c]) => c).filter((c, i, a) => a.indexOf(c) !== i);
const BYPASSED = [...new Set(CONSUMERS.flatMap(([, b]) => b))];
const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Same helper as finishJobs2Bridges.test.ts (AB#3463): a vi.mock / vi.doMock / vi.importActual call (any whitespace or newlines,
// optional type argument nested up to 3 levels) whose quoted specifier is a non-relative path ending in p or a relative path
// ending in p's file name (over-reports, never misses).
const bypassCall = (p: string) => {
  const base = esc(p.split("/").pop() as string);
  const target = `(?:[^'"\`.][^'"\`]*${esc(p)}|\\.\\.?/(?:[^'"\`]*/)?${base})`;
  return new RegExp(`\\bvi\\s*\\.\\s*(?:mock|doMock|importActual)\\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\\s*\\(\\s*(['"\`])${target}(?:\\.tsx?)?\\1`);
};
// every file Vitest could run or load under src (all JS/TS extensions; filesystem walk: untracked files count too)
const CODE_EXT = /\.[cm]?[jt]sx?$/;
const walkCode = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walkCode(join(dir, e.name)) : CODE_EXT.test(e.name) ? [join(dir, e.name)] : []);
const noExt = (f: string) => f.replace(CODE_EXT, "");
// a specifier resolved to an absolute path without extension: "@/x" -> src/x (the only alias, tsconfig + vitest config),
// "./x" / "../x" -> relative to the importing file; packages -> null
const resolveSpec = (file: string, spec: string) => {
  const s = spec.replace(CODE_EXT, "");
  if (s.startsWith("@/")) return join(SRC, s.slice(2));
  if (s.startsWith(".")) return resolve(dirname(file), s);
  return null;
};
// import graph of src keyed by path without extension; "dir" also stands for "dir/index" (static, dynamic, side-effect,
// re-export and require edges; type-only edges are kept too - over-reports, never misses)
const buildGraph = (files: string[], virtual: Map<string, string>) => {
  const keys = new Set(files.map(noExt));
  const norm = (k: string) => (keys.has(k) ? k : keys.has(join(k, "index")) ? join(k, "index") : k);
  const graph = new Map<string, string[]>();
  const texts = new Map<string, string>();
  for (const f of files) {
    const text = stripComments(virtual.get(f) ?? readFileSync(f, "utf8"));
    texts.set(f, text);
    const deps = [...text.matchAll(SPEC), ...text.matchAll(VI_LOAD)]
      .map((m) => resolveSpec(f, m[1])).filter((d): d is string => !!d).map(norm);
    graph.set(noExt(f), [...(graph.get(noExt(f)) ?? []), ...deps]);
  }
  return { graph, texts, norm };
};
// vi.importActual / vi.importMock load the real module too: they are load edges like import()
const VI_LOAD = /\b(?:importActual|importMock)\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\s*\(\s*["'`]([^"'`]+)["'`]/g;
// every key a file loads through its imports (itself included)
const reach = (graph: Map<string, string[]>, from: string) => {
  const seen = new Set([from]);
  const stack = [from];
  while (stack.length) {
    for (const d of graph.get(stack.pop() as string) ?? []) {
      if (!seen.has(d)) { seen.add(d); stack.push(d); }
    }
  }
  return seen;
};
// comments removed (string and template literals kept), so `import(/* x */ "p")` and `vi.mock(/* x */ "p")` parse like the plain forms;
// regex literals become /R/ (AB#3504: same lexer as the non-literal backstop, so a quote inside a regex literal cannot put the
// literal pairing out of step for the import graph and the old-path mock checks either)
const stripComments = (text: string) => codeView(text, true);
// Backstop for call forms bypassCall does not parse (a comment inside the call, vi["mock"](...), a specifier held in a const):
// count the quoted literals in the file that resolve to old path p, minus those used as import specifiers. Any left over is
// treated as a mock of p (over-reports, never misses).
const LITERAL = /(['"`])([^'"`\n]+)\1/g;
const nonImportLiterals = (file: string, text: string, p: string) => {
  const target = join(SRC, p);
  const all = [...text.matchAll(LITERAL)].filter((m) => resolveSpec(file, m[2]) === target).length;
  const imports = [...text.matchAll(SPEC)].filter((m) => resolveSpec(file, m[1]) === target).length;
  return all - imports;
};
// the old paths a file mocks (vi.mock / doMock / importActual in any form the two checks above see)
const mockedIn = (file: string, text: string) =>
  /\b(?:mock|doMock|importActual|importMock)\b/.test(text)
    ? BYPASSED.filter((p) => bypassCall(p).test(text) || nonImportLiterals(file, text, p) > 0)
    : [];
// a vi.mock / vi.doMock call (importActual replaces nothing) whose module id is not a plain literal (a variable, a template with ${...}): which old path it mocks cannot be
// read statically, so in a test that loads a rewired consumer it is reported as such (keep mock ids literal there)
const MOCK_CALL = /\bvi\s*(?:\.\s*(?:mock|doMock)\b|\[\s*"L"\s*\])\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\s*\(\s*([\s\S]{0,200})/g;
// every string / template literal becomes a placeholder first ("L", or `${X}` when it interpolates), so mock-call text inside
// a literal (test fixtures) is not code, and the call's own argument is classified by its placeholder; a computed member
// (vi["doMock"]) becomes vi["L"] and is treated as a mock call (over-reports, never misses).
// One left-to-right scan (AB#3504): comments, string / template literals AND regex literals are recognised where they start,
// so a quote or backtick inside a regex literal (e.g. /["'`]/ in a guard's own scanner) can no longer throw the literal
// pairing out of step and expose fixture text such as `vi.mock(\n  "${p}", ...)` as code (the false "non-literal mock id"
// reports on the resume-builder bridge tests). A '/' starts a regex literal only where an expression can start (after an
// operator, an opening bracket, a comma / semicolon, a keyword such as return, or at the start); a template's ${...} parts are
// scanned as code (comments, literals and regex literals inside them are recognised too) up to their closing brace.
// After a '}' a regex can start (a statement-level regex after a block, Codex r5) - except `} />`, the self-closing JSX tag
// after an expression attribute `<X a={b} />` (ai-review P2). A regex whose body starts with '>' elsewhere (`= />'/`) is still
// a regex (Codex r6).
// Limits (documented): a regex literal right after ')' (e.g. `if (ok) /x/.test(s)`), after a JSX '>' / '<', or a regex starting
// with '>' right after a block's '}' is read as a division; a real division right after '}' (e.g. `({}) / 2`) is read as a regex.
const REGEX_BEFORE = /(?:^|=>|[(,=:[!&|?{};*%~^]|(?<![+-])[+-]|\b(?:return|typeof|instanceof|case|do|else|in|of|new|delete|void|throw|yield|await|extends))\s*$/;
const regexCanStart = (out: string, next: string) => {
  const tail = out.slice(-24);
  if (next === ">" && /}\s*$/.test(tail)) return false;
  return REGEX_BEFORE.test(tail);
};
const codeView = (text: string, keepLiterals = false): string => {
  const n = text.length;
  // the code of every ${...} part, appended after the scanned text (not inline, so the lexical context after a template -
  // e.g. a following division '/' - stays that of a template literal)
  const hoisted: string[] = [];
  // scan code from `start`; with `inExpr` it stops after the '}' that closes a template's ${...} part (brace depth 0).
  // Returns the code view of what it scanned and the index after it.
  const scan = (start: number, inExpr: boolean): [string, number] => {
    let out = "";
    let i = start;
    let depth = 0;
    while (i < n) {
      const c = text[i];
      const d = text[i + 1];
      if (c === "/" && d === "/") { while (i < n && text[i] !== "\n") i += 1; out += " "; continue; }
      if (c === "/" && d === "*") { const e = text.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; out += " "; continue; }
      if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < n && text[j] !== c && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1;
        const end = Math.min(j + 1, n);
        out += keepLiterals ? text.slice(i, end) : '"L"';
        i = end;
        continue;
      }
      if (c === "`") {
        let j = i + 1;
        let interpolates = false;
        while (j < n && text[j] !== "`") {
          if (text[j] === "\\") { j += 2; continue; }
          if (text[j] === "$" && text[j + 1] === "{") {
            interpolates = true;
            const [code, end] = scan(j + 2, true);
            hoisted.push(code); // the ${...} parts are code: kept so a mock call written inside one is still seen
            j = end;
            continue;
          }
          j += 1;
        }
        const end = Math.min(j + 1, n);
        // keepLiterals: the template text verbatim (its ${...} code included); otherwise a placeholder
        out += keepLiterals ? text.slice(i, end) : interpolates ? "`${X}`" : '"L"';
        i = end;
        continue;
      }
      if (c === "/" && regexCanStart(out, d)) {
        let j = i + 1;
        let inClass = false;
        while (j < n && text[j] !== "\n") {
          if (text[j] === "\\") { j += 2; continue; }
          if (text[j] === "[") inClass = true;
          else if (text[j] === "]") inClass = false;
          else if (text[j] === "/" && !inClass) break;
          j += 1;
        }
        if (j < n && text[j] === "/") {
          j += 1;
          while (j < n && /[a-z]/i.test(text[j])) j += 1;
          out += "/R/";
          i = j;
          continue;
        }
      }
      if (inExpr && c === "{") depth += 1;
      if (inExpr && c === "}") {
        if (depth === 0) return [out, i + 1];
        depth -= 1;
      }
      out += c;
      i += 1;
    }
    return [out, n];
  };
  const main = scan(0, false)[0];
  return keepLiterals ? main : main + hoisted.map((code) => `\n;${code};`).join("");
};
const hasNonLiteralMock = (text: string) => [...codeView(text).matchAll(MOCK_CALL)].some((m) => !m[1].startsWith('"L"'));
// vitest.config setupFiles: its mocks apply to every test
const SETUP = join(process.cwd(), "vitest.setup.ts");
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
// For every test file: the consumers it loads (directly or through any chain of imports) and the old paths mocked anywhere in what
// it loads (the test itself, shared helpers it imports, the setup file). A test that loads a consumer while something it loads
// mocks one of the old paths that consumer bypasses is an offender. `virtual`: extra (absolute path -> text) files for the self-check.
const offendersIn = (files: string[], virtual = new Map<string, string>()) => {
  const all = [...files, ...[...virtual.keys()].filter((v) => !files.includes(v)), ...(existsSync(SETUP) ? [SETUP] : [])];
  const { graph, texts, norm } = buildGraph(all, virtual);
  const bypassOf = new Map(CONSUMERS.map(([c, b]) => [norm(join(SRC, c)), b]));
  const mocked = new Map(all.map((f) => [noExt(f), mockedIn(f, texts.get(f) as string)]));
  // raw text (codeView does its own comment / literal / regex scan; the regex-based stripComments text can be out of step)
  const nonLiteral = new Set(all.filter((f) => hasNonLiteralMock(virtual.get(f) ?? readFileSync(f, "utf8"))).map(noExt));
  const setupSeen = existsSync(SETUP) ? reach(graph, noExt(SETUP)) : new Set<string>();
  return all.filter((f) => TEST_FILE.test(f)).flatMap((f) => {
    const seen = new Set([...reach(graph, noExt(f)), ...setupSeen]);
    const bypassed = new Set([...seen].flatMap((k) => bypassOf.get(k) ?? []));
    const mocks = new Set([...seen].flatMap((k) => mocked.get(k) ?? []));
    const rel = relative(process.cwd(), f).split(sep).join("/");
    const out = BYPASSED.filter((p) => bypassed.has(p) && mocks.has(p)).map((p) => `${rel}: mocks @/${p}`);
    if (bypassed.size && [...seen].some((k) => nonLiteral.has(k))) out.push(`${rel}: non-literal mock id in a test that loads a rewired consumer`);
    return out;
  });
};
// This guard file itself is left out: since AB#3494 it imports rewired consumers (jobsApi) for the identity checks and holds
// old-path literals as table data and self-check fixtures, but it mocks nothing (it does not import `vi`, checked below).
const SELF = join(SRC, "tests/unit/refactor/finishJobs3Rewire.test.ts");
const bypassOffenders = () => offendersIn(walkCode(SRC).filter((f) => f !== SELF));

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []);
// static `from "x"` (imports and re-exports), side-effect `import "x"`, dynamic `import("x")` and `require("x")` specifiers
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
// a module front door: index (the module path), server.ts or one level of doors/<topic> (AB#3494, same as boundary rule W6)
const FRONT_DOOR = /^@\/modules\/(foundation|candidate-features|assessment-runner|b2c|college)\/[a-z0-9-]+(?:\/server|\/doors\/[A-Za-z0-9_-]+)?$/;
// legacy imports still pending: none. AB#3869 moved premiumApi to b2c/billing (owner lifted the frozen credit/payment import hold
// 2026-11-27); fixResumeForJob and MatchAnalysisModal import it through the billing door, so b2c/jobs is finished. parserApi
// moved to candidate-features/resume-core (AB#3807) and is imported through its door. Everything else goes through split doors (AB#3494).
const PENDING: string[] = [];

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

  it("the LandingNavbar and LandingFooter doors the jobs home page loads are function components (their bridges are deleted, Stage 5 D3b)", () => {
    expect(typeof doorLandingNavbar.default).toBe("function");
    expect(typeof doorLandingFooter.default).toBe("function");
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

  it("the bypass list has one entry per consumer, and keeps the earlier checks of the four files extended in AB#3655", () => {
    expect(DUPLICATE_CONSUMERS).toEqual([]);
    expect(CONSUMERS.find(([k]) => k === "modules/b2c/jobs/tracker/_components/JobTracker")?.[1]).toEqual([JOBS_API_P, "utils/jobTracking", "hooks/useCurrentUserId", "utils/validators"]);
    const of = (c: string) => CONSUMERS.find(([k]) => k === c)?.[1] ?? [];
    expect(of("modules/b2c/jobs/components/JobsContents")).toEqual(expect.arrayContaining(["app/(jobs)/jobslogin/_components/sidebar/JobList", "lib/logger"]));
    expect(of("modules/b2c/jobs/components/JobDetailsInline")).toEqual(expect.arrayContaining(["app/(jobs)/jobslogin/_components/job-cards/ApplicationModal", INSIGHTS_API_P]));
    expect(of("modules/b2c/jobs/job-cards/JobCard")).toEqual(expect.arrayContaining(["app/(jobs)/jobslogin/_components/utils/matchBand", "utils/validators"]));
    expect(of("modules/b2c/jobs/job-cards/JobPreviewModal")).toEqual(expect.arrayContaining(["app/(jobs)/jobslogin/_components/utils/matchBand", "utils/validators"]));
  });

  it("no test of a rewired consumer mocks an old path it now bypasses (the mock would be silently skipped)", () => {
    expect(bypassOffenders()).toEqual([]);
  });

  it("this guard file mocks nothing (it imports no `vi`), so leaving it out of the bypass scan hides no mock", () => {
    expect(existsSync(SELF)).toBe(true);
    const vitestImports = [...readFileSync(SELF, "utf8").matchAll(/import\s*\{([^}]*)\}\s*from\s*["']vitest["']/g)];
    expect(vitestImports).toHaveLength(1);
    expect(vitestImports[0][1].split(",").map((x) => x.trim()).filter(Boolean).sort()).toEqual(["describe", "expect", "it"]);
    // vitest globals are on (vitest.config), so also: no statement in this file starts with `vi.` / `vi[` (a vi.mock /
    // vi.doMock call is always a statement; the self-check fixtures hold their mock text inside one-line string literals)
    expect(readFileSync(SELF, "utf8")).not.toMatch(/^\s*(?:await\s+)?vi\s*[.[]/m);
  });

  it("the bypass guard matches alias, multi-line, typed and relative mocks and finds direct and transitive consumers (self-check)", () => {
    for (const p of BYPASSED) {
      const call = bypassCall(p);
      const base = p.split("/").pop() as string;
      expect(call.test(`vi.mock(\n  "@/${p}",\n  () => ({}))`)).toBe(true);
      expect(call.test(`vi .doMock ( '@/${p}.ts')`)).toBe(true);
      expect(call.test(`vi.importActual<typeof import("x")>("@/${p}")`)).toBe(true);
      expect(call.test(`vi.mock("../../${base}")`)).toBe(true);
      expect(call.test(`vi.mock("@/${p}X")`)).toBe(false);
      expect(call.test(`import { x } from "@/${p}";`)).toBe(false);
    }
    // consumer reach on the real src graph plus planted virtual test files (fixture text is passed in, never read from this file)
    const dir = join(SRC, "tests/unit/zzSelfCheck");
    const q = '"';
    const plant = (name: string, imp: string, mock: string) =>
      new Map([[join(dir, name), `import { vi } from ${q}vitest${q};\n${imp}\nvi.mock(\n  ${q}${mock}${q}, () => ({}));\n`]]);
    // The guard reads the /tracker route page as it was in Stage 3 (it imports ./_components/JobTracker, a bridge D3a deleted), so
    // every fixture also plants that bridge back from git history: page -> bridge -> module JobTracker reaches the consumer.
    const deletedBridge = ["src", "app", "(jobs)", "tracker", "_components", "JobTracker.tsx"].join("/");
    const bridgeBack = new Map([[join(process.cwd(), deletedBridge), stage5DeletedText(deletedBridge)]]);
    const hits = (m: Map<string, string>) =>
      offendersIn(walkCode(SRC), new Map([...bridgeBack, ...m])).filter((o) => o.startsWith("src/tests/unit/zzSelfCheck/"));
    // direct alias import of the consumer
    expect(hits(plant("a.test.tsx", `import T from ${q}@/modules/b2c/jobs/tracker/_components/JobTracker${q};`, JOB_TRACKING_OLD)))
      .toEqual([`src/tests/unit/zzSelfCheck/a.test.tsx: mocks ${JOB_TRACKING_OLD}`]);
    // transitive: the /tracker route page reaches the module JobTracker through the planted bridge
    expect(hits(plant("b.test.tsx", `import Page from ${q}@/app/(jobs)/tracker/page${q};`, JOBS_API_OLD)))
      .toEqual([`src/tests/unit/zzSelfCheck/b.test.tsx: mocks ${JOBS_API_OLD}`]);
    // relative, dynamic import with extension, in a .js test
    expect(hits(plant("c.test.js", `const m = await import(${q}../../../modules/b2c/jobs/fixResumeForJob.ts${q});`, oldSpec("utils", "jobIdHelper"))))
      .toEqual(["src/tests/unit/zzSelfCheck/c.test.js: mocks @/utils/jobIdHelper"]);
    // transitive through the jobs list (JobsContents leaf -> JobCard -> fixResumeForJob leaf; the JobCard bridge was deleted in Stage 5 D1a, the JobsContents bridge in D3a, AB#3975)
    expect(hits(plant("d.test.tsx", `import JobsContents from ${q}@/modules/b2c/jobs/components/JobsContents${q};`, oldSpec("utils", "jobIdHelper"))))
      .toEqual(["src/tests/unit/zzSelfCheck/d.test.tsx: mocks @/utils/jobIdHelper"]);
    // call forms the regex does not parse: a comment inside the call, a computed member, a specifier held in a const
    const tracker = `import T from ${q}@/modules/b2c/jobs/tracker/_components/JobTracker${q};`;
    for (const [name, text] of [
      ["g.test.tsx", `${tracker}\nvi.mock(/* legacy */ ${q}${JOBS_API_OLD}${q}, () => ({}));\n`],
      ["h.test.tsx", `${tracker}\nvi[${q}mock${q}](${q}${JOBS_API_OLD}${q}, () => ({}));\n`],
      ["i.test.tsx", `${tracker}\nconst P = ${q}${JOBS_API_OLD}${q};\nvi.mock(P, () => ({}));\n`],
    ]) {
      const expected = [`src/tests/unit/zzSelfCheck/${name}: mocks ${JOBS_API_OLD}`];
      if (name === "i.test.tsx") expected.push(`src/tests/unit/zzSelfCheck/${name}: non-literal mock id in a test that loads a rewired consumer`);
      expect(hits(new Map([[join(dir, name), `import { vi } from ${q}vitest${q};\n${text}`]]))).toEqual(expected);
    }
    // comments inside import( / require( calls do not hide the edge; a URL inside a string is not taken for a comment
    expect(hits(new Map([[join(dir, "k.test.tsx"), `import { vi } from ${q}vitest${q};\nconst u = ${q}http://x//y${q};\n` +
      `await import(/* route */ ${q}@/app/(jobs)/tracker/page${q});\nvi.mock(${q}${JOBS_API_OLD}${q}, () => ({}));\n`]])))
      .toEqual([`src/tests/unit/zzSelfCheck/k.test.tsx: mocks ${JOBS_API_OLD}`]);
    expect(hits(new Map([[join(dir, "l.test.cjs"), `const vi = require(${q}vitest${q}).vi;\n` +
      `require(// route\n  ${q}../../../modules/b2c/jobs/fixResumeForJob${q});\nvi.doMock(${q}@/utils/jobIdHelper${q});\n`]])))
      .toEqual(["src/tests/unit/zzSelfCheck/l.test.cjs: mocks @/utils/jobIdHelper"]);
    // the mock sits in a shared helper the test imports next to the consumer
    expect(hits(new Map([
      [join(dir, "mockJobsApi.ts"), `import { vi } from ${q}vitest${q};\nvi.mock(${q}${JOBS_API_OLD}${q}, () => ({}));\n`],
      [join(dir, "m.test.tsx"), `import ${q}./mockJobsApi${q};\nimport Page from ${q}@/app/(jobs)/tracker/page${q};\nvoid Page;\n`],
    ]))).toEqual([`src/tests/unit/zzSelfCheck/m.test.tsx: mocks ${JOBS_API_OLD}`]);
    // an import of the old path itself (no mock) is not flagged
    expect(hits(new Map([[join(dir, "j.test.tsx"),
      `import { vi } from ${q}vitest${q};\n${tracker}\nimport { getJobById } from ${q}${JOBS_API_OLD}${q};\nvi.mock(${q}@/lib/logger${q});\n`]]))).toEqual([]);
    // per consumer: fixResumeForJob does not bypass the api/jobsApi path, and an unrelated import reaches no consumer
    expect(hits(plant("e.test.tsx", `import { runFixResumeForJob } from ${q}@/modules/b2c/jobs/fixResumeForJob${q};`, JOBS_API_OLD))).toEqual([]);
    expect(hits(plant("f.test.tsx", `import x from ${q}@/utils/targetRole${q};`, JOB_TRACKING_OLD))).toEqual([]);
    // a runtime-composed mock id in a test that loads a consumer is reported; literal ids elsewhere are not
    expect(hits(new Map([[join(dir, "o.test.tsx"), `import { vi } from ${q}vitest${q};\nconst apiRoot = ${q}@/api${q};\n` +
      "vi.doMock(`${apiRoot}/jobsApi`, () => ({}));\n" + `await import(${q}@/app/(jobs)/tracker/page${q});\n`]])))
      .toEqual(["src/tests/unit/zzSelfCheck/o.test.tsx: non-literal mock id in a test that loads a rewired consumer"]);
    expect(hits(new Map([[join(dir, "q.test.tsx"), `import { vi } from ${q}vitest${q};\nconst id = ${q}${JOBS_API_OLD}${q};\n` +
      `vi[${q}doMock${q}](id);\nimport Page from ${q}@/app/(jobs)/tracker/page${q};\n`]]))).toEqual([
      `src/tests/unit/zzSelfCheck/q.test.tsx: mocks ${JOBS_API_OLD}`,
      "src/tests/unit/zzSelfCheck/q.test.tsx: non-literal mock id in a test that loads a rewired consumer",
    ]);
    // AB#3504 fixture shape (resume-builder part 1-4 bridge tests): a regex literal holding quotes and a backtick, then mock-call
    // FIXTURE text inside an interpolating template literal - not code, so not a non-literal mock; the same file with a real
    // runtime-composed mock id is still reported, and so is a real one after a division (a '/' that is not a regex)
    const bt = "`";
    const fixtureShape = `import { vi } from ${q}vitest${q};\nimport Page from ${q}@/app/(jobs)/tracker/page${q};\n` +
      `const SPEC = /[${q}'${bt}]([^${q}'${bt}]+)[${q}'${bt}]/g;\nconst p = ${q}x${q};\n` +
      `expect(call.test(${bt}vi.mock(\\n  ${q}\${p}${q},\\n  () => ({}))${bt})).toBe(true);\n`;
    expect(hits(new Map([[join(dir, "t.test.tsx"), fixtureShape]]))).toEqual([]);
    expect(hits(new Map([[join(dir, "u.test.tsx"), fixtureShape + `const root = ${q}@/api${q};\nvi.doMock(${bt}\${root}/jobsApi${bt});\n`]])))
      .toEqual(["src/tests/unit/zzSelfCheck/u.test.tsx: non-literal mock id in a test that loads a rewired consumer"]);
    // a backtick inside a block comment or a regex character class inside ${...} does not swallow the rest of the file
    // (Codex r1): the real runtime-composed mock after it is still reported; a mock call inside ${...} is code too
    const consumerHead = `import { vi } from ${q}vitest${q};\nimport Page from ${q}@/app/(jobs)/tracker/page${q};\nconst id = ${q}@/lib/logger${q};\n`;
    const nonLiteralOf = (name: string) => [`src/tests/unit/zzSelfCheck/${name}: non-literal mock id in a test that loads a rewired consumer`];
    expect(hits(new Map([[join(dir, "w.test.tsx"), consumerHead + `const x = ${bt}\${/* ${bt} */ 0}${bt};\nvi.mock(id);\n`]])))
      .toEqual(nonLiteralOf("w.test.tsx"));
    expect(hits(new Map([[join(dir, "x.test.tsx"), consumerHead + `const x = ${bt}\${${q}a${q}.replace(/[${bt}]/g, ${q}${q})}${bt};\nvi.mock(id);\n`]])))
      .toEqual(nonLiteralOf("x.test.tsx"));
    expect(hits(new Map([[join(dir, "y.test.tsx"), consumerHead + `const x = ${bt}a\${vi.doMock(id)}b${bt};\n`]])))
      .toEqual(nonLiteralOf("y.test.tsx"));
    // Codex r2: a division right after an interpolating template is still a division, so the real mock between is seen
    expect(hits(new Map([[join(dir, "z.test.tsx"), consumerHead + `const foo = 1;\nconst x = ${bt}\${foo}${bt} / vi.mock(id) / 2;\n`]])))
      .toEqual(nonLiteralOf("z.test.tsx"));
    // /code-review: a JSX closing tag and a postfix ++ before a division are not regex starts, so the real mock is still seen
    expect(hits(new Map([[join(dir, "ja.test.tsx"), consumerHead +
      `render(<a>q</a>);const u = ${bt}\${id}/x${bt};\nvi.mock(id);\nconst w = ${bt}k${bt};\n`]]))).toEqual(nonLiteralOf("ja.test.tsx"));
    expect(hits(new Map([[join(dir, "pp.test.tsx"), consumerHead + `let i = 0;\nconst a = i++ / 2; vi.mock(id); const b = 3 / 1;\n`]])))
      .toEqual(nonLiteralOf("pp.test.tsx"));
    // ai-review P2: a JSX self-closing tag after an expression attribute (`<X a={b} />`) is not a regex start - the real mock on
    // the same line is still reported, and the fixture shape after such JSX is still not
    expect(hits(new Map([[join(dir, "jx.test.tsx"), consumerHead +
      `const b = 1;\nrender(<X a={b} />); const s = ${q}/${q}; vi.mock(id);\n`]]))).toEqual(nonLiteralOf("jx.test.tsx"));
    expect(hits(new Map([[join(dir, "jy.test.tsx"), `import { vi } from ${q}vitest${q};\nimport Page from ${q}@/app/(jobs)/tracker/page${q};\n` +
      `const b = 1;\nrender(<X a={b} />);\n` + fixtureShape.split("\n").slice(2).join("\n")]]))).toEqual([]);
    // Codex r5: a statement-level regex literal after a block's '}' is still a regex, so its quote does not hide the real mock
    expect(hits(new Map([[join(dir, "rb.test.tsx"), consumerHead +
      `const ok = true;\nconst s = ${q}x${q};\nif (ok) { void 0; } /${q}/.test(s); vi.mock(id);\n`]]))).toEqual(nonLiteralOf("rb.test.tsx"));
    // Codex r6: a regex whose body starts with '>' (not after a '}') is still a regex, so its quote does not hide the real mock
    expect(hits(new Map([[join(dir, "rg.test.tsx"), consumerHead +
      `const s = ${q}x${q};\nconst r = />'/.test(s); vi.mock(id);\n`]]))).toEqual(nonLiteralOf("rg.test.tsx"));
    expect(hits(new Map([[join(dir, "v.test.tsx"), `import { vi } from ${q}vitest${q};\nimport Page from ${q}@/app/(jobs)/tracker/page${q};\n` +
      `const id = ${q}@/lib/logger${q};\nconst half = 4 / 2; vi.mock(id); const r = half / 1;\n`]])))
      .toEqual(["src/tests/unit/zzSelfCheck/v.test.tsx: non-literal mock id in a test that loads a rewired consumer"]);
    // the consumer loaded through vi.importActual (typed) next to an old-path mock
    expect(hits(new Map([[join(dir, "s.test.tsx"), `import { vi } from ${q}vitest${q};\nvi.mock(${q}${JOBS_API_OLD}${q}, () => ({}));\n` +
      `const t = await vi.importActual<typeof import(${q}x${q})>(${q}@/modules/b2c/jobs/tracker/_components/JobTracker${q});\n`]])))
      .toEqual([`src/tests/unit/zzSelfCheck/s.test.tsx: mocks ${JOBS_API_OLD}`]);
    expect(hits(new Map([[join(dir, "p.test.tsx"), `import { vi } from ${q}vitest${q};\nconst id = ${q}@/lib/logger${q};\n` +
      `vi.mock(id);\nimport x from ${q}@/utils/targetRole${q};\n`]]))).toEqual([]);
    expect(hits(new Map([[join(dir, "r.test.tsx"), `import { vi } from ${q}vitest${q};\n` +
      "vi.mock(`@/lib/logger`);\n" + `import Page from ${q}@/app/(jobs)/tracker/page${q};\n`]]))).toEqual([]);
    const exts = ["js", "jsx", "mjs", "cjs", "mjsx", "cjsx", "ts", "tsx", "mts", "cts", "mtsx", "ctsx"];
    expect(exts.every((e) => CODE_EXT.test(`a.test.${e}`) && TEST_FILE.test(`a.test.${e}`))).toBe(true);
    expect(hits(plant("n.test.mtsx", `import Page from ${q}@/app/(jobs)/tracker/page${q};`, JOBS_API_OLD)))
      .toEqual([`src/tests/unit/zzSelfCheck/n.test.mtsx: mocks ${JOBS_API_OLD}`]);
  });

  it("the import scan sees aliases, deep module paths, re-exports, dynamic and side-effect imports, relative escapes (self-check)", () => {
    const sample = [
      'import x from "@/lib/http";',
      "import { y } from '@/modules/b2c/jobmatch/parserApi';",
      'const z = await import("@/utils/jobIdHelper");',
      `export * from "${oldSpec("utils", "targetRole")}"; import "@/lib/side";`,
    ].join("\n");
    const specs = [...sample.matchAll(SPEC)].map((m) => m[1]);
    expect(specs).toEqual([oldSpec("lib", "http"), "@/modules/b2c/jobmatch/parserApi", oldSpec("utils", "jobIdHelper"), oldSpec("utils", "targetRole"), "@/lib/side"]);
    expect(specs.filter((s) => FRONT_DOOR.test(s))).toEqual([]);
    expect(FRONT_DOOR.test("@/modules/b2c/jobmatch")).toBe(true);
    expect(relative(JOBS_ROOT, resolve(JOBS_ROOT, "tracker/_components", "../../../jobmatch/x")).startsWith("..")).toBe(true);
  });
});
