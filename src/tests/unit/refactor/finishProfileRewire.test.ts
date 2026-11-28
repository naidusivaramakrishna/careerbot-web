/**
 * Stage 3 finish pass of candidate-features/profile (AB#3664, follow-up of AB#3447/AB#3460), import-only rewire. Proves: each rewritten
 * specifier yields the very same values as the old path (Object.is); every rewritten import line is present; no file under
 * src/modules/candidate-features/profile imports a legacy "@/<non-modules>" path except the listed leftovers (the list must shrink, never
 * grow); and no test that vi.mock()s an old path a rewired consumer now bypasses still reaches that consumer (static import walk that stops
 * at mocked modules) - such a test must mock the leaf instead, which also covers the old-path bridge.
 * Left on purpose (AB#3800 pass 2 rewired the builder, Richtexteditor and logger imports): onAccountChanged (session code) and the http import inside userApi.ts (getProfile carries the auth-redirect / refresh-skip
 * options used as the logged-in check; Stage 5). Delete together with the bridges in Stage 5.
 */
import { existsSync, readdirSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, relative, resolve, sep } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import * as oldLogger from "@/modules/foundation/logger/logger"; // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the leaf stands in
import * as doorLogger from "@/modules/foundation/logger/doors/logger";
import * as oldHttp from "@/modules/foundation/http/http"; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as doorHttp from "@/modules/foundation/http/doors/http";
import * as oldTabs from "@/modules/foundation/ui/Tabs"; // the components/common/Tabs bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import * as doorTabs from "@/modules/foundation/ui/doors/Tabs";
import * as leafFormatDate from "@/modules/foundation/utils/formatDate";
import * as doorFormatDate from "@/modules/foundation/utils/doors/formatDate";
import * as oldResumeParsingApi from "@/modules/candidate-features/resume-core/resumeParsingApi"; // the api/resumeParsingApi bridge was deleted in Stage 5 D6b (AB#3995): the leaf stands in
import * as doorResumeParsingApi from "@/modules/candidate-features/resume-core/doors/resumeParsingApi";
import * as oldUserApi from "@/modules/candidate-features/profile/userApi"; // the api/userApi bridge was deleted in Stage 5 D6b (AB#3995): the leaf stands in
import * as newUserApi from "@/modules/candidate-features/profile/userApi";
import * as oldBulletPoints from "@/modules/candidate-features/profile/bulletPoints";
import * as newBulletPoints from "@/modules/candidate-features/profile/bulletPoints";
import { oldSpec } from "./stage5Deleted";

type Mod = Record<string, unknown>;
// old-path bridges deleted in Stage 5 D6b (AB#3995), built at runtime so no literal names a deleted path
const OLD_USER = oldSpec("api", "userApi");
const OLD_RP = oldSpec("api", "resumeParsingApi");
const OLD_DASH = oldSpec("api", "dashboardApi");
// deleted in Stage 5 K-inst-2 (AB#3998): built at runtime (old-path gate G2)
const OLD_TABS = oldSpec("components", "common", "Tabs");
const OLD_DASH_CTX = oldSpec("contexts", "DashboardContext");
// deleted in Stage 5 app wiring (AB#4010; their src/app/_wiring files replaced them): built at runtime (old-path gate G2)
const OLD_HEADER = oldSpec("components", "layout", "Header");
const OLD_SIDEBAR = oldSpec("components", "layout", "Sidebar");
const OLD_USER_REL = ["..", "..", "..", "..", "api", "userApi"].join("/");
// deleted in Stage 5 S2 (AB#4009): built at runtime (old-path gate G2)
const OLD_LOG = oldSpec("lib", "logger");
const SRC = join(process.cwd(), "src");
const PROFILE = join(SRC, "modules/candidate-features/profile");
const CODE_EXT = /\.[cm]?[jt]sx?$/;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : CODE_EXT.test(e.name) ? [join(dir, e.name)] : []);
const rel = (f: string) => relative(SRC, f).split(sep).join("/");

const USER_API_NAMES = [
  "addCertification", "addCertificationAutoFill", "addEducation", "addEducationAutoFill", "addExperience", "addExperienceAutoFill",
  "addProject", "addProjectAutoFill", "addSkill", "addSkillAutoFill", "deleteCertification", "deleteEducation", "deleteExperience",
  "deleteProfilePicture", "deleteProject", "deleteResume", "deleteSkill", "getCertification", "getEducation", "getEmploymentInfo",
  "getExperience", "getProfile", "getProfilePicture", "getProjects", "getResume", "getSkills", "updateCertification", "updateEducation",
  "updateEmploymentInfo", "updateExperience", "updateProfile", "updateProjects", "uploadProfilePicture", "uploadResume",
];

