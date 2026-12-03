import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("resume_id=src-1"),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ enhanceResume: vi.fn(), getEnhancedResume: vi.fn() }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_utils/fixedSuggestionsStorage", () => ({
  clearStoredFixedSuggestions: vi.fn(),
  clearStoredFixedText: vi.fn(),
}));

import { getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import ATSLoginReportPage from "@/app/(resume)/atslogin/report/page";
import { buildAtsReport } from "@/modules/candidate-features/ats/login/report/atsReportModel";

/**
 * A saved record refreshes a stored scan report. One rule for every keyword and check field the report reads: a field
 * the record holds under any of its names (even as an empty list) is the record's answer and the scan's value of it goes,
 * under every name and wherever the scan kept it; a field the record does not hold keeps the scan's value.
 */
type Rec = Record<string, unknown>;
type Output = "formatChecks" | "matchedKeywords" | "missingKeywords";
const CHECK_KEYS = ["format_issues", "parsing_issues", "format_checks", "parsing_checks", "ats_checks", "document_checks", "format_analysis", "parsing_analysis"];
const MATCHED_KEYS = ["matched_keywords", "present_keywords", "keywords_present", "strength_keywords", "found_keywords"];
const MISSING_KEYS = ["missing_keywords", "keywords_missing", "missing_skills", "keyword_gaps", "missing_terms"];
// read only inside a scan envelope such as the display
const DISPLAY_ALIASES: Array<[string, Output]> = [
  ["matched", "matchedKeywords"], ["present", "matchedKeywords"], ["found", "matchedKeywords"], ["present_terms", "matchedKeywords"],
  ["missing", "missingKeywords"], ["gaps", "missingKeywords"], ["absent_keywords", "missingKeywords"],
];
const FIELDS: Array<[string, Output, boolean]> = [
  ...CHECK_KEYS.map((key): [string, Output, boolean] => [key, "formatChecks", true]),
  ...MATCHED_KEYS.map((key): [string, Output, boolean] => [key, "matchedKeywords", true]),
  ...MISSING_KEYS.map((key): [string, Output, boolean] => [key, "missingKeywords", true]),
  ...DISPLAY_ALIASES.map(([key, output]): [string, Output, boolean] => [key, output, false]),
];
type ScanAt = "display" | "enhancer display" | "top level";
type RecordState = "absent" | "empty" | "non-empty";

const display = (score: number, extra: Rec = {}) => ({
  score, sections: [{ name: "Contact", score_pct: 80, weighted_pts: 5.6, max_pts: 7, is_not_applicable: false }], ...extra,
});
const scanReport = (key: string, at: ScanAt) => {
  const field = { [key]: [`Scan ${key}`] };
  return {
    resume_id: "src-1", target_role: "Software Developer", enhanced_resume_id: "enh-1", enhanced_resume: {},
    ...(at === "display" ? { ats_display: display(60, field) }
      : at === "enhancer display" ? { enhancer_state: { ats_display: display(60, field) } }
        : { ats_display: display(60), ...field }),
  };
};

/** Refresh the stored scan with the record, and return the report the page now holds. */
async function refresh(scan: Rec, record: Rec) {
  window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scan));
  vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", applied_fixes: [], enhanced_data: {}, ...record } as never);
  const { unmount } = render(<ATSLoginReportPage />);
  await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").ats_display?.score).toBe(75));
  const stored = JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}") as Rec;
  unmount();
  return buildAtsReport(stored)!;
}
const values = (report: NonNullable<ReturnType<typeof buildAtsReport>>, output: Output) =>
  output === "formatChecks" ? report.formatChecks.map((check) => check.label) : report[output];

