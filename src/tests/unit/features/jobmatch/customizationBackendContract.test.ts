// ai-review e37fa303 P2 (customization.ts:106): the template keys the customized download writes were checked only
// against this code's own output. This file pins them, and the request body, to the backend contract instead.
//
// Evidence: careerbot-api develop2 at 9c427f9231f6cfd0160cfbb661fb5f0af31a45e4 (read 2026-11-13); the three api files cited
// below are byte-identical at 7d15c4cc952f05174070196b277285ba4d264862 (2026-11-14), the commit the schema fixture
// src/tests/fixtures/parser/__fixtures__/exportResumeRequest.schema.json was generated from.
// - app/api/v1/endpoints/resume_parser.py:1184-1208: PreviewResumeRequest has model_config = ConfigDict(extra="forbid")
//   and the fields template_id, template_json: Optional[Dict[str, Any]], use_original, preserve_template,
//   preserve_exact, use_run_level_formatting; ExportResumeRequest(PreviewResumeRequest) adds
//   format: Literal["pdf", "docx"].
// - resume_parser.py:3653-3681: POST /parser/download/{resume_id} takes ExportResumeRequest and passes
//   json.dumps(payload.template_json) to the GET handler, which uses it as the template ("Priority 0", :3214-3220).
// - app/shared/utils/resume_export/_shared.py:1860-2068 normalize_template reads: layout.margins (:1890, via
//   normalize_margins :1826-1836: a number > 10 is points, otherwise inches), typography.font_family (:1901),
//   typography.line_height clamped to 1.0-1.8 (:1915), typography.user_body_size (:1852-1854 and :1909: used when
//   8 <= size <= 12; typography.body_size is used only for keep_template_sizes templates, :1855-1857),
//   styling.section_spacing (:1921), name_alignment (:1934), name_color (:1935), contact_alignment (:1944),
//   section_heading_alignment (:1964), section_heading_color (:1965), headline_alignment (:2058).
// - app/shared/utils/resume_export/layout_overrides.py: the backend's own Style & Layout writes the same keys
//   (typography.body_size + user_body_size, layout.margins, styling.section_spacing, name / contact /
//   section_heading alignment) with ALIGNMENTS = ("left", "center", "right").
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockHttpClient = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttpClient }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));

import { downloadResumePdf } from "@/modules/candidate-features/resume-core/parserApi";
import {
  ALIGNMENT_OPTIONS,
  COLOR_THEMES,
  DEFAULT_CUSTOMIZATION,
  FONT_SIZE_OPTIONS,
  type ResumeCustomization,
  applyCustomizationToTemplate,
} from "@/modules/b2c/jobmatch/analysis/customization";
import exportResumeRequestSchema from "@/tests/fixtures/parser/__fixtures__/exportResumeRequest.schema.json";

/** ExportResumeRequest fields (extra="forbid": any other key is a 422), from the pydantic-generated schema fixture. */
const EXPORT_RESUME_REQUEST_FIELDS = Object.keys(exportResumeRequestSchema.properties);

/** Template paths normalize_template reads (see the evidence above). layout.margins.* = each side. */
const BACKEND_READ_PATHS = new Set([
  "layout.margins.top", "layout.margins.right", "layout.margins.bottom", "layout.margins.left",
  "typography.font_family", "typography.line_height", "typography.user_body_size", "typography.body_size",
  "styling.section_spacing", "styling.name_alignment", "styling.name_color", "styling.contact_alignment",
  "styling.section_heading_alignment", "styling.section_heading_color", "styling.headline_alignment",
]);

/** For each setting, the backend key(s) that actually change the rendered file. */
const HONOURED_BY_BACKEND: Record<keyof ResumeCustomization, string[]> = {
  fontFamily: ["typography.font_family"],
  // body_size alone is ignored for normal templates: only user_body_size moves the 11pt type scale
  fontSize: ["typography.user_body_size"],
  lineSpacing: ["typography.line_height"],
  accentColor: ["styling.section_heading_color", "styling.name_color"],
  pageMargin: ["layout.margins.top", "layout.margins.right", "layout.margins.bottom", "layout.margins.left"],
  sectionSpacing: ["styling.section_spacing"],
  alignment: ["styling.name_alignment", "styling.contact_alignment", "styling.section_heading_alignment"],
};

const NON_DEFAULT: ResumeCustomization = {
  fontFamily: "georgia", fontSize: "11", lineSpacing: "1.45", accentColor: "#1d4fa8",
  pageMargin: "wide", sectionSpacing: "relaxed", alignment: "center",
};

