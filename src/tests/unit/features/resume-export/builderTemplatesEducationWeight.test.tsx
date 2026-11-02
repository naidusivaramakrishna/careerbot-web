/**
 * Education text is regular weight in the five builder live-preview templates (TemplateOne-Five): the degree and
 * school are not bold, and the year stays at the right edge of the same row.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/app/(resume)/builder/creation/_context/ResumeContext';

vi.mock('@/app/(resume)/builder/creation/_context/ResumeContext', async importOriginal => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: {
      fontFamily: 'Arial', nameFontSize: '14pt', headingFontSize: '12pt', bodyFontSize: '11pt', lineSpacing: 1.4,
      headingColor: '#111111', bodyColor: '#333333', bold: false, italic: false,
    },
    sectionOrder: ['Education'],
  }),
}));

import TemplateOne from '@/app/(resume)/builder/creation/_components/templates/TemplateOne';
import TemplateTwo from '@/app/(resume)/builder/creation/_components/templates/TemplateTwo';
import TemplateThree from '@/app/(resume)/builder/creation/_components/templates/TemplateThree';
import TemplateFour from '@/app/(resume)/builder/creation/_components/templates/TemplateFour';
import TemplateFive from '@/app/(resume)/builder/creation/_components/templates/TemplateFive';

afterEach(cleanup);

const TEMPLATES = [
  ['TemplateOne', TemplateOne],
  ['TemplateTwo', TemplateTwo],
  ['TemplateThree', TemplateThree],
  ['TemplateFour', TemplateFour],
  ['TemplateFive', TemplateFive],
] as const;

const resume = (education: Record<string, unknown> = {}): ResumeData => ({
  personalInfo: { fullname: 'A B', email: 'a@b.c', countryCode: '+91', phone: '', location: '', linkedinUrl: '', githubUrl: '', portfolioUrl: '' },
  professionalSummary: { summary: '', targetRole: '' },
  education: [{ school: 'Krishna University', degree: 'B.Sc. Computer Science', startDate: '', endDate: '2023', scoreType: 'CGPA', scoreValue: '8.5', ...education }],
  workExperience: [], projects: [], certifications: [], achievements: [], volunteering: [], references: [],
  internships: [], awards: [], hobbies: [], interests: [], languages: [], publications: [], patents: [], skills: [],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  customSections: [],
}) as unknown as ResumeData;

// A weight heavier than regular, set on an element or inherited from one just above it.
const HEAVY = new Set(['bold', 'bolder', '500', '600', '700', '800', '900']);

describe('builder templates: education text', () => {
  it.each(TEMPLATES)('%s: the degree and school are regular weight', (_name, Tpl) => {
    const { container } = render(<Tpl data={resume()} style={{} as ResumeStyle} />);

    const leaves = Array.from(container.querySelectorAll<HTMLElement>('*')).filter(
      el => el.children.length === 0 && /krishna|b\.sc\./i.test(el.textContent ?? ''),
    );
    expect(leaves.length).toBeGreaterThan(0);

    for (const leaf of leaves) {
      let el: HTMLElement | null = leaf;
      for (let depth = 0; el && depth < 4; depth += 1, el = el.parentElement) {
        expect(HEAVY.has(el.style.fontWeight), `${el.tagName} ${el.style.fontWeight}`).toBe(false);
        expect(el.className, `${el.tagName} class`).not.toMatch(/\bfont-(bold|semibold|medium)\b/);
        if (/^H[1-6]$/.test(el.tagName)) expect(el.style.fontWeight).toBe('normal');
      }
    }
  });

  it.each(TEMPLATES)('%s: a start date with no end date leaves no dangling dash', (_name, Tpl) => {
    const { container } = render(<Tpl data={resume({ startDate: '2019', endDate: '' })} style={{} as ResumeStyle} />);

    const year = screen.getByText(/2019/);
    expect(year.textContent?.trim()).toBe('2019');
    expect(container.textContent).not.toMatch(/2019\s*[-–—]/);
  });

  it.each(TEMPLATES)('%s: both dates are shown as a range', (_name, Tpl) => {
    render(<Tpl data={resume({ startDate: '2019', endDate: '2023' })} style={{} as ResumeStyle} />);

    expect(screen.getByText(/2019/).textContent?.replace(/\s+/g, ' ').trim()).toBe('2019 – 2023');
  });

  it.each(TEMPLATES)('%s: the year is on the same row as the education title', (_name, Tpl) => {
    render(<Tpl data={resume()} style={{} as ResumeStyle} />);

    const row = screen.getByText('2023').closest('div[class*="justify-between"]') as HTMLElement | null;
    expect(row).not.toBeNull();
    expect(row?.textContent).toContain('B.Sc. Computer Science');
  });
});
