"use client";
import { hasExpiry } from "@/app/(resume)/templates/certificationLine";
import React from "react";
import { ResumeData, ResumeStyle, useResume } from "@/app/(resume)/builder/creation/_context/ResumeContext";
import { customHeading, headingFor } from "../../_utils/sectionTitles";
import type { SectionTitles } from "../../_lib/sectionTitleStorage";
import { hasRenderableCustomSectionContent, isRedundantCustomSectionFieldLabel } from "../../_utils/customSectionIdentity";
import AutoPaginator from "./AutoPaginator";
import { ExternalLink } from "lucide-react";
import SafeHTML from "@/modules/foundation/ui/doors/SafeHTML";
import AchievementRow from "../AchievementRow";
import { joinDateRange } from "@/app/(resume)/templates/_utils/dateRange";

interface Props {
  data: ResumeData;
  style: ResumeStyle;
  onPageCountChange?: (count: number) => void;
  /** Sections to print, in order (PreviewPanel passes the editor's main list). Defaults to the saved order. */
  sectionOrder?: string[];
  /** Names the user gave to sections (Rename): a heading shows the new name. */
  sectionTitles?: SectionTitles;
}

const TemplateThree: React.FC<Props> = ({ data, onPageCountChange, sectionOrder: sectionOrderProp, sectionTitles }) => {
  const { resumeStyle, sectionOrder: savedSectionOrder } = useResume();
  const sectionOrder = sectionOrderProp ?? savedSectionOrder;
  // The colour of the name and the section headings: the Color Theme (accentColor) when one is set, else the
  // style's own heading colour. The export is sent the same pair (accentColor || headingColor), so both match.
  const headingColor = resumeStyle.accentColor || resumeStyle.headingColor;
  const {
    personalInfo,
    professionalSummary,
    education,
    workExperience,
    projects,
    skills,
    certifications,
    achievements,
    volunteering,
    references,
    internships,
    awards,
    hobbies,
    interests,
    languages,
    publications,
    customSections,
  } = data;

  const formatDate = (dateString?: string): string => {
    if (!dateString) return "";

    if (/^[A-Za-z]{3}\s\d{2}$/.test(dateString)) {
      return dateString;
    }

    if (/^\d{4}-\d{2}$/.test(dateString)) {
      const [year, month] = dateString.split("-");
      const monthNames = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
      ];
      const monthIndex = parseInt(month, 10) - 1;
      return `${monthNames[monthIndex]} ${year.slice(-2)}`;
    }

    return dateString;
  };

  const baseTextStyle: React.CSSProperties = {
    fontFamily: resumeStyle.fontFamily,
    fontSize: resumeStyle.bodyFontSize,
    lineHeight: resumeStyle.lineSpacing,
    fontWeight: resumeStyle.bold ? "bold" : "normal",
    fontStyle: resumeStyle.italic ? "italic" : "normal",
    color: resumeStyle.bodyColor,
  };

  const headingStyle: React.CSSProperties = {
    color: headingColor,
    fontSize: resumeStyle.headingFontSize,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  };

  const nameStyle: React.CSSProperties = {
    fontSize: resumeStyle.nameFontSize,
    fontWeight: "bold",
    color: headingColor,
    textTransform: "uppercase",
  };

  const linkStyle: React.CSSProperties = {
    fontFamily: resumeStyle.fontFamily,
    fontSize: resumeStyle.bodyFontSize,
    lineHeight: resumeStyle.lineSpacing,
    color: resumeStyle.bodyColor,
    textDecoration: "none",
  };

  const linkIconStyle: React.CSSProperties = {
    display: "inline-block",
    marginLeft: "6px",
    verticalAlign: "middle",
    color: headingColor,
  };

  const titleStyle: React.CSSProperties = {
    ...baseTextStyle,
    color: headingColor,
    fontWeight: "bold",
  };

  // The degree is bold, as in the export (degree_bold: only Slate turns it off, and Slate is not drawn by this template);
  // the rest of the education text is regular weight (a heading element would otherwise default to bold).
  const educationTitleStyle: React.CSSProperties = { ...baseTextStyle, fontWeight: "bold" };

  const descriptionStyle: React.CSSProperties = {
    ...baseTextStyle,
  };

  const headingContainerStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    width: "100%",
    marginBottom: "0.75rem",
  };

  const headingLineStyle: React.CSSProperties = {
    flex: 1,
    borderTop: `1px solid #808080`,
    marginLeft: "1rem",
  };

  const renderSection = (section: string) => {
    switch (section) {
      case "Personal Info":
        return (
          // centered_header: name and contact both centered (matches backend minimalist_classic)
          <header className="mb-6 page-break-inside-avoid text-center" data-section="personal-info">
            <h1 className="uppercase font-bold mb-2" style={nameStyle}>
              {personalInfo.fullname || "FULL NAME"}
            </h1>
            <div className="flex items-center justify-center flex-wrap gap-x-1 resume-body-text" style={baseTextStyle}>
              {[
                personalInfo.email,
                personalInfo.phone && `${personalInfo.countryCode}${personalInfo.phone}`,
                personalInfo.location,
                personalInfo.linkedinUrl,
                personalInfo.githubUrl,
                personalInfo.portfolioUrl,
              ]
                .filter(Boolean)
                .map((item, index, array) => (
                  <React.Fragment key={index}>
                    <span>{item}</span>
                    {index < array.length - 1 && <span className="mx-1">|</span>}
                  </React.Fragment>
                ))}
            </div>
          </header>
        );

      case "Professional Summary":
        return (
          professionalSummary?.summary && (
            <section className="mb-6 page-break-inside-avoid" data-section="summary">
              <div style={headingContainerStyle}>
                <h2 style={headingStyle}>{headingFor("SUMMARY", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {/* ✅ Changed to support HTML formatting */}
              <SafeHTML content={professionalSummary.summary} className="text-justify resume-description" style={descriptionStyle} />
            </section>
          )
        );

      case "Work Experience":
        return (
          workExperience.length > 0 && (
            <section className="mb-6" data-section="work-experience">
              <div style={headingContainerStyle} className="page-break-after-avoid">
                <h2 style={headingStyle}>{headingFor("EXPERIENCE", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {workExperience.map((exp, idx) => (
                <div key={idx} className="mb-4 page-break-inside-avoid">
                  <div className="flex justify-between items-baseline mb-1">
                    <h3 className="font-bold" style={baseTextStyle}>
                      {exp.company}
                    </h3>
                    <span className="resume-body-text whitespace-nowrap ml-4" style={baseTextStyle}>
                      {joinDateRange(formatDate(exp.startDate), exp.currentlyWorking ? "Present" : formatDate(exp.endDate), "–")}
                    </span>
                  </div>
                  <div className="font-semibold mb-2" style={titleStyle}>
                    {exp.role}
                  </div>
                  {exp.projectTitle && (
                    <div className="resume-body-text mb-1" style={baseTextStyle}>Project: {exp.projectTitle}</div>
                  )}
                  {/* ✅ Changed to support HTML formatting */}
                  {exp.description && (
                    <SafeHTML content={exp.description} className="resume-description" style={descriptionStyle} />
                  )}
                </div>
              ))}
            </section>
          )
        );

      case "Education":
        return (
          education.length > 0 && (
            <section className="mb-6" data-section="education">
              <div style={headingContainerStyle} className="page-break-after-avoid">
                <h2 style={headingStyle}>{headingFor("EDUCATION", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {education.map((edu, idx) => (
                <div key={idx} className="mb-3 page-break-inside-avoid">
                  <div className="flex justify-between items-baseline">
                    <div className="flex-1">
                      <div style={educationTitleStyle}>
                        {edu.degree}
                      </div>
                      <div className="resume-body-text" style={baseTextStyle}>
                        {edu.school}
                      </div>
                      {edu.scoreType && edu.scoreValue && (
                        <div className="resume-body-text mt-1" style={baseTextStyle}>
                          {edu.scoreType}: {edu.scoreValue}{edu.scoreType === "Percentage" ? "%" : ""}
                        </div>
                      )}
                    </div>
                    <div className="resume-body-text whitespace-nowrap ml-4" style={baseTextStyle}>
                      {[edu.startDate, edu.endDate].filter(Boolean).map((d) => formatDate(d)).join(" – ")}
                    </div>
                  </div>
                </div>
              ))}
            </section>
          )
        );

      case "Projects":
        return (
          projects.length > 0 && (
            <section className="mb-6" data-section="projects">
              <div style={headingContainerStyle} className="page-break-after-avoid">
                <h2 style={headingStyle}>{headingFor("PROJECTS", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {projects.map((proj, idx) => (
                <div key={idx} className="mb-4 page-break-inside-avoid">
                  <div className="flex justify-between items-baseline mb-1">
                    <div className="font-bold flex items-center" style={titleStyle}>
                      <span>{proj.title}{proj.company?.trim() ? ` - ${proj.company.trim()}` : ""}</span>
                      {proj.link && (
                        <a
                          href={proj.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={linkIconStyle}
                          className="hover:opacity-70"
                          title={proj.link}
                        >
                          <ExternalLink size={14} />
                        </a>
                      )}
                    </div>
                    {(proj.startDate || proj.endDate) && (
                      <span className="resume-body-text whitespace-nowrap ml-4" style={baseTextStyle}>
                        {formatDate(proj.startDate)} – {formatDate(proj.endDate)}
                      </span>
                    )}
                  </div>
                  {/* ✅ Changed to support HTML formatting */}
                  {proj.description && (
                    <SafeHTML content={proj.description} className="mb-2 resume-description" style={descriptionStyle} />
                  )}
                  {proj.technologies && proj.technologies.length > 0 && (
                    <div className="resume-body-text" style={baseTextStyle}>
                      <span className="font-semibold">Technologies:</span> {proj.technologies.join(", ")}
                    </div>
                  )}
                </div>
              ))}
            </section>
          )
        );

      case "Skills":
        return (
          (skills.length > 0 || !!data.categorizedSkills) && (
            <section className="mb-6 page-break-inside-avoid" data-section="skills">
              <div style={headingContainerStyle}>
                <h2 style={headingStyle}>{headingFor("SKILLS", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {data.categorizedSkills ? (
                <div className="space-y-1" style={baseTextStyle}>
                  {(["programming_languages","frameworks","soft_skills","project_management","marketing_sales"] as const).map((key) => {
                    const categorySkills = data.categorizedSkills![key];
                    if (!categorySkills || categorySkills.length === 0) return null;
                    const label = key.split("_").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
                    return (
                      <div key={key}>
                        <span className="font-semibold">{label}: </span>
                        <span>{categorySkills.join(", ")}</span>
                      </div>
                    );
                  })}
                  {(data.categorizedSkills.custom_categories || []).map((custom) => {
                    if (!custom.skills || custom.skills.length === 0) return null;
                    return (
                      <div key={custom.id}>
                        <span className="font-semibold">{custom.name || "Other"}: </span>
                        <span>{custom.skills.join(", ")}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <ul className="list-disc pl-5 grid grid-cols-2 gap-x-6 gap-y-1" style={baseTextStyle}>
                  {skills.map((skill, idx) => (
                    <li key={idx}>{skill}</li>
                  ))}
                </ul>
              )}
            </section>
          )
        );

      case "Internships":
        return (
          internships.length > 0 && (
            <section className="mb-6" data-section="internships">
              <div style={headingContainerStyle} className="page-break-after-avoid">
                <h2 style={headingStyle}>{headingFor("INTERNSHIPS", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {internships.map((intern, idx) => (
                <div key={idx} className="mb-4 page-break-inside-avoid">
                  <div className="flex justify-between items-baseline mb-1">
                    <h3 className="font-bold" style={baseTextStyle}>
                      {intern.company}
                    </h3>
                    <span className="resume-body-text whitespace-nowrap ml-4" style={baseTextStyle}>
                      {joinDateRange(formatDate(intern.startDate), intern.currentlyWorking ? "Present" : formatDate(intern.endDate), "–")}
                    </span>
                  </div>
                  <div className="font-semibold mb-2" style={titleStyle}>
                    {intern.role || intern.company}
                  </div>
                  {intern.projectTitle && (
                    <div className="resume-body-text mb-1" style={baseTextStyle}>Project: {intern.projectTitle}</div>
                  )}
                  {/* ✅ Changed to support HTML formatting */}
                  {intern.description && (
                    <SafeHTML content={intern.description} className="resume-description" style={descriptionStyle} />
                  )}
                </div>
              ))}
            </section>
          )
        );

      case "Certifications":
        return (
          certifications.length > 0 && (
            <section className="mb-6" data-section="certifications">
              <div style={headingContainerStyle} className="page-break-after-avoid">
                <h2 style={headingStyle}>{headingFor("CERTIFICATIONS", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {certifications.map((cert, idx) => (
                <div key={idx} className="mb-2 flex items-start">
                  <span className="mr-2" style={baseTextStyle}>•</span>
                  <div style={baseTextStyle}>
                    <div>
                      {/* @ts-expect-error TS2339 AB#3598: pre-existing type error (cert.issuedBy / cert.year), moved as-is */}
                      <span className="font-medium" style={titleStyle}>{cert.name || cert.issuedBy || cert.issuer}</span>
                      {/* @ts-expect-error TS2339 AB#3598: pre-existing type error (cert.issuedBy / cert.year), moved as-is */}
                      {(cert.issuedBy || cert.issuer) && <span style={baseTextStyle}> - {cert.issuedBy || cert.issuer}</span>}
                    </div>
                    <div className="resume-body-text mt-1" style={baseTextStyle}>
                      {/* @ts-expect-error TS2339 AB#3598: pre-existing type error (cert.issuedBy / cert.year), moved as-is */}
                      {(cert.year || cert.issueDate) && <span>Issued: {cert.year || cert.issueDate}</span>}
                      {hasExpiry(cert.expiryDate) && (
                        <span className="ml-3">
                          Expires: {cert.expiryDate}
                        </span>
                      )}
                    </div>
                    {cert.credentialId && (
                      <div className="resume-body-text mt-1" style={baseTextStyle}>
                        Credential ID: {cert.credentialId}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </section>
          )
        );

      case "Achievements":
        return (
          achievements.length > 0 && (
            <section className="mb-6" data-section="achievements">
              <div style={headingContainerStyle} className="page-break-after-avoid">
                <h2 style={headingStyle}>{headingFor("ACHIEVEMENTS", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {achievements.map((achievement, idx) => (
                <AchievementRow
                  key={idx}
                  achievement={achievement}
                  formatDate={formatDate}
                  textStyle={baseTextStyle}
              spacing="8px"
                  renderDescription={(html) => <SafeHTML content={html} className="resume-description" style={descriptionStyle} />}
                />
              ))}
            </section>
          )
        );

      case "Awards":
        return (
          awards.length > 0 && (
            <section className="mb-6" data-section="awards">
              <div style={headingContainerStyle} className="page-break-after-avoid">
                <h2 style={headingStyle}>{headingFor("AWARDS", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {awards.map((award, idx) => (
                <div key={idx} className="mb-2 flex items-start" style={baseTextStyle}>
                  <span className="mr-2">•</span>
                  <div>
                    <span className="font-semibold" style={titleStyle}>{award.title || award.issuedBy}</span>
                    <span style={baseTextStyle}>
                      {award.issuedBy && <> — {award.issuedBy}</>}
                      {award.year && <> ({award.year})</>}
                    </span>
                  </div>
                </div>
              ))}
            </section>
          )
        );

      case "Volunteering":
        return (
          volunteering.length > 0 && (
            <section className="mb-6" data-section="volunteering">
              <div style={headingContainerStyle} className="page-break-after-avoid">
                <h2 style={headingStyle}>{headingFor("VOLUNTEERING", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {volunteering.map((vol, idx) => (
                <div key={idx} className="mb-3 page-break-inside-avoid">
                  <div className="flex justify-between items-baseline">
                    <div>
                      <div className="font-bold" style={titleStyle}>
                        {vol.role || vol.organization}
                      </div>
                      <div className="resume-body-text" style={baseTextStyle}>
                        {vol.role && vol.organization}
                      </div>
                    </div>
                    <div className="resume-body-text whitespace-nowrap ml-4" style={baseTextStyle}>
                      {formatDate(vol.startDate)} – {formatDate(vol.endDate)}
                    </div>
                  </div>
                </div>
              ))}
            </section>
          )
        );

      case "Hobbies":
        return (
          hobbies.length > 0 && (
            <section className="mb-6 page-break-inside-avoid" data-section="hobbies">
              <div style={headingContainerStyle}>
                <h2 style={headingStyle}>{headingFor("HOBBIES", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {hobbies.map((hobby, idx) => (
                <div key={idx} className="mb-2">
                  {hobby.name && <span className="font-semibold" style={titleStyle}>{hobby.name}</span>}
                  {/* ✅ Changed to support HTML formatting */}
                  {hobby.description && (
                    <SafeHTML as="span" content={` — ${hobby.description}`} className="resume-description" style={descriptionStyle} />
                  )}
                  {hobby.proficiencyLevel && <span className="resume-body-text" style={baseTextStyle}> ({hobby.proficiencyLevel})</span>}
                </div>
              ))}
            </section>
          )
        );

      case "Interests":
        return (
          interests.length > 0 && (
            <section className="mb-6 page-break-inside-avoid" data-section="interests">
              <div style={headingContainerStyle}>
                <h2 style={headingStyle}>{headingFor("INTERESTS", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {interests.map((interest, idx) => (
                <div key={idx} className="mb-2">
                  <span className="font-semibold" style={titleStyle}>{interest.name || interest.category}</span>
                  {interest.category && <span className="resume-body-text" style={baseTextStyle}> ({interest.category})</span>}
                  {/* ✅ Changed to support HTML formatting */}
                  {interest.description && (
                    <SafeHTML as="span" content={` — ${interest.description}`} className="resume-description" style={descriptionStyle} />
                  )}
                </div>
              ))}
            </section>
          )
        );

      case "Languages":
        return (
          languages.length > 0 && (
            <section className="mb-6 page-break-inside-avoid" data-section="languages">
              <div style={headingContainerStyle}>
                <h2 style={headingStyle}>{headingFor("LANGUAGES", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {languages.map((lang, idx) => (
                  <div key={idx} className="flex items-start" style={baseTextStyle}>
                    <span className="mr-2">•</span>
                    <div>
                      <span className="font-semibold" style={titleStyle}>{lang.name}</span>
                      {lang.proficiency && <span style={baseTextStyle}> — {lang.proficiency}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )
        );

      case "Publications":
        return (
          publications.length > 0 && (
            <section className="mb-6" data-section="publications">
              <div style={headingContainerStyle} className="page-break-after-avoid">
                <h2 style={headingStyle}>{headingFor("PUBLICATIONS", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {publications.map((pub, idx) => (
                <div key={idx} className="mb-3 page-break-inside-avoid">
                  <div className="font-semibold flex items-center" style={titleStyle}>
                    <span>{pub.title || pub.publicationName || pub.authors}</span>
                    {pub.url && (
                      <a
                        href={pub.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={linkIconStyle}
                        className="hover:opacity-70"
                        title={pub.url}
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                  <div className="resume-body-text" style={baseTextStyle}>
                    {pub.authors}
                  </div>
                  <div className="resume-body-text" style={baseTextStyle}>
                    <span className="italic">{pub.publicationName}</span>
                    {pub.date && <> • {formatDate(pub.date)}</>}
                  </div>
                </div>
              ))}
            </section>
          )
        );

      case "References":
        return (
          references.length > 0 && (
            <section className="mb-6 page-break-inside-avoid" data-section="references">
              <div style={headingContainerStyle} className="page-break-after-avoid">
                <h2 style={headingStyle}>{headingFor("REFERENCES", sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              {references.map((ref, idx) => (
                <div key={idx} className="mb-3 page-break-inside-avoid">
                  <div className="font-semibold" style={titleStyle}>
                    {ref.name || ref.relation}
                  </div>
                  {ref.relation && <div className="resume-body-text" style={baseTextStyle}>{ref.relation}</div>}
                  {ref.contact && <div className="resume-body-text" style={baseTextStyle}>{ref.contact}</div>}
                </div>
              ))}
            </section>
          )
        );

      default:
        // Check if it's a custom section
        const customSection = customSections?.find(cs => cs.id === section || cs.sectionName === section);
        if (customSection && hasRenderableCustomSectionContent(customSection)) {
          return (
            <section className="mb-6">
              <div style={headingContainerStyle}>
                <h2 style={headingStyle}>{customHeading(customSection.sectionName, sectionTitles)}</h2>
                <div style={headingLineStyle}></div>
              </div>
              <div className="space-y-3">
                {customSection.fields.map((field) => {
                  const hasValue = field.fieldType === "list"
                    ? (field.value as string[]).some(v => v.trim() !== "")
                    : field.value && field.value.toString().trim() !== "";

                  if (!hasValue) return null;

                  return (
                    <div key={field.id} className="mb-2">
                      {!isRedundantCustomSectionFieldLabel(customSection, field) && (
                        <span className="font-semibold" style={titleStyle}>{field.fieldName}: </span>
                      )}
                      {field.fieldType === "list" ? (
                        <ul className="list-disc pl-5" style={baseTextStyle}>
                          {(field.value as string[])
                            .filter(v => v.trim() !== "")
                            .map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                        </ul>
                      ) : field.fieldType === "url" ? (
                        <a
                          href={field.value as string}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={linkStyle}
                          className="hover:underline"
                        >
                          {field.value as string}
                        </a>
                      ) : field.fieldType === "textarea" ? (
                        <SafeHTML content={field.value as string} className="resume-description" style={descriptionStyle} />
                      ) : (
                        <div style={baseTextStyle}>{field.value as string}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }
        return null;
    }
  };

  return (
    <>
      {/* ✅ Global CSS for bold/italic/underline visibility across ALL sections */}
      <style jsx global>{`
        .resume-description b,
        .resume-description strong {
          font-weight: 700 !important;
          color: #1a1a1a !important;
        }

        .resume-description i,
        .resume-description em {
          font-style: italic !important;
        }

        .resume-description u {
          text-decoration: underline !important;
        }

        .resume-description ul {
          list-style-type: disc;
          padding-left: 1.5rem;
          margin-top: 0.5rem;
        }

        .resume-description ol {
          list-style-type: decimal;
          padding-left: 1.5rem;
          margin-top: 0.5rem;
        }

        .resume-description li {
          margin-bottom: 0.25rem;
        }
      `}</style>

      <AutoPaginator onPageCountChange={onPageCountChange}>
        {sectionOrder.map((section, idx) => (
          <React.Fragment key={idx}>{renderSection(section)}</React.Fragment>
        ))}
      </AutoPaginator>
    </>
  );
};

export default TemplateThree;

