/**
 * PR #519 ai-review (8808f413) P2 (cross-check regrade): the government-standard
 * education table printed a UK classification as "2:1 Classification"; the other
 * layouts and the export print "Classification: 2:1".
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
import Template3 from '@/modules/candidate-features/resume-builder/templates/Template3';

afterEach(cleanup);

const style = {
  fontFamily: 'Arial', nameFontSize: '14pt', headingFontSize: '12pt', bodyFontSize: '11pt', lineSpacing: 1.4,
  headingColor: '#111111', bodyColor: '#333333', bold: false, italic: false,
} as unknown as ResumeStyle;

const resume = (scoreType: string, scoreValue: string): ResumeData => ({
  personalInfo: { fullname: 'A B', email: 'a@b.c', countryCode: '+44', phone: '', location: '', linkedinUrl: '', githubUrl: '', portfolioUrl: '' },
  professionalSummary: { summary: '', targetRole: '' },
  education: [{ school: 'Example University', degree: 'BSc Physics', startDate: '', endDate: '2023', scoreType, scoreValue }],
  workExperience: [], projects: [], certifications: [], achievements: [], volunteering: [], references: [],
  internships: [], awards: [], hobbies: [], interests: [], languages: [], publications: [], patents: [], skills: [],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  customSections: [],
}) as unknown as ResumeData;

const scoreCell = (container: HTMLElement) => container.querySelector('tbody tr td:last-child')?.textContent;

describe('Template3 government table: score cell', () => {
  it('prints Classification: 2:1', () => {
    const { container } = render(
      <Template3 data={resume('Classification', '2:1')} style={style} domainFamily="government_standard" sectionOrder={['Education']} region="uk" />,
    );
    expect(scoreCell(container)).toBe('Classification: 2:1');
  });

  it('keeps "8.5 CGPA" for a numeric score (control)', () => {
    const { container } = render(
      <Template3 data={resume('CGPA', '8.5')} style={style} domainFamily="government_standard" sectionOrder={['Education']} />,
    );
    expect(scoreCell(container)).toBe('8.5 CGPA');
  });
});
