"use client";

// Live preview for an industry/structural template picked from the shared
// gallery. Renders the Resume Builder's own domain templates (Template2/3/4,
// chosen by domain_family exactly as the Builder's PreviewPanel does) with
// this resume's data, and lays JobMatch's per-section Edit/Delete buttons and
// matched-keyword highlights over them without changing those templates.

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TemplateResponse } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import Template2 from "@/modules/candidate-features/resume-builder/doors/Template2";
import Template3 from "@/modules/candidate-features/resume-builder/doors/Template3";
import Template4 from "@/modules/candidate-features/resume-builder/doors/Template4";
import type { ResumeData, ResumeStyle } from "@/modules/candidate-features/resume-builder/doors/resumeContextTypes";
import { STYLE_CATALOGUES, CATALOGUE_LAYOUT_MAP, type HeaderLayout } from "@/modules/candidate-features/resume-builder/doors/templateStyles";
import { RESUME_BODY_FONT_SIZE, RESUME_NAME_FONT_SIZE, RESUME_SECTION_HEADING_FONT_SIZE } from "@/modules/candidate-features/resume-builder/doors/typography";
import { getSectionOrderByDomainAndCareer, getSectionOrderFromTemplate, addCareerLevelSections } from "@/modules/candidate-features/resume-builder/doors/domainSectionOrder";
import { detectCareerLevel } from "@/modules/candidate-features/resume-builder/doors/careerLevel";
import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/doors/resumeMappers";
import { resolveResumeData, categorizeTechnicalSkills, SectionActions, type JobMatchTemplateProps } from "./useResolvedResumeData";
import { getJobMatchTemplate } from "./jobMatchTemplates";

export interface StructuralStyleOverrides {
  accentColor?: string;
  lineSpacing?: string;
  fontFamily?: string;
}

interface Props extends JobMatchTemplateProps {
  template: TemplateResponse;
  catalogueKey: string;
  styleOverrides?: StructuralStyleOverrides;
}

// The Builder templates' data-section keys (see previewSectionMarker.tsx) →
// the section keys JobMatch's editor opens.
const SECTION_TO_EDITOR_KEY: Record<string, string> = {
  "personal-info": "contact",
  summary: "summary",
  "work-experience": "experience",
  education: "education",
  projects: "projects",
  skills: "skills",
  internships: "internships",
  certifications: "certifications",
  achievements: "achievements",
  awards: "awards",
  languages: "languages",
  volunteering: "volunteering",
  publications: "publications",
  hobbies: "hobbies",
  interests: "interests",
  references: "references",
};

const HIGHLIGHT_NAME = "jm-structural-matched";

function buildResumeData(r: ReturnType<typeof resolveResumeData>): ResumeData {
  const deleted = new Set(r.deleted);
  const keep = <T,>(key: string, value: T, empty: T): T => (deleted.has(key) ? empty : value);

  const raw: Record<string, unknown> = {
    contact: keep("contact", { name: r.name === "Your Name" ? "" : r.name, email: r.email, phone: r.phone, location: r.location }, {}),
    social_links: keep("contact", { linkedin: r.linkedin, github: r.github, portfolio: r.portfolio }, {}),
    headline: keep("contact", r.title, ""),
    professionalSummary: keep("summary", typeof r.professionalSummary === "string" ? r.professionalSummary : "", ""),
    work_experience: keep("experience", r.workExperience, []),
    education: keep("education", r.education, []),
    projects: keep("projects", r.projects, []),
    internships: keep("internships", r.internships, []),
    certifications: keep("certifications", r.certifications, []),
    achievements: keep("achievements", r.achievements, []),
    awards: keep("awards", r.awards, []),
    volunteering: keep("volunteering", r.volunteering, []),
    languages: keep("languages", r.languages, []),
    publications: keep("publications", r.publications, []),
    references: keep("references", r.references, []),
    hobbies: keep("hobbies", r.hobbies, []),
    interests: keep("interests", r.interests, []),
    custom_sections: r.backendCustomSections,
  };
  for (const section of r.dynamicSections) {
    if (!deleted.has(section.key)) raw[section.key] = section.value;
  }

  const mapped = mapParserOutputToBuilderData(raw);
  const technical: string[] = keep("skills", r.skills as string[], []);
  const soft: string[] = keep("softSkills", r.softSkills as string[], []);
  // The Builder templates print categorized skills; group them the same way
  // JobMatch's own templates do, so both previews show the same skill groups.
  const customCategories = [
    ...categorizeTechnicalSkills(technical).map((group) => ({ id: `tech-${group.label}`, name: group.label, skills: group.skills })),
    ...(soft.length ? [{ id: "soft-skills", name: "Soft Skills", skills: soft }] : []),
  ];

  return {
    ...mapped,
    skills: technical,
    categorizedSkills: {
      programming_languages: [],
      frameworks: [],
      soft_skills: [],
      project_management: [],
      marketing_sales: [],
      custom_categories: customCategories.length ? customCategories : undefined,
    },
  } as ResumeData;
}