// A seeded-template shape: margins in points (as DEFAULT_TEMPLATE, _shared.py:1814), spacing in points.
const baseTemplate = () => ({
  template_id: "clean_simple",
  name: "Clean Simple",
  layout: { columns: 1, page_size: "A4", margins: { top: 50, right: 50, bottom: 50, left: 50 } },
  typography: { font_family: "Arial", heading_size: 16, section_heading_size: 11, body_size: 10, line_height: 1.4 },
  styling: { section_dividers: true, section_spacing: 6, item_spacing: 4 },
  sections: { summary: { enabled: true } },
});

/** Leaf paths whose value differs between two objects (added or changed). */
function changedPaths(before: unknown, after: unknown, prefix = ""): string[] {
  if (after && typeof after === "object" && !Array.isArray(after)) {
    const b = (before && typeof before === "object" ? before : {}) as Record<string, unknown>;
    return Object.entries(after as Record<string, unknown>).flatMap(([key, value]) =>
      changedPaths(b[key], value, prefix ? `${prefix}.${key}` : key));
  }
  return JSON.stringify(before) === JSON.stringify(after) ? [] : [prefix];
}

const get = (obj: unknown, dotted: string) =>
  dotted.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);

describe("customized download vs the careerbot-api renderer contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
  });

  it("writes only template keys that normalize_template reads", () => {
    const written = changedPaths(baseTemplate(), applyCustomizationToTemplate(baseTemplate(), NON_DEFAULT));
    expect(written.length).toBeGreaterThan(0);
    expect(written.filter((p) => !BACKEND_READ_PATHS.has(p))).toEqual([]);
  });

  for (const setting of Object.keys(HONOURED_BY_BACKEND) as (keyof ResumeCustomization)[]) {
    it(`"${setting}" reaches a key the renderer honours`, () => {
      const out = applyCustomizationToTemplate(baseTemplate(), { ...DEFAULT_CUSTOMIZATION, [setting]: NON_DEFAULT[setting] });
      const written = changedPaths(baseTemplate(), out);
      for (const key of HONOURED_BY_BACKEND[setting]) expect(written).toContain(key);
    });
  }

  it("every font size option lands in user_body_size within the renderer's 8-12pt range", () => {
    for (const { value } of FONT_SIZE_OPTIONS.filter((o) => o.value)) {
      const size = get(applyCustomizationToTemplate(baseTemplate(), { ...DEFAULT_CUSTOMIZATION, fontSize: value }), "typography.user_body_size");
      expect(typeof size).toBe("number");
      expect(size as number).toBeGreaterThanOrEqual(8);
      expect(size as number).toBeLessThanOrEqual(12);
    }
  });

  it("alignments and colours have the value shapes the renderer uses", () => {
    for (const { value } of ALIGNMENT_OPTIONS.filter((o) => o.value)) {
      const out = applyCustomizationToTemplate(baseTemplate(), { ...DEFAULT_CUSTOMIZATION, alignment: value });
      for (const key of HONOURED_BY_BACKEND.alignment) expect(["left", "center", "right"]).toContain(get(out, key));
    }
    for (const { value } of COLOR_THEMES) {
      const out = applyCustomizationToTemplate(baseTemplate(), { ...DEFAULT_CUSTOMIZATION, accentColor: value });
      expect(get(out, "styling.section_heading_color")).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("scaled margins stay numbers in points (> 10), so normalize_margins still reads them as points", () => {
    for (const pageMargin of ["narrow", "wide"]) {
      const margins = get(applyCustomizationToTemplate(baseTemplate(), { ...DEFAULT_CUSTOMIZATION, pageMargin }), "layout.margins") as Record<string, unknown>;
      for (const side of ["top", "right", "bottom", "left"]) {
        expect(typeof margins[side]).toBe("number");
        expect(margins[side] as number).toBeGreaterThan(10);
      }
    }
  });

  it("the POST body has only ExportResumeRequest fields, template_json as an object", async () => {
    mockHttpClient.post.mockResolvedValueOnce({ data: new Blob(["%PDF"]), headers: {} });
    const templateObject = applyCustomizationToTemplate(baseTemplate(), NON_DEFAULT);

    await downloadResumePdf("r1", undefined, "m1", { format: "pdf", templateObject });

    const body = mockHttpClient.post.mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(body).filter((k) => !EXPORT_RESUME_REQUEST_FIELDS.includes(k))).toEqual([]);
    expect(["pdf", "docx"]).toContain(body.format);
    expect(body.template_json).toEqual(templateObject);
    expect(Array.isArray(body.template_json)).toBe(false);
  });
});
