/**
 * Stage 3 finish pass of candidate-features/profile (AB#3664, follow-up of AB#3447/AB#3460), import-only rewire. Proves: each rewritten
 * specifier yields the very same values as the old path (Object.is); every rewritten import line is present; no file under
 * src/modules/candidate-features/profile imports a legacy "@/<non-modules>" path except the listed leftovers (the list must shrink, never
 * grow); and no test that vi.mock()s an old path a rewired consumer now bypasses still reaches that consumer (static import walk that stops
 * at mocked modules) - such a test must mock the leaf instead, which also covers the old-path bridge.
 * Left on purpose: the '@/app/(resume)/builder/...' imports (another agent moves those files), the unmoved Richtexteditor component,
 * onAccountChanged (session code) and the http/logger imports inside userApi.ts (getProfile carries the auth-redirect / refresh-skip
 * options used as the logged-in check; Stage 5). Delete together with the bridges in Stage 5.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldLogger from "@/lib/logger";
import * as doorLogger from "@/modules/foundation/logger/doors/logger";
import * as oldHttp from "@/lib/http";
import * as doorHttp from "@/modules/foundation/http/doors/http";
import * as oldModal from "@/components/common/Modal";
import * as doorModal from "@/modules/foundation/ui/doors/Modal";
import * as oldTabs from "@/components/common/Tabs";
import * as doorTabs from "@/modules/foundation/ui/doors/Tabs";
import * as oldMulti from "@/components/common/MultiSelectAutocomplete";
import * as doorMulti from "@/modules/foundation/ui/doors/MultiSelectAutocomplete";
import * as oldCombobox from "@/components/SearchableCombobox";
import * as doorCombobox from "@/modules/foundation/ui/doors/SearchableCombobox";
import * as oldDateHelpers from "@/utils/dateHelpers";
import * as doorDateHelpers from "@/modules/foundation/utils/doors/dateHelpers";
import * as oldFormatDate from "@/utils/formatDate";
import * as leafFormatDate from "@/modules/foundation/utils/formatDate";
import * as doorFormatDate from "@/modules/foundation/utils/doors/formatDate";
import * as oldParseWarnings from "@/utils/parseWarnings";
import * as doorParseWarnings from "@/modules/candidate-features/resume-core/doors/parseWarnings";
import * as oldResumeParsingApi from "@/api/resumeParsingApi";
import * as doorResumeParsingApi from "@/modules/candidate-features/resume-core/doors/resumeParsingApi";
import * as oldUserApi from "@/api/userApi";
import * as newUserApi from "@/modules/candidate-features/profile/userApi";
import * as oldEducationData from "@/utils/education-data";
import * as newEducationData from "@/modules/candidate-features/profile/education-data";
import * as oldBulletPoints from "@/lib/bulletPoints";
import * as newBulletPoints from "@/modules/candidate-features/profile/bulletPoints";
import * as oldResumeMapper from "@/app/(user)/profile/_utils/resumeMapper";
import * as newResumeMapper from "@/modules/candidate-features/profile/_utils/resumeMapper";

type Mod = Record<string, unknown>;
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
  ["@/lib/logger", oldLogger as Mod, doorLogger as Mod, ["logger", "default"]],
  ["@/lib/http", oldHttp as Mod, doorHttp as Mod, ["default"]],
  ["@/components/common/Modal", oldModal as Mod, doorModal as Mod, ["default"]],
  ["@/components/common/Tabs", oldTabs as Mod, doorTabs as Mod, ["default"]],
  ["@/components/common/MultiSelectAutocomplete", oldMulti as Mod, doorMulti as Mod, ["default"]],
  ["@/components/SearchableCombobox", oldCombobox as Mod, doorCombobox as Mod, ["SearchableCombobox"]],
  ["@/utils/dateHelpers", oldDateHelpers as Mod, doorDateHelpers as Mod, ["toISODate"]],
  ["@/utils/formatDate", oldFormatDate as Mod, doorFormatDate as Mod, ["formatDateRange"]],
  ["@/modules/foundation/utils/formatDate", leafFormatDate as Mod, doorFormatDate as Mod, ["formatDateRange"]],
  ["@/utils/parseWarnings", oldParseWarnings as Mod, doorParseWarnings as Mod, ["notifyOcrOutOfTime"]],
  ["@/api/resumeParsingApi", oldResumeParsingApi as Mod, doorResumeParsingApi as Mod, ["extractResume"]],
  ["@/api/userApi", oldUserApi as Mod, newUserApi as Mod, USER_API_NAMES],
  ["@/utils/education-data", oldEducationData as Mod, newEducationData as Mod, ["degrees", "streams"]],
  ["@/lib/bulletPoints", oldBulletPoints as Mod, newBulletPoints as Mod, ["appendBulletToHtmlList", "bulletPointsToHtmlList"]],
  ["@/app/(user)/profile/_utils/resumeMapper", oldResumeMapper as Mod, newResumeMapper as Mod, ["mapResumeToProfile"]],
];

// Small lexical scan (finishAdminRewire.test.ts's, plus regex literals): comments are dropped and every string / template literal becomes a placeholder
// token "S<n>" (its text kept in `lits`), so a "//" or "/*" inside a string cannot swallow real code and import-shaped text inside a
// literal is never read as code.
const scanInto = (text: string, lits: string[]): string => {
  let code = "";
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "/") { while (i < text.length && text[i] !== "\n") i++; continue; }
    if (c === "/" && text[i + 1] === "*") { const e = text.indexOf("*/", i + 2); i = e < 0 ? text.length : e + 2; code += " "; continue; }
    // a regex literal (where an expression can start) becomes /R/, so a quote inside it (e.g. /['"`]/ in a guard's own scanner) cannot
    // put the string pairing out of step and expose fixture text as code (AB#3504 lesson). Limit: a regex right after ')' reads as a division.
    if (c === "/" && /(?:^|[(,=:[!&|?{};]|\breturn)\s*$/.test(code.slice(-12))) {
      let j = i + 1;
      let inClass = false;
      while (j < text.length && text[j] !== "\n" && (inClass || text[j] !== "/")) {
        if (text[j] === "\\") j += 1;
        else if (text[j] === "[") inClass = true;
        else if (text[j] === "]") inClass = false;
        j += 1;
      }
      if (text[j] === "/") {
        j += 1;
        while (j < text.length && /[a-z]/i.test(text[j])) j += 1;
        code += "/R/";
        i = j;
        continue;
      }
    }
    if (c === "'" || c === '"' || c === "`") {
      let j = i + 1;
      const exprs: string[] = [];
      while (j < text.length && text[j] !== c) {
        if (c === "`" && text[j] === "$" && text[j + 1] === "{") {
          // template expression: scan it as code too (balanced braces; nested strings are skipped as units)
          let depth = 1;
          let k = j + 2;
          while (k < text.length && depth > 0) {
            const d = text[k];
            if (d === "'" || d === '"' || d === "`") { k++; while (k < text.length && text[k] !== d) k += text[k] === "\\" ? 2 : 1; }
            else if (d === "/" && text[k + 1] === "*") { const e = text.indexOf("*/", k + 2); k = e < 0 ? text.length : e + 1; }
            else if (d === "/" && text[k + 1] === "/") { while (k < text.length && text[k] !== "\n") k++; }
            else if (d === "{") depth++;
            else if (d === "}") depth--;
            k++;
          }
          exprs.push(text.slice(j + 2, k - 1));
          j = k;
        } else j += text[j] === "\\" ? 2 : 1;
      }
      lits.push(text.slice(i + 1, j));
      code += `"S${lits.length - 1}"` + exprs.map((e) => `;${scanInto(e, lits)};`).join("");
      i = j + 1;
      continue;
    }
    code += c;
    i++;
  }
  return code;
};
const scan = (text: string): { code: string; lits: string[] } => {
  const lits: string[] = [];
  return { code: scanInto(text, lits), lits };
};
const LIT = '"S(\\d+)"';
const LOADS = [
  new RegExp(`\\bfrom\\s*${LIT}`, "g"),
  new RegExp(`(?:^|[;{}\\s])import\\s*${LIT}`, "g"),
  new RegExp(`\\bimport\\s*\\(\\s*${LIT}`, "g"),
  new RegExp(`\\brequire\\s*\\(\\s*${LIT}`, "g"),
];
const ACTUALS = [new RegExp(`\\bvi\\s*\\.\\s*(?:importActual|requireActual)\\s*(?:<[^>]*>)?\\s*\\(\\s*${LIT}`, "g")];
const MOCKS = [new RegExp(`\\bvi\\s*\\.\\s*(?:mock|doMock)\\s*(?:<[^>]*>)?\\s*\\(\\s*${LIT}`, "g")];
// a mock factory that takes a parameter (Vitest's importOriginal) loads the real module as well, like vi.importActual
const ORIGINALS = [new RegExp(
  `\\bvi\\s*\\.\\s*(?:mock|doMock)\\s*(?:<[^>]*>)?\\s*\\(\\s*${LIT}\\s*,\\s*(?:async\\s*)?(?:\\(\\s*[A-Za-z_$]|[A-Za-z_$][\\w$]*\\s*=>|function\\s*[\\w$]*\\s*\\(\\s*[A-Za-z_$])`, "g")];
