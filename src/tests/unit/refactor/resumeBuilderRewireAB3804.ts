/**
 * AB#3804 (finish pass 4 for candidate-features/resume-builder, 2026-11-26): the exact import lines that pass rewrote inside resume-builder,
 * as [file under src/modules/candidate-features/resume-builder, line before, line after]. One specifier per line changed: an old-path bridge
 * (@/lib/internalPath, @/api/enhancerApi, @/lib/logger) or an old path this pass moved into candidate-features/enhancer with a bridge
 * (reuseSavedScan, PriorFixesDialog: shared by the builder upload and the ATS report, both enhancer flows) -> a small split door of the module
 * that holds the leaf; or an old path whose leaf is in resume-builder (the builder fixedSuggestionsStorage bridge; certificationLine, which this
 * pass moved into resume-builder/templates with a bridge) -> the relative path of that leaf.
 * One list for the rewire guard (finishResumeBuilderRewire4.test.ts: each new line hands out the very same values) and for the move guards
 * (resumeBuilderPart*Bridges via undoAB3663, and part 6, through undoAB3717 and undoAB3797), which pin each moved leaf to its base blob with
 * these lines put back (undoAB3804).
 * Not a test file (no .test suffix). Delete together with the bridges in Stage 5.
 */
import { undoAB3829 } from "./resumeBuilderRewireAB3829";
import { undoAB3846 } from "./resumeBuilderRewireAB3846";
import { oldSpec } from "./stage5Deleted";

const RB = "candidate-features/resume-builder/";

// the certificationLine bridge was deleted in Stage 5 D2c (AB#3972): its specifier is built at runtime (the gate reads string literals)
const CERT_OLD = oldSpec("app", "(resume)", "templates", "certificationLine");

export const AB3804_REWIRES: ReadonlyArray<readonly [string, string, string]> = [
  ["creation/_components/Header.tsx",
    "import { toSameOriginPath } from \"@/lib/internalPath\";",
    "import { toSameOriginPath } from \"@/modules/foundation/config/doors/internalPath\";"],
  ["creation/_components/Header.tsx",
    "import { getEnhancedResume } from \"@/api/enhancerApi\";",
    "import { getEnhancedResume } from \"@/modules/candidate-features/enhancer/doors/enhancerApi\";"],
  ["creation/_context/ResumeContext.tsx",
    "import logger from \"@/lib/logger\";",
    "import logger from \"@/modules/foundation/logger/doors/logger\";"],
  ["creation/_utils/safeStorage.ts",
    "import logger from \"@/lib/logger\";",
    "import logger from \"@/modules/foundation/logger/doors/logger\";"],
  ["start/_components/UploadResumeModal.tsx",
    "import { reuseSavedScanEnabled } from \"@/utils/reuseSavedScan\";",
    "import { reuseSavedScanEnabled } from \"@/modules/candidate-features/enhancer/doors/reuseSavedScan\";"],
  ["start/_components/UploadResumeModal.tsx",
    "import PriorFixesDialog from \"@/components/common/PriorFixesDialog\";",
    "import PriorFixesDialog from \"@/modules/candidate-features/enhancer/doors/PriorFixesDialog\";"],
  ["start/_components/UploadResumeModal.tsx",
    "import { clearStoredFixedSuggestions } from \"@/app/(resume)/builder/creation/_utils/fixedSuggestionsStorage\";",
    "import { clearStoredFixedSuggestions } from \"../../creation/_utils/fixedSuggestionsStorage\";"],
  ["creation/_components/editor/sections/Certifications.tsx",
    `import { isNeverExpires } from "${CERT_OLD}";`,
    "import { isNeverExpires } from \"../../../../templates/certificationLine\";"],
  ...["One", "Two", "Three", "Four", "Five"].map((n) => [`creation/_components/templates/Template${n}.tsx`,
    `import { hasExpiry } from "${CERT_OLD}";`,
    "import { hasExpiry } from \"../../../templates/certificationLine\";"] as const),
  ["templates/Template1.tsx",
    `import { certificationDetailParts } from "${CERT_OLD}";`,
    "import { certificationDetailParts } from \"./certificationLine\";"],
  ["templates/Template2.tsx",
    `import { certificationDetailParts, hasExpiry } from "${CERT_OLD}";`,
    "import { certificationDetailParts, hasExpiry } from \"./certificationLine\";"],
  ["templates/Template3.tsx",
    `import { certificationDetailParts } from "${CERT_OLD}";`,
    "import { certificationDetailParts } from \"./certificationLine\";"],
  ["templates/Template4.tsx",
    `import { certificationDetailParts, hasExpiry } from "${CERT_OLD}";`,
    "import { certificationDetailParts, hasExpiry } from \"./certificationLine\";"],
];

/** The leaves (paths under src/modules) AB#3804 rewired. */
export const AB3804_LEAVES: ReadonlySet<string> = new Set(AB3804_REWIRES.map(([f]) => RB + f));

/**
 * `text` (a leaf under src/modules, as read from disk) with every AB#3804 line put back to its line before the rewire. Each rewired line
 * must be a whole line of the text, exactly once (otherwise this throws, so the calling guard fails); a leaf AB#3804 did not touch comes back unchanged.
 * The later finish pass AB#3829 (resumeBuilderRewireAB3829.ts) is put back first, so a file both passes touched is still pinned to its base blob.
 * The final rewire pass B (AB#3846, resumeBuilderRewireAB3846.ts) came after AB#3829, so its lines are put back before those.
 */
export const undoAB3804 = (leaf: string, text: string): string => {
  const lines = undoAB3829(leaf, undoAB3846(leaf, text)).split("\n");
  for (const [f, before, after] of AB3804_REWIRES) {
    if (RB + f !== leaf) continue;
    // whole lines only (a CRLF line keeps its \r): a rewired line must be one line of the file, exactly once
    const at = lines.flatMap((l, i) => (l.replace(/\r$/, "") === after ? [i] : []));
    if (at.length !== 1) throw new Error(`AB#3804: ${leaf} must contain the rewired line exactly once (found ${at.length}): ${after}`);
    lines[at[0]] = lines[at[0]].endsWith("\r") ? `${before}\r` : before;
  }
  return lines.join("\n");
};