describe("a saved record that refreshes the report: per-field precedence", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.mocked(getEnhancedResume).mockReset();
  });

  const recordValue = (key: string, state: RecordState) => (state === "absent" ? {} : { [key]: state === "empty" ? [] : [`Record ${key}`] });
  const expected = (key: string, state: RecordState) => (state === "absent" ? [`Scan ${key}`] : state === "empty" ? [] : [`Record ${key}`]);

  // The record's value in its display (where the API keeps it), against the scan's in each place the report reads it from.
  const matrix = FIELDS.flatMap(([key, output, topLevel]) => (["display", "enhancer display", ...(topLevel ? ["top level"] : [])] as ScanAt[])
    .flatMap((at) => (["absent", "empty", "non-empty"] as RecordState[]).map((state): [string, ScanAt, RecordState, Output] => [key, at, state, output])));
  it.each(matrix)("%s: scan's in its %s, record's %s", async (key, at, state, output) => {
    const report = await refresh(scanReport(key, at), { enhancer_state: { ats_display: display(75, recordValue(key, state)) } });
    expect(values(report, output)).toEqual(expected(key, state));
  });

  // The record may hold the field on itself rather than in its display: the same rule.
  it.each(FIELDS.filter(([key, , topLevel]) => topLevel && key !== "format_analysis" && key !== "parsing_analysis")
    .flatMap(([key, output]) => (["empty", "non-empty"] as RecordState[]).map((state): [string, RecordState, Output] => [key, state, output])))(
    "%s on the record itself (%s) wins over the scan's display", async (key, state, output) => {
      const report = await refresh(scanReport(key, "enhancer display"), { enhancer_state: { ats_display: display(75) }, ...recordValue(key, state) });
      expect(values(report, output)).toEqual(expected(key, state));
    });

  // The names the report reads as one field: the record holding one of them holds the field.
  const GROUPS: Array<[string[], Output]> = [
    [CHECK_KEYS, "formatChecks"],
    [[...MATCHED_KEYS, ...DISPLAY_ALIASES.filter(([, output]) => output === "matchedKeywords").map(([key]) => key)], "matchedKeywords"],
    [[...MISSING_KEYS, ...DISPLAY_ALIASES.filter(([, output]) => output === "missingKeywords").map(([key]) => key)], "missingKeywords"],
  ];
  it.each(GROUPS.flatMap(([names, output]) => names.flatMap((recordKey) => names.filter((scanKey) => scanKey !== recordKey && (recordKey === names[0] || scanKey === names[0]))
    .flatMap((scanKey) => (["empty", "non-empty"] as RecordState[]).map((state): [string, RecordState, string, Output] => [recordKey, state, scanKey, output])))))(
    "the record's %s (%s) also replaces the scan's %s", async (recordKey, state, scanKey, output) => {
      const report = await refresh(scanReport(scanKey, "display"), { enhancer_state: { ats_display: display(75, recordValue(recordKey, state)) } });
      expect(values(report, output)).toEqual(expected(recordKey, state));
    });

  it("a keyword list nested in one of the scan's envelopes goes too", async () => {
    const scan = { ...scanReport("matched_keywords", "display"), ats_display: display(60, { keyword_analysis: { matched_keywords: ["Angular"] } }),
      enhancement_report: { keywords: { missing_keywords: ["Docker"] } } };
    const report = await refresh(scan, { enhancer_state: { ats_display: display(75, { matched_keywords: ["React"], missing_keywords: [] }) } });
    expect(report.matchedKeywords).toEqual(["React"]);
    expect(report.missingKeywords).toEqual([]);
  });

  it("a keyword list in the record's own envelope holds the field", async () => {
    const report = await refresh(scanReport("missing_keywords", "enhancer display"),
      { enhancer_state: { ats_display: display(75, { keyword_analysis: { missing_keywords: [] } }) } });
    expect(report.missingKeywords).toEqual([]);
  });

  it("the role: the record's detected_role replaces the scan's role_focus", async () => {
    const scan = { ...scanReport("role_focus", "display"), ats_display: display(60, { role_focus: "Scan role" }) };
    const report = await refresh(scan, { enhancer_state: { ats_display: display(75, { detected_role: "Record role" }) } });
    expect(report.roleFocus).toBe("Record role");
  });

  it("a short alias on the record's top level is not read by the report, so the scan's stays", async () => {
    const report = await refresh(scanReport("matched", "display"), { enhancer_state: { ats_display: display(75) }, matched: ["Record matched"] });
    expect(report.matchedKeywords).toEqual(["Scan matched"]);
  });

  it("an empty check list on the record is its answer: the scan's parser analysis is no fallback for it", async () => {
    const scan = { ...scanReport("format_issues", "display"), enhancer_state: { resume_json: { format_analysis: { formatting: { issues: ["Old parser issue"] } } } } };
    const report = await refresh(scan, { enhancer_state: { ats_display: display(75, { format_issues: [] }) } });
    expect(report.formatChecks).toEqual([]);
  });

  it("the record's check list is taken from whichever of its places holds a list", async () => {
    const report = await refresh(scanReport("format_analysis", "top level"), {
      format_analysis: { formatting: { issues: [] } }, enhancer_state: { ats_display: display(75), format_analysis: { checks: ["Record check"] } },
    });
    expect(values(report, "formatChecks")).toEqual(["Record check"]);
  });

  it("a record display without a score: the scan's display is still shown, without the fields the record holds", async () => {
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scanReport("missing_keywords", "display")));
    vi.mocked(getEnhancedResume).mockResolvedValue({
      id: "enh-1", original_resume_id: "src-1", applied_fixes: [], enhanced_data: {}, ats_display: { sections: [] }, missing_keywords: [],
    } as never);
    const { unmount } = render(<ATSLoginReportPage />);
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").ats_display?.missing_keywords).toEqual([]));
    const report = buildAtsReport(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}"))!;
    unmount();
    expect(report.score).toBe(60);
    expect(report.missingKeywords).toEqual([]);
  });

  // What the report falls back on when a list is empty follows the same rule.
  it("an empty missing list on the record: the scan's required keywords do not work Docker out as missing again", async () => {
    const scan = { ...scanReport("missing_keywords", "display"),
      ats_display: display(60, { required_keywords: ["Docker", "React"], matched_keywords: ["React"], missing_keywords: ["Docker"] }) };
    const report = await refresh(scan, { enhancer_state: { ats_display: display(75, { missing_keywords: [] }) } });
    expect(report.missingKeywords).toEqual([]);
    expect(report.matchedKeywords).toEqual(["React"]);                 // the scan's present keywords stay: the record has none
  });

  it.each([
    ["an empty present list on the record: the scan's recognised skills are not shown instead", {}, []],
    ["the record's own recognised skills are", { technical_skills: ["Go"] }, ["Go"]],
  ])("%s", async (_label, enhancedData, want) => {
    const scan = { ...scanReport("matched_keywords", "display"), enhancer_state: { resume_json: { technical_skills: ["Kubernetes"] } } };
    const report = await refresh(scan, { enhanced_data: enhancedData, enhancer_state: { ats_display: display(75, { matched_keywords: [] }) } });
    expect(report.matchedKeywords).toEqual(want);
  });

  it.each([
    ["has none", {}],
    ["is an empty object", { format_analysis: {} }],
  ])("the scan's top-level parser analysis is shown when the record's %s", async (_label, enhancedData) => {
    const scan = { ...scanReport("format_issues", "top level"), format_issues: undefined, format_analysis: { formatting: { issues: ["Scan parser issue"] } } };
    const report = await refresh(scan, { enhanced_data: enhancedData, enhancer_state: { ats_display: display(75) } });
    expect(values(report, "formatChecks")).toEqual(["Scan parser issue"]);
  });

  it.each([
    ["ats_score", (scan: Rec) => ({ ...scan, ats_score: { final_score: 60, missing_keywords: ["Docker"] } })],
    ["ats_breakdown", (scan: Rec) => ({ ...scan, ats_breakdown: { missing_keywords: ["Docker"] } })],
    ["enhancer_state.ats_breakdown", (scan: Rec) => ({ ...scan, enhancer_state: { ats_breakdown: { missing_keywords: ["Docker"] } } })],
  ])("the scan's %s envelope loses a field the record holds", async (_label, withEnvelope) => {
    const report = await refresh(withEnvelope(scanReport("missing_keywords", "display")), { enhancer_state: { ats_display: display(75, { missing_keywords: [] }) } });
    expect(report.missingKeywords).toEqual([]);
  });

  it("a list in the record's own ats_score holds the field", async () => {
    const report = await refresh(scanReport("missing_keywords", "display"),
      { ats_score: { final_score: 75, missing_keywords: [] }, enhancer_state: { ats_display: display(75) } });
    expect(report.missingKeywords).toEqual([]);
  });

  it.each([
    ["top level", { format_analysis: { formatting: { issues: ["Current parser issue"] } }, enhancer_state: { ats_display: display(75) } }],
    ["display", { enhancer_state: { ats_display: display(75, { format_analysis: { formatting: { issues: ["Current parser issue"] } } }) } }],
  ])("a parser analysis on the record's %s answers the checks", async (_label, record) => {
    const report = await refresh(scanReport("format_issues", "display"), record);
    expect(values(report, "formatChecks")).toEqual(["Current parser issue"]);
  });

  it("an analysis object on the record's display without a list keeps its own fields next to the scan's list", async () => {
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify({ ...scanReport("parsing_analysis", "display"),
      ats_display: display(60, { parsing_analysis: { score: 60, checks: ["Scan check"] } }) }));
    vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", applied_fixes: [], enhanced_data: {},
      enhancer_state: { ats_display: display(75, { parsing_analysis: { score: 75 } }) } } as never);
    const { unmount } = render(<ATSLoginReportPage />);
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").ats_display?.score).toBe(75));
    const stored = JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}");
    unmount();
    expect(stored.ats_display.parsing_analysis).toEqual({ score: 75 });       // the scan's list is kept as the report reads it
    expect(values(buildAtsReport(stored)!, "formatChecks")).toEqual(["Scan check"]);
  });

  // The report reads a keyword name anywhere in the display (a fix row too), so the scan's goes from there as well.
  it("a record display without a score keeps the scan's sections and fixes, without the fields the record holds", async () => {
    const fix = { id: "skills_missing", fix_type: "manual", impact: "high", rank: 1, penalty_pts: 2, reason: "Add skills", missing: ["Docker"] };
    const scan = { ...scanReport("missing_keywords", "display"),
      ats_display: display(60, { missing_keywords: ["Docker"], sections: [{ name: "Skills", score_pct: 50, weighted_pts: 5, max_pts: 10, is_not_applicable: false, fixes: [fix] }] }) };
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scan));
    vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", applied_fixes: [], enhanced_data: {}, missing_keywords: [] } as never);
    const { unmount } = render(<ATSLoginReportPage />);
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").ats_display?.missing_keywords).toEqual([]));
    const stored = JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}");
    unmount();
    expect(stored.ats_display.sections[0].fixes[0]).toEqual({ ...fix, missing: undefined });
    expect(buildAtsReport(stored)!.missingKeywords).toEqual([]);
  });

  it("a list nested anywhere in the scan's envelopes goes (as deep as the report reads them)", async () => {
    const scan = { ...scanReport("missing_keywords", "display"), ats_score: { final_score: 60, keyword_match: { missing_keywords: ["Docker"] } },
      ats_display: display(60, { keyword_analysis: { groups: [{ items: [{ missing_keywords: ["Kafka"] }] }] } }) };
    const report = await refresh(scan, { enhancer_state: { ats_display: display(75, { missing_keywords: [] }) } });
    expect(report.missingKeywords).toEqual([]);
  });

  it("the record's required keywords answer the missing ones too: the scan's missing list goes", async () => {
    const report = await refresh(scanReport("missing_keywords", "display"),
      { enhancer_state: { ats_display: display(75, { required_keywords: ["React"], matched_keywords: ["React"] }) } });
    expect(report.missingKeywords).toEqual([]);
    expect(report.matchedKeywords).toEqual(["React"]);
  });

  it("a count under a keyword name on the record is no answer: the scan's list stays", async () => {
    const report = await refresh(scanReport("found_keywords", "display"),
      { ats_score: { final_score: 75, breakdown: { keywords: { found: 5, missing: 0 } } }, enhancer_state: { ats_display: display(75) } });
    expect(report.matchedKeywords).toEqual(["Scan found_keywords"]);
  });

  // The record as the API types it: enhancement_report.details.gaps holds more than keyword lists.
  it.each([
    ["no keyword list", { experience_gaps: ["No cloud role"] }, ["Scan missing_keywords"]],
    ["an empty keyword list", { experience_gaps: ["No cloud role"], missing_keywords: [] }, []],
  ])("the record's enhancement_report gaps with %s", async (_label, gaps, want) => {
    const report = await refresh(scanReport("missing_keywords", "display"), {
      enhancer_state: { ats_display: display(75) }, enhancement_report: { summary: "Improved", details: { gaps, validation_results: {} } },
    });
    expect(report.missingKeywords).toEqual(want);
  });

  // An envelope is a container of fields: the record having one keeps the scan's fields the record does not hold.
  it.each([
    ["enhancement_report", { enhancement_report: { summary: "Scan", details: { gaps: { missing_keywords: ["Docker"] } } } },
      { enhancement_report: { summary: "Improved", details: { gaps: { experience_gaps: ["No cloud role"] } } } }],
    ["keyword_analysis", { keyword_analysis: { missing_keywords: ["Docker"] } }, { keyword_analysis: { matched_keywords: ["React"] } }],
    ["ats_score", { ats_score: { final_score: 60, keyword_match: { missing_keywords: ["Docker"] } } }, { ats_score: { final_score: 75 } }],
  ])("the record's own %s keeps the scan's lists the record does not hold", async (_label, scanEnvelope, recordEnvelope) => {
    const report = await refresh({ ...scanReport("matched_keywords", "enhancer display"), ...scanEnvelope },
      { enhancer_state: { ats_display: display(75) }, ...recordEnvelope });
    expect(report.missingKeywords).toEqual(["Docker"]);
  });

  it("the record's ats_score holding a list replaces the scan's in it", async () => {
    const report = await refresh({ ...scanReport("matched_keywords", "enhancer display"), ats_score: { final_score: 60, keyword_match: { missing_keywords: ["Docker"] } } },
      { enhancer_state: { ats_display: display(75) }, ats_score: { final_score: 75, keyword_match: { missing_keywords: [] } } });
    expect(report.missingKeywords).toEqual([]);
  });

  it("a parser analysis in a later record source answers the checks when the first one is empty", async () => {
    const report = await refresh(scanReport("format_issues", "display"), { enhanced_data: { format_analysis: {} },
      enhancer_state: { ats_display: display(75), resume_json: { format_analysis: { formatting: { issues: ["Current parser issue"] } } } } });
    expect(values(report, "formatChecks")).toEqual(["Current parser issue"]);
  });

  it("an object under a keyword name that names no list is no answer", async () => {
    const report = await refresh(scanReport("matched_keywords", "display"), { enhancer_state: { ats_display: display(75, { found: { count: 3 } }) } });
    expect(report.matchedKeywords).toEqual(["Scan matched_keywords"]);
  });

  it.each([
    ["matched", 3, "present", "matchedKeywords"],
    ["matched_keywords", 5, "strength_keywords", "matchedKeywords"],
    ["missing_keywords", 0, "keyword_gaps", "missingKeywords"],
  ] as Array<[string, unknown, string, Output]>)("a count under %s (%s) in the same display does not hide the scan's %s", async (recordKey, count, scanKey, output) => {
    const report = await refresh(scanReport(scanKey, "display"), { enhancer_state: { ats_display: display(75, { [recordKey]: count }) } });
    expect(values(report, output)).toEqual([`Scan ${scanKey}`]);
  });

  it("a scan list inside a list of a keyword envelope stays when the record does not hold the field", async () => {
    const scan = { ...scanReport("matched_keywords", "display"), ats_display: display(60, { keyword_analysis: { groups: [{ missing_keywords: ["Docker"] }] } }) };
    const report = await refresh(scan, { enhancer_state: { ats_display: display(75) } });
    expect(report.missingKeywords).toEqual(["Docker"]);
  });

  it.each([
    ["an empty list", [], []],
    ["its own list", ["Kafka"], ["Kafka"]],
  ])("a record display without a score holding %s: the record's answer", async (_label, recordList, want) => {
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scanReport("missing_keywords", "display")));
    vi.mocked(getEnhancedResume).mockResolvedValue({
      id: "enh-1", original_resume_id: "src-1", applied_fixes: [], enhanced_data: {}, ats_display: { missing_keywords: recordList },
    } as never);
    const { unmount } = render(<ATSLoginReportPage />);
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").ats_display?.missing_keywords).toEqual(recordList));
    const report = buildAtsReport(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}"))!;
    unmount();
    expect(report.score).toBe(60);
    expect(report.missingKeywords).toEqual(want);
  });

  it("a parser analysis on a record display without a score answers the checks", async () => {
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scanReport("format_issues", "display")));
    vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", applied_fixes: [], enhanced_data: {},
      ats_display: { format_analysis: { formatting: { issues: ["Current parser issue"] } } } } as never);
    const { unmount } = render(<ATSLoginReportPage />);
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").ats_display?.format_issues).toBeUndefined());
    const report = buildAtsReport(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}"))!;
    unmount();
    expect(values(report, "formatChecks")).toEqual(["Current parser issue"]);
  });

  it("a blank role on the record is no answer: the scan's role stays", async () => {
    const scan = { ...scanReport("role_focus", "display"), ats_display: display(60, { role_focus: "Scan role" }) };
    const report = await refresh(scan, { enhancer_state: { ats_display: display(75, { role_focus: "" }) } });
    expect(report.roleFocus).toBe("Scan role");
  });

  it("the reviewer's example: an empty missing_keywords on the record's display keeps Docker out of the report", async () => {
    const scan = { resume_id: "src-1", target_role: "Software Developer", enhanced_resume_id: "enh-1",
      enhancer_state: { ats_display: display(60, { missing_keywords: ["Docker"] }) } };
    const report = await refresh(scan, { ats_display: display(75, { missing_keywords: [] }) });
    expect(report.missingKeywords).toEqual([]);
  });

  // The record's own parser analysis answers every check field, but only when it finds something.
  const analyses: Array<[string, unknown, string[]]> = [
    ["has none", undefined, ["Scan check"]],
    ["is an empty object", {}, ["Scan check"]],
    ["finds an issue", { formatting: { issues: ["Current parser issue"] } }, ["Current parser issue"]],
  ];
  it.each(CHECK_KEYS.flatMap((key) => (["display", "top level"] as ScanAt[]).flatMap((at) => analyses.map(([label, analysis, want]): [string, ScanAt, string, unknown, string[]] => [key, at, label, analysis, want]))))(
    "scan's %s in its %s, the record's parser analysis %s", async (key, at, _label, analysis, want) => {
      const scan = { ...scanReport(key, at), ...(at === "top level" ? { [key]: ["Scan check"] } : { ats_display: display(60, { [key]: ["Scan check"] }) }) };
      const report = await refresh(scan, { enhancer_state: { ats_display: display(75) }, enhanced_data: analysis === undefined ? {} : { format_analysis: analysis } });
      expect(values(report, "formatChecks")).toEqual(want);
    });
});

