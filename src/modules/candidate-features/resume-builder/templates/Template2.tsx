/* eslint-disable react/no-unescaped-entities -- AB#3595: pre-existing lint debt of the moved file (2 errors at line 1128, same at old path app/(resume)/templates/Template2.tsx on base); the CI new-error gate sees a moved file as new, so it is silenced here, not fixed (Stage 5) */
"use client";
import React from "react";
import { DEFAULT_RESUME_REGION, withRegionEducation } from "@/modules/candidate-features/resume-core/doors/resumeRegion";
import { markPreviewSection } from "./_utils/previewSectionMarker";
import { ResumeData, ResumeStyle } from "../creation/_context/ResumeContext";
import { customHeading, headingFor, sectionTitleOf } from "../creation/_utils/sectionTitles";
import type { SectionTitles } from "../creation/_lib/sectionTitleStorage";
import { DEFAULT_DECLARATION } from "../creation/_components/editor/sections/Declaration";
import SafeHTML from "@/modules/foundation/ui/doors/SafeHTML";
import { filterSkillsByDomain, hasPrintableSkills } from "./skillsFilterByDomain";
import { certificationDetailParts, hasExpiry } from "./certificationLine";
import { isRedundantCustomSectionFieldLabel, extractNamedCustomSection, splitCompetencyLabel } from "../creation/_utils/customSectionIdentity";
import AchievementRow from "../creation/_components/AchievementRow";
import { joinDateRange } from "./_utils/dateRange";
import { formatEducationScoreCell } from "./_utils/educationScoreCell";
import { CORPORATE_DOMAINS } from "./_utils/corporateDomains";

interface Props {
  data: ResumeData;
  style: ResumeStyle;
  careerLevel?: "Fresher" | "Early Career" | "Mid-Level" | "Senior-Level" | "Lead" | "Architect" | "Manager" | "Director" | "Vice President";
  domainFamily?: string;
  sectionOrder?: string[];
  /** Names the user gave to sections (Rename): a heading shows the new name. */
  sectionTitles?: SectionTitles;
  onPageCountChange?: (count: number) => void;
  layoutVariant?: "centered" | "left-right" | "left-stacked" | "classic-formal" | "classic" | "executive" | "slate" | "aether" | "pillar" | "ember";
  region?: "us" | "uk" | "india";
}


const formatEducationScoreValue = (scoreValue?: string, scoreType?: string): string => {
  const value = (scoreValue || "").trim();
  if (scoreType !== "Percentage") return value;
  return `${value.replace(/\s*(?:%|percent(?:age)?)\s*$/i, "").trim()}%`;
};

