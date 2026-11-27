/**
 * The Style & Layout font size reaches every line of the five builder live-preview templates (TemplateOne-Five).
 *
 * usePreviewLayout scales the inline font sizes it finds, so a line is only scaled if its size is written inline
 * on it (or inherited from an ancestor that has one). A class that sets a size (resume-body-text, text-sm, ...)
 * and no inline size would stay at its own size while the export prints it at the chosen one.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';

const SECTIONS = [
  'Personal Info', 'Professional Summary', 'Skills', 'Work Experience', 'Internships', 'Education', 'Projects',
  'Certifications', 'Awards', 'Achievements', 'Publications', 'Languages', 'Hobbies', 'Interests', 'Volunteering',
  'References',
];

vi.mock('@/modules/candidate-features/resume-builder/creation/_context/ResumeContext', async importOriginal => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: {
      fontFamily: 'Arial', nameFontSize: '14pt', headingFontSize: '12pt', bodyFontSize: '11pt', lineSpacing: 1.4,
      headingColor: '#111111', bodyColor: '#333333', bold: false, italic: false,
    },
    sectionOrder: SECTIONS,
  }),
}));

import { applyPreviewLayout } from '@/modules/candidate-features/resume-builder/creation/_hooks/usePreviewLayout';
import TemplateOne from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne';
import TemplateTwo from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo';
import TemplateThree from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree';
import TemplateFour from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour';
import TemplateFive from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive';

afterEach(cleanup);

const TEMPLATES = [
  ['TemplateOne', TemplateOne],
  ['TemplateTwo', TemplateTwo],
  ['TemplateThree', TemplateThree],
  ['TemplateFour', TemplateFour],
  ['TemplateFive', TemplateFive],
] as const;

// Every section filled in, with the optional lines (locations, credential ids, descriptions) present.
const resume = (): ResumeData => ({
  personalInfo: { fullname: 'Ana Rao', email: 'ana@example.com', countryCode: '+91', phone: '99999', location: 'Pune', linkedinUrl: 'https://l.in/a', githubUrl: 'https://g.com/a', portfolioUrl: 'https://a.dev', jobTitle: 'Engineer' },
  professionalSummary: { summary: 'Builds payment systems.', targetRole: 'Engineer' },
  skills: [{ name: 'React' }, { name: 'Python' }],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  workExperience: [{ company: 'Acme', role: 'Engineer', location: 'Pune', startDate: '2020-01', endDate: '2021-12', currentlyWorking: false, description: 'Built things', projectTitle: 'Payments', technologies: [] }],
  internships: [{ company: 'Beta', role: 'Intern', location: 'Delhi', startDate: '2019-01', endDate: '2019-06', currentlyWorking: false, description: 'Learned', projectTitle: 'Tools', technologies: [] }],
  education: [{ school: 'Krishna University', degree: 'B.Sc.', startDate: '2016', endDate: '2019', scoreType: 'CGPA', scoreValue: '8.5', gpa: '8.5' }],
  projects: [{ name: 'Proj', description: 'A project', technologies: ['Go'], link: 'https://p.dev', startDate: '2020-01', endDate: '2020-06' }],
  certifications: [{ name: 'AWS', issuer: 'Amazon', issuedBy: 'Amazon', issueDate: '2022', year: '2022', expiryDate: '2025', credentialId: 'ABC-123' }],
  awards: [{ title: 'Best Dev', issuer: 'Acme', date: '2021', description: 'Won' }],
  achievements: [{ title: 'Shipped', description: 'Shipped it', date: '2021' }],
  publications: [{ title: 'Paper', publisher: 'IEEE', date: '2020', url: 'https://i.org/p', authors: 'A. Rao', description: 'About it' }],
  languages: [{ name: 'English', proficiency: 'Fluent' }],
  hobbies: [{ name: 'Chess', proficiencyLevel: 'Club', achievement: 'Won a club title' }],
  interests: [{ name: 'Robotics', category: 'Tech', description: 'Builds <b>robots</b>' }],
  volunteering: [{ organization: 'NGO', role: 'Mentor', startDate: '2020-01', endDate: '2020-12', description: 'Taught' }],
  references: [{ name: 'B. Rao', relation: 'Manager', contact: 'b@example.com', company: 'Acme' }],
  patents: [], licenses: [], customSections: [],
}) as unknown as ResumeData;

// Sizes that come from a class, not from an inline style: layout settings cannot reach them.
const SIZE_CLASS = /(^|\s)(resume-body-text|text-(xs|sm|base|lg|xl|[2-9]xl))(\s|$)/;

/** Elements that hold text of their own and get their size from a class instead of an inline size. */
function classSized(root: HTMLElement): string[] {
  const found: string[] = [];
  root.querySelectorAll<HTMLElement>('*').forEach(el => {
    const ownText = Array.from(el.childNodes).some(n => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim());
    if (!ownText || el.tagName === 'STYLE') return;
    // the nearest element, from this one upwards, that sets a size: inline (scaled) or by class (not scaled)
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      if (node.style.fontSize) return;
      if (SIZE_CLASS.test(node.className?.toString() ?? '')) {
        found.push(`<${node.tagName.toLowerCase()} class="${node.className}"> "${(el.textContent ?? '').trim().slice(0, 30)}"`);
        return;
      }
    }
  });
  return found;
}

describe('builder templates: the Style & Layout font size reaches every line', () => {
  it.each(TEMPLATES)('%s: no text line takes its size from a class', (_name, Tpl) => {
    const { container } = render(<Tpl data={resume()} style={{} as ResumeStyle} />);
    expect(classSized(container)).toEqual([]);
  });

  it.each(TEMPLATES)('%s: no 11pt is left after a font size of 10, and template default puts the sizes back', (_name, Tpl) => {
    const { container } = render(<Tpl data={resume()} style={{} as ResumeStyle} />);
    const sizes = () => Array.from(container.querySelectorAll<HTMLElement>('*')).map(el => el.style.fontSize).filter(Boolean);
    const before = sizes();
    expect(before).toContain('11pt');

    applyPreviewLayout(container, { fontSize: '10', baseFontSize: '11pt' });

    expect(sizes()).toContain('10pt');
    expect(sizes()).not.toContain('11pt');

    applyPreviewLayout(container, { baseFontSize: '11pt' });
    expect(sizes()).toEqual(before);
  });
});
