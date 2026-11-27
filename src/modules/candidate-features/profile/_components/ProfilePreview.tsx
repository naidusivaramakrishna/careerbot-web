"use client";
import DOMPurify from 'dompurify';
import { formatDateRange } from '@/modules/foundation/utils/doors/formatDate';
import { ProfileData } from '../_types/ProfileData';

interface ProfilePreviewProps {
  profile: ProfileData;
}

// formatDateRange anchors date-only values at noon UTC, so the month never shifts for users west of UTC.
const dateRange = (start?: string, end?: string, current?: boolean): string =>
  formatDateRange(start, current ? 'Present' : end);

const SectionHeading = ({ title }: { title: string }) => (
  <h2 className="text-sm font-semibold uppercase tracking-wide text-[#2257a7] border-b border-gray-200 pb-1 mb-3">
    {title}
  </h2>
);

const EmptyNote = ({ text }: { text: string }) => (
  <p className="text-xs text-gray-400 italic">{text}</p>
);

/** Read-only view of the profile sections, in the order they appear in the tabs. */
export default function ProfilePreview({ profile }: ProfilePreviewProps) {
  const info = profile.personalInformation ?? {};
  const education = profile.education ?? [];
  const experience = profile.workExperience ?? [];
  const skills = profile.skills ?? [];
  const certifications = profile.certifications ?? [];
  const projects = profile.projects ?? [];

  // Descriptions are saved as HTML lists; plain text with newlines is shown with line breaks.
  const safeDescription = (html: string) =>
    DOMPurify.sanitize(html.includes('<') ? html : html.replace(/\n/g, '<br />'));

  const contactLine = [info.email, info.phone, info.location].filter(Boolean).join('  ·  ');
  const links = [info.linkedin, info.github, info.website].filter(Boolean) as string[];

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 md:p-8 space-y-8">
      {/* Personal information */}
      <section>
        <SectionHeading title="Personal Information" />
        {!info.fullName && !info.headline && !contactLine && !info.summary && !links.length ? (
          <EmptyNote text="No personal information added yet." />
        ) : (
          <div className="space-y-2">
            {info.fullName && <p className="text-xl font-bold text-black">{info.fullName}</p>}
            {info.headline && <p className="text-sm text-slate-700">{info.headline}</p>}
            {contactLine && <p className="text-xs text-gray-500">{contactLine}</p>}
            {links.length > 0 && <p className="text-xs text-[#2257a7] break-all">{links.join('  ·  ')}</p>}
            {info.summary && <p className="text-sm text-gray-700 whitespace-pre-line pt-1">{info.summary}</p>}
          </div>
        )}
      </section>

      {/* Education */}
      <section>
        <SectionHeading title="Education" />
        {education.length === 0 ? (
          <EmptyNote text="No education added yet." />
        ) : (
          <div className="space-y-4">
            {education.map((edu, index) => (
              <div key={edu.id ?? index}>
                <p className="text-sm font-semibold text-black">{edu.degree || 'Degree'}{edu.stream ? `, ${edu.stream}` : ''}</p>
                <p className="text-sm text-gray-700">{edu.institution}</p>
                <p className="text-xs text-gray-500">
                  {dateRange(edu.start_date, edu.end_date, edu.currently_studying)}
                  {edu.cgpa ? `  ·  CGPA ${edu.cgpa}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Work experience */}
      <section>
        <SectionHeading title="Work Experience" />
        {experience.length === 0 ? (
          <EmptyNote text="No work experience added yet." />
        ) : (
          <div className="space-y-5">
            {experience.map((exp, index) => (
              <div key={exp.id ?? index}>
                <p className="text-sm font-semibold text-black">{exp.job_title || 'Job title'}</p>
                <p className="text-sm text-gray-700">
                  {[exp.company, exp.location].filter(Boolean).join(', ')}
                </p>
                <p className="text-xs text-gray-500">
                  {dateRange(exp.start_date, exp.end_date, exp.currently_working)}
                </p>
                {exp.description && (
                  <div
                    className="text-sm text-gray-700 mt-2 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1"
                    dangerouslySetInnerHTML={{ __html: safeDescription(exp.description) }}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Skills */}
      <section>
        <SectionHeading title="Skills" />
        {skills.length === 0 ? (
          <EmptyNote text="No skills added yet." />
        ) : (
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <span key={skill} className="text-xs px-2.5 py-1 rounded-full bg-[#EEF3FB] text-[#2257a7] border border-[#dde8f7]">
                {skill}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Certifications */}
      <section>
        <SectionHeading title="Certifications" />
        {certifications.length === 0 ? (
          <EmptyNote text="No certifications added yet." />
        ) : (
          <p className="text-sm text-gray-700">
            {certifications.map((cert, index) => {
              const range = dateRange(cert.start_date, cert.end_date);
              return (
                <span key={cert.id ?? index}>
                  {index > 0 && ', '}
                  <strong className="font-semibold text-black">{cert.certification_name || 'Certification'}</strong>
                  {cert.issuer && `, ${cert.issuer}`}
                  {range && `, ${range}`}
                </span>
              );
            })}
          </p>
        )}
      </section>

      {/* Projects */}
      <section>
        <SectionHeading title="Projects" />
        {projects.length === 0 ? (
          <EmptyNote text="No projects added yet." />
        ) : (
          <div className="space-y-5">
            {projects.map((project, index) => (
              <div key={project.id ?? index}>
                <p className="text-sm font-semibold text-black">{project.project_name || 'Project name'}</p>
                {project.role && <p className="text-sm text-gray-700">{project.role}</p>}
                <p className="text-xs text-gray-500">
                  {dateRange(project.start_date, project.end_date)}
                  {project.technologies ? `  ·  ${project.technologies}` : ''}
                </p>
                {project.project_link && (
                  <p className="text-xs text-[#2257a7] break-all">{project.project_link}</p>
                )}
                {project.description && (
                  <div
                    className="text-sm text-gray-700 mt-2 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1"
                    dangerouslySetInnerHTML={{ __html: safeDescription(project.description) }}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
