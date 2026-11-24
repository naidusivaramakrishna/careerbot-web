"use client";

import React from "react";
import AutoPaginator from "@/modules/foundation/ui/doors/AutoPaginator";
import { getSafeExternalUrl } from "@/modules/foundation/utils/doors/validators";
import { getEducationScore } from "@/modules/candidate-features/resume-core/doors/resumeMappers";
import { matchedKeywordStyle } from "./resumeKeywordHighlights";
import {
  resolveResumeData, sectionItemBorderLeft, renderSkillNode, SectionActions, categorizeTechnicalSkills,
  type JobMatchTemplateProps,
} from "./useResolvedResumeData";
import type { JobMatchCatalogueSpec, JobMatchCatalogueStyling } from "./jobMatchCatalogues";

interface CatalogueTemplateProps extends JobMatchTemplateProps {
  readonly catalogue: JobMatchCatalogueSpec;
}

const FONT_STACKS: Record<string, string> = {
  arial: "Arial, Helvetica, sans-serif",
  helvetica: "Helvetica, Arial, sans-serif",
  calibri: "Calibri, Carlito, Arial, sans-serif",
  cambria: "Cambria, Georgia, serif",
  "times new roman": "'Times New Roman', Times, serif",
};

function fontStackFor(fontFamily: string): string {
  return FONT_STACKS[fontFamily.trim().toLowerCase()] ?? "Arial, Helvetica, sans-serif";
}

function textTransformFor(transform: "" | "uppercase" | undefined): "none" | "uppercase" {
  return transform === "uppercase" ? "uppercase" : "none";
}

/** True when a publication entry has anything to print, so the heading is hidden when every entry is empty. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function publicationHasContent(pub: any): boolean {
  // Same reading as the template's own toStr, so this gate agrees with the rows it guards.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const toStr = (v: any): string => {
    if (typeof v === "string") return v;
    if (v && typeof v === "object") {
      if (typeof v.value === "string") return v.value;
      if (typeof v.text === "string") return v.text;
      if (typeof v.name === "string") return v.name;
    }
    return "";
  };
  if (typeof pub === "string") return Boolean(toStr(pub));
  if (!pub) return false;
  const description = pub.description || pub.summary || pub.details || pub.abstract || "";
  return Boolean(
    toStr(pub.title || pub.name || "") ||
    getSafeExternalUrl(toStr(pub.url || pub.link || "")) ||
    toStr(pub.authors || pub.author || "") ||
    toStr(pub.publicationName || pub.publication_name || pub.journal || "") ||
    toStr(pub.date || pub.year || "") ||
    (Array.isArray(description) ? description.map(toStr).some(Boolean) : toStr(description)),
  );
}

function headingTransformFor(transform: JobMatchCatalogueStyling["section_heading_transform"]): React.CSSProperties {
  if (transform === "title") return { textTransform: "none" };
  return { textTransform: "uppercase" }; // "upper" and unspecified both read as the original all-caps look
}

/** Section heading — divider above/below, with/without a ruled line through the text, per catalogue. */
function SectionHeading({ label, styling, colors, baseFont }: {
  label: string;
  styling: JobMatchCatalogueStyling;
  colors: { heading: string; accent: string };
  baseFont: string;
}) {
  const showDivider = !!styling.section_dividers;
  const divider = showDivider ? (
    <div style={{ flex: 1, borderBottom: `1px solid ${styling.divider_color ?? "#d1d5db"}` }} />
  ) : null;
  const heading = (
    <h2 style={{
      fontSize: "11px",
      fontWeight: 700,
      letterSpacing: "0.08em",
      color: colors.heading,
      margin: 0,
      fontFamily: baseFont,
      whiteSpace: "nowrap",
      ...headingTransformFor(styling.section_heading_transform),
    }}>
      {label}
    </h2>
  );
  const rowStyle: React.CSSProperties = {
    display: "flex", alignItems: "center", gap: "10px",
    marginTop: `${styling.section_heading_space_before ?? 14}px`,
    marginBottom: `${styling.section_heading_space_after ?? 6}px`,
    paddingBottom: `${styling.section_heading_padding ?? 0}px`,
  };
  if (showDivider && styling.divider_with_text) {
    // A ruled line runs through the heading itself (Aether): label, then a line filling the rest.
    const left = styling.divider_text_position !== "right";
    return <div style={rowStyle}>{left ? <>{heading}{divider}</> : <>{divider}{heading}</>}</div>;
  }
  if (showDivider && styling.divider_position === "below_heading") {
    return (
      <div style={{ marginTop: `${styling.section_heading_space_before ?? 14}px`, marginBottom: `${styling.section_heading_space_after ?? 6}px` }}>
        {heading}
        <div style={{ marginTop: "3px", borderBottom: `1px solid ${styling.divider_color ?? "#d1d5db"}` }} />
      </div>
    );
  }
  if (showDivider) {
    // above_heading (default position when dividers are on): a rule, then the heading.
    return (
      <div style={{ marginTop: `${styling.section_heading_space_before ?? 14}px` }}>
        <div style={{ borderBottom: `1px solid ${styling.divider_color ?? "#d1d5db"}`, marginBottom: "6px" }} />
        {heading}
      </div>
    );
  }
  return <div style={rowStyle}>{heading}</div>;
}

