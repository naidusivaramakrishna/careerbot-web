/**
 * Stage 3 move P2a-1a (AB#2963): 8 helpers moved from src/lib and src/utils to
 * src/modules/foundation/utils. Each old path is a bridge that re-exports the
 * moved file. This test proves, for every file, that the old path exposes
 * exactly the export names the file had before the move, with the very same
 * values (same function identity) as the module front door (index.ts), which
 * re-exports the moved files. It imports the module only through its front
 * door, so it adds no boundary-report finding (W6).
 * Delete together with the bridges in Stage 5.
 */
import { describe, expect, it } from "vitest";

import * as oldApiErrorCode from "@/modules/foundation/utils/apiErrorCode"; // utils/ bridges deleted in Stage 5 D5b (AB#3986): the leaf stands in
import * as oldCsv from "@/modules/foundation/utils/csv"; // the lib/csv bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import * as oldFormatDate from "@/modules/foundation/utils/formatDate";
import * as oldImageUtils from "@/modules/foundation/utils/imageUtils";
import * as oldSanitizeHtml from "@/modules/foundation/utils/sanitizeHtml";
import * as oldSetSafeInnerHTML from "@/modules/foundation/utils/setSafeInnerHTML";
import * as oldValidators from "@/modules/foundation/utils/validators";

import * as foundationUtils from "@/modules/foundation/utils";

type Mod = Record<string, unknown>;

const OLD: Array<[string, Mod]> = [
  ["apiErrorCode", oldApiErrorCode],
  ["csv", oldCsv],
  ["formatDate", oldFormatDate],
  ["imageUtils", oldImageUtils],
  ["sanitizeHtml", oldSanitizeHtml],
  ["setSafeInnerHTML", oldSetSafeInnerHTML],
  ["validators", oldValidators],
];

// Runtime exports of the 8 files at the time of the move (types are erased).
const EXPECTED: Record<string, string[]> = {
  apiErrorCode: ["TARGET_ROLE_REQUIRED", "apiErrorCode"],
  csv: ["parseCsv"],
  dateHelpers: ["toISODate"],
  formatDate: ["formatDateRange"],
  imageUtils: ["FALLBACK_IMAGE", "resolveTemplateImageUrl"],
  sanitizeHtml: ["ALLOWED_TAGS", "SANITIZE_OPTS", "escapeHtml", "sanitizeHtml"],
  setSafeInnerHTML: ["setSafeInnerHTML"],
  validators: ["getSafeExternalUrl", "hasAllowedDocumentExtension", "hasAllowedResumeExtension"],
};

const names = (m: Mod) => Object.keys(m).sort();

const index = foundationUtils as Mod;

describe("foundation/utils bridges (AB#2963)", () => {
  it.each(OLD)("%s: the old path exports exactly the names the file had before the move", (name, oldMod) => {
    expect(names(oldMod)).toEqual(EXPECTED[name]);
  });

  it.each(OLD)("%s: every old-path export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(k in index).toBe(true);
      expect(oldMod[k]).toBe(index[k]);
    }
  });

  it("the front door exposes exactly the exports of the 8 moved files", () => {
    const all = Object.values(EXPECTED).flat().sort();
    expect(names(index)).toEqual(all);
  });
});
