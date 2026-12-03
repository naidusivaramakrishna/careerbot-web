/**
 * What each section holds, as the editor lists it (a checkbox and a pencil per item), and the resume without the items
 * the user unchecked. The downloads apply the same keys on the server (content_visibility.py):
 *   summary, targetRole, declaration, declarationDate, declarationPlace
 *   entry:<list>:<entry id>          one entry of a list section (Education, Work Experience, ...)
 *   field:<list>:<entry id>:<field>   one data field of an entry (see entryFields.ts)
 *   bullet:<list>:<entry id>:<token>  one bullet point of an entry's description (see bullets.ts)
 *   skill:<skill name>               one skill, in whatever category (name in lower case, single spaces)
 *   custom:<section name>:<field id> one field of a section the user created
 *   point:<section name>:<field id>:<token>   one item of such a field (see customSectionItems.ts)
 */
import { hasEntryContent } from "@/modules/candidate-features/resume-core/doors/blankEntries";
import { SECTION_STATE_KEYS } from "./sectionPayloadKeys";
import { splitBullets, withoutHiddenBullets } from "./bullets";
import { ENTRY_SHAPES, withoutHiddenFields } from "./entryFields";
import { downloadFinds, withoutHiddenPoints } from "./customSectionItems";
import type { CustomField } from "../_context/ResumeContext";

export interface ContentItem {
  key: string;
  /** What the checkbox and the pencil are called for. */
  label: string;
  /** What the row shows. */
  value: string;
  /** Where the pencil puts the cursor in the open form; omitted for the form's first field. */
  focus?: string;
  /** The entry the pencil opens, counted among the section's saved entries as its editor counts them. */
  entryIndex?: number;
  /** An entry not saved yet has no id to name it by: its box cannot be unchecked until it is saved. */
  locked?: boolean;
}

type Data = Record<string, unknown>;
type Entry = Record<string, unknown>;

const ENTITIES: Record<string, string> = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