/** Contact line/block — the real structural differentiator between catalogues' headers. */
function ContactBlock({ items, styling }: {
  items: { key: string; node: React.ReactNode }[];
  styling: JobMatchCatalogueStyling;
}) {
  if (items.length === 0) return null;
  const layout = styling.contact_layout ?? "inline";
  const alignment = styling.contact_alignment ?? "center";
  const justify = alignment === "left" ? "flex-start" : alignment === "right" ? "flex-end" : "center";
  const sep = styling.contact_separator ?? styling.left_contact_separator ?? " | ";

  if (layout === "two_column") {
    const mid = Math.ceil(items.length / 2);
    const cols = [items.slice(0, mid), items.slice(mid)];
    return (
      <div style={{ display: "flex", gap: "32px", fontSize: "11px", color: "#344054" }}>
        {cols.map((col, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            {col.map((it) => <span key={it.key}>{it.node}</span>)}
          </div>
        ))}
      </div>
    );
  }

  if (layout === "stacked" || layout === "two_line") {
    const lines = layout === "two_line"
      ? [items.slice(0, Math.ceil(items.length / 2)), items.slice(Math.ceil(items.length / 2))]
      : items.map((it) => [it]);
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: alignment === "left" ? "flex-start" : alignment === "right" ? "flex-end" : "center", gap: "2px", fontSize: "11px", color: "#344054" }}>
        {lines.map((line, i) => (
          <div key={i} style={{ display: "flex", gap: "6px" }}>
            {line.map((it, j) => <React.Fragment key={it.key}>{j > 0 && <span>{sep}</span>}{it.node}</React.Fragment>)}
          </div>
        ))}
      </div>
    );
  }

  if (layout === "location_then_inline") {
    const [first, ...rest] = items;
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2px", fontSize: "11px", color: "#344054" }}>
        {first && <span>{first.node}</span>}
        {rest.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "6px" }}>
            {rest.map((it, i) => <React.Fragment key={it.key}>{i > 0 && <span>{sep}</span>}{it.node}</React.Fragment>)}
          </div>
        )}
      </div>
    );
  }

  // "inline" (default) and "left_right_email" — a single row joined by the separator.
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: justify, alignItems: "baseline", gap: "0 6px", fontSize: "11px", color: "#344054" }}>
      {items.map((it, i) => <React.Fragment key={it.key}>{i > 0 && <span>{sep}</span>}{it.node}</React.Fragment>)}
    </div>
  );
}