/**
 * Each source's value of a field is first read the way the report reads it (a typed value, or none when the source holds
 * nothing readable): only then does the record's value win. Cases the review found (each one failed before this rule).
 */
describe("a saved record that refreshes the report: only a readable value counts", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.mocked(getEnhancedResume).mockReset();
  });

  /** Like refresh(), for records without a score of their own: wait until the page has written the refreshed report. */
  async function refreshAny(scan: Rec, record: Rec) {
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scan));
    vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", applied_fixes: [], enhanced_data: {}, ...record } as never);
    const { unmount } = render(<ATSLoginReportPage />);
    await waitFor(() => expect(Array.isArray(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").applied_fixes)).toBe(true));
    const stored = JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}") as Rec;
    unmount();
    return buildAtsReport(stored)!;
  }
  const base = { resume_id: "src-1", target_role: "Software Developer", enhanced_resume_id: "enh-1", enhanced_resume: {} };
  const scanDisplay = (extra: Rec) => ({ ...base, ats_display: display(60, extra) });
  const recordDisplay = (extra: Rec) => ({ enhancer_state: { ats_display: display(75, extra) } });
  type Case = [string, Rec, Rec, Output | "roleFocus" | "score", unknown];
  const cases: Case[] = [
    // a check map that holds only summary fields lists no checks: the scan's stay
    ["metadata-only check map in the record's display", scanDisplay({ format_issues: ["Scan check"] }), recordDisplay({ ats_checks: { score: 8 } }), "formatChecks", ["Scan check"]],
    ["metadata-only check map on the record itself", scanDisplay({ parsing_checks: ["Scan check"] }), { ...recordDisplay({}), ats_checks: { score: 8, total: 5 } }, "formatChecks", ["Scan check"]],
    ["metadata-only analysis map next to a metadata-only check map", scanDisplay({ parsing_analysis: { checks: ["Scan check"] } }),
      recordDisplay({ parsing_analysis: { score: 75 }, format_checks: { summary: "ok" } }), "formatChecks", ["Scan check"]],
    ["a check map with a real check is the record's answer", scanDisplay({ format_issues: ["Scan check"] }), recordDisplay({ ats_checks: { score: 8, tables: "fail" } }), "formatChecks", ["tables"]],
    ["an explicit empty check list is the record's answer", scanDisplay({ format_issues: ["Scan check"] }), recordDisplay({ ats_checks: [] }), "formatChecks", []],
    // keyword lists in arrays nested in the scan's display (the report reads them there)
    ["missing keywords in a list nested in the scan's display", scanDisplay({ groups: [{ missing_keywords: ["Docker"] }] }), recordDisplay({}), "missingKeywords", ["Docker"]],
    ["present keywords in a list nested in the scan's display", scanDisplay({ details: { items: [{ matched_keywords: ["React"] }] } }), recordDisplay({}), "matchedKeywords", ["React"]],
    ["the record's empty list replaces the nested one", scanDisplay({ groups: [{ missing_keywords: ["Docker"] }] }), recordDisplay({ missing_keywords: [] }), "missingKeywords", []],
    // a legacy cached scan without a display: the record's scoreless display still answers its fields
    ["scoreless record display over a cache scored by finalWeightedScore", { ...base, finalWeightedScore: 60, missing_keywords: ["Docker"] },
      { ats_display: { missing_keywords: ["Kafka"] } }, "missingKeywords", ["Kafka"]],
    ["scoreless record display over a cache scored by ats_score", { ...base, ats_score: { final_score: 60, missing_keywords: ["Docker"] } },
      { ats_display: { missing_keywords: ["Kafka"], format_issues: ["Record check"] } }, "formatChecks", ["Record check"]],
    ["the cached score stays", { ...base, finalWeightedScore: 60, missing_keywords: ["Docker"] }, { ats_display: { missing_keywords: ["Kafka"] } }, "score", 60],
    ["the cache's field the record does not hold stays", { ...base, finalWeightedScore: 60, matched_keywords: ["Go"] }, { ats_display: { missing_keywords: ["Kafka"] } }, "matchedKeywords", ["Go"]],
    // an unreadable value (a count, a blank role) under one name does not hide the record's readable value under another
    ["a count under matched_keywords next to strength_keywords", scanDisplay({ matched_keywords: ["Scan"] }), recordDisplay({ matched_keywords: 5, strength_keywords: ["React"] }), "matchedKeywords", ["React"]],
    ["a count under missing_keywords next to keyword_gaps", scanDisplay({ missing_keywords: ["Docker"] }), recordDisplay({ missing_keywords: 0, keyword_gaps: ["Kafka"] }), "missingKeywords", ["Kafka"]],
    // the scan's answer keeps the report's order: full names everywhere first, then the short aliases in its envelopes
    ["the scan's keywords keep their order", { ...scanDisplay({ matched: ["A"] }), matched_keywords: ["B"] }, recordDisplay({}), "matchedKeywords", ["B", "A"]],
    // the role shown: the scan's display's (under any name) until the record's display names one
    ["the scan's display role", { ...scanDisplay({ target_role: "Data Engineer" }), ats_score: { final_score: 60, role_focus: "Backend" } },
      { ats_display: { missing_keywords: [] } }, "roleFocus", "Data Engineer"],
    ["the scan's display role when the record's display replaces it", scanDisplay({ target_role: "Data Engineer" }), recordDisplay({}), "roleFocus", "Data Engineer"],
    ["the record's display role under another name", { ...scanDisplay({}), ats_score: { final_score: 60, role_focus: "Backend" } },
      recordDisplay({ target_role: "Data Engineer" }), "roleFocus", "Data Engineer"],
    ["a blank role_focus next to detected_role", scanDisplay({ role_focus: "Scan role" }), recordDisplay({ role_focus: "", detected_role: "Record role" }), "roleFocus", "Record role"],
  ];
  it("a second refresh still has the scan's parser analysis to fall back on", async () => {
    const scan = { ...base, ats_display: display(60), format_analysis: { formatting: { issues: ["Scan parser issue"] } } };
    expect(values(await refreshAny(scan, recordDisplay({})), "formatChecks")).toEqual(["Scan parser issue"]);
    const once = JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}") as Rec;
    expect(values(await refreshAny({ ...once, applied_fixes: undefined }, recordDisplay({})), "formatChecks")).toEqual(["Scan parser issue"]);
  });

  it("the record's own display is stored as it is (its fixes keep their details)", async () => {
    const fix = { id: "skills_missing", fix_type: "manual", impact: "high", rank: 1, penalty_pts: 2, reason: "Add skills", missing: ["Docker"] };
    const record = { enhancer_state: { ats_display: { ...display(75), sections: [{ name: "Skills", score_pct: 50, weighted_pts: 5, max_pts: 10, is_not_applicable: false, fixes: [fix] }] } } };
    await refreshAny(scanDisplay({ missing_keywords: ["Kafka"] }), record);
    const stored = JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}") as { ats_display: { sections: Array<{ fixes: unknown[] }> } };
    expect(stored.ats_display.sections[0].fixes[0]).toEqual(fix);
  });

  it.each(cases)("%s", async (_label, scan, record, output, want) => {
    const report = await refreshAny(scan, record);
    const got = output === "roleFocus" || output === "score" ? report[output] : values(report, output);
    expect(got).toEqual(want);
  });
});