// a vi.mock / vi.doMock whose module id is not a plain literal (a variable, or a template with \${...}, which the scanner turns into
// "S<n>";<expr>;): which path it mocks cannot be read
const computedMocks = (text: string): number =>
  [...scan(text).code.matchAll(/\bvi\s*\.\s*(?:mock|doMock)\s*(?:<[^>]*>)?\s*\(\s*(?:"S\d+"(;)?)?/g)]
    .filter((m) => !m[0].includes('"S') || m[1] === ";").length;
const specsOf = (text: string, res: RegExp[]): string[] => {
  const { code, lits } = scan(text);
  return [...new Set(res.flatMap((re) => [...code.matchAll(re)].map((m) => lits[Number(m[1])])))].sort();
};
const NON_MODULES = /^@\/(?!modules\/)/;
const legacySpecs = (text: string): string[] => specsOf(text, [...LOADS, ...ACTUALS, ...MOCKS]).filter((sp) => NON_MODULES.test(sp));
const legacyFound = (files: string[]) => files.flatMap((f) => legacySpecs(readFileSync(f, "utf8")).map((sp) => `${rel(f)}|${sp}`)).sort();
// W6: a profile file may reach ANOTHER module only through its index.ts(x), server.ts or doors/<name>.ts(x)
const deepSpecs = (text: string): string[] =>
  specsOf(text, [...LOADS, ...ACTUALS]).filter((sp) => {
    const m = sp.match(/^@\/modules\/([^/]+)\/([^/]+)(?:\/(.*))?$/);
    if (!m || (m[1] === "candidate-features" && m[2] === "profile")) return false;
    return m[3] !== undefined && !/^(?:index|server|doors\/[^/]+)(?:\.[cm]?[jt]sx?)?$/.test(m[3]);
  });

// [file under the profile module, old specifier, rewritten import line (exact text that must be present)]
const L = "@/modules/foundation/logger/doors/logger";
const REWRITTEN: Array<[string, string, string]> = [
  ["useResumeProfileFill.ts", "@/api/resumeParsingApi", 'import { extractResume } from "@/modules/candidate-features/resume-core/doors/resumeParsingApi";'],
  ["useResumeProfileFill.ts", "@/app/(user)/profile/_utils/resumeMapper", 'import { mapResumeToProfile } from "./_utils/resumeMapper";'],
  ["useResumeProfileFill.ts", "@/api/userApi", '} from "./userApi";'],
  ["useResumeProfileFill.ts", "@/utils/parseWarnings", 'import { notifyOcrOutOfTime } from "@/modules/candidate-features/resume-core/doors/parseWarnings";'],
  ["linkedinParsingApi.ts", "@/lib/http", 'import httpClient from "@/modules/foundation/http/doors/http";'],
  ["linkedinParsingApi.ts", "@/lib/logger", `import logger from "${L}";`],
  ["_utils/education-normalizer.ts", "@/utils/education-data", 'import { degrees, streams } from "../education-data";'],
  ["_utils/autoFillHelper.ts", "@/api/userApi", '} from "../userApi";'],
  ["_utils/resumeMapper.ts", "@/api/resumeParsingApi", "import { ResumeExtractResponse, ContactField, SocialLinkField, TechnicalSkillItem, CertificationItem } from '@/modules/candidate-features/resume-core/doors/resumeParsingApi';"],
  ["_utils/resumeMapper.ts", "@/lib/logger", `import { logger } from '${L}';`],
  ["_utils/resumeMapper.ts", "@/lib/bulletPoints", "import { bulletPointsToHtmlList } from '../bulletPoints';"],
  ["_types/ProfileData.ts", "@/api/userApi", 'import { EmploymentInfo } from "../userApi";'],
  ["_components/RightSection.tsx", "@/lib/logger", `import { logger } from "${L}";`],
  ["_components/RightSection.tsx", "@/api/userApi", '} from "../userApi";'],
  ["_components/RightSection.tsx", "@/api/resumeParsingApi", 'import { ResumeExtractResponse, extractResume } from "@/modules/candidate-features/resume-core/doors/resumeParsingApi";'],
  ["_components/RightSection.tsx", "@/utils/parseWarnings", 'import { notifyOcrOutOfTime } from "@/modules/candidate-features/resume-core/doors/parseWarnings";'],
  ["_components/SkillsSection.tsx", "@/api/userApi", "import { getSkills, deleteSkill, Skill } from '../userApi';"],
  ["_components/SkillsSection.tsx", "@/lib/logger", `import logger from '${L}';`],
  ["_components/ResumeSection.tsx", "@/api/userApi", "import { uploadResume, getResume, deleteResume, ResumeResponse, ResumeUploadResponse, ResumeDeleteResponse } from '../userApi';"],
  ["_components/ResumeSection.tsx", "@/lib/logger", `import logger from '${L}';`],
  ["_components/PersonalInfoSection.tsx", "@/api/userApi", "import { updateProfile } from '../userApi';"],
  ["_components/PersonalInfoSection.tsx", "@/lib/logger", `import { logger } from '${L}';`],
  ["_components/ConfirmDeleteModal.tsx", "@/components/common/Modal", 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/ProfilePreview.tsx", "@/modules/foundation/utils/formatDate", "import { formatDateRange } from '@/modules/foundation/utils/doors/formatDate';"],
  ["_components/ProfileTabs.tsx", "@/components/common/Tabs", 'import Tabs from "@/modules/foundation/ui/doors/Tabs";'],
  ["_components/MainSection.tsx", "@/api/userApi", "import { getProfile, getProfilePicture, uploadProfilePicture, deleteProfilePicture, UserProfile, getEducation, getExperience, getSkills, getEmploymentInfo, getProjects, Skill } from '../userApi';"],
  ["_components/MainSection.tsx", "@/lib/logger", `import { logger } from '${L}';`],
  ["_components/experience/ExperienceList.tsx", "@/api/userApi", 'import { Experience } from "../../userApi";'],
  ["_components/experience/ExperienceCard.tsx", "@/utils/formatDate", 'import { formatDateRange } from "@/modules/foundation/utils/doors/formatDate";'],
  ["_components/experience/ExperienceCard.tsx", "@/api/userApi", 'import { Experience } from "../../userApi";'],
  ["_components/experience/WorkExperienceSection.tsx", "@/api/userApi", 'import { getExperience, updateExperience, deleteExperience, Experience } from "../../userApi";'],
  ["_components/experience/WorkExperienceSection.tsx", "@/components/common/Modal", 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/experience/ExperienceForm.tsx", "@/utils/dateHelpers", 'import { toISODate } from "@/modules/foundation/utils/doors/dateHelpers";'],
  ["_components/experience/ExperienceForm.tsx", "@/api/userApi", 'import { Experience } from "../../userApi";'],
  ["_components/experience/ExperienceForm.tsx", "@/lib/bulletPoints", 'import { appendBulletToHtmlList } from "../../bulletPoints";'],
  ["_components/projects/ProjectsList.tsx", "@/api/userApi", 'import { Projects } from "../../userApi";'],
  ["_components/projects/ProjectsCard.tsx", "@/api/userApi", 'import { Projects } from "../../userApi";'],
  ["_components/projects/ProjectsCard.tsx", "@/utils/formatDate", 'import { formatDateRange } from "@/modules/foundation/utils/doors/formatDate";'],
  ["_components/projects/ProjectsSection.tsx", "@/api/userApi", 'import { Projects, deleteProject, getProjects, updateProjects } from "../../userApi";'],
  ["_components/projects/ProjectsSection.tsx", "@/components/common/Modal", 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/projects/ProjectsForm.tsx", "@/utils/dateHelpers", 'import { toISODate } from "@/modules/foundation/utils/doors/dateHelpers";'],
  ["_components/projects/ProjectsForm.tsx", "@/api/userApi", 'import { Projects } from "../../userApi";'],
  ["_components/projects/ProjectsForm.tsx", "@/lib/bulletPoints", 'import { appendBulletToHtmlList } from "../../bulletPoints";'],
  ["_components/employmentInfo/EmploymentInfoSection.tsx", "@/api/userApi", '} from "../../userApi";'],
  ["_components/employmentInfo/EmploymentInfoSection.tsx", "@/components/common/Modal", 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/employmentInfo/EmploymentInfoForm.tsx", "@/api/userApi", 'import { EmploymentInfo } from "../../userApi";'],
  ["_components/employmentInfo/EmploymentInfoForm.tsx", "@/components/common/MultiSelectAutocomplete", 'import MultiSelectAutocomplete from "@/modules/foundation/ui/doors/MultiSelectAutocomplete";'],
  ["_components/employmentInfo/EmploymentInfoCard.tsx", "@/api/userApi", 'import { EmploymentInfo } from "../../userApi";'],
  ["_components/education/EducationForm.tsx", "@/utils/dateHelpers", 'import { toISODate } from "@/modules/foundation/utils/doors/dateHelpers";'],
  ["_components/education/EducationForm.tsx", "@/utils/education-data", 'import { degrees, streams } from "../../education-data";'],
  ["_components/education/EducationForm.tsx", "@/api/userApi", 'import { Education } from "../../userApi";'],
  ["_components/education/EducationForm.tsx", "@/components/SearchableCombobox", 'import { SearchableCombobox } from "@/modules/foundation/ui/doors/SearchableCombobox";'],
  ["_components/education/EducationSection.tsx", "@/api/userApi", 'import { getEducation, updateEducation, deleteEducation, Education } from "../../userApi";'],
  ["_components/education/EducationSection.tsx", "@/components/common/Modal", 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/education/EducationList.tsx", "@/api/userApi", 'import { Education } from "../../userApi";'],
  ["_components/education/EducationCard.tsx", "@/api/userApi", 'import { Education } from "../../userApi";'],
  ["_components/certifications/CertificationCard.tsx", "@/utils/formatDate", 'import { formatDateRange } from "@/modules/foundation/utils/doors/formatDate";'],
  ["_components/certifications/CertificationCard.tsx", "@/api/userApi", 'import { Certification } from "../../userApi";'],
  ["_components/certifications/CertificationsSection.tsx", "@/api/userApi", 'import { deleteCertification, Certification, getCertification, updateCertification } from "../../userApi";'],
  ["_components/certifications/CertificationsSection.tsx", "@/components/common/Modal", 'import Modal from "@/modules/foundation/ui/doors/Modal";'],
  ["_components/certifications/CertificationList.tsx", "@/api/userApi", 'import { Certification } from "../../userApi";'],
  ["_components/certifications/CertificationForm.tsx", "@/utils/dateHelpers", 'import { toISODate } from "@/modules/foundation/utils/doors/dateHelpers";'],
  ["_components/certifications/CertificationForm.tsx", "@/api/userApi", 'import { Certification } from "../../userApi";'],
];
// the rewired consumers and the old paths they no longer load (derived from REWRITTEN)
const BYPASSED = new Map<string, Set<string>>();
for (const [f, old] of REWRITTEN) {
  const k = `modules/candidate-features/profile/${f}`;
  BYPASSED.set(k, new Set([...(BYPASSED.get(k) ?? []), old]));
}
const OLD_PATHS = new Set(REWRITTEN.map(([, old]) => old));

// the only legacy specifiers still allowed in profile module files, as "file|specifier" (the list must shrink, never grow)
const B = "@/app/(resume)/builder/creation";
const LEFT = [
  // resume-builder files another agent is moving right now
  ...["_components/PersonalInfoSection.tsx", "_components/experience/ExperienceForm.tsx", "_components/projects/ProjectsForm.tsx"].flatMap((f) => [
    `modules/candidate-features/profile/${f}|${B}/_hooks/useAISuggestions`,
    `modules/candidate-features/profile/${f}|${B}/_components/editor/AISuggestions`,
    `modules/candidate-features/profile/${f}|${B}/_components/editor/InlineEditorContext`,
  ]),
  // unmoved component (its only importers are these two forms): needs its own move PR
  "modules/candidate-features/profile/_components/experience/ExperienceForm.tsx|@/components/common/Richtexteditor",
  "modules/candidate-features/profile/_components/projects/ProjectsForm.tsx|@/components/common/Richtexteditor",
  // session code (owner: Stage 5)
  "modules/candidate-features/profile/_components/ProfileTabs.tsx|@/lib/accountChange",
  // getProfile carries the auth-redirect / refresh-skip options (X-Skip-Auth-Redirect): auth-adjacent, Stage 5
  "modules/candidate-features/profile/userApi.ts|@/lib/http",
  "modules/candidate-features/profile/userApi.ts|@/lib/logger",
].sort();

// Static import walk over src (type imports included, so it over-approximates what loads). A module a test vi.mock()s is not
// loaded unless the test also asks for its actual version, so the walk does not enter it.
const ALL = new Set(walk(SRC));
const EXTS = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", "/index.ts", "/index.tsx", "/index.js"];
const resolveSpec = (from: string, sp: string): string | null => {
  const base = sp.startsWith("@/") ? join(SRC, sp.slice(2)) : sp.startsWith(".") ? resolve(dirname(from), sp) : null;
  if (base === null) return null;
  for (const e of EXTS) if (ALL.has(base + e)) return base + e;
  return null;
};
const textCache = new Map<string, string>();
const read = (f: string): string => {
  if (!textCache.has(f)) textCache.set(f, readFileSync(f, "utf8"));
  return textCache.get(f) as string;
};
const depCache = new Map<string, string[]>();
const depsOf = (f: string, text?: string): string[] => {
  if (text === undefined && depCache.has(f)) return depCache.get(f) as string[];
  const ds = specsOf(text ?? read(f), [...LOADS, ...ACTUALS]).map((sp) => resolveSpec(f, sp)).filter((d): d is string => d !== null);
  if (text === undefined) depCache.set(f, ds);
  return ds;
};
const resolved = (testFile: string, specs: string[]) => new Set(specs.map((sp) => resolveSpec(testFile, sp)).filter((d): d is string => d !== null));
/** files a test loads: reached from it, not entering a mocked file unless the test asks for its actual version */
const loadedBy = (testFile: string, text: string, mocks: string[]): Set<string> => {
  const mocked = resolved(testFile, mocks);
  const actual = resolved(testFile, specsOf(text, [...ACTUALS, ...ORIGINALS]));
  const loaded = new Set<string>();
  const stack = depsOf(testFile, text);
  while (stack.length) {
    const f = stack.pop() as string;
    if (loaded.has(f) || (mocked.has(f) && !actual.has(f))) continue;
    loaded.add(f);
    stack.push(...depsOf(f));
  }
  return loaded;
};
// mocks registered outside the test file: the setup file and test helpers it loads (src/tests/**, not *.test.*)
const SETUP = join(process.cwd(), "vitest.setup.ts");
const SETUP_TEXT = existsSync(SETUP) ? readFileSync(SETUP, "utf8") : "";
const isHelper = (f: string) => rel(f).startsWith("tests/") && !/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(f);
/** "test mocks <old path> and loads <rewired consumer>": the consumer no longer reads that old path, so the mock misses it. A computed mock
 * id (not a plain literal) next to a loaded consumer is reported too, since its target cannot be checked. */
const bypassed = (testFile: string, text: string): string[] => {
  const loaded = loadedBy(testFile, text, specsOf(text, MOCKS));
  const consumers = [...loaded].filter((f) => BYPASSED.has(rel(f)));
  if (!consumers.length) return [];
  const sources = [text, SETUP_TEXT, ...[...loaded].filter(isHelper).map(read)];
  const old = [...new Set(sources.flatMap((t) => specsOf(t, MOCKS)))].filter((sp) => OLD_PATHS.has(sp));
  const computed = sources.some((t) => computedMocks(t) > 0)
    ? consumers.map((f) => `${rel(testFile)} has a computed vi.mock id and loads ${rel(f)}`) : [];
  return [...computed, ...consumers.flatMap((f) =>
    old.filter((sp) => BYPASSED.get(rel(f))?.has(sp)).map((sp) => `${rel(testFile)} mocks ${sp} and loads ${rel(f)}`))];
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
  ["modules/candidate-features/profile/userApi.ts", "@/api/userApi"],
  ["modules/candidate-features/resume-core/resumeParsingApi.ts", "@/api/resumeParsingApi"],
  ["modules/foundation/logger/logger.ts", "@/lib/logger"],
  ["modules/foundation/ui/Modal.tsx", "@/components/common/Modal"],
  ["modules/foundation/ui/MultiSelectAutocomplete.tsx", "@/components/common/MultiSelectAutocomplete"],
];
// a file that only re-exports (a bridge, door or index): it hands the mock through, so its importers are what count
const reexportOnly = (f: string): boolean =>
  scan(read(f)).code.split(";").map((x) => x.trim()).filter(Boolean)
    .every((st) => /^"S\d+"$/.test(st) || /^export\b[\s\S]*\bfrom\s*"S\d+"$/.test(st));
const reaches = (d: string, leaf: string, bridge: string | null, seen = new Set<string>()): boolean => {
  if (d === leaf) return true;
  if (d === bridge || seen.has(d) || !reexportOnly(d)) return false;
  seen.add(d);
  return depsOf(d).some((x) => reaches(x, leaf, bridge, seen));
};
const newlyExposed = (testFile: string, text: string, leaves: string[] = LEAVES.map(([l]) => l)): string[] => {
  const mocks = specsOf(text, MOCKS);
  const loaded = loadedBy(testFile, text, mocks);
  return LEAVES.filter(([leaf]) => leaves.includes(leaf)).flatMap(([leaf, bridgeSpec]) => {
    const leafFile = join(SRC, leaf);
    if (!resolved(testFile, mocks).has(leafFile)) return [];
    const bridge = resolveSpec(testFile, bridgeSpec);
    return [...loaded]
      .filter((f) => !reexportOnly(f) && !BYPASSED.get(rel(f))?.has(bridgeSpec) && depsOf(f).some((d) => reaches(d, leafFile, bridge)))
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
    expect(walk(PROFILE).flatMap((f) => deepSpecs(readFileSync(f, "utf8")).map((sp) => `${rel(f)}|${sp}`))).toEqual([]);
  });

  it("the bypass guard: no test mocks an old path while it loads a consumer rewired away from it", () => {
    expect(TESTS.length).toBeGreaterThan(500);
    expect(TESTS.flatMap((f) => bypassed(f, read(f)))).toEqual([]);
  });

  it("the retargeted leaf mocks reach no module that did not see the old-path mock before", () => {
    for (const [t, leaves] of RETARGETED) {
      const text = read(join(SRC, t));
      // the retarget really happened: the test mocks each listed leaf and none of their old bridges
      for (const leaf of leaves) expect(resolved(join(SRC, t), specsOf(text, MOCKS)).has(join(SRC, leaf))).toBe(true);
      expect(specsOf(text, MOCKS).filter((sp) => LEAVES.some(([leaf, old]) => old === sp && leaves.includes(leaf)))).toEqual([]);
    }
    expect(RETARGETED.flatMap(([t, leaves]) => newlyExposed(join(SRC, t), read(join(SRC, t)), leaves))).toEqual([]);
  });

  it("revert proof: the guards catch a reverted rewire, a mock of a bypassed old path and a deep import", () => {
    const t = join(SRC, "tests/unit/features/profile/Fixture.test.tsx");
    const consumer = "import S from '@/modules/candidate-features/profile/_components/SkillsSection';";
    expect(bypassed(t, `vi.mock('@/api/userApi', () => ({})); ${consumer}`)).toContain(
      "tests/unit/features/profile/Fixture.test.tsx mocks @/api/userApi and loads modules/candidate-features/profile/_components/SkillsSection.tsx");
    expect(bypassed(t, `vi.mock('@/modules/candidate-features/profile/userApi', () => ({})); ${consumer}`)).toEqual([]);
    expect(bypassed(t, `vi.mock('@/api/userApi', () => ({})); vi.mock('@/modules/candidate-features/profile/_components/SkillsSection'); ${consumer}`)).toEqual([]);
    // ...unless its factory pulls the real module back in (importOriginal), or the mock id is computed
    const S = "@/modules/candidate-features/profile/_components/SkillsSection";
    expect(bypassed(t, `vi.mock('@/api/userApi', () => ({})); vi.mock('${S}', async (importOriginal) => ({ ...(await importOriginal()) })); ${consumer}`)).toContain(
      "tests/unit/features/profile/Fixture.test.tsx mocks @/api/userApi and loads modules/candidate-features/profile/_components/SkillsSection.tsx");
    expect(bypassed(t, `const p = '@/api/userApi'; vi.doMock(p, () => ({})); ${consumer}`)).toContain(
      "tests/unit/features/profile/Fixture.test.tsx has a computed vi.mock id and loads modules/candidate-features/profile/_components/SkillsSection.tsx");
    expect(bypassed(t, `vi.mock(\`@/api/\${"userApi"}\`, () => ({})); ${consumer}`).some((x) => x.includes("computed vi.mock id"))).toBe(true);
    expect(computedMocks("vi.mock('@/api/userApi'); vi.doMock(\"@/lib/logger\", () => ({}));")).toBe(0);
    // a quote inside a regex literal does not expose fixture text in a later template as code
    expect(computedMocks("const R = /['\"`]x/g; const f = `vi.mock(\\n  \"${p}\")`; const g = 'it';")).toBe(0);
    expect(legacySpecs("const R = /['\"]/; import a from '@/hooks/x';")).toEqual(["@/hooks/x"]);
    // a consumer reached transitively through the profile route is caught too
    expect(bypassed(t, "vi.mock('@/lib/logger', () => ({})); import P from '@/app/(user)/profile/page';").length).toBeGreaterThan(0);
    // a leaf mock that would reach a module which imports the leaf directly (not through the bridge) is reported
    expect(newlyExposed(t, "vi.mock('@/modules/candidate-features/profile/userApi', () => ({})); import r from '@/modules/candidate-features/resume-core/resumeApi';"))
      .toContain("tests/unit/features/profile/Fixture.test.tsx: modules/candidate-features/resume-core/resumeApi.ts now sees the modules/candidate-features/profile/userApi.ts mock");
    // ...but a bridge importer or a rewired consumer saw the old-path mock already, so it does not count
    expect(newlyExposed(t, "vi.mock('@/modules/candidate-features/profile/userApi', () => ({})); import S from '@/modules/candidate-features/profile/_components/SkillsSection'; import u from '@/api/userApi';")).toEqual([]);
    expect(legacySpecs("import x from '@/api/userApi'")).toEqual(["@/api/userApi"]);
    expect(legacySpecs("// import a from '@/hooks/x'\nconst s = \"import b from '@/utils/y'\"; import c from '../userApi';")).toEqual([]);
    expect(deepSpecs("import { formatDateRange } from '@/modules/foundation/utils/formatDate';")).toEqual(["@/modules/foundation/utils/formatDate"]);
    expect(deepSpecs("import { a } from '@/modules/foundation/utils/doors/formatDate'; import b from '@/modules/foundation/ui'; import c from '@/modules/candidate-features/profile/userApi';")).toEqual([]);
    expect(["modules/candidate-features/profile/new/File.ts|@/hooks/x"].filter((x) => !LEFT.includes(x))).toHaveLength(1);
  });
});