const JobMatchTemplateCatalogue: React.FC<CatalogueTemplateProps> = (props) => {
  const { catalogue, onEditSection, onDeleteSection, pendingSkills, pendingSoftSkills, customSectionLabels } = props;
  const { styling, colors, typography } = catalogue;
  const r = resolveResumeData(props);
  const {
    deleted, af, pf, keywordMode, matchedTermSet,
    hlStyle, missingStyle, hl, hlIdx, pendingIdx,
    toStr,
    name, title, email, phone, location, linkedin, github, portfolio,
    professionalSummary,
    education, workExperience, projects, skills, newlyAddedSkillsSet,
    softSkills, newlyAddedSoftSkillsSet,
    internships, certifications, achievements, awards, volunteering, languages,
    publications, references, hobbies, interests, personalDetailsEntries,
    prettifyLabel,
    dynamicSections, backendCustomSections, localCustomKeys,
    parseDescription, novelBullets, withExtraBullets, formatDate,
    sc, renderBullets, renderGenericItems, renderDynamicValue,
    ov, hasContent,
  } = r;

  const baseFont = props.fontFamily || fontStackFor(typography.font_family);
  const nameAlign = styling.name_alignment ?? "left";
  const nameTransform = textTransformFor(styling.name_transform);
  const headerAlignItems = nameAlign === "left" ? "flex-start" : nameAlign === "right" ? "flex-end" : "center";

  const contactItems: { key: string; node: React.ReactNode }[] = [];
  if (location) contactItems.push({ key: "loc", node: hl("contact", "location", location) });
  if (email) contactItems.push({ key: "email", node: hl("contact", "email", email) });
  if (phone) contactItems.push({ key: "phone", node: hl("contact", "phone", phone) });
  const linkedinUrl = getSafeExternalUrl(linkedin);
  const githubUrl = getSafeExternalUrl(github);
  const portfolioUrl = getSafeExternalUrl(portfolio);
  if (linkedinUrl) contactItems.push({ key: "li", node: <a href={linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ color: colors.accent, textDecoration: "underline" }}>{hl("contact", "linkedin", "LinkedIn")}</a> });
  if (githubUrl) contactItems.push({ key: "gh", node: <a href={githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: colors.accent, textDecoration: "underline" }}>{hl("contact", "github", "GitHub")}</a> });
  if (portfolioUrl) contactItems.push({ key: "pf", node: <a href={portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ color: colors.accent, textDecoration: "underline" }}>{hl("contact", "portfolio", "Portfolio")}</a> });

  const headerDividerNode = styling.header_bottom_divider ? (
    <div style={{ borderBottom: `${styling.header_divider_thickness ?? 1}px solid ${styling.header_divider_color ?? colors.heading}`, marginTop: "10px" }} />
  ) : null;

  const nameNode = (
    <h1 style={{
      fontSize: typography.name_font_size, fontWeight: 700, color: colors.heading,
      margin: 0, fontFamily: baseFont, textTransform: nameTransform, letterSpacing: nameTransform === "uppercase" ? "0.08em" : undefined,
    }}>
      {hl("contact", "name", name)}
    </h1>
  );
  const titleNode = title ? (
    <p style={{ fontSize: typography.heading_font_size, color: colors.accent, fontWeight: 600, margin: "2px 0 0" }}>
      {hl("contact", "title", title)}
    </p>
  ) : null;

  // "name_left_contact_right" puts the name block and the contact block on
  // opposite ends of one row (Ocean) — every other layout stacks contact
  // below the name/title, using ContactBlock's own internal arrangement.
  const headerBody = styling.contact_layout === "name_left_contact_right" ? (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
      <div>{nameNode}{titleNode}</div>
      <ContactBlock items={contactItems} styling={styling} />
    </div>
  ) : (
    <div style={{ display: "flex", flexDirection: "column", alignItems: headerAlignItems, gap: "4px" }}>
      {nameNode}
      {titleNode}
      {!styling.header_divider_after_role && headerDividerNode}
      <div style={{ marginTop: "6px" }}><ContactBlock items={contactItems} styling={styling} /></div>
      {styling.header_divider_after_role && headerDividerNode}
    </div>
  );

  const pillarBar = styling.header_bar_width ? {
    borderLeft: `${styling.header_bar_width}px solid ${styling.header_bar_color ?? colors.accent}`,
    paddingLeft: `${styling.header_padding_left ?? 8}px`,
  } : {};

  /** Company/role line for an experience-like entry, honoring company_placement/emphasis and date placement. */
  function renderEntryHeader(opts: {
    key: string; role: string; company: string; loc?: string; dateStr: string; isModified: boolean; isPending: boolean;
  }) {
    const { role, company, loc, dateStr } = opts;
    const companyFirst = styling.company_placement === "company_first";
    const companyStyle: React.CSSProperties = {
      fontWeight: styling.company_emphasis === "bold" ? 700 : 600,
      fontStyle: styling.company_emphasis === "italic" ? "italic" : "normal",
      color: styling.company_use_heading_color === false ? "#344054" : colors.heading,
    };
    const sep = styling.company_location_separator ?? " — ";
    const dateOnPrimaryLine = !styling.date_below_company;
    const primaryLine = companyFirst
      ? <span style={{ fontSize: "12.5px" }}><span style={companyStyle}>{company}</span>{role && <>{sep}<span style={{ fontWeight: styling.job_title_emphasis === "bold" ? 700 : 500 }}>{role}</span></>}</span>
      : <span style={{ fontSize: "12.5px", fontWeight: 700, color: colors.heading }}>{role || company}</span>;
    const secondaryLine = companyFirst ? null : (
      <span style={companyStyle}>{company}{loc ? `${sep}${loc}` : ""}</span>
    );
    return (
      <>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          {primaryLine}
          {dateStr && dateOnPrimaryLine && <span style={{ fontSize: "11px", color: styling.date_color ?? "#475467", whiteSpace: "nowrap", marginLeft: "8px" }}>{dateStr}</span>}
        </div>
        {secondaryLine && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: "1px" }}>
            <span style={{ fontSize: "12px" }}>{secondaryLine}</span>
            {loc && companyFirst && <span style={{ fontSize: "11px", color: "#475467", whiteSpace: "nowrap", marginLeft: "8px" }}>{loc}</span>}
          </div>
        )}
        {dateStr && !dateOnPrimaryLine && (
          <div style={{ fontSize: "11px", color: styling.date_color ?? "#475467", marginTop: "1px" }}>{dateStr}</div>
        )}
      </>
    );
  }

  function renderEducationEntry(opts: { degree: string; college: string; branch: string; dateStr: string; grade: string; gradeType: string; isModified: boolean }) {
    const { degree, college, branch, dateStr, grade, gradeType, isModified } = opts;
    const combined = styling.education_school_degree_combined;
    const sep = styling.education_school_degree_separator ?? " — ";
    const degreeLine = [degree, branch].filter(Boolean).join(", ");
    const degreeStyle: React.CSSProperties = { fontWeight: styling.degree_bold === false ? 500 : 700, color: colors.heading };
    return (
      <div key={`${degree || college}`} className="page-break-inside-avoid" style={{
        marginBottom: "8px",
        paddingLeft: isModified ? "8px" : 0,
        borderLeft: isModified ? "3px solid rgba(34,197,94,0.5)" : "none",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ fontSize: "12.5px", ...degreeStyle }}>
            {combined ? [degreeLine, college].filter(Boolean).join(sep) : degreeLine}
          </span>
          {dateStr && <span style={{ fontSize: "11px", color: styling.date_color ?? "#475467", whiteSpace: "nowrap", marginLeft: "8px" }}>{dateStr}</span>}
        </div>
        {!combined && college && <div style={{ fontSize: "12px", color: "#344054", marginTop: "1px", fontStyle: styling.university_emphasis === "italic" ? "italic" : "normal" }}>{college}</div>}
        {grade && <div style={{ fontSize: "11px", color: "#475467", marginTop: "1px" }}>{gradeType}: {grade}</div>}
      </div>
    );
  }

  return (
    <>
      <style jsx global>{`
        .ats-desc b, .ats-desc strong { font-weight: 700; }
        .ats-desc i, .ats-desc em { font-style: italic; }
        .ats-desc ul { list-style-type: disc; padding-left: 1rem; margin-top: 2px; }
        .ats-desc li { font-size: 12.5px; line-height: 1.55; margin-bottom: 1px; color: #101828; }
      `}</style>

      <div data-resume-document="true" style={{
          maxWidth: "100%", width: "100%", margin: "0 auto", padding: "28px 40px",
          background: "#FFFFFF", fontFamily: baseFont, boxShadow: "0 4px 24px rgba(0,0,0,0.10)",
          border: "1px solid #EAECF0", borderRadius: "12px", overflow: "hidden",
          lineHeight: typography.line_spacing,
        }}>

          <div id="resume-section-contact" className={sc("contact")} style={{ marginBottom: "14px", ...pillarBar }}>
            <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="contact" />
            {headerBody}
          </div>

          <AutoPaginator>
            {!deleted.includes("summary") && professionalSummary && (
              <div id="resume-section-summary" data-summary-updated={(af.summary ?? []).includes("text") || undefined} className={sc("summary")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="summary" />
                <SectionHeading label="Summary" styling={styling} colors={colors} baseFont={baseFont} />
                <p style={{ fontSize: typography.body_font_size, color: colors.body, margin: 0 }}>
                  {(pf.summary ?? []).includes("text") && !(af.summary ?? []).includes("text")
                    ? <span data-resume-edit="pending" style={{ ...missingStyle, WebkitBoxDecorationBreak: "clone", boxDecorationBreak: "clone" }}>{professionalSummary}</span>
                    : hl("summary", "text", professionalSummary)}
                </p>
              </div>
            )}

            {!deleted.includes("experience") && workExperience.length > 0 && (
              <div id="resume-section-experience" className={sc("experience")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="experience" />
                <SectionHeading label="Experience" styling={styling} colors={colors} baseFont={baseFont} />
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {workExperience.map((exp: any, idx: number) => {
                  const company = toStr(exp.company || exp.organization || exp.employer || "");
                  const role = toStr(exp.role || exp.title || exp.position || exp.job_title || "");
                  const duration = toStr(exp.duration || exp.period || exp.dates || "");
                  const loc = toStr(exp.location || "");
                  const startDate = toStr(exp.startDate || exp.start_date || exp.from || exp.start || "");
                  const endDate = exp.currentlyWorking ? "Present" : toStr(exp.endDate || exp.end_date || exp.to || exp.end || "");
                  const formattedEndDate = endDate ? ` – ${formatDate(endDate)}` : "";
                  let dateStr = duration;
                  if (!dateStr) dateStr = startDate ? `${formatDate(startDate)}${formattedEndDate}` : "";
                  const expExtras = [exp.responsibilities, exp.details].filter(Array.isArray).flatMap((list) => parseDescription(list));
                  const descItems = [
                    ...parseDescription(exp.description || exp.responsibilities || exp.details || null),
                    ...(exp.description ? novelBullets(exp.description, expExtras) : []),
                    ...parseDescription(exp.achievements || null),
                    ...parseDescription(exp.key_contributions || exp.keyContributions || null),
                  ];
                  const desc = descItems.length ? descItems : null;
                  const isModified = hlIdx("experience", idx);
                  const isPending = !isModified && pendingIdx("experience", idx);
                  return (
                    <div key={`${company}-${idx}`} className="page-break-inside-avoid" style={{
                      marginBottom: "9px",
                      paddingLeft: isModified || isPending ? "8px" : 0,
                      borderLeft: sectionItemBorderLeft(isModified, isPending),
                    }}>
                      {renderEntryHeader({ key: `${company}-${idx}`, role, company, loc, dateStr, isModified, isPending })}
                      {desc && renderBullets(desc)}
                    </div>
                  );
                })}
              </div>
            )}

            {!deleted.includes("education") && education.length > 0 && (
              <div id="resume-section-education" className={sc("education")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="education" />
                <SectionHeading label="Education" styling={styling} colors={colors} baseFont={baseFont} />
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {education.map((edu: any, idx: number) => {
                  const degree = toStr(edu.degree || edu.qualification || edu.course || "");
                  const college = toStr(edu.college || edu.institution || edu.university || edu.school || "");
                  const branch = toStr(edu.branch || edu.specialization || edu.major || edu.field_of_study || "");
                  const duration = toStr(edu.duration || edu.period || "");
                  const startDate = toStr(edu.startDate || edu.start_date || edu.from || "");
                  const endDate = toStr(edu.endDate || edu.end_date || edu.to || edu.graduation_year || edu.passed_out || edu.year || "");
                  const dateStr = duration || (startDate && endDate ? `${formatDate(startDate)} – ${formatDate(endDate)}` : formatDate(startDate || endDate));
                  const score = getEducationScore(edu);
                  return renderEducationEntry({ degree, college, branch, dateStr, grade: score.display, gradeType: score.type || "Grade", isModified: hlIdx("education", idx) });
                })}
              </div>
            )}

            {!deleted.includes("projects") && projects.length > 0 && (
              <div id="resume-section-projects" className={sc("projects")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="projects" />
                <SectionHeading label="Projects" styling={styling} colors={colors} baseFont={baseFont} />
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {projects.map((proj: any, idx: number) => {
                  const projTitle = toStr(proj.title || proj.name || proj.project_name || "");
                  const link = toStr(proj.link || proj.url || proj.github_link || "");
                  const startDate = toStr(proj.startDate || proj.start_date || "");
                  const endDate = toStr(proj.endDate || proj.end_date || proj.date || proj.period || "");
                  let dateStr = "";
                  if (startDate || endDate) dateStr = `${formatDate(startDate)}${startDate && endDate ? " – " : ""}${formatDate(endDate)}`;
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const unwrapProjItems = (arr: any[]) => arr.map((x: any) => typeof x === "object" ? toStr(x.text || x.description || x.value || "") : toStr(x)).filter(Boolean);
                  const desc = (() => {
                    const resps = Array.isArray(proj.responsibilities) ? unwrapProjItems(proj.responsibilities) : [];
                    const achvs = Array.isArray(proj.achievements) ? unwrapProjItems(proj.achievements) : [];
                    const base = proj.description || proj.details;
                    if (!base) { const combined = [...resps, ...achvs]; return combined.length ? combined : null; }
                    return withExtraBullets(base, [...resps, ...achvs]);
                  })();
                  const isModified = hlIdx("projects", idx);
                  const isPending = !isModified && pendingIdx("projects", idx);
                  return (
                    <div key={`${projTitle}-${idx}`} className="page-break-inside-avoid" style={{
                      marginBottom: "9px",
                      paddingLeft: isModified || isPending ? "8px" : 0,
                      borderLeft: sectionItemBorderLeft(isModified, isPending),
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span style={{ fontSize: "12.5px", fontWeight: 700, color: colors.heading }}>{projTitle}</span>
                          {getSafeExternalUrl(link) && <a href={getSafeExternalUrl(link)} target="_blank" rel="noopener noreferrer" style={{ fontSize: "11px", color: colors.accent, textDecoration: "none" }}>[Link]</a>}
                        </div>
                        {dateStr && <span style={{ fontSize: "11px", color: "#475467", whiteSpace: "nowrap", marginLeft: "8px" }}>{dateStr}</span>}
                      </div>
                      {desc && renderBullets(desc)}
                    </div>
                  );
                })}
              </div>
            )}

            {!deleted.includes("skills") && (skills.length > 0 || (pendingSkills && pendingSkills.length > 0)) && (
              <div id="resume-section-skills" className={sc("skills")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="skills" />
                <SectionHeading label="Skills" styling={styling} colors={colors} baseFont={baseFont} />
                <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                  {(() => {
                    const realSkills = skills as string[];
                    const pendingList = (pendingSkills ?? []).filter((s) => !realSkills.some((x) => x.toLowerCase() === s.toLowerCase()));
                    const pendingSet = new Set(pendingList.map((s) => s.toLowerCase()));
                    const editorAdded = new Set((af.skills || []).map((s: string) => s.toLowerCase()));
                    if (keywordMode) {
                      const unique = [...new Map([...realSkills, ...pendingList].map(skill => [skill.toLowerCase(), skill])).values()];
                      return <p style={{ fontSize: typography.body_font_size, color: colors.body, margin: 0 }}>{unique.map((skill, idx) => (
                        <React.Fragment key={`${skill}-${idx}`}>{renderSkillNode(skill, pendingSet.has(skill.toLowerCase()), matchedTermSet.has(skill.toLowerCase()), missingStyle, matchedKeywordStyle)}{idx < unique.length - 1 ? " | " : ""}</React.Fragment>
                      ))}</p>;
                    }
                    return categorizeTechnicalSkills([...realSkills, ...pendingList]).map(({ label, skills: groupSkills }) => (
                      <p key={label} style={{ fontSize: typography.body_font_size, color: colors.body, margin: 0 }}>
                        <strong>{label}:</strong>{" "}
                        {groupSkills.map((skill, idx) => {
                          const lower = skill.toLowerCase();
                          const isPending = pendingSet.has(lower);
                          const isNew = !isPending && (newlyAddedSkillsSet.has(lower) || editorAdded.has(lower));
                          return <React.Fragment key={`${skill}-${idx}`}>{renderSkillNode(skill, isPending, isNew, missingStyle, hlStyle)}{idx < groupSkills.length - 1 ? ", " : ""}</React.Fragment>;
                        })}
                      </p>
                    ));
                  })()}
                </div>
              </div>
            )}

            {!deleted.includes("softSkills") && (softSkills.length > 0 || (pendingSoftSkills && pendingSoftSkills.length > 0)) && (
              <div id="resume-section-softSkills" className={sc("softSkills")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="softSkills" />
                {skills.length === 0 && <SectionHeading label="Skills" styling={styling} colors={colors} baseFont={baseFont} />}
                <p style={{ fontSize: typography.body_font_size, color: colors.body, margin: 0 }}>
                  <strong>Soft Skills:</strong>{" "}
                  {(() => {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const realSoft = softSkills as any[];
                    const pendingList = (pendingSoftSkills ?? []).filter((s) => !realSoft.some((x: string) => x.toLowerCase() === s.toLowerCase()));
                    const pendingSet = new Set(pendingList.map((s) => s.toLowerCase()));
                    const editorAdded = new Set((af.softSkills || []).map((s: string) => s.toLowerCase()));
                    const combined = [...realSoft, ...pendingList];
                    if (keywordMode) {
                      return combined.map((skill: string, idx: number) => (
                        <React.Fragment key={`${skill}-${idx}`}>{renderSkillNode(skill, pendingSet.has(skill.toLowerCase()), matchedTermSet.has(skill.toLowerCase()), missingStyle, matchedKeywordStyle)}{idx < combined.length - 1 ? " | " : ""}</React.Fragment>
                      ));
                    }
                    return combined.map((skill: string, idx: number) => {
                      const lower = skill.toLowerCase();
                      const isPending = pendingSet.has(lower);
                      const isNew = !isPending && (newlyAddedSoftSkillsSet.has(lower) || editorAdded.has(lower));
                      return <React.Fragment key={`${skill}-${idx}`}>{renderSkillNode(skill, isPending, isNew, missingStyle, hlStyle)}{idx < combined.length - 1 ? ", " : ""}</React.Fragment>;
                    });
                  })()}
                </p>
              </div>
            )}

            {!deleted.includes("internships") && internships.length > 0 && (
              <div id="resume-section-internships" className={sc("internships")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="internships" />
                <SectionHeading label="Internships" styling={styling} colors={colors} baseFont={baseFont} />
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {internships.map((intern: any, idx: number) => {
                  const company = toStr(intern.company || intern.organization || "");
                  const role = toStr(intern.role || intern.title || intern.position || "");
                  const duration = toStr(intern.duration || intern.period || "");
                  const startDate = toStr(intern.startDate || intern.start_date || intern.from || "");
                  const endDate = intern.currentlyWorking ? "Present" : toStr(intern.endDate || intern.end_date || intern.to || "");
                  const formattedEndDate = endDate ? ` – ${formatDate(endDate)}` : "";
                  let dateStr = duration;
                  if (!dateStr) dateStr = startDate ? `${formatDate(startDate)}${formattedEndDate}` : "";
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  const unwrapItems = (arr: any[]) => arr.map((x: any) => typeof x === "object" ? toStr(x.text || x.description || x.value || "") : toStr(x)).filter(Boolean);
                  const desc = (() => {
                    const resps = Array.isArray(intern.responsibilities) ? unwrapItems(intern.responsibilities) : [];
                    const achvs = Array.isArray(intern.achievements) ? unwrapItems(intern.achievements) : [];
                    if (intern.description) return withExtraBullets(intern.description, [...resps, ...achvs]);
                    const combined = [...resps, ...achvs];
                    return combined.length ? combined : null;
                  })();
                  const isModified = hlIdx("internships", idx);
                  const isPending = !isModified && pendingIdx("internships", idx);
                  return (
                    <div key={`${company}-${idx}`} className="page-break-inside-avoid" style={{
                      marginBottom: "9px",
                      paddingLeft: isModified || isPending ? "8px" : 0,
                      borderLeft: sectionItemBorderLeft(isModified, isPending),
                    }}>
                      {renderEntryHeader({ key: `${company}-${idx}`, role, company, dateStr, isModified, isPending })}
                      {desc && renderBullets(desc)}
                    </div>
                  );
                })}
              </div>
            )}

            {!deleted.includes("certifications") && certifications.length > 0 && (
              <div id="resume-section-certifications" className={sc("certifications")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="certifications" />
                <SectionHeading label="Certifications" styling={styling} colors={colors} baseFont={baseFont} />
                <ul style={{ margin: 0, paddingLeft: "14px", listStyleType: "disc" }}>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {certifications.map((cert: any, idx: number) => {
                    const certName = typeof cert === "string" ? cert : toStr(cert.name || cert.full_name || cert.title || cert.certification || cert.course_name || cert.course || cert.certification_name || cert.certificate_name || cert.cert_name || "");
                    const issuedBy = typeof cert === "object" ? toStr(cert.issuedBy || cert.issued_by || cert.issuing_organization || cert.organization || cert.issuer || cert.institution || "") : "";
                    const year = typeof cert === "object" ? toStr(cert.year || cert.date || cert.issue_date || cert.completion_date || "") : "";
                    if (!certName) return null;
                    const isModified = hlIdx("certifications", idx);
                    const pipeFormat = styling.certification_format === "name_pipe_issuer_pipe_year";
                    return (
                      <li key={`${certName}-${idx}`} style={{ fontSize: typography.body_font_size, color: colors.body, lineHeight: 1.6, marginBottom: "1px", backgroundColor: isModified ? "rgba(34,197,94,0.1)" : undefined }}>
                        <span style={{ fontWeight: 600 }}>{certName}</span>
                        {issuedBy && <span style={{ color: "#667085" }}>{pipeFormat ? " | " : " — "}{issuedBy}</span>}
                        {year && <span style={{ color: "#667085" }}>{pipeFormat ? " | " : " ("}{year}{pipeFormat ? "" : ")"}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {!deleted.includes("achievements") && achievements.length > 0 && (
              <div id="resume-section-achievements" className={sc("achievements")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="achievements" />
                <SectionHeading label="Achievements" styling={styling} colors={colors} baseFont={baseFont} />
                <ul style={{ margin: 0, paddingLeft: "14px", listStyleType: "disc" }}>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {achievements.map((achievement: any, idx: number) => {
                    const achieveTitle = typeof achievement === "string" ? achievement : toStr(achievement.title || achievement.name || achievement.achievement || "");
                    const desc = typeof achievement === "object" ? toStr(achievement.description || "") : "";
                    const date = typeof achievement === "object" ? toStr(achievement.date || achievement.year || "") : "";
                    if (!achieveTitle) return null;
                    return (
                      <li key={`${achieveTitle}-${idx}`} style={{ fontSize: typography.body_font_size, color: colors.body, lineHeight: 1.6, marginBottom: "1px" }}>
                        <span style={{ fontWeight: 600 }}>{achieveTitle}</span>
                        {date && <span style={{ color: "#667085" }}>{" ("}{formatDate(date)}{")"}</span>}
                        {desc && <span>{" — "}{desc}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {!deleted.includes("awards") && awards.length > 0 && (
              <div id="resume-section-awards" className={sc("awards")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="awards" />
                <SectionHeading label="Awards" styling={styling} colors={colors} baseFont={baseFont} />
                <ul style={{ margin: 0, paddingLeft: "14px", listStyleType: "disc" }}>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {awards.map((award: any, idx: number) => {
                    const awardTitle = toStr(award.title || award.name || "");
                    const issuedBy = toStr(award.issuedBy || award.issued_by || award.organization || "");
                    const year = toStr(award.year || award.date || "");
                    if (!awardTitle) return null;
                    return (
                      <li key={`${awardTitle}-${idx}`} style={{ fontSize: typography.body_font_size, color: colors.body, lineHeight: 1.6, marginBottom: "1px" }}>
                        <span style={{ fontWeight: 600 }}>{awardTitle}</span>
                        {issuedBy && <span style={{ color: "#667085" }}>{" — "}{issuedBy}</span>}
                        {year && <span style={{ color: "#667085" }}>{" ("}{year}{")"}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {!deleted.includes("languages") && languages.length > 0 && (
              <div id="resume-section-languages" className={sc("languages")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="languages" />
                <SectionHeading label="Languages" styling={styling} colors={colors} baseFont={baseFont} />
                <ul style={{ margin: 0, paddingLeft: "14px", listStyleType: "disc", columns: 3, columnGap: "16px" }}>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {languages.map((lang: any, idx: number) => {
                    const langName = typeof lang === "string" ? lang : toStr(lang.language || lang.name || lang);
                    const proficiency = typeof lang === "string" ? "" : toStr(lang.proficiency || lang.level || "");
                    const itemChanged = hlIdx("languages", idx);
                    return (
                      <li key={`${langName}-${idx}`} style={{ fontSize: typography.body_font_size, color: colors.body, lineHeight: 1.6, breakInside: "avoid", backgroundColor: itemChanged ? "rgba(34,197,94,0.1)" : undefined }}>
                        <span style={{ fontWeight: 600 }}>{langName}</span>
                        {proficiency && <span style={{ color: "#667085" }}>{" — "}{proficiency}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {!deleted.includes("volunteering") && volunteering.length > 0 && (
              <div id="resume-section-volunteering" className={sc("volunteering")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="volunteering" />
                <SectionHeading label="Volunteering" styling={styling} colors={colors} baseFont={baseFont} />
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {volunteering.map((vol: any, idx: number) => {
                  const role = toStr(vol.role || vol.title || vol.position || "");
                  const org = toStr(vol.organization || vol.org || vol.company || "");
                  const duration = toStr(vol.duration || vol.period || "");
                  const desc = vol.description || null;
                  return (
                    <div key={`${role}-${idx}`} style={{ marginBottom: "6px" }} className="page-break-inside-avoid">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                        <span style={{ fontSize: "12.5px", fontWeight: 700, color: colors.heading }}>{role}{role && org ? " · " : ""}{org}</span>
                        {duration && <span style={{ fontSize: "11px", color: "#667085", whiteSpace: "nowrap", marginLeft: "8px" }}>{duration}</span>}
                      </div>
                      {desc && renderBullets(desc)}
                    </div>
                  );
                })}
              </div>
            )}

            {!deleted.includes("publications") && publications.some(publicationHasContent) && (
              <div id="resume-section-publications" className={sc("publications")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="publications" />
                <SectionHeading label="Publications" styling={styling} colors={colors} baseFont={baseFont} />
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {publications.map((pub: any, idx: number) => {
                  const isText = typeof pub === "string";
                  const pubTitle = isText ? toStr(pub) : toStr(pub?.title || pub?.name || "");
                  const url = isText ? "" : toStr(pub.url || pub.link || "");
                  const authors = isText ? "" : toStr(pub.authors || pub.author || "");
                  const pubName = isText ? "" : toStr(pub.publicationName || pub.publication_name || pub.journal || "");
                  const date = isText ? "" : toStr(pub.date || pub.year || "");
                  const descriptionRaw = isText ? "" : (pub.description || pub.summary || pub.details || pub.abstract || "");
                  const description = Array.isArray(descriptionRaw) ? descriptionRaw.map(toStr).filter(Boolean).join(" ") : toStr(descriptionRaw);
                  if (!pubTitle && !url && !authors && !pubName && !date && !description) return null;
                  return (
                    <div key={`${pubTitle || pubName || description.slice(0, 24)}-${idx}`} style={{ marginBottom: "6px" }} className="page-break-inside-avoid">
                      {(pubTitle || getSafeExternalUrl(url)) && (
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          {pubTitle && <span style={{ fontSize: "12.5px", fontWeight: 700, color: colors.heading }}>{pubTitle}</span>}
                          {getSafeExternalUrl(url) && <a href={getSafeExternalUrl(url)} target="_blank" rel="noopener noreferrer" style={{ fontSize: "11px", color: colors.accent, textDecoration: "none" }}>[Link]</a>}
                        </div>
                      )}
                      {authors && <div style={{ fontSize: "11.5px", color: "#667085" }}>{authors}</div>}
                      {(pubName || date) && <div style={{ fontSize: "11.5px", color: "#667085" }}>{pubName && <em>{pubName}</em>}{pubName && date && " · "}{date && formatDate(date)}</div>}
                      {description && <div style={{ fontSize: "11.5px", color: colors.body, lineHeight: 1.5 }}>{description}</div>}
                    </div>
                  );
                })}
              </div>
            )}

            {!deleted.includes("hobbies") && hobbies.length > 0 && (
              <div id="resume-section-hobbies" className={sc("hobbies")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="hobbies" />
                <SectionHeading label="Hobbies & Interests" styling={styling} colors={colors} baseFont={baseFont} />
                <p style={{ fontSize: typography.body_font_size, color: colors.body, margin: 0 }}>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {hobbies.map((hobby: any) => typeof hobby === "string" ? hobby : toStr(hobby.name || hobby.hobby || "")).filter(Boolean).join(" · ")}
                </p>
              </div>
            )}

            {!deleted.includes("interests") && interests.length > 0 && !hobbies.length && (
              <div id="resume-section-interests" className={sc("interests")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="interests" />
                <SectionHeading label="Interests" styling={styling} colors={colors} baseFont={baseFont} />
                <p style={{ fontSize: typography.body_font_size, color: colors.body, margin: 0 }}>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {interests.map((interest: any) => typeof interest === "string" ? interest : toStr(interest.name || interest.interest || "")).filter(Boolean).join(" · ")}
                </p>
              </div>
            )}

            {!deleted.includes("references") && references.length > 0 && (
              <div id="resume-section-references" className={sc("references")}>
                <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey="references" />
                <SectionHeading label="References" styling={styling} colors={colors} baseFont={baseFont} />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 20px" }}>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {references.map((ref: any, idx: number) => {
                    const refName = toStr(ref.name || ref.referee || "");
                    const relation = toStr(ref.relation || ref.designation || ref.title || "");
                    const refContact = toStr(ref.contact || ref.email || ref.phone || "");
                    return (
                      <div key={`${refName}-${idx}`}>
                        <div style={{ fontSize: "12.5px", fontWeight: 700, color: colors.heading }}>{refName}</div>
                        {relation && <div style={{ fontSize: "11.5px", color: "#667085" }}>{relation}</div>}
                        {refContact && <div style={{ fontSize: "11.5px", color: "#667085" }}>{refContact}</div>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {!deleted.includes("personalDetails") && personalDetailsEntries.length > 0 && (
              <div id="resume-section-personalDetails" className={sc("personalDetails")}>
                <SectionHeading label="Personal Details" styling={styling} colors={colors} baseFont={baseFont} />
                <table style={{ fontSize: typography.body_font_size, color: colors.body, borderCollapse: "collapse" }}>
                  <tbody>
                    {personalDetailsEntries.map(([label, value], idx) => (
                      <tr key={`${label}-${idx}`}>
                        {label && <td style={{ paddingRight: "14px", paddingBottom: "2px", color: "#667085", whiteSpace: "nowrap", verticalAlign: "top" }}>{prettifyLabel(label)}</td>}
                        <td style={{ paddingBottom: "2px" }} colSpan={label ? 1 : 2}>{label ? ": " : ""}{value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {dynamicSections.map(({ key, label, value }) => {
              if (deleted.includes(key)) return null;
              const body = renderDynamicValue(value);
              if (!body) return null;
              return (
                <div key={`dyn-${key}`} id={`resume-section-${key}`}>
                  <SectionHeading label={label} styling={styling} colors={colors} baseFont={baseFont} />
                  {body}
                </div>
              );
            })}

            {backendCustomSections.map((section, idx) => {
              const label = toStr(section?.sectionName || section?.section_name) || `Custom Section ${idx + 1}`;
              const items = Array.isArray(section?.items) ? section.items : [];
              if (!items.length) return null;
              return (
                <div key={`bcs-${label}-${idx}`}>
                  <SectionHeading label={label} styling={styling} colors={colors} baseFont={baseFont} />
                  {renderGenericItems(items)}
                </div>
              );
            })}

            {localCustomKeys.map((key) => {
              if (deleted.includes(key)) return null;
              const value = ov[key];
              if (!hasContent(value)) return null;
              const label = customSectionLabels?.[key] || prettifyLabel(key.replace(/^custom_\d+$/, "Custom Section"));
              const body = renderDynamicValue(value);
              if (!body) return null;
              return (
                <div key={`local-${key}`} id={`resume-section-${key}`} className={sc(key)}>
                  <SectionActions onEditSection={onEditSection} onDeleteSection={onDeleteSection} sectionKey={key} />
                  <SectionHeading label={label} styling={styling} colors={colors} baseFont={baseFont} />
                  {body}
                </div>
              );
            })}

          </AutoPaginator>
        </div>
    </>
  );
};

export default JobMatchTemplateCatalogue;
