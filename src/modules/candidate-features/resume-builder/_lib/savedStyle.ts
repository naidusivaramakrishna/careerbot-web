import { detectCareerLevel } from "../careerLevelDetection";
import type { LayoutOptions } from "@/modules/candidate-features/resume-core/doors/layoutOptions";
import { STYLE_CATALOGUES } from "../creation/_utils/templateStyles";

/** The catalogue template the user picked in the builder (same lookup as the editor preview). */
function selectedCatalogueTemplateId(): string | undefined {
  try {
    const key = localStorage.getItem("selected_catalogue");
    if (!key) return undefined;
    const fromStyles = STYLE_CATALOGUES[key]?.template_id;
    if (fromStyles) return fromStyles;
    const cached = JSON.parse(localStorage.getItem("catalogues_cache") ?? "null") as { data?: Array<{ key?: string; template_id?: string }> } | null;
    return cached?.data?.find((c) => c.key === key)?.template_id;
  } catch {
    return undefined;
  }
}

/**
 * The Style & Layout settings saved in this browser, as the editor's export reads them (PreviewPanel's
 * handleExport), so a card is drawn from the same settings as the file the user would download.
 *
 * The saved section order is deliberately NOT sent: it belongs to the browser (whatever the last edited resume used),
 * and the export completes it with this resume's own filled sections before sending it. Sent raw, it could drop a
 * section this resume has, so the card leaves the order to the template.
 */
export interface SavedStyle {
  catalogueTemplateId?: string;
  domainTemplateId?: string;
  sectionBgColor?: string;
  accentColor?: string;
  fontFamily?: string;
  lineSpacing?: string;
  careerLevel: string;
  layout: LayoutOptions;
}

export const EMPTY_STYLE: SavedStyle = { careerLevel: "Mid-Level", layout: {} };

const readJson = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
};

/** `accountEmail` is the signed-in account (resolveAccountEmail), which the export uses for the template and career level. */
export function readSavedStyle(accountEmail: string | null): SavedStyle {
  try {
    const accountKey = (base: string) => (accountEmail ? `${base}_${accountEmail}` : base);
    // The style itself is stored under localStorage.userEmail, which is how the editor's context reads it.
    const contextEmail = localStorage.getItem("userEmail");
    const style = readJson<Record<string, string | undefined>>(contextEmail ? `resumeStyle_${contextEmail}` : "resumeStyle") ?? {};

    // Same rule as the export's getCareerLevel: the career level of the applied template, else Mid-Level.
    let careerLevel = "Mid-Level";
    const domainTemplateId = localStorage.getItem(accountKey("selectedTemplateId")) ?? undefined;
    const levels = readJson<Array<{ id: string; name: string }>>(accountKey("careerLevelTemplates"));
    const applied = domainTemplateId ? levels?.find((t) => String(t.id) === String(domainTemplateId)) : undefined;
    if (applied) {
      const name = applied.name.toLowerCase();
      careerLevel = detectCareerLevel(name)
        ?? (name.includes("early") && name.includes("career") ? "Early Career" : name.includes("mid") ? "Mid-Level" : careerLevel);
    }

    const catalogueKey = localStorage.getItem("selected_catalogue");
    return {
      catalogueTemplateId: selectedCatalogueTemplateId(),
      domainTemplateId,
      // Eclipse is the only catalogue that uses it; a stale value from an earlier Eclipse session must not leak
      sectionBgColor: catalogueKey === "eclipse" ? style.sectionHeaderBg || undefined : undefined,
      accentColor: style.accentColor || style.headingColor || undefined,
      fontFamily: style.fontFamily || undefined,
      lineSpacing: style.lineSpacing || undefined,
      careerLevel,
      layout: {
        fontSize: style.fontSize || undefined,
        pageMargin: style.pageMargin || undefined,
        sectionSpacing: style.sectionSpacing || undefined,
        alignment: style.alignment || undefined,
      },
    };
  } catch {
    return EMPTY_STYLE;
  }
}