const Template2: React.FC<Props> = ({ data, style, careerLevel = "Mid-Level", domainFamily = "healthcare", sectionOrder = [], layoutVariant = "centered", region, sectionTitles }) => {
  const {
    personalInfo,
    professionalSummary,
    education: rawEducation,
    workExperience,
    projects,
    skills,
    certifications,
    certificatesAndClearances,
    internships,
    languages,
    achievements,
    volunteering,
    references,
    awards,
    hobbies,
    interests,
    publications,
    patents,
    customSections,
    declaration,
    licenses,
    vesselsOperated,
    portsExperience,
    seaServiceRecord,
    maritimeCertifications,
    researchGrants,
    editorialActivities,
    conferencePresentations,
    categorizedSkills,
  } = data;
  // Education scores as this region prints them (US: GPA; UK: classification only).
  const education = withRegionEducation(rawEducation, region ?? DEFAULT_RESUME_REGION);

  // Filter skills by domain
  const filteredCategorizedSkills = filterSkillsByDomain(categorizedSkills, domainFamily);

  // Pulled out so it can be positioned right after the summary and styled on
  // its own, instead of through the generic trailing custom-sections block.
  const { match: coreCompetenciesSection, rest: otherCustomSections } = extractNamedCustomSection(
    customSections,
    "Core Competencies"
  );

  const getSectionTitle = (section: string): string => {
    // A name the user gave this section (Rename) is its heading, drawn in capitals like the others.
    const renamed = sectionTitleOf(sectionTitles, section);
    if (renamed) return renamed.toUpperCase();
    // UK CVs use a personal statement, in the same capitals as the other headings.
    if (region === "uk" && section === "Professional Summary") return "PERSONAL STATEMENT";
    if (section === "Professional Summary") {
      if (careerLevel === "Fresher") return "OBJECTIVE";
      if (careerLevel === "Architect" || careerLevel === "Manager" || careerLevel === "Director" || careerLevel === "Vice President") return "EXECUTIVE SUMMARY";
      return "PROFESSIONAL SUMMARY";
    }
    if (section === "Skills") {
      const isCorporateDomain = CORPORATE_DOMAINS.includes(domainFamily || '');
      const isSeniorLevel = careerLevel === "Senior-Level" || careerLevel === "Lead" || careerLevel === "Architect" || careerLevel === "Manager" || careerLevel === "Director" || careerLevel === "Vice President";
      // A real Core Competencies section (achievement-style phrases from the
      // resume) always wins that heading -- relabeling Skills to the same
      // heading here too would print "CORE COMPETENCIES" twice.
      return isCorporateDomain && isSeniorLevel && !coreCompetenciesSection ? "CORE COMPETENCIES" : "SKILLS";
    }
    if (section === "Projects") {
      return domainFamily === "core_engineering" ? "KEY PROJECTS" : "PROJECTS";
    }
    if (section === "Work Experience") {
      if (domainFamily === "education") return "TEACHING EXPERIENCE";
      return "PROFESSIONAL EXPERIENCE";
    }
    if (section === "Publications") {
      if (domainFamily === "education") return "PUBLICATIONS AND RESEARCH";
      if (domainFamily === "cybersecurity") return "PUBLICATIONS AND CONFERENCES";
      return "PUBLICATIONS";
    }
    if (section === "Licenses and Credentials") {
      return "LICENSES AND CREDENTIALS";
    }
    if (section === "Certificates and Clearances") {
      return "CERTIFICATES AND CLEARANCES";
    }
    if (section === "Certifications") {
      return "CERTIFICATIONS";
    }
    if (section === "Achievements") {
      return domainFamily === "sales_business_development" ? "KEY ACHIEVEMENTS" : "ACHIEVEMENTS";
    }
    return section;
  };

  const formatDate = (dateString?: string): string => {
    if (!dateString) return "";
    if (/^[A-Za-z]{3}\s\d{2}$/.test(dateString)) {
      const [mon, yr] = dateString.split(' ');
      return `${mon} ${parseInt(yr) < 50 ? '20' : '19'}${yr}`;
    }
    if (/^\d{4}-\d{2}$/.test(dateString)) {
      const [year, month] = dateString.split("-");
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const monthIndex = parseInt(month, 10) - 1;
      return `${monthNames[monthIndex]} ${year}`;
    }
    return dateString;
  };

  // Education dates: only the ones that exist, so a missing start date never leaves "- 2023" behind.
  const formatEducationRange = (edu: { startDate?: string; endDate?: string }, separator = " – "): string =>
    [edu.startDate, edu.endDate].filter(Boolean).map((d) => formatDate(d)).join(separator);
  // Pillar/ember keep the score on the date row ("2019 – 2023 | CGPA: 8.5"), as on
  // develop2 and as the PDF/DOCX export prints these two variants
  // (education_score_date_inline); a score with no dates stands alone, and a
  // score with no type shows just the value (never "undefined: 8.5").
  const formatEducationDateAndScore = (edu: { startDate?: string; endDate?: string; scoreType?: string; scoreValue?: string }): string =>
    [
      formatEducationRange(edu),
      edu.scoreValue ? [edu.scoreType, formatEducationScoreValue(edu.scoreValue, edu.scoreType)].filter(Boolean).join(": ") : "",
    ].filter(Boolean).join(" | ");

  const baseTextStyle: React.CSSProperties = {
    fontFamily: style.fontFamily,
    fontSize: style.bodyFontSize,
    lineHeight: style.lineSpacing,
    color: style.bodyColor,
  };

  const titleStyle: React.CSSProperties = {
    ...baseTextStyle,
    color: style.headingColor,
    fontWeight: "bold",
  };

  // Template specs: the degree is the primary (dark) colour and bold unless the template says otherwise (Slate); the
  // school, dates and score are the secondary one, in regular weight (a heading element would otherwise default to bold).
  const degreeWeight: React.CSSProperties["fontWeight"] = style.degreeBold === false ? "normal" : "bold";
  const educationTitleStyle: React.CSSProperties = { ...baseTextStyle, color: style.headingColor, fontWeight: degreeWeight };
  const educationSchoolStyle: React.CSSProperties = { ...baseTextStyle, fontWeight: "normal" };

  const accent = style.accentColor ?? style.headingColor;

  const sectionHeadingStyle: React.CSSProperties = {
    color: accent,
    fontSize: style.headingFontSize,
    fontWeight: "bold",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    marginBottom: "0.4rem",
  };

  const nameStyle: React.CSSProperties = {
    fontSize: style.nameFontSize,
    fontWeight: "bold",
    color: accent,
    textAlign: "center",
    marginBottom: "4px",
  };

  const renderHTMLToReact = (html: string) => {
    if (!html) return null;

    // Handle escaped newlines (\n as two characters) by converting to actual newlines
    const processedHtml = html.replace(/\\n/g, '\n');

    // Check if this is plain text with newlines (no HTML tags)
    if (!processedHtml.includes('<')) {
      // Split by newlines and render as bullets
      const lines = processedHtml.split('\n').filter(line => line.trim());
      return lines.map((line, idx) => (
        <div key={idx} style={{ ...baseTextStyle, color: style.bodyColor, margin: "4px 0", fontSize: style.bodyFontSize, display: "flex", alignItems: "flex-start", gap: "0.5em" }}>
          <span aria-hidden="true" style={{ flexShrink: 0 }}>•</span>
          <span style={{ flex: 1, minWidth: 0 }}>{line.trim()}</span>
        </div>
      ));
    }

    // Otherwise, parse as HTML
    const doc = new DOMParser().parseFromString(processedHtml, 'text/html');

    const processNode = (node: Node, key: number): React.ReactNode => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.trim();
        return text ? <span key={key}>{text}</span> : null;
      }

      if (node.nodeType === Node.ELEMENT_NODE) {
        const elem = node as HTMLElement;
        const children = Array.from(elem.childNodes).map((child, idx) => processNode(child, idx)).filter(Boolean);

        if (elem.tagName === 'B' || elem.tagName === 'STRONG') {
          return <strong key={key}>{children}</strong>;
        }
        if (elem.tagName === 'I' || elem.tagName === 'EM') {
          return <em key={key}>{children}</em>;
        }
        if (elem.tagName === 'U') {
          return <u key={key}>{children}</u>;
        }
        if (elem.tagName === 'LI') {
          return (
            <div key={key} style={{ ...baseTextStyle, color: style.bodyColor, margin: "4px 0", fontSize: style.bodyFontSize, display: "flex", alignItems: "flex-start", gap: "0.5em" }}>
              <span aria-hidden="true" style={{ flexShrink: 0 }}>•</span>
              <span style={{ flex: 1, minWidth: 0 }}>{children}</span>
            </div>
          );
        }
        if (elem.tagName === 'UL' || elem.tagName === 'OL') {
          return <div key={key}>{children}</div>;
        }
        if (['DIV', 'P'].includes(elem.tagName)) {
          const text = elem.textContent?.trim();
          return text ? (
            <div key={key} style={{ ...baseTextStyle, color: style.bodyColor, margin: "4px 0", fontSize: style.bodyFontSize, display: "flex", alignItems: "flex-start", gap: "0.5em" }}>
              <span aria-hidden="true" style={{ flexShrink: 0 }}>•</span>
              <span style={{ flex: 1, minWidth: 0 }}>{children}</span>
            </div>
          ) : null;
        }
        return children;
      }

      return null;
    };

    return Array.from(doc.body.childNodes).map((node, idx) => processNode(node, idx)).filter(Boolean);
  };

  const renderSection = (sectionName: string) => {
    switch (sectionName) {
      case "Professional Summary":
        return professionalSummary?.summary ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(getSectionTitle("Professional Summary"))}
            <div style={sectionBorderStyle("8px")} />
            <div style={{ textAlign: "justify", fontSize: style.bodyFontSize }}>
              <SafeHTML
                content={professionalSummary.summary}
                className="resume-description"
                style={{ ...baseTextStyle, textAlign: "justify", fontSize: style.bodyFontSize }}
              />
            </div>
          </div>
        ) : null;

      case "Skills":
        return hasPrintableSkills(filteredCategorizedSkills, skills) ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(getSectionTitle("Skills"))}
            <div style={sectionBorderStyle("12px")} />
            <div style={{ ...baseTextStyle }}>
              {(careerLevel === 'Senior-Level' || careerLevel === 'Lead' || careerLevel === 'Architect' || careerLevel === 'Manager' || careerLevel === 'Director' || careerLevel === 'Vice President') && CORPORATE_DOMAINS.includes(domainFamily || '') && filteredCategorizedSkills ? (() => {
                const allSkills: string[] = [];
                Object.entries(filteredCategorizedSkills!)
                  .filter(([cat]) => !['custom_categories', 'hidden_predefined_categories', 'skill_id_map'].includes(cat))
                  .forEach(([, arr]) => { if (Array.isArray(arr)) allSkills.push(...(arr as string[]).filter(s => typeof s === 'string')); });
                (filteredCategorizedSkills!.custom_categories || []).forEach(cat => { if (cat.skills) allSkills.push(...cat.skills); });
                return allSkills.length > 0 ? <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, lineHeight: '1.7' }}>{allSkills.join(' | ')}</div> : null;
              })() : filteredCategorizedSkills && Object.keys(filteredCategorizedSkills).length > 0 ? (
                <>
                  {Object.entries(filteredCategorizedSkills)
                    .filter(([category]) => !['custom_categories', 'hidden_predefined_categories', 'skill_id_map'].includes(category))
                    .map(([category, categorySkills]) => {
                      const skillArr = Array.isArray(categorySkills)
                        ? (categorySkills as string[]).filter(s => typeof s === "string")
                        : [];
                      if (skillArr.length === 0) return null;
                      const categoryLabel = category
                        .split('_')
                        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                        .join(' ');
                      return (
                        <div key={category} style={{ marginBottom: "6px" }}>
                          <span style={{ ...titleStyle, fontSize: style.bodyFontSize }}>{categoryLabel}:</span>
                          <span style={{ marginLeft: "4px", fontSize: style.bodyFontSize }}>{skillArr.join(", ")}</span>
                        </div>
                      );
                    })}
                  {filteredCategorizedSkills.custom_categories && filteredCategorizedSkills.custom_categories.length > 0 && (
                    <>
                      {filteredCategorizedSkills.custom_categories.map((customCat: { id: string; name: string; skills: string[] }, idx: number) => {
                        if (!customCat.name || !customCat.skills || customCat.skills.length === 0) return null;
                        return (
                          <div key={`custom-${idx}`} style={{ marginBottom: "6px" }}>
                            <span style={{ ...titleStyle, fontSize: style.bodyFontSize }}>{customCat.name}:</span>
                            <span style={{ marginLeft: "4px", fontSize: style.bodyFontSize }}>{customCat.skills.join(", ")}</span>
                          </div>
                        );
                      })}
                    </>
                  )}
                </>
              ) : layoutVariant === "aether" ? (
                <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>{skills.join(", ")}</div>
              ) : (
                skills.map((skill, idx) => (
                  <div key={idx} style={{ marginBottom: "6px" }}>
                    <span style={{ fontWeight: "600" }}>{skill}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null;

      case "Work Experience":
        return workExperience.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(getSectionTitle("Work Experience"))}
            <div style={sectionBorderStyle("12px")} />
            {workExperience.map((exp, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                {layoutVariant === "executive" ? (
                  <>
                    <div style={{ marginBottom: "2px" }}>
                      <span style={{ ...titleStyle, fontSize: style.bodyFontSize }}>{exp.role}</span>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>{joinDateRange(formatDate(exp.startDate), exp.currentlyWorking ? "Current" : formatDate(exp.endDate), "-", ", ")}</span>
                    </div>
                    <div style={{ ...titleStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                      {exp.company}{exp.location ? <span style={{ fontWeight: "normal" }}>{`, ${exp.location}`}</span> : ""}
                    </div>
                  </>
                ) : layoutVariant === "classic" ? (
                  <>
                    <div style={{ marginBottom: "2px" }}>
                      <span style={{ ...titleStyle, fontSize: style.bodyFontSize, color: style.headingColor }}>{exp.role}</span>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>{joinDateRange(formatDate(exp.startDate), exp.currentlyWorking ? "Present" : formatDate(exp.endDate), "—", " | ")}</span>
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                      {exp.company}{exp.location ? ` - ${exp.location}` : ""}
                    </div>
                  </>
                ) : layoutVariant === "classic-formal" ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "2px" }}>
                      <h3 style={{ ...titleStyle, margin: 0, fontSize: style.bodyFontSize }}>{exp.role}</h3>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, whiteSpace: "nowrap", marginLeft: "8px" }}>
                        {joinDateRange(formatDate(exp.startDate), exp.currentlyWorking ? "Present" : formatDate(exp.endDate), "—")}
                      </span>
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                      {exp.company}{exp.location ? ` | ${exp.location}` : ""}
                    </div>
                  </>
                ) : layoutVariant === "slate" ? (
                  <>
                    <h3 style={{ ...titleStyle, fontSize: style.bodyFontSize, margin: "0 0 2px 0" }}>{exp.role}</h3>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "4px" }}>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, fontStyle: "italic" }}>
                        {exp.company}{exp.location ? `, ${exp.location}` : ""}
                      </span>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, whiteSpace: "nowrap", marginLeft: "8px" }}>
                        {joinDateRange(formatDate(exp.startDate), exp.currentlyWorking ? "Current" : formatDate(exp.endDate), "—")}
                      </span>
                    </div>
                  </>
                ) : layoutVariant === "pillar" || layoutVariant === "ember" ? (
                  <>
                    <div style={{ ...titleStyle, fontSize: style.bodyFontSize, marginBottom: "2px" }}>{exp.role}</div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "2px" }}>
                      {exp.company}{exp.location ? ` | ${exp.location}` : ""}
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                      {joinDateRange(formatDate(exp.startDate), exp.currentlyWorking ? "Present" : formatDate(exp.endDate), "-")}
                    </div>
                  </>
                ) : layoutVariant !== "centered" ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "2px" }}>
                      <h3 style={{ ...titleStyle, margin: 0, fontSize: style.bodyFontSize }}>{exp.role}</h3>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, whiteSpace: "nowrap", marginLeft: "8px" }}>
                        {joinDateRange(formatDate(exp.startDate), exp.currentlyWorking ? "Present" : formatDate(exp.endDate), "–")}
                      </span>
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                      {exp.company}{exp.location ? ` | ${exp.location}` : ""}
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ marginBottom: "4px" }} className="flex items-center gap-2">
                      <p style={{ ...titleStyle, margin: 0, textTransform: "capitalize", fontSize: style.bodyFontSize }}>{exp.company}</p>
                      {exp.location && <span className="text-[12px]"> | {exp.location}</span>}
                    </div>
                    <p style={{ ...titleStyle, margin: "4px 0", fontSize: style.bodyFontSize }} className="flex items-center gap-2">
                      {exp.role}
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, fontWeight: "500" }}>
                        {joinDateRange(formatDate(exp.startDate), exp.currentlyWorking ? "Present" : formatDate(exp.endDate), "–", "| ")}
                      </span>
                    </p>
                  </>
                )}
                {exp.technologies && exp.technologies.length > 0 && (
                  <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize }}>
                    <span style={{ ...titleStyle, fontStyle: "italic" }}>Tech Stack:</span> <span className="italic">{exp.technologies.join(", ")}</span>
                  </p>
                )}
                {exp.description && (
                  <div style={{ paddingLeft: "20px", marginTop: "4px" }}>
                    {renderHTMLToReact(exp.description)}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null;

      case "Education":
        return education.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("EDUCATION", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {domainFamily === 'government_standard' ? (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 1fr 1fr', ...baseTextStyle, fontSize: style.bodyFontSize, fontWeight: 600, borderBottom: `1px solid ${style.headingColor}`, paddingBottom: '4px', marginBottom: '4px' }}>
                  <span>Degree / Course</span><span>Institution</span><span>Year</span><span>Score</span>
                </div>
                {education.map((edu, idx) => (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 1fr 1fr', ...baseTextStyle, fontSize: style.bodyFontSize, padding: '3px 0', borderBottom: '1px solid #e5e5e5' }}>
                    <span style={{ fontWeight: degreeWeight }}>{edu.degree}</span>
                    <span>{edu.school}</span>
                    <span>{edu.endDate ? formatDate(edu.endDate) : (edu.startDate ? formatDate(edu.startDate) : '')}</span>
                    <span>{formatEducationScoreCell(edu.scoreValue, edu.scoreType)}</span>
                  </div>
                ))}
              </div>
            ) : education.map((edu, idx) => (
              <div key={idx} style={{ marginBottom: "8px" }}>
                {layoutVariant === "executive" ? (
                  <>
                    <div style={{ ...baseTextStyle, fontWeight: "normal", fontSize: style.bodyFontSize, marginBottom: "2px", display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
                      <span style={{ color: style.headingColor, fontWeight: degreeWeight }}>{edu.degree}</span>
                      {formatEducationRange(edu) && <span style={{ fontWeight: "normal", whiteSpace: "nowrap" }}>{formatEducationRange(edu)}</span>}
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "2px" }}>
                      {edu.school}
                    </div>
                    {edu.scoreValue && (
                      <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize }}>{edu.scoreType}: {formatEducationScoreValue(edu.scoreValue, edu.scoreType)}</p>
                    )}
                  </>
                ) : layoutVariant === "classic" ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px", marginBottom: "2px" }}>
                      <span style={{ fontSize: style.bodyFontSize }}><span style={{ ...educationSchoolStyle }}>{edu.school} | </span><span style={{ ...educationTitleStyle }}>{edu.degree}</span></span>
                      {formatEducationRange(edu) && <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, whiteSpace: "nowrap" }}>{formatEducationRange(edu)}</span>}
                    </div>
                    {edu.scoreValue && (
                      <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize }}>{edu.scoreType}: {formatEducationScoreValue(edu.scoreValue, edu.scoreType)}</p>
                    )}
                  </>
                ) : layoutVariant === "classic-formal" ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "2px" }}>
                      <h3 style={{ ...educationSchoolStyle, margin: 0, fontSize: style.bodyFontSize }}>{edu.school}</h3>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, whiteSpace: "nowrap", marginLeft: "8px" }}>
                        {formatEducationRange(edu, " — ")}
                      </span>
                    </div>
                    <p style={{ ...educationTitleStyle, fontSize: style.bodyFontSize, fontStyle: "italic", margin: "2px 0" }}>{edu.degree}</p>
                    {edu.scoreValue && (
                      <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize }}>{edu.scoreType}: {formatEducationScoreValue(edu.scoreValue, edu.scoreType)}</p>
                    )}
                  </>
                ) : layoutVariant === "slate" ? (
                  <>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "2px", display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
                      <span style={{ color: style.headingColor, fontWeight: degreeWeight }}>{edu.degree}</span>
                      {formatEducationRange(edu) && <span style={{ whiteSpace: "nowrap" }}>{formatEducationRange(edu)}</span>}
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "2px" }}>{edu.school}</div>
                    {edu.scoreValue && (
                      <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize }}>{edu.scoreType}: {formatEducationScoreValue(edu.scoreValue, edu.scoreType)}</p>
                    )}
                  </>
                ) : layoutVariant === "pillar" || layoutVariant === "ember" ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px", marginBottom: "2px" }}>
                      <span style={{ ...educationTitleStyle, fontSize: style.bodyFontSize }}>{edu.degree}</span>
                      {formatEducationDateAndScore(edu) && <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, whiteSpace: "nowrap" }}>{formatEducationDateAndScore(edu)}</span>}
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "2px" }}>{edu.school}</div>
                  </>
                ) : layoutVariant === "aether" ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "2px" }}>
                      <h3 style={{ ...educationTitleStyle, margin: 0, fontSize: style.bodyFontSize }}>{edu.degree}</h3>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                        {formatEducationRange(edu)}
                      </span>
                    </div>
                    <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize, fontStyle: "italic" }}>{edu.school}</p>
                    {edu.scoreValue && (
                      <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize }}>{edu.scoreType}: {formatEducationScoreValue(edu.scoreValue, edu.scoreType)}</p>
                    )}
                  </>
                ) : (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "2px" }}>
                      <h3 style={{ ...educationTitleStyle, margin: 0, textTransform: "capitalize" }}>{edu.degree}</h3>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                        {formatEducationRange(edu)}
                      </span>
                    </div>
                    <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize, fontWeight: "normal", fontStyle: "italic" }}>{edu.school}</p>
                    {edu.scoreValue && (
                      <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize }}>{edu.scoreType}: {formatEducationScoreValue(edu.scoreValue, edu.scoreType)}</p>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        ) : null;

      case "Certificates and Clearances":
        return certificatesAndClearances && certificatesAndClearances.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(getSectionTitle("Certificates and Clearances"))}
            <div style={sectionBorderStyle("12px")} />
            <div>
              {certificatesAndClearances.map((cert, idx) => (
                <div key={idx} style={{ ...baseTextStyle, marginBottom: "4px", fontSize: style.bodyFontSize }}>
                  • <span style={{ ...titleStyle }}>{cert.name}</span>
                  {(cert.issuedBy) && <span> – {cert.issuedBy}</span>}
                  {(cert.year) && <span> ({cert.year})</span>}
                  {(cert.credentialId) && <span> | License: {cert.credentialId}</span>}
                  {hasExpiry(cert.expiryDate) && <span> | Expires: {formatDate(cert.expiryDate)}</span>}
                </div>
              ))}
            </div>
          </div>
        ) : null;

      case "Certifications":
        return certifications.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(getSectionTitle("Certifications"))}
            <div style={sectionBorderStyle("12px")} />
            {certifications.map((cert, idx) => {
              const restParts = certificationDetailParts(cert, formatDate);
              return (
                <div key={idx} style={{ ...baseTextStyle, marginBottom: "4px", display: "flex", alignItems: "flex-start", fontSize: style.bodyFontSize }}>
                  <span style={{ marginRight: "8px" }}>•</span>
                  <div>
                    <span style={{ ...titleStyle }}>{cert.name || cert.issuer}</span>
                    {restParts.length > 0 && <span>, {restParts.join(", ")}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null;

      case "Internships":
        return internships.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("INTERNSHIPS", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {internships.map((intern, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                {layoutVariant === "executive" ? (
                  <>
                    <div style={{ marginBottom: "2px" }}>
                      <span style={{ ...titleStyle, fontSize: style.bodyFontSize }}>{intern.role || intern.company}</span>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>{joinDateRange(formatDate(intern.startDate), intern.currentlyWorking ? "Current" : formatDate(intern.endDate), "-", ", ")}</span>
                    </div>
                    <div style={{ ...titleStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                      {intern.company}{intern.location ? <span style={{ fontWeight: "normal" }}>{`, ${intern.location}`}</span> : ""}
                    </div>
                  </>
                ) : layoutVariant === "classic" ? (
                  <>
                    <div style={{ marginBottom: "2px" }}>
                      <span style={{ ...titleStyle, fontSize: style.bodyFontSize, color: style.headingColor }}>{intern.role || intern.company}</span>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>{joinDateRange(formatDate(intern.startDate), intern.currentlyWorking ? "Present" : formatDate(intern.endDate), "—", " | ")}</span>
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                      {intern.company}{intern.location ? ` - ${intern.location}` : ""}
                    </div>
                  </>
                ) : layoutVariant === "classic-formal" ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "2px" }}>
                      <h3 style={{ ...titleStyle, margin: 0, fontSize: style.bodyFontSize }}>{intern.role || intern.company}</h3>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, whiteSpace: "nowrap", marginLeft: "8px" }}>
                        {joinDateRange(formatDate(intern.startDate), intern.currentlyWorking ? "Present" : formatDate(intern.endDate), "—")}
                      </span>
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                      {intern.company}{intern.location ? ` | ${intern.location}` : ""}
                    </div>
                  </>
                ) : layoutVariant === "slate" ? (
                  <>
                    <h3 style={{ ...titleStyle, fontSize: style.bodyFontSize, margin: "0 0 2px 0" }}>{intern.role || intern.company}</h3>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "4px" }}>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, fontStyle: "italic" }}>
                        {intern.company}{intern.location ? `, ${intern.location}` : ""}
                      </span>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, whiteSpace: "nowrap", marginLeft: "8px" }}>
                        {joinDateRange(formatDate(intern.startDate), intern.currentlyWorking ? "Current" : formatDate(intern.endDate), "—")}
                      </span>
                    </div>
                  </>
                ) : layoutVariant === "pillar" || layoutVariant === "ember" ? (
                  <>
                    <div style={{ ...titleStyle, fontSize: style.bodyFontSize, marginBottom: "2px" }}>{intern.role || intern.company}</div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "2px" }}>
                      {intern.company}{intern.location ? ` | ${intern.location}` : ""}
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                      {joinDateRange(formatDate(intern.startDate), intern.currentlyWorking ? "Present" : formatDate(intern.endDate), "-")}
                    </div>
                  </>
                ) : layoutVariant !== "centered" ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "2px" }}>
                      <h3 style={{ ...titleStyle, margin: 0, fontSize: style.bodyFontSize }}>{intern.role || intern.company}</h3>
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, whiteSpace: "nowrap", marginLeft: "8px" }}>
                        {joinDateRange(formatDate(intern.startDate), intern.currentlyWorking ? "Present" : formatDate(intern.endDate), "–")}
                      </span>
                    </div>
                    <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                      {intern.company}{intern.location ? ` | ${intern.location}` : ""}
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ marginBottom: "4px" }} className="flex items-center gap-2">
                      <p style={{ ...titleStyle, margin: 0, textTransform: "capitalize", fontSize: style.bodyFontSize }}>{intern.company}</p>
                      {intern.location && <span className="text-[12px]"> | {intern.location}</span>}
                    </div>
                    <p style={{ ...titleStyle, margin: "4px 0", fontSize: style.bodyFontSize }} className="flex items-center gap-2">
                      {intern.role}
                      <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, fontWeight: "500" }}>
                        {joinDateRange(formatDate(intern.startDate), intern.currentlyWorking ? "Present" : formatDate(intern.endDate), "–", "| ")}
                      </span>
                    </p>
                  </>
                )}
                {intern.technologies && intern.technologies.length > 0 && (
                  <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize }}>
                    <span style={{ ...titleStyle, fontStyle: "italic" }}>Tech Stack:</span> <span className="italic">{intern.technologies.join(", ")}</span>
                  </p>
                )}
                {intern.description && (
                  <div style={{ paddingLeft: "20px", marginTop: "4px" }}>
                    {renderHTMLToReact(intern.description)}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null;

      case "Projects":
        return projects.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(getSectionTitle("Projects"))}
            <div style={sectionBorderStyle("12px")} />
            {projects.map((proj, idx) => (
              <div key={idx} style={{ marginBottom: "4px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "2px" }}>
                  <h3 style={{ ...titleStyle, fontSize: style.bodyFontSize, margin: 0, textTransform: "capitalize" }}>
                    {proj.title}{proj.company?.trim() ? ` - ${proj.company.trim()}` : ""}
                  </h3>
                  {(proj.startDate || proj.endDate || proj.link) && (
                    <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize, whiteSpace: "nowrap", marginLeft: "8px" }}>
                      {(proj.startDate || proj.endDate) && (
                        <>{formatDate(proj.startDate)}{proj.startDate && proj.endDate ? " — " : ""}{formatDate(proj.endDate)}</>
                      )}
                      {(proj.startDate || proj.endDate) && proj.link && " | "}
                      {proj.link && (
                        <a href={proj.link} style={{ color: "#2563eb", textDecoration: "underline", fontWeight: "bold" }}>GitHub</a>
                      )}
                    </span>
                  )}
                </div>
                {proj.technologies.length > 0 && (
                  <p style={{ ...baseTextStyle, margin: "2px 0", fontSize: style.bodyFontSize }}>
                    <span style={{ ...titleStyle, fontStyle: "italic" }}>Tech Stack:</span> <span className="italic">{proj.technologies.join(", ")}</span>
                  </p>
                )}
                {proj.description && (
                  <div style={{ paddingLeft: "20px", marginTop: "4px", marginBottom: "4px", fontSize: style.bodyFontSize }}>
                    {renderHTMLToReact(proj.description)}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null;

      case "Languages":
        return languages.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("LANGUAGES", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            <div className="grid grid-cols-2 gap-2">
              {languages.map((lang, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "flex-start", fontSize: style.bodyFontSize, ...baseTextStyle }}>
                  <span style={{ marginRight: "8px" }}>•</span>
                  <span>
                    <span style={{ ...titleStyle, fontSize: style.bodyFontSize }}>{lang.name} </span> {lang.proficiency && <span style={{ fontSize: style.bodyFontSize }}> - {lang.proficiency}</span>}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null;

      case "Awards":
        return awards && awards.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("AWARDS", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {awards.map((award, idx) => (
              <div key={idx} style={{ marginBottom: "4px", display: "flex", alignItems: "flex-start" }}>
                <span style={{ marginRight: "8px", ...baseTextStyle }}>•</span>
                <div style={baseTextStyle}>
                  <span style={{ ...titleStyle, fontSize: style.bodyFontSize }}>{award.title || award.issuedBy}</span>
                  <span style={{ fontSize: style.bodyFontSize }}> {award.title && award.issuedBy && `- ${award.issuedBy} `}{award.year && `(${award.year})`}</span>
                </div>
              </div>
            ))}
          </div>
        ) : null;

      case "Achievements":
        return achievements && achievements.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(getSectionTitle("Achievements"))}
            <div style={sectionBorderStyle("12px")} />
            {achievements.map((achievement, idx) => (
              <AchievementRow
                key={idx}
                achievement={achievement}
                formatDate={formatDate}
                textStyle={{ ...baseTextStyle, fontSize: style.bodyFontSize }}
                renderDescription={renderHTMLToReact}
              />
            ))}
          </div>
        ) : null;

      case "Publications":
        return publications && publications.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(getSectionTitle("Publications"))}
            <div style={sectionBorderStyle("12px")} />
            {publications.map((pub, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                <h3 style={{ ...titleStyle, margin: "0 0 4px 0", fontSize: style.bodyFontSize }}>
                  {pub.title || pub.publicationName || pub.authors}
                </h3>
                {pub.authors && (
                  <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0" }}>
                    <span style={{ ...titleStyle }}>Authors:</span> {pub.authors}
                  </p>
                )}
                {(pub.publicationName || pub.date) && (
                  <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0" }}>
                    <span style={{ fontStyle: "italic" }}>{pub.publicationName}</span>{pub.publicationName && pub.date ? ` | ${formatDate(pub.date)}` : formatDate(pub.date)}
                  </p>
                )}
                {pub.url && (
                  <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0" }}>
                    <span style={{ ...titleStyle }}>URL:</span>{" "}
                    <a href={pub.url} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>{pub.url}</a>
                  </p>
                )}
                {pub.doi && (
                  <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0" }}>
                    <span style={{ ...titleStyle }}>DOI:</span>{" "}
                    <a href={`https://doi.org/${pub.doi}`} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>{pub.doi}</a>
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : null;

      case "Patents":
        return patents && patents.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("PATENTS", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {patents.map((pat, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                <h3 style={{ ...titleStyle, margin: "0 0 4px 0", fontSize: style.bodyFontSize }}>
                  {pat.title || pat.patentNumber}
                </h3>
                {pat.patentNumber && (
                  <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0" }}>
                    <span style={{ ...titleStyle, fontSize: style.bodyFontSize, fontWeight: "600" }}>Patent No:</span> {pat.patentNumber}
                  </p>
                )}
                {pat.status && (
                  <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0" }}>
                    <span style={{ ...titleStyle, fontSize: style.bodyFontSize, fontWeight: "600" }}>Status:</span> {pat.status}
                  </p>
                )}
                {pat.date && (
                  <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0", color: accent }}>
                    <span style={{ ...titleStyle, fontSize: style.bodyFontSize, fontWeight: "600" }}>Date:</span> {formatDate(pat.date)}
                  </p>
                )}
                {pat.description && (
                  <div style={{ paddingLeft: "12px", marginTop: "4px" }}>
                    {renderHTMLToReact(pat.description)}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null;

      case "Hobbies":
        return hobbies && hobbies.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("HOBBIES", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {hobbies.map((hobby, idx) => (
              <div key={idx} style={{ marginBottom: "10px" }}>
                <div className="flex gap-2">
                  {hobby.name && <h3 style={{ ...titleStyle, fontSize: style.bodyFontSize, margin: "0 0 4px 0" }}>{hobby.name}</h3>}
                  {hobby.proficiencyLevel && (
                    <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}> - ({hobby.proficiencyLevel})</span>
                  )}
                </div>
                {hobby.description && (
                  <div style={{ paddingLeft: "20px" }}>
                    {renderHTMLToReact(hobby.description)}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null;

      case "Interests":
        return interests && interests.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("INTERESTS", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {interests.map((interest, idx) => (
              <div key={idx} style={{ ...baseTextStyle }}>
                <div className="flex gap-2">
                  <div style={{ ...titleStyle, fontSize: style.bodyFontSize }}>{interest.name || interest.category}</div>
                  {interest.name && interest.category && (
                    <div style={{ fontSize: style.bodyFontSize }}> - ({interest.category})</div>
                  )}
                </div>
                {interest.description && (
                  <div style={{ marginTop: "4px", paddingLeft: "20px" }}>
                    {renderHTMLToReact(interest.description)}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null;

      case "Volunteering":
        return volunteering && volunteering.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("VOLUNTEERING", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {volunteering.map((vol, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <div>
                    <h3 style={{ ...titleStyle, margin: 0, fontSize: style.bodyFontSize }}>{vol.role || vol.organization}</h3>
                    {vol.role && (
                      <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "4px 0 0 0" }}>
                        {vol.organization}
                      </p>
                    )}
                  </div>
                  <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                    {formatDate(vol.startDate)} – {formatDate(vol.endDate)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : null;

      case "References":
        return references && references.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("REFERENCES", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {references.map((ref, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                <h3 style={{ ...titleStyle, margin: 0, fontSize: style.bodyFontSize }}>{ref.name || ref.relation}</h3>
                <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "4px 0 2px 0" }}>{ref.relation}</p>
                <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0" }}>{ref.contact}</p>
              </div>
            ))}
          </div>
        ) : null;

      case "Declaration":
        return (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("DECLARATION", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 12px 0" }}>
              {declaration || DEFAULT_DECLARATION}
            </p>
            <div style={{ display: "flex", gap: "40px", marginTop: "8px" }}>
              <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                <strong>Date:</strong> {data.declarationDate || "_______________"}
              </span>
              <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                <strong>Place:</strong> {data.declarationPlace || "_______________"}
              </span>
              <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}><strong>Signature:</strong> _______________</span>
            </div>
          </div>
        );

      case "Licenses":
      case "Licenses and Credentials":
        return licenses && licenses.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(getSectionTitle("Licenses and Credentials"))}
            <div style={sectionBorderStyle("12px")} />
            <div>
              {licenses.map((license, idx) => (
                <div key={idx} style={{ ...baseTextStyle, marginBottom: "4px", fontSize: style.bodyFontSize }}>
                  • <span style={{ ...titleStyle }}>{license.name}</span>
                  {(license.issuedBy) && <span> – {license.issuedBy}</span>}
                  {(license.year) && <span> ({license.year})</span>}
                  {(license.credentialId) && <span> | License: {license.credentialId}</span>}
                  {hasExpiry(license.expiryDate) && <span> | Expires: {formatDate(license.expiryDate)}</span>}
                </div>
              ))}
            </div>
          </div>
        ) : null;

      case "Vessels Operated":
        return vesselsOperated && vesselsOperated.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("VESSELS OPERATED", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {vesselsOperated.map((vessel, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                  <span style={{ ...titleStyle }}>
                    {vessel.vesselType}
                  </span>
                  {vessel.positionHeld && <span> | Position: {vessel.positionHeld}</span>}
                  {vessel.vesselSize && <span> ({vessel.vesselSize})</span>}
                  {vessel.tenure && <span> | Tenure: {vessel.tenure}</span>}
                  {vessel.crewSize && <span> | Crew: {vessel.crewSize}</span>}
                </div>
              </div>
            ))}
          </div>
        ) : null;

      case "Ports Experience":
        return portsExperience && portsExperience.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("PORTS EXPERIENCE", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {portsExperience.map((port, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                  <span style={{ ...titleStyle }}>
                    {port.portName}
                  </span>
                  {port.countryCode && <span> ({port.countryCode})</span>}
                  {port.region && <span>, {port.region}</span>}
                  {port.portCalls && <span> | Port Calls: {port.portCalls}</span>}
                </div>
              </div>
            ))}
          </div>
        ) : null;

      case "Sea Service Record":
        return seaServiceRecord && seaServiceRecord.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("SEA SERVICE RECORD", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {seaServiceRecord.map((record, idx) => (
              <div key={idx} style={{ marginBottom: "16px" }}>
                {record.currentRank && (
                  <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                    <strong className="text-black">Current Rank:</strong> {record.currentRank}
                  </div>
                )}
                {record.currentStatus && (
                  <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                    <strong className="text-black">Current Status:</strong> {record.currentStatus}
                  </div>
                )}
                {record.totalSeaService && (
                  <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                    <strong className="text-black">Total Sea Service:</strong> {record.totalSeaService}
                  </div>
                )}
                {record.licenseType && (
                  <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                    <strong className="text-black">License Type:</strong> {record.licenseType}
                  </div>
                )}
                {record.rankProgression && (
                  <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize, marginBottom: "4px" }}>
                    <strong className="text-black">Rank Progression:</strong> {record.rankProgression}
                  </div>
                )}
                {record.verificationDate && (
                  <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                    <strong className="text-black">Verification Date:</strong> {formatDate(record.verificationDate)}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null;

      case "Maritime Certifications":
        return maritimeCertifications && maritimeCertifications.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("MARITIME CERTIFICATIONS", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {maritimeCertifications.map((cert, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                  <span style={{ ...titleStyle }}>{cert.certificateType}</span>
                  {cert.issuingAuthority && <span> | {cert.issuingAuthority}</span>}
                  {cert.rankLevel && <span> | {cert.rankLevel}</span>}
                  {hasExpiry(cert.expiryDate) && <span> | Expires: {formatDate(cert.expiryDate)}</span>}
                  {cert.issueDate && <span> | Issued: {formatDate(cert.issueDate)}</span>}
                  {cert.verificationNumber && <span> | Cert #: {cert.verificationNumber}</span>}
                </div>
              </div>
            ))}
          </div>
        ) : null;

      case "Research Grants":
        return researchGrants && researchGrants.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("RESEARCH GRANTS", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {researchGrants.map((grant, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                  <span style={{ ...titleStyle }}>• {grant.grantTitle}</span>
                  {grant.amount && <span> | {grant.amount}</span>}
                  {grant.role && <span> ({grant.role})</span>}
                  {(grant.startYear || grant.endYear) && (
                    <span> | {grant.startYear}{grant.startYear && grant.endYear ? "-" : ""}{grant.endYear}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : null;

      case "Editorial Activities":
        return editorialActivities && editorialActivities.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("EDITORIAL ACTIVITIES", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {editorialActivities.map((activity, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                  <span style={{ ...titleStyle }}>• {activity.activityType}{(activity.organizationJournal || activity.startYear || activity.endYear || activity.reviewCount) ? ":" : ""}</span>
                  {activity.organizationJournal && <span> {activity.organizationJournal}</span>}
                  {(activity.startYear || activity.endYear) && (
                    <span>
                      {" "}({activity.startYear}
                      {activity.endYear ? `-${activity.endYear}` : ""})
                    </span>
                  )}
                  {activity.reviewCount && (
                    <span> | {activity.reviewCount} peer reviews</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : null;

      case "Conference Presentations":
        return conferencePresentations && conferencePresentations.length > 0 ? (
          <div style={{ marginBottom: "16px" }}>
            {renderSectionHeading(headingFor("CONFERENCE PRESENTATIONS", sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            {conferencePresentations.map((presentation, idx) => (
              <div key={idx} style={{ marginBottom: "12px" }}>
                <div style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                  <span style={{ ...titleStyle }}>
                    • {presentation.presentationType && `${presentation.presentationType}: `}
                    "{presentation.title}"
                  </span>
                  {presentation.conferenceName && <span> | {presentation.conferenceName}</span>}
                  {presentation.location && <span>, {presentation.location}</span>}
                  {presentation.year && <span> ({presentation.year})</span>}
                </div>
              </div>
            ))}
          </div>
        ) : null;

      default:
        return null;
    }
  };

  const displayName = domainFamily === "healthcare" && personalInfo.titlePrefix
    ? `${personalInfo.titlePrefix}. ${personalInfo.fullname}${personalInfo.qualifications ? `, ${personalInfo.qualifications}` : ""}`
    : domainFamily === "research_scholar" && personalInfo.qualifications
      ? `${personalInfo.fullname}, ${personalInfo.qualifications}`
      : personalInfo.fullname || "Full Name";

  const sectionBorderStyle = (mb: string): React.CSSProperties =>
    layoutVariant === "centered"
      ? { borderBottom: `1px solid ${style.headingColor}`, paddingTop: "8px", marginBottom: mb }
      : layoutVariant === "slate"
        ? { borderBottom: `1px solid ${accent}`, paddingTop: "4px", marginBottom: mb }
        : { marginBottom: mb };

  const renderSectionHeading = (title: string) => {
    if (layoutVariant === "classic-formal") {
      return (
        <h2 style={{ color: accent, fontSize: style.headingFontSize, fontWeight: "bold", textTransform: "uppercase", letterSpacing: "0.08em", textAlign: "center", backgroundColor: style.sectionHeaderBg || "#f0f0f0", paddingTop: "6px", paddingBottom: "6px", paddingLeft: "8px", paddingRight: "8px", marginTop: 0, marginRight: 0, marginBottom: "10px", marginLeft: 0, lineHeight: 1.2, display: "block" }}>
          {title}
        </h2>
      );
    }
    if (layoutVariant === "executive" || layoutVariant === "slate") {
      return (
        <h2 style={{
          color: accent,
          fontSize: style.headingFontSize,
          fontWeight: "bold",
          marginBottom: "6px",
        }}>
          {title.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())}
        </h2>
      );
    }
    if (layoutVariant === "centered") {
      return <h2 style={{ ...sectionHeadingStyle, marginBottom: 0 }}>{title}</h2>;
    }
    if (layoutVariant === "aether") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
          <span style={{ color: accent, fontSize: style.headingFontSize, fontWeight: "bold", textTransform: "uppercase", letterSpacing: "0.1em", whiteSpace: "nowrap" }}>
            {title}
          </span>
          <div style={{ height: "1px", width: "100%", backgroundColor: accent }} />
        </div>
      );
    }
    if (layoutVariant === "pillar" || layoutVariant === "ember") {
      return (
        <h2 style={{ fontSize: style.headingFontSize, fontWeight: "bold", color: accent, textTransform: "none", letterSpacing: "0.01em", margin: "0 0 8px 0" }}>
          {title.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())}
        </h2>
      );
    }
    return <h2 style={sectionHeadingStyle}>{title}</h2>;
  };

  const renderCoreCompetencies = () => {
    if (!coreCompetenciesSection) return null;
    // Render EVERY field, not only fields[0]. A Core Competencies section the
    // user created in the custom-section editor can hold several fields, and
    // until this section was pulled out of the generic custom-sections block
    // below, that block printed all of them. Reading only the first field here
    // would silently drop the rest from the rendered resume.
    const body = coreCompetenciesSection.fields.map((field) => {
      const fieldLabel = isRedundantCustomSectionFieldLabel(coreCompetenciesSection, field)
        ? null
        : <span className="font-semibold" style={titleStyle}>{field.fieldName}: </span>;
      if (Array.isArray(field.value)) {
        const list = field.value.filter(v => v?.trim());
        if (list.length === 0) return null;
        return (
          <div key={field.id}>
            {fieldLabel}
            <ul style={{ ...baseTextStyle, margin: 0, paddingLeft: "20px", fontSize: style.bodyFontSize, listStyleType: "disc" }}>
              {list.map((point, idx) => {
                const labelMatch = splitCompetencyLabel(point);
                return (
                  <li key={idx}>
                    {labelMatch ? (
                      <>
                        <strong>{labelMatch.label}</strong>
                        {labelMatch.rest ? ` ${labelMatch.rest}` : ""}
                      </>
                    ) : point}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      }
      // A manually-created Core Competencies section (via the custom-section
      // editor) can be a single text block rather than a list -- fall back to
      // the same HTML/newline-aware renderer the generic custom sections use,
      // so a user's own entry never silently disappears here.
      const text = field.value?.toString().trim();
      if (!text) return null;
      return (
        <div key={field.id} style={{ paddingLeft: "20px" }}>
          {fieldLabel}
          {renderHTMLToReact(text)}
        </div>
      );
    }).filter(Boolean);
    if (body.length === 0) return null;
    return (
      <div>
        {renderSectionHeading(customHeading(coreCompetenciesSection.sectionName, sectionTitles))}
        <div style={sectionBorderStyle("12px")} />
        {body}
      </div>
    );
  };

  const renderDomainPersonalInfo = () => {
    const fields: { label: string; value?: string; isUrl?: boolean }[] = [];
    if (domainFamily === 'healthcare') {
      // specialisation and medicalRegNo are shown in the header line
    } else if (domainFamily === 'legal') {
      if (personalInfo.barEnrollmentNo) fields.push({ label: 'Bar Enrollment No.', value: personalInfo.barEnrollmentNo });
      if (personalInfo.yearOfEnrollment) fields.push({ label: 'Year of Enrollment', value: personalInfo.yearOfEnrollment });
      if (personalInfo.courtsOfPractise) fields.push({ label: 'Courts Practised In', value: personalInfo.courtsOfPractise });
    } else if (domainFamily === 'marine_merchant_navy') {
      if (personalInfo.rank) fields.push({ label: 'Rank', value: personalInfo.rank });
      if (personalInfo.cocNumber) fields.push({ label: 'CoC Number', value: personalInfo.cocNumber });
      if (personalInfo.vesselTypes) fields.push({ label: 'Vessel Types', value: personalInfo.vesselTypes });
      if (personalInfo.stcwCertificates) fields.push({ label: 'STCW Certificates', value: personalInfo.stcwCertificates });
    } else if (domainFamily === 'research_scholar') {
      if (personalInfo.orcidId) fields.push({ label: 'ORCID', value: personalInfo.orcidId });
      if (personalInfo.hIndex) fields.push({ label: 'h-index', value: personalInfo.hIndex });
      if (personalInfo.googleScholarUrl) fields.push({ label: 'Google Scholar', value: personalInfo.googleScholarUrl, isUrl: true });
    }
    if (fields.length === 0) return null;
    const _hdrDivider = ['ember', 'classic-formal', 'classic', 'pillar', 'left-right', 'left-stacked'].includes(layoutVariant || '');
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 24px', marginBottom: '12px', padding: '8px 0', borderTop: _hdrDivider ? 'none' : `1px solid ${style.headingColor}`, borderBottom: `1px solid ${style.headingColor}` }}>
        {fields.map(({ label, value, isUrl }) => (
          <div key={label} style={{ ...baseTextStyle, fontSize: style.bodyFontSize, display: 'flex', gap: '4px' }}>
            <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{label}:</span>
            {isUrl
              ? <a href={value} target="_blank" rel="noopener noreferrer" style={{ color: 'blue', textDecoration: 'underline', wordBreak: 'break-all' }}>{value}</a>
              : <span style={{ wordBreak: 'break-word' }}>{value}</span>}
          </div>
        ))}
      </div>
    );
  };

  const renderHeader = () => {
    if (layoutVariant === "ember") {
      return (
        <div style={{ marginBottom: "16px" }}>
          <div style={{ textAlign: "right" }}>
            <h1 style={{ fontSize: style.nameFontSize, fontWeight: "bold", color: accent, margin: "0 0 4px 0" }}>
              {displayName}
            </h1>
            {professionalSummary?.targetRole && <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 6px 0", fontWeight: "500" }}>{professionalSummary.targetRole}</p>}
            {domainFamily === 'healthcare' && (personalInfo.specialisation || personalInfo.medicalRegNo) && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 6px 0", fontWeight: "500", textAlign: "right" }}>
                {[personalInfo.specialisation, personalInfo.medicalRegNo ? `Reg. No. ${personalInfo.medicalRegNo}` : ''].filter(Boolean).join(' | ')}
              </p>
            )}
            {personalInfo.email && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                {personalInfo.email}
              </p>
            )}
            {personalInfo.phone && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                {personalInfo.countryCode}{personalInfo.phone}
              </p>
            )}
            {personalInfo.location && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                {personalInfo.location}
              </p>
            )}
            {personalInfo.linkedinUrl && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                <a href={personalInfo.linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>LinkedIn</a>
              </p>
            )}
            {personalInfo.portfolioUrl && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                <a href={personalInfo.portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>Portfolio</a>
              </p>
            )}
            {personalInfo.githubUrl && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                <a href={personalInfo.githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>GitHub</a>
              </p>
            )}
            {personalInfo.work_mode && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                Open to <span style={{ textTransform: "capitalize" }}>{personalInfo.work_mode}</span>
              </p>
            )}
            {personalInfo.notice_period_days && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                Notice: {personalInfo.notice_period_days} days
              </p>
            )}
          </div>
          <hr style={{ border: "none", borderTop: "1px solid #d1d5db", margin: "10px 0 16px 0" }} />
        </div>
      );
    }
    if (layoutVariant === "classic-formal") {
      return (
        <div style={{ textAlign: "center", marginBottom: "4px" }}>
          <h1 style={{ ...nameStyle, textAlign: "center" }}>{displayName}</h1>
          {professionalSummary?.targetRole && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0" }}>
              {professionalSummary.targetRole}
            </p>
          )}
          {domainFamily === 'healthcare' && (personalInfo.specialisation || personalInfo.medicalRegNo) && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0", fontWeight: "500", textAlign: "center" }}>
              {[personalInfo.specialisation, personalInfo.medicalRegNo ? `Reg. No. ${personalInfo.medicalRegNo}` : ''].filter(Boolean).join(' | ')}
            </p>
          )}
          <div style={{ display: "flex", justifyContent: "center", gap: "24px", margin: "6px 0" }}>
            {personalInfo.email && (
              <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>{personalInfo.email}</span>
            )}
            {personalInfo.location && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                {personalInfo.location}
              </p>
            )}
            {personalInfo.phone && (
              <span style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>{personalInfo.countryCode}{personalInfo.phone}</span>
            )}
            {personalInfo.linkedinUrl && <a href={personalInfo.linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ ...baseTextStyle, fontSize: style.bodyFontSize, color: "blue", textDecoration: "underline" }}>LinkedIn</a>}
            {personalInfo.portfolioUrl && <a href={personalInfo.portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ ...baseTextStyle, fontSize: style.bodyFontSize, color: "blue", textDecoration: "underline" }}>Portfolio</a>}
            {personalInfo.githubUrl && <a href={personalInfo.githubUrl} target="_blank" rel="noopener noreferrer" style={{ ...baseTextStyle, fontSize: style.bodyFontSize, color: "blue", textDecoration: "underline" }}>GitHub</a>}
          </div>
          {(personalInfo.work_mode || personalInfo.notice_period_days) && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "4px 0 0 0", textAlign: "center" }}>
              {personalInfo.work_mode && <span>Open to <span style={{ textTransform: "capitalize" }}>{personalInfo.work_mode}</span></span>}
              {personalInfo.work_mode && personalInfo.notice_period_days && <span style={{ margin: "0 24px" }}>         </span>}
              {personalInfo.notice_period_days && <span>Notice: {personalInfo.notice_period_days} days</span>}
            </p>
          )}
          <hr style={{ border: "none", borderTop: `1px solid ${style.bodyColor}`, margin: "8px 0 16px 0" }} />
        </div>
      );
    }

    if (layoutVariant === "executive") {
      const contactParts: string[] = [];
      if (personalInfo.email) contactParts.push(personalInfo.email);
      if (personalInfo.location) contactParts.push(personalInfo.location);
      if (personalInfo.phone) contactParts.push(`${personalInfo.countryCode}${personalInfo.phone}`);
      if (personalInfo.work_mode) contactParts.push(`Open to ${personalInfo.work_mode.charAt(0).toUpperCase() + personalInfo.work_mode.slice(1)}`);
      if (personalInfo.notice_period_days) contactParts.push(`Notice: ${personalInfo.notice_period_days} days`);
      return (
        <div style={{ textAlign: "center", marginBottom: "4px" }}>
          <h1 style={{ ...nameStyle, textAlign: "center", fontSize: style.nameFontSize, marginBottom: "4px", textTransform: "none" }}>{displayName}</h1>
          {professionalSummary?.targetRole && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 6px 0" }}>
              {professionalSummary.targetRole}
            </p>
          )}
          {domainFamily === 'healthcare' && (personalInfo.specialisation || personalInfo.medicalRegNo) && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 6px 0", fontWeight: "500", textAlign: "center" }}>
              {[personalInfo.specialisation, personalInfo.medicalRegNo ? `Reg. No. ${personalInfo.medicalRegNo}` : ''].filter(Boolean).join(' | ')}
            </p>
          )}
          <hr style={{ border: "none", borderTop: `3px solid ${style.accentColor}`, margin: "6px 0" }} />
          <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "6px 0 16px 0" }}>
            {contactParts.join(" • ")}
            {personalInfo.linkedinUrl && <>{contactParts.length > 0 ? " • " : ""}<a href={personalInfo.linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>LinkedIn</a></>}
            {personalInfo.portfolioUrl && <>{(contactParts.length > 0 || personalInfo.linkedinUrl) ? " • " : ""}<a href={personalInfo.portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>Portfolio</a></>}
            {personalInfo.githubUrl && <>{(contactParts.length > 0 || personalInfo.linkedinUrl || personalInfo.portfolioUrl) ? " • " : ""}<a href={personalInfo.githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>GitHub</a></>}
          </p>
        </div>
      );
    }

    if (layoutVariant === "classic") {
      return (
        <div style={{ textAlign: "center", marginBottom: "4px" }}>
          <h1 style={{ ...nameStyle, textAlign: "center", fontSize: style.nameFontSize, marginBottom: "6px" }}>{displayName}</h1>
          {professionalSummary?.targetRole && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 4px 0" }}>
              {professionalSummary.targetRole}
            </p>
          )}
          {domainFamily === 'healthcare' && (personalInfo.specialisation || personalInfo.medicalRegNo) && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 4px 0", fontWeight: "500", textAlign: "center" }}>
              {[personalInfo.specialisation, personalInfo.medicalRegNo ? `Reg. No. ${personalInfo.medicalRegNo}` : ''].filter(Boolean).join(' | ')}
            </p>
          )}
          <div style={{ display: "flex", justifyContent: "center", gap: "20px", margin: "4px 0", ...baseTextStyle, fontSize: style.bodyFontSize }}>
            {personalInfo.email && <span>{personalInfo.email}</span>}
            {personalInfo.location && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize }}>
                {personalInfo.location}
              </p>
            )}
            {personalInfo.phone && <span>{personalInfo.countryCode}{personalInfo.phone}</span>}
            {personalInfo.linkedinUrl && <a href={personalInfo.linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>LinkedIn</a>}
            {personalInfo.portfolioUrl && <a href={personalInfo.portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>Portfolio</a>}
            {personalInfo.githubUrl && <a href={personalInfo.githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>GitHub</a>}
          </div>
          {(personalInfo.work_mode || personalInfo.notice_period_days) && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "4px 0 0 0", textAlign: "center" }}>
              {personalInfo.work_mode && <span>Open to <span style={{ textTransform: "capitalize" }}>{personalInfo.work_mode}</span></span>}
              {personalInfo.work_mode && personalInfo.notice_period_days && <span style={{ margin: "0 24px" }}>         </span>}
              {personalInfo.notice_period_days && <span>Notice: {personalInfo.notice_period_days} days</span>}
            </p>
          )}
          <hr style={{ border: "none", borderTop: `1px solid #d1d5db`, margin: "10px 0 16px 0" }} />
        </div>
      );
    }

    if (layoutVariant === "aether") {
      const contactParts: string[] = [];
      if (personalInfo.email) contactParts.push(personalInfo.email);
      if (personalInfo.phone) contactParts.push(`${personalInfo.countryCode}${personalInfo.phone}`);
      if (personalInfo.location) contactParts.push(personalInfo.location);
      if (personalInfo.work_mode) contactParts.push(`Open to ${personalInfo.work_mode.charAt(0).toUpperCase() + personalInfo.work_mode.slice(1)}`);
      if (personalInfo.notice_period_days) contactParts.push(`Notice: ${personalInfo.notice_period_days} days`);
      return (
        <div style={{ marginBottom: "16px" }}>
          <h1 style={{ fontSize: style.nameFontSize, fontWeight: "bold", color: accent, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "4px" }}>
            {displayName}
          </h1>
          {professionalSummary?.targetRole && <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 4px 0", fontWeight: "500" }}>{professionalSummary.targetRole}</p>}
          {domainFamily === 'healthcare' && (personalInfo.specialisation || personalInfo.medicalRegNo) && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 4px 0", fontWeight: "500" }}>
              {[personalInfo.specialisation, personalInfo.medicalRegNo ? `Reg. No. ${personalInfo.medicalRegNo}` : ''].filter(Boolean).join(' | ')}
            </p>
          )}
          {contactParts.length > 0 && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 2px 0" }}>
              {contactParts.join(" | ")}
            </p>
          )}
          {(personalInfo.linkedinUrl || personalInfo.portfolioUrl || personalInfo.githubUrl) && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 12px 0" }}>
              {personalInfo.linkedinUrl && <a href={personalInfo.linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>LinkedIn</a>}
              {personalInfo.portfolioUrl && <>{personalInfo.linkedinUrl ? " | " : ""}<a href={personalInfo.portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>Portfolio</a></>}
              {personalInfo.githubUrl && <>{(personalInfo.linkedinUrl || personalInfo.portfolioUrl) ? " | " : ""}<a href={personalInfo.githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>GitHub</a></>}
            </p>
          )}
        </div>
      );
    }
    if (layoutVariant === "pillar") {
      return (
        <div>
          <div style={{ borderLeft: `3px solid ${accent}`, paddingLeft: "12px", marginBottom: "10px" }}>
            <h1 style={{ fontSize: style.nameFontSize, fontWeight: "bold", color: accent, margin: "0 0 4px 0" }}>
              {displayName}
            </h1>
            {professionalSummary?.targetRole && <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 6px 0", fontWeight: "500" }}>{professionalSummary.targetRole}</p>}
            {domainFamily === 'healthcare' && (personalInfo.specialisation || personalInfo.medicalRegNo) && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 6px 0", fontWeight: "500" }}>
                {[personalInfo.specialisation, personalInfo.medicalRegNo ? `Reg. No. ${personalInfo.medicalRegNo}` : ''].filter(Boolean).join(' | ')}
              </p>
            )}
            {personalInfo.email && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                {personalInfo.email}
              </p>
            )}
            {personalInfo.phone && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                {personalInfo.countryCode}{personalInfo.phone}
              </p>
            )}
            {personalInfo.location && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                {personalInfo.location}
              </p>
            )}
            {personalInfo.linkedinUrl && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                <a href={personalInfo.linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>LinkedIn</a>
              </p>
            )}
            {personalInfo.portfolioUrl && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                <a href={personalInfo.portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>Portfolio</a>
              </p>
            )}
            {personalInfo.githubUrl && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                <a href={personalInfo.githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>GitHub</a>
              </p>
            )}
            {personalInfo.work_mode && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                Open to <span style={{ textTransform: "capitalize" }}>{personalInfo.work_mode}</span>
              </p>
            )}
            {personalInfo.notice_period_days && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "1px 0" }}>
                Notice: {personalInfo.notice_period_days} days
              </p>
            )}
          </div>
          <hr style={{ border: "none", borderTop: "1px solid #d1d5db", margin: "0 0 16px 0" }} />
        </div>
      );
    }

    if (layoutVariant === "slate") {
      return (
        <div style={{ marginBottom: "16px" }}>
          <h1 style={{ ...nameStyle, textAlign: "left", fontSize: style.nameFontSize, marginBottom: "2px", textTransform: "none" }}>{displayName}</h1>
          {professionalSummary?.targetRole && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 4px 0" }}>
              {professionalSummary.targetRole}
            </p>
          )}
          {domainFamily === 'healthcare' && (personalInfo.specialisation || personalInfo.medicalRegNo) && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 4px 0", fontWeight: "500" }}>
              {[personalInfo.specialisation, personalInfo.medicalRegNo ? `Reg. No. ${personalInfo.medicalRegNo}` : ''].filter(Boolean).join(' | ')}
            </p>
          )}
          {(personalInfo.location || personalInfo.phone || personalInfo.linkedinUrl || personalInfo.portfolioUrl || personalInfo.githubUrl || personalInfo.email) && (
            <div style={{ display: "flex", justifyContent: "space-between", ...baseTextStyle, fontSize: style.bodyFontSize }}>
              <div style={{ display: "flex", gap: "16px" }}>
                {personalInfo.location && <span>{personalInfo.location}</span>}
                {personalInfo.phone && <span>{personalInfo.countryCode}{personalInfo.phone}</span>}
                {personalInfo.linkedinUrl && <a href={personalInfo.linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>LinkedIn</a>}
                {personalInfo.portfolioUrl && <a href={personalInfo.portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>Portfolio</a>}
                {personalInfo.githubUrl && <a href={personalInfo.githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>GitHub</a>}
              </div>
              {personalInfo.email && <span>{personalInfo.email}</span>}
            </div>
          )}
          {(personalInfo.work_mode || personalInfo.notice_period_days) && (
            <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "4px 0 0 0" }}>
              {personalInfo.work_mode && <span>Open to <span style={{ textTransform: "capitalize" }}>{personalInfo.work_mode}</span></span>}
              {personalInfo.work_mode && personalInfo.notice_period_days && <span style={{ margin: "0 24px" }}>         </span>}
              {personalInfo.notice_period_days && <span>Notice: {personalInfo.notice_period_days} days</span>}
            </p>
          )}
        </div>
      );
    }

    if (layoutVariant === "left-right") {
      return (
        <div style={{ marginBottom: "4px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" }}>
            <div>
              <h1 className="text-4xl font-bold uppercase" style={{ ...nameStyle, textAlign: "left" }}>
                {displayName}
              </h1>
              {professionalSummary?.targetRole && (
                <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: 0, fontWeight: "500" }}>
                  {professionalSummary.targetRole}
                </p>
              )}
              {domainFamily === 'healthcare' && (personalInfo.specialisation || personalInfo.medicalRegNo) && (
                <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0 0", fontWeight: "500" }}>
                  {[personalInfo.specialisation, personalInfo.medicalRegNo ? `Reg. No. ${personalInfo.medicalRegNo}` : ''].filter(Boolean).join(' | ')}
                </p>
              )}
            </div>
            <div style={{ textAlign: "right", ...baseTextStyle, fontSize: style.bodyFontSize }}>
              {personalInfo.email && <div>{personalInfo.email}</div>}
              {personalInfo.phone && <div>{personalInfo.countryCode}{personalInfo.phone}</div>}
              {personalInfo.location && <div>{personalInfo.location}</div>}
              {personalInfo.linkedinUrl && <div><a href={personalInfo.linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>LinkedIn</a></div>}
              {personalInfo.portfolioUrl && <div><a href={personalInfo.portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>Portfolio</a></div>}
              {personalInfo.githubUrl && <div><a href={personalInfo.githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>GitHub</a></div>}
              {personalInfo.work_mode && <div>Open to <span style={{ textTransform: "capitalize" }}>{personalInfo.work_mode}</span></div>}
              {personalInfo.notice_period_days && <div>Notice: {personalInfo.notice_period_days} days</div>}
            </div>
          </div>
          <hr style={{ border: "none", borderTop: `2px solid ${style.headingColor}`, margin: "0 0 16px 0" }} />
        </div>
      );
    }

    if (layoutVariant === "left-stacked") {
      return (
        <div style={{ marginBottom: "4px" }}>
          <div style={{ marginBottom: "12px" }}>
            <h1 className="text-4xl font-bold uppercase" style={{ ...nameStyle, textAlign: "left" }}>
              {displayName}
            </h1>
            {professionalSummary?.targetRole && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0 6px", fontWeight: "500" }}>
                {professionalSummary.targetRole}
              </p>
            )}
            {domainFamily === 'healthcare' && (personalInfo.specialisation || personalInfo.medicalRegNo) && (
              <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 6px", fontWeight: "500" }}>
                {[personalInfo.specialisation, personalInfo.medicalRegNo ? `Reg. No. ${personalInfo.medicalRegNo}` : ''].filter(Boolean).join(' | ')}
              </p>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px", ...baseTextStyle, fontSize: style.bodyFontSize }}>
              <div>
                {personalInfo.email && <div>{personalInfo.email}</div>}
                {personalInfo.location && <div>{personalInfo.location}</div>}
                {personalInfo.portfolioUrl && <div><a href={personalInfo.portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>Portfolio</a></div>}
                {personalInfo.work_mode && <div style={{ marginTop: "4px" }}>Open to <span style={{ textTransform: "capitalize" }}>{personalInfo.work_mode}</span></div>}
              </div>
              <div>
                {personalInfo.phone && <div>{personalInfo.countryCode}{personalInfo.phone}</div>}
                {personalInfo.linkedinUrl && <div><a href={personalInfo.linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>LinkedIn</a></div>}
                {personalInfo.githubUrl && <div><a href={personalInfo.githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>GitHub</a></div>}
                {personalInfo.notice_period_days && <div style={{ marginTop: "4px" }}>Notice: {personalInfo.notice_period_days} days</div>}
              </div>
            </div>
          </div>
          <hr style={{ border: "none", borderTop: `2px solid ${style.headingColor}`, margin: "0 0 16px 0" }} />
        </div>
      );
    }

    // Default: centered
    return (
      <div style={{ marginBottom: "16px" }}>
        <h1 className="text-4xl font-bold uppercase" style={nameStyle}>
          {displayName}
        </h1>
        {professionalSummary?.targetRole && (
          <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: 0, textAlign: "center", fontWeight: "500", marginBottom: "4px" }}>
            {professionalSummary.targetRole}
          </p>
        )}
        {domainFamily === 'healthcare' && (personalInfo.specialisation || personalInfo.medicalRegNo) && (
          <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "0 0 4px", textAlign: "center", fontWeight: "500" }}>
            {[personalInfo.specialisation, personalInfo.medicalRegNo ? `Reg. No. ${personalInfo.medicalRegNo}` : ''].filter(Boolean).join(' | ')}
          </p>
        )}
        <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: 0, textAlign: "center" }}>
          {[personalInfo.email, personalInfo.location, personalInfo.phone ? `${personalInfo.countryCode}${personalInfo.phone}` : ""].filter(Boolean).join(" | ")}
          {personalInfo.linkedinUrl && <>{(personalInfo.location || personalInfo.email || personalInfo.phone) ? " | " : ""}<a href={personalInfo.linkedinUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>LinkedIn</a></>}
          {personalInfo.portfolioUrl && <>{(personalInfo.location || personalInfo.email || personalInfo.phone || personalInfo.linkedinUrl) ? " | " : ""}<a href={personalInfo.portfolioUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>Portfolio</a></>}
          {personalInfo.githubUrl && <>{(personalInfo.location || personalInfo.email || personalInfo.phone || personalInfo.linkedinUrl || personalInfo.portfolioUrl) ? " | " : ""}<a href={personalInfo.githubUrl} target="_blank" rel="noopener noreferrer" style={{ color: "blue", textDecoration: "underline" }}>GitHub</a></>}
        </p>
        {(personalInfo.work_mode || personalInfo.notice_period_days) && (
          <p style={{ ...baseTextStyle, fontSize: style.bodyFontSize, margin: "2px 0 0 0", textAlign: "center" }}>
            {personalInfo.work_mode && <span>Open to <span style={{ textTransform: "capitalize" }}>{personalInfo.work_mode}</span></span>}
            {personalInfo.work_mode && personalInfo.notice_period_days && <span> | </span>}
            {personalInfo.notice_period_days && <span>Notice: {personalInfo.notice_period_days} days</span>}
          </p>
        )}
      </div>
    );
  };

  return (
    <div style={{ ...baseTextStyle, padding: "32px", maxWidth: "900px", minHeight: "100vh", width: "100%" }}>
      {/* Header */}
      {markPreviewSection("Personal Info", renderHeader())}
      {renderDomainPersonalInfo()}

      {/* Render sections in order */}
      {sectionOrder && sectionOrder.length > 0 ? (() => {
        const items = sectionOrder
          .filter(s => s !== "Personal Info")
          .map(section => ({ section, rendered: markPreviewSection(section, renderSection(section)) }))
          .filter(({ rendered }) => rendered !== null);
        const coreCompetenciesRendered = renderCoreCompetencies();
        if (coreCompetenciesRendered) {
          const summaryIdx = items.findIndex(({ section }) => section === "Professional Summary");
          const ccItem = { section: "Core Competencies", rendered: coreCompetenciesRendered };
          items.splice(summaryIdx >= 0 ? summaryIdx + 1 : 0, 0, ccItem);
        }
        return items.map(({ section, rendered }, idx) => {
          const isLast = idx === items.length - 1;
          if (layoutVariant === "left-right" || layoutVariant === "left-stacked") {
            return (
              <React.Fragment key={section}>
                {rendered}
                {!isLast && <div style={{ borderBottom: `1px solid ${style.headingColor}`, margin: "0 0 16px 0" }} />}
              </React.Fragment>
            );
          }
          if (layoutVariant === "pillar" || layoutVariant === "ember") {
            return (
              <React.Fragment key={section}>
                {rendered}
                {!isLast && <hr style={{ border: "none", borderTop: "1px solid #d1d5db", margin: "6px 0 16px 0" }} />}
              </React.Fragment>
            );
          }
          // aether, classic, executive, slate, centered, and any other variant
          return (
            <React.Fragment key={section}>
              {rendered}
              {!isLast && <div style={{ height: "14px" }} />}
            </React.Fragment>
          );
        });
      })() : null}

      {/* Core Competencies is inserted into the ordered list above, which only
          runs when there IS an order. With an empty order (the prop's own
          default) that insertion never happens -- and the section is no longer
          in otherCustomSections either, because it was extracted out of it. So
          render it here instead of dropping it from the resume entirely. */}
      {(!sectionOrder || sectionOrder.length === 0) && renderCoreCompetencies()}

      {/* Custom Sections */}
      {otherCustomSections.map((section, sectionIdx) => (
        section.fields && section.fields.some(f => f.value && (typeof f.value === 'string' ? f.value.trim() !== '' : Array.isArray(f.value) ? f.value.some(v => v?.trim?.() !== '') : false)) && (
          <div key={sectionIdx} style={{ marginBottom: "16px" }}>
            {renderSectionHeading(customHeading(section.sectionName, sectionTitles))}
            <div style={sectionBorderStyle("12px")} />
            <div style={{ ...baseTextStyle }}>
              {section.fields.map((field) => {
                const hasValue = Array.isArray(field.value)
                  ? (field.value as string[]).some(v => v?.trim?.() !== '')
                  : field.value && field.value.toString().trim() !== '';

                if (!hasValue) return null;

                return (
                  <div key={field.id} style={{ marginBottom: "8px" }}>
                    {!isRedundantCustomSectionFieldLabel(section, field) && (
                      <span className="font-semibold" style={titleStyle}>{field.fieldName}: </span>
                    )}
                    {Array.isArray(field.value) ? (
                      <ul style={{ ...baseTextStyle, margin: 0, paddingLeft: "20px", fontSize: style.bodyFontSize, listStyleType: "disc" }}>
                        {(field.value as string[])
                          .filter(v => v?.trim?.() !== '')
                          .map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                      </ul>
                    ) : (
                      <div style={{ paddingLeft: "20px" }}>
                        {renderHTMLToReact(field.value?.toString() || '')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )
      ))}
    </div>
  );
};

export default Template2;