/** Rich text as one line of plain text. */
export function plainText(value: unknown): string {
  if (Array.isArray(value)) return value.map(plainText).filter(Boolean).join(", ");
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A text of several paragraphs or points as one line each; any other as `plainText`. */
function paragraphs(value: unknown): string {
  const items = splitBullets(value).items;
  return items.length > 1 ? items.map((item) => item.text.replace(/\s+/g, " ").trim()).join("\n") : plainText(value);
}

export const skillKey = (name: string) => `skill:${name.replace(/\s+/g, " ").trim().toLowerCase()}`;
export const entryKey = (list: string, id: string) => `entry:${list}:${id}`;
export const customKey = (section: string, fieldId: string) => `custom:${section}:${fieldId}`;

// The first field of each kind that an entry has gives its name; the dates and descriptions are left to the form.
const TITLE_FIELDS = [
  "title", "name", "language", "degree", "role", "jobTitle", "position", "service", "vesselType", "vesselName",
  "portName", "certificationName", "certificateName", "grantTitle", "journalName", "conferenceName", "activity",
];
const DETAIL_FIELDS = [
  "company", "school", "institution", "organization", "issuer", "issuedBy", "publicationName", "proficiency",
  "currentDesignation", "positionHeld", "countryCode", "relation", "journal", "agency",
];
const NOT_A_NAME = /^(_?id|.*date|.*year|description|link|url|currentlyworking|tenure)$/i;

function entryTitle(entry: unknown): string {
  if (typeof entry === "string") return plainText(entry);
  if (!entry || typeof entry !== "object") return "";
  const record = entry as Entry;
  const pick = (fields: string[]) => fields.map((field) => plainText(record[field])).find(Boolean) ?? "";
  const named = [pick(TITLE_FIELDS), pick(DETAIL_FIELDS)].filter(Boolean);
  if (named.length) return named.join(" · ");
  return Object.entries(record)
    .filter(([field]) => !NOT_A_NAME.test(field))
    .map(([, value]) => plainText(value))
    .filter(Boolean)
    .slice(0, 2)
    .join(" · ");
}

export const entryId = (entry: unknown): string => {
  const record = (entry ?? {}) as { id?: unknown; _id?: unknown };
  return String(record.id || record._id || "");
};

const attribute = (value: string) => value.replace(/["\\]/g, "\\$&");

interface SkillGroup {
  category: string;
  skills: string[];
}

function skillGroups(data: Data): SkillGroup[] {
  const categorized = (data.categorizedSkills ?? {}) as Record<string, unknown>;
  const groups: SkillGroup[] = [];
  for (const [category, value] of Object.entries(categorized)) {
    if (category === "hidden_predefined_categories" || !Array.isArray(value)) continue;
    if (category === "custom_categories") {
      for (const custom of value as Array<{ id?: string; skills?: string[] }>) {
        groups.push({ category: String(custom?.id ?? ""), skills: custom?.skills ?? [] });
      }
    } else {
      groups.push({ category, skills: value.filter((skill): skill is string => typeof skill === "string") });
    }
  }
  if (groups.every((group) => group.skills.length === 0) && Array.isArray(data.skills)) {
    return [{ category: "", skills: (data.skills as unknown[]).filter((skill): skill is string => typeof skill === "string") }];
  }
  // A skill only the flat list holds (the resume's skills came without categories, and one was added to a category
  // since) is listed after the categories, not dropped
  const held = new Set(groups.flatMap((group) => group.skills).filter((skill) => typeof skill === "string").map(skillKey));
  const uncategorized = (Array.isArray(data.skills) ? data.skills as unknown[] : [])
    .filter((skill): skill is string => typeof skill === "string" && !held.has(skillKey(skill)));
  return uncategorized.length ? [...groups, { category: "", skills: uncategorized }] : groups;
}

type CustomSectionData = { sectionName: string; fields?: Array<{ id: string; fieldName: string; fieldType?: string; value: unknown }> };

/** The items of a section (Personal Info has its own list, see personalFields.ts). Empty for a section with nothing. */
export function sectionItems(sectionName: string, resumeData: object): ContentItem[] {
  const data = resumeData as Data;
  if (sectionName === "Professional Summary") {
    const summary = (data.professionalSummary ?? {}) as { summary?: unknown; targetRole?: unknown };
    return [
      { key: "targetRole", label: "Target Role", value: plainText(summary.targetRole), focus: 'input:not([type="hidden"])' },
      { key: "summary", label: "Summary", value: paragraphs(summary.summary), focus: '[contenteditable="true"], textarea' },
    ].filter((item) => item.value);
  }
  if (sectionName === "Declaration") {
    return [
      { key: "declaration", label: "Declaration", value: plainText(data.declaration), focus: "textarea" },
      { key: "declarationDate", label: "Date", value: plainText(data.declarationDate), focus: "label=Date" },
      { key: "declarationPlace", label: "Place", value: plainText(data.declarationPlace), focus: "label=Place" },
    ].filter((item) => item.value);
  }
  if (sectionName === "Skills") {
    const seen = new Set<string>();
    return skillGroups(data).flatMap(({ category, skills }) =>
      skills.flatMap((skill) => {
        const key = skillKey(skill);
        if (!skill.trim() || seen.has(key)) return [];
        seen.add(key);
        const focus = category ? `[data-skill-category="${attribute(category)}"] input:not([maxlength="50"])` : undefined;
        return [{ key, label: skill, value: skill, focus }];
      }));
  }
  const list = SECTION_STATE_KEYS[sectionName];
  if (list) {
    const entries = Array.isArray(data[list]) ? (data[list] as unknown[]).filter(hasEntryContent) : [];
    return entries.flatMap((entry, index) => {
      const value = entryTitle(entry);
      if (!value) return [];
      const id = entryId(entry);
      return [{ key: entryKey(list, id || `unsaved-${index}`), label: value, value, entryIndex: index, locked: !id }];
    });
  }
  const custom = ((data.customSections ?? []) as CustomSectionData[]).find((section) => section.sectionName === sectionName);
  return (custom?.fields ?? []).flatMap((field) => {
    const text = plainText(field.value);
    // A checkbox the download could not honour would hide it in the preview only
    if (!text || !downloadFinds(field as CustomField)) return [];
    const name = plainText(field.fieldName);
    // Ids are given on load (customFieldIds.ts); data that still has none must not stop the editor
    const id = attribute(String(field.id ?? ""));
    return [{
      key: customKey(sectionName, field.id),
      label: name || text,
      value: name && name.toLowerCase() !== sectionName.trim().toLowerCase() ? `${name}: ${text}` : text,
      focus: `[data-field-id="${id}"] input, [data-field-id="${id}"] textarea`,
    }];
  });
}

/** `data` as the preview prints it: every unchecked item is left out. The resume itself is not changed. */
export function withoutHiddenContent<T extends object>(data: T, hidden: readonly string[]): T {
  if (!hidden.length) return data;
  const off = new Set(hidden);
  const result: Data = { ...(data as Data) };

  const summary = result.professionalSummary as Data | undefined;
  if (summary && (off.has("summary") || off.has("targetRole"))) {
    result.professionalSummary = {
      ...summary,
      ...(off.has("summary") ? { summary: "" } : {}),
      ...(off.has("targetRole") ? { targetRole: "" } : {}),
    };
  }
  for (const key of ["declaration", "declarationDate", "declarationPlace"]) {
    if (off.has(key)) result[key] = "";
  }

  const inside = hidden.some((key) => key.startsWith("bullet:") || key.startsWith("field:"));
  for (const list of Object.values(SECTION_STATE_KEYS)) {
    if (Array.isArray(result[list])) {
      const shown = (result[list] as unknown[]).filter((entry) => !off.has(entryKey(list, entryId(entry))));
      result[list] = !inside ? shown : shown.map((original) => {
        const id = entryId(original);
        const entry = withoutHiddenFields(original, list, id, off);
        const prop = ENTRY_SHAPES[list]?.description ?? "description";
        const description = (entry as Entry | null)?.[prop];
        if (!id || typeof description !== "string") return entry;
        const rest = withoutHiddenBullets(description, list, id, off);
        return rest === description ? entry : { ...(entry as Entry), [prop]: rest };
      });
    }
  }

  if (hidden.some((key) => key.startsWith("skill:"))) {
    const keep = (skills: unknown) => (Array.isArray(skills) ? skills.filter((skill) => typeof skill !== "string" || !off.has(skillKey(skill))) : skills);
    if (Array.isArray(result.skills)) result.skills = keep(result.skills);
    if (result.categorizedSkills) {
      result.categorizedSkills = Object.fromEntries(Object.entries(result.categorizedSkills as Data).map(([category, value]) => {
        if (category === "hidden_predefined_categories") return [category, value];
        if (category === "custom_categories" && Array.isArray(value)) {
          return [category, (value as Array<{ skills?: string[] }>).map((custom) => ({ ...custom, skills: keep(custom.skills) }))];
        }
        return [category, keep(value)];
      }));
    }
  }

  if (Array.isArray(result.customSections)) {
    result.customSections = (result.customSections as CustomSectionData[]).flatMap((section) => {
      const fields = section.fields ?? [];
      const shown = fields.flatMap((field) => {
        if (off.has(customKey(section.sectionName, field.id))) return [];
        const rest = withoutHiddenPoints(section.sectionName, field as CustomField, off);
        return rest ? [rest] : [];
      });
      if (shown.length === fields.length && shown.every((field, at) => field === fields[at])) return [section];
      return shown.length ? [{ ...section, fields: shown }] : []; // nothing left to print: no empty heading
    });
  }
  return result as T;
}