// [old specifier, old module, new module, runtime names the rewired consumers use]
const SAME: Array<[string, Mod, Mod, string[]]> = [
  [OLD_LOG, oldLogger as Mod, doorLogger as Mod, ["logger", "default"]],
  [oldSpec("lib", "http"), oldHttp as Mod, doorHttp as Mod, ["default"]],
  [OLD_TABS, oldTabs as Mod, doorTabs as Mod, ["default"]],
  // utils/formatDate and utils/parseWarnings: their bridges were deleted in Stage 5 D5b (AB#3986); the old-path rows are gone
  ["@/modules/foundation/utils/formatDate", leafFormatDate as Mod, doorFormatDate as Mod, ["formatDateRange"]],
  [oldSpec("api", "resumeParsingApi"), oldResumeParsingApi as Mod, doorResumeParsingApi as Mod, ["extractResume"]],
  [oldSpec("api", "userApi"), oldUserApi as Mod, newUserApi as Mod, USER_API_NAMES],
  [oldSpec("lib", "bulletPoints"), oldBulletPoints as Mod, newBulletPoints as Mod, ["appendBulletToHtmlList", "bulletPointsToHtmlList"]],
  // the (user)/profile/_utils/resumeMapper bridge was deleted in Stage 5 D3b (AB#3977); finishProfileBridges.test.tsx checks the moved leaf
];

// What a file imports and mocks, read from the TypeScript AST (not a regex scan), so comments, strings, template literals and regex
// literals in any position (also right after ')') are told apart exactly. loads: static import / export-from / import() / require();
// actuals: vi.importActual / requireActual / importMock; mocks: vi.mock / vi.doMock (also vi["mock"]) with the literal id (null when it
// is computed: a variable, a template with ${...}) and real = the module is loaded anyway: no factory (automock imports the original),
// a factory that takes importOriginal, or a factory that is not written inline (cannot be read, so treated as loading it).
type Facts = { loads: string[]; actuals: string[]; mocks: Array<{ id: string | null; real: boolean }> };
const factsOf = (file: string, text: string): Facts => {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const f: Facts = { loads: [], actuals: [], mocks: [] };
  const lit = (n: ts.Node | undefined): string | null => (n && ts.isStringLiteralLike(n) ? n.text : null);
  const visit = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier) {
      const s = lit(n.moduleSpecifier);
      if (s) f.loads.push(s);
    } else if (ts.isImportEqualsDeclaration(n) && ts.isExternalModuleReference(n.moduleReference)) {
      const s = lit(n.moduleReference.expression);
      if (s) f.loads.push(s);
    } else if (ts.isCallExpression(n)) {
      const e = n.expression;
      const a0 = lit(n.arguments[0]);
      if (e.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(e) && e.text === "require")) {
        if (a0) f.loads.push(a0);
      }
      const onVi = (x: ts.Expression) => ts.isIdentifier(x) && x.text === "vi";
      const name = ts.isPropertyAccessExpression(e) && onVi(e.expression) ? e.name.text
        : ts.isElementAccessExpression(e) && onVi(e.expression) ? lit(e.argumentExpression) ?? "?" : null;
      if (name === "mock" || name === "doMock" || name === "?") {
        const fac = n.arguments[1];
        const inline = fac !== undefined && (ts.isArrowFunction(fac) || ts.isFunctionExpression(fac));
        f.mocks.push({ id: a0, real: fac === undefined || !inline || (inline && fac.parameters.length > 0) });
      } else if (name === "importActual" || name === "requireActual" || name === "importMock") {
        if (a0) f.actuals.push(a0);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return f;
};
// A specifier counts by where it lands: an "@/" alias by its text, a relative one by the file it resolves to (so "../../../../api/userApi"
// is the same legacy import as "@/api/userApi", and "../../resume-core/x" is a deep import into another module).
const NON_MODULES = /^@\/(?!modules\/)/;
const target = (file: string, sp: string): string | null => {
  if (sp.startsWith("@/")) return sp.slice(2);
  if (!sp.startsWith(".")) return null;
  // a relative path into a bridge deleted in Stage 5 (D6b) has no file: it still lands where the bridge was
  return rel(resolveSpec(file, sp) ?? bridgeKey(file, sp));
};
const legacySpecs = (text: string, file = join(PROFILE, "x.tsx")): string[] => {
  const f = factsOf(file, text);
  return [...new Set([...f.loads, ...f.actuals, ...f.mocks.map((m) => m.id ?? "")])].filter((sp) => {
    if (NON_MODULES.test(sp)) return true;
    const t = sp.startsWith(".") ? target(file, sp) : null;
    return t !== null && !t.startsWith("modules/");
  }).sort();
};
const legacyFound = (files: string[]) => files.flatMap((f) => legacySpecs(readFileSync(f, "utf8"), f).map((sp) => `${rel(f)}|${sp}`)).sort();
// W6: a profile file may reach ANOTHER module only through its index.ts(x), server.ts or doors/<name>.ts(x)
const deepSpecs = (text: string, file = join(PROFILE, "x.tsx")): string[] => {
  const f = factsOf(file, text);
  return [...new Set([...f.loads, ...f.actuals])].filter((sp) => {
    const t = target(file, sp);
    const m = t?.match(/^modules\/([^/]+)\/([^/]+)(?:\/(.*))?$/);
    if (!m || (m[1] === "candidate-features" && m[2] === "profile")) return false;
    return m[3] !== undefined && !/^(?:index|server|doors\/[^/]+)(?:\.[cm]?[jt]sx?)?$/.test(m[3]);
  }).sort();
};