function buildStyle(catalogueKey: string, overrides: StructuralStyleOverrides | undefined): ResumeStyle {
  const { typography, colors } = getJobMatchTemplate(catalogueKey).catalogue;
  const accent = overrides?.accentColor || colors.accent;
  // Same rule as the Builder's catalogue styling: Eclipse's colour is the
  // section-header background, every other catalogue's is the accent.
  const isEclipse = catalogueKey === "eclipse";
  return {
    fontFamily: overrides?.fontFamily || typography.font_family || "arial",
    nameFontSize: RESUME_NAME_FONT_SIZE,
    headingFontSize: RESUME_SECTION_HEADING_FONT_SIZE,
    bodyFontSize: RESUME_BODY_FONT_SIZE,
    bold: false,
    italic: false,
    lineSpacing: overrides?.lineSpacing || typography.line_spacing || "1.45",
    headingColor: colors.heading,
    bodyColor: colors.body,
    accentColor: isEclipse ? undefined : accent,
    sectionHeaderBg: isEclipse ? accent || "#dbeafe" : undefined,
  };
}

/** Text ranges inside `root` that match a term on word boundaries, longest terms first, non-overlapping. */
function findKeywordRanges(root: HTMLElement, terms: string[]): Range[] {
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement?.closest("button, style, script") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const isWordChar = (c: string | undefined) => !!c && /[a-z0-9+#]/i.test(c);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const text = node.data.toLowerCase();
    const taken: [number, number][] = [];
    for (const term of terms) {
      let from = 0;
      for (let idx = text.indexOf(term, from); idx !== -1; idx = text.indexOf(term, from)) {
        const end = idx + term.length;
        from = end;
        if (isWordChar(text[idx - 1]) || isWordChar(text[end])) continue;
        if (taken.some(([s, e]) => idx < e && end > s)) continue;
        taken.push([idx, end]);
        const range = document.createRange();
        range.setStart(node, idx);
        range.setEnd(node, end);
        ranges.push(range);
      }
    }
  }
  return ranges;
}

const JobMatchStructuralPreview: React.FC<Props> = (props) => {
  const { template, catalogueKey, styleOverrides, onEditSection, onDeleteSection, activeSection } = props;
  const r = resolveResumeData(props);
  const data = buildResumeData(r);
  const style = buildStyle(catalogueKey, styleOverrides);

  const domainFamily = template.domain_family || "software_engineering";
  const careerLevel = detectCareerLevel(template.name || "", template.level);
  const sectionOrder = useMemo(() => {
    const level = careerLevel?.toLowerCase();
    let order = getSectionOrderFromTemplate(template.sections as Record<string, Record<string, unknown> | undefined> | undefined);
    if (order.length === 0) order = getSectionOrderByDomainAndCareer(domainFamily, level);
    return addCareerLevelSections(order, level);
  }, [template.sections, domainFamily, careerLevel]);
  const layoutVariant: HeaderLayout = CATALOGUE_LAYOUT_MAP[STYLE_CATALOGUES[catalogueKey]?.template_id ?? ""] || "centered";

  const templateProps = { data, style, careerLevel, domainFamily, sectionOrder, layoutVariant };
  let rendered: React.ReactNode;
  if (domainFamily === "legal") rendered = <Template4 {...templateProps} />;
  else if (domainFamily === "government_standard") rendered = <Template3 {...templateProps} />;
  else rendered = <Template2 {...templateProps} />;

  // Attach JobMatch's section ids/hover group to the templates' own section
  // wrappers, and remember them as portal targets for the Edit/Delete buttons.
  const rootRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<{ key: string; el: HTMLElement }[]>([]);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const found = Array.from(root.querySelectorAll<HTMLElement>("[data-section]")).flatMap((el) => {
      const key = SECTION_TO_EDITOR_KEY[el.dataset.section ?? ""];
      if (!key) return [];
      el.id = `resume-section-${key}`;
      el.classList.add("relative", "group/section");
      el.classList.toggle("bg-blue-50", activeSection === key);
      el.classList.toggle("rounded", activeSection === key);
      return [{ key, el }];
    });
    setTargets((prev) =>
      prev.length === found.length && prev.every((t, i) => t.el === found[i].el && t.key === found[i].key) ? prev : found
    );
  });

  const termsKey = r.keywordMode
    ? Array.from(new Set(r.matchedTerms.map((t) => String(t).trim().toLowerCase()).filter((t) => t.length > 1)))
        .sort((a, b) => b.length - a.length)
        .join("\u0000")
    : "";
  useEffect(() => {
    const root = rootRef.current;
    const registry = typeof CSS !== "undefined" ? CSS.highlights : undefined;
    if (!root || !registry || typeof Highlight === "undefined" || !termsKey) return;
    const terms = termsKey.split("\u0000");
    let frame = 0;
    const paint = () => {
      frame = 0;
      registry.set(HIGHLIGHT_NAME, new Highlight(...findKeywordRanges(root, terms)));
    };
    paint();
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(paint);
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      registry.delete(HIGHLIGHT_NAME);
    };
  }, [termsKey]);

  return (
    <>
      <style>{`::highlight(${HIGHLIGHT_NAME}) { background-color: #D1FADF; color: #067647; }`}</style>
      <div
        ref={rootRef}
        data-resume-document="true"
        style={{ background: "#FFFFFF", boxShadow: "0 4px 24px rgba(0,0,0,0.10)", border: "1px solid #EAECF0", borderRadius: "12px", overflow: "hidden" }}
      >
        {rendered}
      </div>
      {targets.map(({ key, el }, idx) =>
        createPortal(<SectionActions sectionKey={key} onEditSection={onEditSection} onDeleteSection={onDeleteSection} />, el, `${key}-${idx}`)
      )}
    </>
  );
};

export default JobMatchStructuralPreview;