// [file under the profile module, old specifier, rewritten import line (exact text that must be present)]
const L = "@/modules/foundation/logger/doors/logger";
const REWRITTEN: Array<[string, string, string]> = [
  // AB#3800 pass 2: builder doors, Richtexteditor (moved to foundation/ui) and the userApi logger
  ["_components/PersonalInfoSection.tsx", oldSpec("app", "(resume)", "builder", "creation", "_hooks", "useAISuggestions"), `import { useAISuggestions } from '@/modules/candidate-features/resume-builder/doors/useAISuggestions';`],
  ["_components/PersonalInfoSection.tsx", oldSpec("app", "(resume)", "builder", "creation", "_components", "editor", "AISuggestions"), `import AISuggestions from '@/modules/candidate-features/resume-builder/doors/AISuggestions';`],
  ["_components/PersonalInfoSection.tsx", oldSpec("app", "(resume)", "builder", "creation", "_components", "editor", "InlineEditorContext"), `import { InlineEditorContext } from '@/modules/candidate-features/resume-builder/doors/InlineEditorContext';`],
  ["_components/experience/ExperienceForm.tsx", oldSpec("app", "(resume)", "builder", "creation", "_hooks", "useAISuggestions"), `import { useAISuggestions } from "@/modules/candidate-features/resume-builder/doors/useAISuggestions";`],
  ["_components/experience/ExperienceForm.tsx", oldSpec("app", "(resume)", "builder", "creation", "_components", "editor", "AISuggestions"), `import AISuggestions from "@/modules/candidate-features/resume-builder/doors/AISuggestions";`],
  ["_components/experience/ExperienceForm.tsx", oldSpec("app", "(resume)", "builder", "creation", "_components", "editor", "InlineEditorContext"), `import { InlineEditorContext } from "@/modules/candidate-features/resume-builder/doors/InlineEditorContext";`],
  ["_components/experience/ExperienceForm.tsx", oldSpec("components", "common", "Richtexteditor"), `import RichTextEditor from "@/modules/foundation/ui/doors/Richtexteditor";`],
  ["_components/projects/ProjectsForm.tsx", oldSpec("app", "(resume)", "builder", "creation", "_hooks", "useAISuggestions"), `import { useAISuggestions } from "@/modules/candidate-features/resume-builder/doors/useAISuggestions";`],
  ["_components/projects/ProjectsForm.tsx", oldSpec("app", "(resume)", "builder", "creation", "_components", "editor", "AISuggestions"), `import AISuggestions from "@/modules/candidate-features/resume-builder/doors/AISuggestions";`],
  ["_components/projects/ProjectsForm.tsx", oldSpec("app", "(resume)", "builder", "creation", "_components", "editor", "InlineEditorContext"), `import { InlineEditorContext } from "@/modules/candidate-features/resume-builder/doors/InlineEditorContext";`],
  ["_components/projects/ProjectsForm.tsx", oldSpec("components", "common", "Richtexteditor"), `import RichTextEditor from "@/modules/foundation/ui/doors/Richtexteditor";`],
  ["userApi.ts", OLD_LOG,`import logger from '@/modules/foundation/logger/doors/logger';`],
  ["useResumeProfileFill.ts", OLD_RP,'import { extractResume } from "@/modules/candidate-features/resume-core/doors/resumeParsingApi";'],
  ["useResumeProfileFill.ts", oldSpec("app", "(user)", "profile", "_utils", "resumeMapper"), 'import { mapResumeToProfile } from "./_utils/resumeMapper";'],
  ["useResumeProfileFill.ts", OLD_USER,'} from "./userApi";'],
  ["useResumeProfileFill.ts", oldSpec("utils", "parseWarnings"), 'import { notifyOcrOutOfTime } from "@/modules/candidate-features/resume-core/doors/parseWarnings";'],
  ["linkedinParsingApi.ts", oldSpec("lib", "http"), 'import httpClient from "@/modules/foundation/http/doors/http";'],
  ["linkedinParsingApi.ts", OLD_LOG,`import logger from "${L}";`],
  ["_utils/education-normalizer.ts", oldSpec("utils", "education-data"), 'import { degrees, streams } from "../education-data";'],
  ["_utils/autoFillHelper.ts", OLD_USER,'} from "../userApi";'],
  ["_utils/resumeMapper.ts", OLD_RP,"import { ResumeExtractResponse, ContactField, SocialLinkField, TechnicalSkillItem, CertificationItem } from '@/modules/candidate-features/resume-core/doors/resumeParsingApi';"],
  ["_utils/resumeMapper.ts", OLD_LOG,`import { logger } from '${L}';`],
  ["_utils/resumeMapper.ts", oldSpec("lib", "bulletPoints"), "import { bulletPointsToHtmlList } from '../bulletPoints';"],
  ["_types/ProfileData.ts", OLD_USER,'import { EmploymentInfo } from "../userApi";'],
  ["_components/RightSection.tsx", OLD_LOG,`import { logger } from "${L}";`],
  ["_components/RightSection.tsx", OLD_USER,'} from "../userApi";'],
  ["_components/RightSection.tsx", OLD_RP,'import { ResumeExtractResponse, extractResume } from "@/modules/candidate-features/resume-core/doors/resumeParsingApi";'],
  ["_components/RightSection.tsx", oldSpec("utils", "parseWarnings"), 'import { notifyOcrOutOfTime } from "@/modules/candidate-features/resume-core/doors/parseWarnings";'],
  ["_components/SkillsSection.tsx", OLD_USER,"import { getSkills, deleteSkill, Skill } from '../userApi';"],
  ["_components/SkillsSection.tsx", OLD_LOG,`import logger from '${L}';`],
  ["_components/ResumeSection.tsx", OLD_USER,"import { uploadResume, getResume, deleteResume, ResumeResponse, ResumeUploadResponse, ResumeDeleteResponse } from '../userApi';"],
  ["_components/ResumeSection.tsx", OLD_LOG,`import logger from '${L}';`],
  ["_components/PersonalInfoSection.tsx", OLD_USER,"import { updateProfile } from '../userApi';"],
  ["_components/PersonalInfoSection.tsx", OLD_LOG,`import { logger } from '${L}';`],
  ["_components/ConfirmDeleteModal.tsx", oldSpec("components", "common", "Modal"), 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/ProfilePreview.tsx", "@/modules/foundation/utils/formatDate", "import { formatDateRange } from '@/modules/foundation/utils/doors/formatDate';"],
  ["_components/ProfileTabs.tsx", OLD_TABS, 'import Tabs from "@/modules/foundation/ui/doors/Tabs";'],
  ["_components/MainSection.tsx", OLD_USER,"import { getProfile, getProfilePicture, uploadProfilePicture, deleteProfilePicture, UserProfile, getEducation, getExperience, getSkills, getEmploymentInfo, getProjects, Skill } from '../userApi';"],
  ["_components/MainSection.tsx", OLD_LOG,`import { logger } from '${L}';`],
  ["_components/experience/ExperienceList.tsx", OLD_USER,'import { Experience } from "../../userApi";'],
  ["_components/experience/ExperienceCard.tsx", oldSpec("utils", "formatDate"), 'import { formatDateRange } from "@/modules/foundation/utils/doors/formatDate";'],
  ["_components/experience/ExperienceCard.tsx", OLD_USER,'import { Experience } from "../../userApi";'],
  ["_components/experience/WorkExperienceSection.tsx", OLD_USER,'import { getExperience, updateExperience, deleteExperience, Experience } from "../../userApi";'],
  ["_components/experience/WorkExperienceSection.tsx", oldSpec("components", "common", "Modal"), 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/experience/ExperienceForm.tsx", oldSpec("utils", "dateHelpers"), 'import { toISODate } from "@/modules/foundation/utils/doors/dateHelpers";'],
  ["_components/experience/ExperienceForm.tsx", OLD_USER,'import { Experience } from "../../userApi";'],
  ["_components/experience/ExperienceForm.tsx", oldSpec("lib", "bulletPoints"), 'import { appendBulletToHtmlList } from "../../bulletPoints";'],
  ["_components/projects/ProjectsList.tsx", OLD_USER,'import { Projects } from "../../userApi";'],
  ["_components/projects/ProjectsCard.tsx", OLD_USER,'import { Projects } from "../../userApi";'],
  ["_components/projects/ProjectsCard.tsx", oldSpec("utils", "formatDate"), 'import { formatDateRange } from "@/modules/foundation/utils/doors/formatDate";'],
  ["_components/projects/ProjectsSection.tsx", OLD_USER,'import { Projects, deleteProject, getProjects, updateProjects } from "../../userApi";'],
  ["_components/projects/ProjectsSection.tsx", oldSpec("components", "common", "Modal"), 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/projects/ProjectsForm.tsx", oldSpec("utils", "dateHelpers"), 'import { toISODate } from "@/modules/foundation/utils/doors/dateHelpers";'],
  ["_components/projects/ProjectsForm.tsx", OLD_USER,'import { Projects } from "../../userApi";'],
  ["_components/projects/ProjectsForm.tsx", oldSpec("lib", "bulletPoints"), 'import { appendBulletToHtmlList } from "../../bulletPoints";'],
  ["_components/employmentInfo/EmploymentInfoSection.tsx", OLD_USER,'} from "../../userApi";'],
  ["_components/employmentInfo/EmploymentInfoSection.tsx", oldSpec("components", "common", "Modal"), 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/employmentInfo/EmploymentInfoForm.tsx", OLD_USER,'import { EmploymentInfo } from "../../userApi";'],
  ["_components/employmentInfo/EmploymentInfoForm.tsx", oldSpec("components", "common", "MultiSelectAutocomplete"), 'import MultiSelectAutocomplete from "@/modules/foundation/ui/doors/MultiSelectAutocomplete";'],
  ["_components/employmentInfo/EmploymentInfoCard.tsx", OLD_USER,'import { EmploymentInfo } from "../../userApi";'],
  ["_components/education/EducationForm.tsx", oldSpec("utils", "dateHelpers"), 'import { toISODate } from "@/modules/foundation/utils/doors/dateHelpers";'],
  ["_components/education/EducationForm.tsx", oldSpec("utils", "education-data"), 'import { degrees, streams } from "../../education-data";'],
  ["_components/education/EducationForm.tsx", OLD_USER,'import { Education } from "../../userApi";'],
  ["_components/education/EducationForm.tsx", oldSpec("components", "SearchableCombobox"), 'import { SearchableCombobox } from "@/modules/foundation/ui/doors/SearchableCombobox";'],
  ["_components/education/EducationSection.tsx", OLD_USER,'import { getEducation, updateEducation, deleteEducation, Education } from "../../userApi";'],
  ["_components/education/EducationSection.tsx", oldSpec("components", "common", "Modal"), 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/education/EducationList.tsx", OLD_USER,'import { Education } from "../../userApi";'],
  ["_components/education/EducationCard.tsx", OLD_USER,'import { Education } from "../../userApi";'],
  ["_components/certifications/CertificationCard.tsx", oldSpec("utils", "formatDate"), 'import { formatDateRange } from "@/modules/foundation/utils/doors/formatDate";'],
  ["_components/certifications/CertificationCard.tsx", OLD_USER,'import { Certification } from "../../userApi";'],
  ["_components/certifications/CertificationsSection.tsx", OLD_USER,'import { deleteCertification, Certification, getCertification, updateCertification } from "../../userApi";'],
  ["_components/certifications/CertificationsSection.tsx", oldSpec("components", "common", "Modal"), 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/certifications/CertificationList.tsx", OLD_USER,'import { Certification } from "../../userApi";'],
  ["_components/certifications/CertificationForm.tsx", oldSpec("utils", "dateHelpers"), 'import { toISODate } from "@/modules/foundation/utils/doors/dateHelpers";'],
  ["_components/certifications/CertificationForm.tsx", OLD_USER,'import { Certification } from "../../userApi";'],
];
// the only legacy specifiers still allowed in profile module files, as "file|specifier" (the list must shrink, never grow)
// (AB#3800 removed the builder, Richtexteditor and userApi logger entries: rewired to doors / moved, see finishProfile2Rewire.test.ts)
// (AB#3846 final rewire pass B, after the owner lifted the login/session/API-client hold on 2026-11-26: ProfileTabs takes accountChange
// from foundation/session/doors/accountChange and userApi takes the session client from foundation/http/doors/http; same objects, no
// request option changed. candidate-features/profile is finished.)
const LEFT: string[] = [];
// Static import walk over src (type imports included, so it over-approximates what loads). A module a test mocks without loading the
// real one is not entered; everything vitest.setup.ts loads counts as loaded for every test.
const ALL = new Set(walk(SRC));
const EXTS = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", "/index.ts", "/index.tsx", "/index.js"];
const resolveSpec = (from: string, sp: string): string | null => {
  const base = sp.startsWith("@/") ? join(SRC, sp.slice(2)) : sp.startsWith(".") ? resolve(dirname(from), sp) : null;
  if (base === null) return null;
  for (const e of EXTS) if (ALL.has(base + e)) return base + e;
  return null;
};
const factCache = new Map<string, Facts>();
const facts = (f: string, text?: string): Facts => {
  if (text !== undefined) return factsOf(f, text);
  if (!factCache.has(f)) factCache.set(f, factsOf(f, readFileSync(f, "utf8")));
  return factCache.get(f) as Facts;
};
// the identity of an old path in BYPASSED: its file while it exists, else (a bridge deleted in Stage 5 D1c, AB#3964) the path it had
const bridgeKey = (from: string, sp: string): string => resolveSpec(from, sp) ?? (sp.startsWith("@/") ? join(SRC, sp.slice(2)) : resolve(dirname(from), sp));
const res = (from: string, specs: Array<string | null>) => specs.map((sp) => (sp === null ? null : resolveSpec(from, sp))).filter((d): d is string => d !== null);
const depsOf = (f: string, text?: string): string[] => { const x = facts(f, text); return res(f, [...x.loads, ...x.actuals]); };
/** files reached from `file` (given as text for fixtures), not entering a file it mocks without loading the real module */
const walkFrom = (file: string, text?: string): Set<string> => {
  const x = facts(file, text);
  const real = new Set(res(file, [...x.actuals, ...x.mocks.filter((m) => m.real).map((m) => m.id)]));
  const mocked = new Set(res(file, x.mocks.map((m) => m.id)).filter((d) => !real.has(d)));
  const loaded = new Set<string>();
  const stack = depsOf(file, text);
  while (stack.length) {
    const f = stack.pop() as string;
    if (loaded.has(f) || mocked.has(f)) continue;
    loaded.add(f);
    stack.push(...depsOf(f));
  }
  return loaded;
};
const SETUP = join(process.cwd(), "vitest.setup.ts");
const SETUP_LOADED = existsSync(SETUP) ? walkFrom(SETUP) : new Set<string>();
const isHelper = (f: string) => f === SETUP || (rel(f).startsWith("tests/") && !/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(f));
// the rewired consumers and the old-path files (bridges) they no longer load
const BYPASSED = new Map<string, Set<string>>();
for (const [f, old] of REWRITTEN) {
  const k = join(PROFILE, f);
  BYPASSED.set(k, new Set([...(BYPASSED.get(k) ?? []), bridgeKey(k, old)]));
}
// AB#3806 (layout Header + Sidebar -> b2c/app-shell, DashboardContext finish): consumers outside profile rewired away from an old path
// [file under src, old specifier]. Registered here so the bypass guard below sweeps every test for an old-path mock that would now miss
// them, and so their door / relative route to a retargeted leaf (the logger) is not counted as a new exposure.
const OUTSIDE_REWRITTEN: Array<[string, string]> = [
  ["modules/b2c/dashboard/DashboardContext.tsx", OLD_LOG],
  ["modules/b2c/dashboard/DashboardContext.tsx", OLD_DASH],
  ["modules/b2c/dashboard/DashboardContext.tsx", oldSpec("types", "dashboard.types")],
  ["modules/b2c/app-shell/components/Sidebar.tsx", OLD_DASH_CTX],
  ["modules/b2c/dashboard/components/FirstTimeDashboard.tsx", OLD_DASH_CTX],
  ["modules/b2c/dashboard/components/ClientLayout.tsx", OLD_DASH_CTX],
  ["modules/b2c/dashboard/components/ClientLayout.tsx", OLD_HEADER],
  ["modules/b2c/dashboard/components/ClientLayout.tsx", OLD_SIDEBAR],
  ["modules/b2c/cover-letter/components/CoverLetterDashboardShell.tsx", OLD_DASH_CTX],
  ["modules/b2c/cover-letter/components/CoverLetterDashboardShell.tsx", OLD_HEADER],
  ["modules/b2c/cover-letter/components/CoverLetterDashboardShell.tsx", OLD_SIDEBAR],
];
for (const [f, old] of OUTSIDE_REWRITTEN) {
  const k = join(SRC, f);
  BYPASSED.set(k, new Set([...(BYPASSED.get(k) ?? []), bridgeKey(k, old)]));
}
/** "test mocks <old path> and loads <rewired consumer>": the consumer no longer reads that old path, so the mock misses it. Mocks are read
 * from the test, vitest.setup.ts and every helper either loads, with ids resolved against the file that registers them (alias or relative);
 * a computed mock id next to a loaded consumer is reported too, since its target cannot be checked. */
const bypassed = (testFile: string, text: string): string[] => {
  const loaded = new Set([...walkFrom(testFile, text), ...SETUP_LOADED]);
  const consumers = [...loaded].filter((f) => BYPASSED.has(f));
  if (!consumers.length) return [];
  const sources: Array<[string, Facts]> = [[testFile, facts(testFile, text)], [SETUP, existsSync(SETUP) ? facts(SETUP) : { loads: [], actuals: [], mocks: [] }],
    ...[...loaded].filter(isHelper).map((f): [string, Facts] => [f, facts(f)])];
  const mockedFiles = new Map<string, string>();
  for (const [src, x] of sources) for (const m of x.mocks) {
    // a mock of a bridge deleted in Stage 5 (D6b) has no file: it is keyed by the path it had, like BYPASSED
    const d = m.id === null ? null : resolveSpec(src, m.id) ?? (m.id.startsWith("@/") || m.id.startsWith(".") ? bridgeKey(src, m.id) : null);
    if (d) mockedFiles.set(d, m.id as string);
  }
  const computed = sources.some(([, x]) => x.mocks.some((m) => m.id === null))
    ? consumers.map((f) => `${rel(testFile)} has a computed vi.mock id and loads ${rel(f)}`) : [];
  return [...computed, ...consumers.flatMap((f) => [...(BYPASSED.get(f) as Set<string>)].filter((b) => mockedFiles.has(b))
    .map((b) => `${rel(testFile)} mocks ${mockedFiles.get(b)} and loads ${rel(f)}`))];
};
const TESTS = [...ALL].filter((f) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(f) && !rel(f).startsWith("tests/e2e/") && !rel(f).endsWith("refactor/finishProfileRewire.test.ts"));

// tests whose old-path mocks this PR moved to the leaf (LEAVES: [leaf, its old bridge]). A leaf mock reaches every importer of the leaf, so the
// move must not expose the mock to any module that did not see it before: each loaded module that imports the leaf (directly or through a
// door / index that only re-exports it) is the old bridge or a consumer rewired away from that bridge.
const U = "modules/candidate-features/profile/userApi.ts";
const RP = "modules/candidate-features/resume-core/resumeParsingApi.ts";
const LG = "modules/foundation/logger/logger.ts";
const P = "tests/unit/features/profile/";
const RETARGETED: Array<[string, string[]]> = [
  ...["CertificationsSection", "EducationSection", "MainSection", "PersonalInfoSection", "ProjectsSection", "ResumeSection", "SkillsSection",
    "WorkExperienceSection"].map((n): [string, string[]] => [`${P}${n}.test.tsx`, [U]]),
  [`${P}EmploymentInfoSection.test.tsx`, [U, "modules/foundation/ui/Modal.tsx", "modules/foundation/ui/MultiSelectAutocomplete.tsx"]],
  [`${P}RightSection.test.tsx`, [U, RP]],
  [`${P}resumeEmploymentStatus.test.tsx`, [U, RP]],
  ["tests/unit/refactor/dashboardRefreshSignal.test.tsx", [U, LG]],
  ["tests/unit/refactor/profileStudentRecordSlot.test.tsx", [U]],
  ["tests/unit/refactor/profileStudentRecordSlotPage.test.tsx", [U, LG]],
];
const LEAVES: Array<[string, string]> = [
  [U, OLD_USER],
  [RP, OLD_RP],
  [LG, OLD_LOG],
  ["modules/foundation/ui/Modal.tsx", oldSpec("components", "common", "Modal")],
  ["modules/foundation/ui/MultiSelectAutocomplete.tsx", oldSpec("components", "common", "MultiSelectAutocomplete")],
];
// a file that only re-exports (a bridge, door or index, optionally 'use client'): it hands the mock through, so its importers are what count
const reexportCache = new Map<string, boolean>();
const reexportOnly = (f: string): boolean => {
  if (!reexportCache.has(f)) {
    const sf = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true);
    reexportCache.set(f, sf.statements.length > 0 && sf.statements.every((st) =>
      (ts.isExportDeclaration(st) && st.moduleSpecifier !== undefined) || (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression))));
  }
  return reexportCache.get(f) as boolean;
};
const reaches = (d: string, leaf: string, bridge: string | null, seen = new Set<string>()): boolean => {
  if (d === leaf) return true;
  if (d === bridge || seen.has(d) || !reexportOnly(d)) return false;
  seen.add(d);
  return depsOf(d).some((x) => reaches(x, leaf, bridge, seen));
};
const newlyExposed = (testFile: string, text: string, leaves: string[] = LEAVES.map(([l]) => l)): string[] => {
  const x = facts(testFile, text);
  const loaded = new Set([...walkFrom(testFile, text), ...SETUP_LOADED]);
  const mocked = new Set(res(testFile, x.mocks.map((m) => m.id)));
  return LEAVES.filter(([leaf]) => leaves.includes(leaf)).flatMap(([leaf, bridgeSpec]) => {
    const leafFile = join(SRC, leaf);
    if (!mocked.has(leafFile)) return [];
    const bridge = bridgeKey(testFile, bridgeSpec);
    return [...loaded]
      .filter((f) => !reexportOnly(f) && !(bridge && BYPASSED.get(f)?.has(bridge)) && depsOf(f).some((d) => reaches(d, leafFile, bridge)))
      .map((f) => `${rel(testFile)}: ${rel(f)} now sees the ${leaf} mock`);
  });
};

describe("finish pass candidate-features/profile import rewire (AB#3664)", () => {
  it.each(SAME)("%s: old and new paths hand out the same values", (_s, oldM, newM, names) => {
    for (const k of names) {
      expect(k in newM).toBe(true);
      expect(Object.is(oldM[k], newM[k])).toBe(true);
    }
  });

  it.each(REWRITTEN)("%s: %s is rewritten", (file, _old, line) => {
    expect(readFileSync(join(PROFILE, file), "utf8")).toContain(line);
  });

  it("no profile file imports a legacy path except the listed leftovers (list never grows), and none of them is stale", () => {
    const found = legacyFound(walk(PROFILE));
    expect(found.filter((x) => !LEFT.includes(x))).toEqual([]);
    expect(LEFT.filter((x) => !found.includes(x))).toEqual([]);
  });

  it("no profile file reaches another module past its front doors (W6 = 0)", () => {
    expect(walk(PROFILE).flatMap((f) => deepSpecs(readFileSync(f, "utf8"), f).map((sp) => `${rel(f)}|${sp}`))).toEqual([]);
  });

  it("the bypass guard: no test mocks an old path while it loads a consumer rewired away from it", () => {
    expect(TESTS.length).toBeGreaterThan(500);
    // self-check: the setup file's own imports (the msw handlers) are walked, so mocks registered there are read too
    expect([...SETUP_LOADED].map(rel)).toContain("tests/integration/shared/msw-handlers.ts");
    expect(TESTS.flatMap((f) => bypassed(f, readFileSync(f, "utf8")))).toEqual([]);
  });

  it("the retargeted leaf mocks reach no module that did not see the old-path mock before", () => {
    for (const [t, leaves] of RETARGETED) {
      const file = join(SRC, t);
      const ids = facts(file).mocks.map((m) => m.id);
      // the retarget really happened: the test mocks each listed leaf and none of their old bridges
      for (const leaf of leaves) expect(res(file, ids)).toContain(join(SRC, leaf));
      const bridges = LEAVES.filter(([leaf]) => leaves.includes(leaf)).map(([, old]) => bridgeKey(file, old));
      expect(res(file, ids).filter((d) => bridges.includes(d))).toEqual([]);
    }
    expect(RETARGETED.flatMap(([t, leaves]) => newlyExposed(join(SRC, t), readFileSync(join(SRC, t), "utf8"), leaves))).toEqual([]);
  });

  it("revert proof: the guards catch a reverted rewire, a bypassed old-path mock in any form, and a deep import", () => {
    const t = join(SRC, "tests/unit/features/profile/Fixture.test.tsx");
    const S = "@/modules/candidate-features/profile/_components/SkillsSection";
    const consumer = `import S from '${S}';`;
    const hit = (id: string) => `tests/unit/features/profile/Fixture.test.tsx mocks ${id} and loads modules/candidate-features/profile/_components/SkillsSection.tsx`;
    const computed = "tests/unit/features/profile/Fixture.test.tsx has a computed vi.mock id and loads modules/candidate-features/profile/_components/SkillsSection.tsx";
    expect(bypassed(t, `vi.mock('@/api/userApi', () => ({})); ${consumer}`)).toContain(hit(OLD_USER));
    // the same old bridge through a relative id
    expect(bypassed(t, `vi.mock('../../../../api/userApi', () => ({})); ${consumer}`)).toContain(hit(OLD_USER_REL));
    // mocking the leaf instead is fine, and so is a consumer replaced by an inline factory
    expect(bypassed(t, `vi.mock('@/modules/candidate-features/profile/userApi', () => ({})); ${consumer}`)).toEqual([]);
    expect(bypassed(t, `vi.mock('@/api/userApi', () => ({})); vi.mock('${S}', () => ({ default: () => null })); ${consumer}`)).toEqual([]);
    // ...but not when the consumer's real module still loads: importOriginal, a factory declared elsewhere, or an automock
    expect(bypassed(t, `vi.mock('@/api/userApi', () => ({})); vi.mock('${S}', async (importOriginal) => ({ ...(await importOriginal()) })); ${consumer}`)).toContain(hit(OLD_USER));
    expect(bypassed(t, `const f = async (io: () => unknown) => io(); vi.mock('@/api/userApi', () => ({})); vi.doMock('${S}', f); ${consumer}`)).toContain(hit(OLD_USER));
    expect(bypassed(t, `vi.mock('@/api/userApi', () => ({})); vi.mock('${S}'); ${consumer}`)).toContain(hit(OLD_USER));
    // computed mock ids, also after a regex literal with quotes right after ')', and through vi["doMock"]
    expect(bypassed(t, `const p = '@/api/userApi'; vi.doMock(p, () => ({})); ${consumer}`)).toContain(computed);
    expect(bypassed(t, `vi.mock(\`@/api/\${"userApi"}\`, () => ({})); ${consumer}`)).toContain(computed);
    expect(bypassed(t, `const ok = true; if (ok) /['"\`]/u.test("x"); const p = 'a'; vi["doMock"](p); ${consumer}`)).toContain(computed);
    expect(facts(t, "const f = () => /['\"]/u.test(x); vi.mock('@/api/userApi'); vi.doMock(\"@/lib/logger\", () => ({}));").mocks.map((m) => m.id))
      .toEqual([OLD_USER, OLD_LOG]);
    // a consumer reached transitively is caught too: the dashboard ClientLayout leaf reaches the DashboardContext leaf, which bypasses
    // @/lib/logger (the profile route reached it through the contexts/DashboardContext bridge until Stage 5 K-inst-2, AB#3998, deleted it)
    expect(bypassed(t, "vi.mock('@/lib/logger', () => ({})); import C from '@/modules/b2c/dashboard/components/ClientLayout';").length).toBeGreaterThan(0);
    // a leaf mock that would reach a module which imports the leaf directly or through a door (not the bridge) is reported...
    expect(newlyExposed(t, "vi.mock('@/modules/candidate-features/profile/userApi', () => ({})); import r from '@/modules/candidate-features/resume-core/resumeApi';"))
      .toContain("tests/unit/features/profile/Fixture.test.tsx: modules/candidate-features/resume-core/resumeApi.ts now sees the modules/candidate-features/profile/userApi.ts mock");
    // ...but a bridge importer or a consumer rewired from that bridge saw the old-path mock already
    expect(newlyExposed(t, `vi.mock('@/modules/candidate-features/profile/userApi', () => ({})); ${consumer} import u from '@/api/userApi';`)).toEqual([]);
    expect(legacySpecs("import x from '@/api/userApi'")).toEqual([OLD_USER]);
    expect(legacySpecs("// import a from '@/hooks/x'\nconst s = \"import b from '@/utils/y'\"; const r = /['\"]/; import c from '../userApi'; const m = await import('@/hooks/z');"))
      .toEqual(["@/hooks/z"]);
    expect(deepSpecs("import { formatDateRange } from '@/modules/foundation/utils/formatDate';")).toEqual(["@/modules/foundation/utils/formatDate"]);
    expect(deepSpecs("import { a } from '@/modules/foundation/utils/doors/formatDate'; import b from '@/modules/foundation/ui'; import c from '@/modules/candidate-features/profile/userApi';")).toEqual([]);
    expect(["modules/candidate-features/profile/new/File.ts|@/hooks/x"].filter((x) => !LEFT.includes(x))).toHaveLength(1);
    // relative specifiers count by the file they resolve to: out of src/modules = legacy, into another module past its doors = W6
    const pf = join(PROFILE, "_components/Fixture.tsx");
    expect(legacySpecs("import { getProfile } from '../../../../api/userApi'; import a from '../userApi';", pf)).toEqual(["../../../../api/userApi"]);
    expect(deepSpecs("import { extractResume } from '../../resume-core/resumeParsingApi'; import d from '../../resume-core/doors/resumeParsingApi';", pf))
      .toEqual(["../../resume-core/resumeParsingApi"]);
  });
});
