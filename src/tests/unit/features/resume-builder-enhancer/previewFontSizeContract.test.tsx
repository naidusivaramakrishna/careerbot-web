/**
 * Preview/export contract for the Style & Layout font size: it sets the BODY text and nothing else.
 *
 * The export (careerbot-api, resume_export/layout_overrides.py + _shared.py normalize_template) prints the name at
 * 14pt and the section headings at 12pt whatever font size was chosen, and sets every other line (body, dates,
 * contact line) to exactly the chosen size. Its tests pin this:
 *   tests/unit/shared/test_export_type_scale_overrides.py
 *     - TestFontSizeChoiceSurvivesEveryNormalization.test_pdf_and_docx_print_the_chosen_size_for_body_and_contact
 *     - TestContactLineIsBodyText
 *   tests/unit/shared/test_exporters.py::test_normalize_template_uses_one_type_scale_for_every_template
 *
 * So in the preview, after applyPreviewLayout, every text line is one of three sizes: the name 14pt, a section
 * heading 12pt, or the chosen size. A line at any other size is a place where preview and export disagree.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';

const SECTIONS = [
  'Personal Info', 'Professional Summary', 'Skills', 'Work Experience', 'Internships', 'Education', 'Projects',
  'Certifications', 'Awards', 'Achievements', 'Publications', 'Languages', 'Hobbies', 'Interests', 'Volunteering',
  'References', 'Memberships',
];
const SCALE = { fontFamily: 'Arial', nameFontSize: '14pt', headingFontSize: '12pt', bodyFontSize: '11pt', lineSpacing: 1.4, headingColor: '#111111', bodyColor: '#333333', bold: false, italic: false };

vi.mock('@/modules/candidate-features/resume-builder/creation/_context/ResumeContext', async importOriginal => ({
  ...(await importOriginal<object>()),
  useResume: () => ({ resumeStyle: SCALE, sectionOrder: SECTIONS }),
}));

import { applyPreviewLayout } from '@/modules/candidate-features/resume-builder/creation/_hooks/usePreviewLayout';
import TemplateOne from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne';
import TemplateTwo from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo';
import TemplateThree from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree';
import TemplateFour from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour';
import TemplateFive from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive';
import Template1 from '@/modules/candidate-features/resume-builder/templates/Template1';
import Template2 from '@/modules/candidate-features/resume-builder/templates/Template2';
import Template3 from '@/modules/candidate-features/resume-builder/templates/Template3';
import Template4 from '@/modules/candidate-features/resume-builder/templates/Template4';

afterEach(cleanup);

const resume = (): ResumeData => ({
  personalInfo: { fullname: 'Ana Rao', email: 'ana@example.com', countryCode: '+91', phone: '99999', location: 'Pune', linkedinUrl: 'https://l.in/a', githubUrl: 'https://g.com/a', portfolioUrl: 'https://a.dev', jobTitle: 'Engineer' },
  professionalSummary: { summary: 'Builds payment systems.', targetRole: 'Engineer' },
  skills: [{ name: 'React' }, { name: 'Python' }],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  workExperience: [{ company: 'Acme', role: 'Engineer', location: 'Pune', startDate: '2020-01', endDate: '2021-12', currentlyWorking: false, description: '<ul><li>Built things</li></ul>', projectTitle: 'Payments', technologies: ['Go'] }],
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
  patents: [], licenses: [],
  // one field of every type, so the contract also covers what a user adds in a custom section
  customSections: [{
    id: 'cs1', sectionName: 'Memberships',
    fields: [
      { id: 'f1', fieldName: 'Body', fieldType: 'text', value: 'Plain text field' },
      { id: 'f2', fieldName: 'Notes', fieldType: 'textarea', value: '<p>Textarea field</p>' },
      { id: 'f3', fieldName: 'Site', fieldType: 'url', value: 'https://custom.example.com' },
      { id: 'f4', fieldName: 'Picks', fieldType: 'list', value: ['List one', 'List two'] },
      { id: 'f5', fieldName: 'Since', fieldType: 'date', value: '2020-05' },
    ],
  }],
}) as unknown as ResumeData;

const BUILDER = [
  ['TemplateOne', TemplateOne], ['TemplateTwo', TemplateTwo], ['TemplateThree', TemplateThree],
  ['TemplateFour', TemplateFour], ['TemplateFive', TemplateFive],
] as const;
const GALLERY = [['Template1', Template1], ['Template2', Template2], ['Template3', Template3], ['Template4', Template4]] as const;
const VARIANTS = ['centered', 'left-right', 'classic-formal', 'executive', 'classic', 'slate', 'pillar', 'ember', 'aether'] as const;

// the templates take different props; the contract only needs to render them
type AnyTemplate = React.ComponentType<Record<string, unknown>>;

const renderBuilder = (template: unknown) => {
  const Tpl = template as AnyTemplate;
  return render(<Tpl data={resume()} style={{} as ResumeStyle} />).container;
};
const renderGallery = (template: unknown, variant: string) => {
  const Tpl = template as AnyTemplate;
  return render(<Tpl data={resume()} style={SCALE as unknown as ResumeStyle} sectionOrder={SECTIONS} domainFamily="software_engineering" careerLevel="Mid-Level" layoutVariant={variant} />).container;
};

/** The size each line of text is drawn at: the nearest inline font size at or above the element holding the text. */
function lineSizes(root: HTMLElement): Map<string, string[]> {
  const bySize = new Map<string, string[]>();
  root.querySelectorAll<HTMLElement>('*').forEach(el => {
    const text = Array.from(el.childNodes).filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent ?? '').join('').trim();
    // decorative glyphs (bullets, arrows, dashes) carry no words
    if (!text || el.tagName === 'STYLE' || !/[\p{L}\p{N}]/u.test(text)) return;
    let size = '(none)';
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      if (node.style.fontSize) { size = node.style.fontSize; break; }
    }
    bySize.set(size, [...(bySize.get(size) ?? []), text.slice(0, 28)]);
  });
  return bySize;
}

const CHOSEN = ['8', '9', '10', '11', '12'] as const;

describe('Style & Layout font size: the preview changes the body only, like the export', () => {
  describe.each(BUILDER)('%s', (_name, Tpl) => {
    it.each(CHOSEN)('font size %s: only 14pt (name), 12pt (headings) and the chosen size are drawn', size => {
      const root = renderBuilder(Tpl);
      applyPreviewLayout(root, { fontSize: size, baseFontSize: '11pt' });

      const sizes = lineSizes(root);
      const allowed = new Set(['14pt', '12pt', `${size}pt`]);
      const stray = [...sizes].filter(([s]) => !allowed.has(s));
      expect(stray, `lines at a size the export never prints: ${JSON.stringify(stray)}`).toEqual([]);
      expect(sizes.has(`${size}pt`)).toBe(true);
    });

    it('custom section fields (text, textarea, link, list, date) take the chosen size', () => {
      const root = renderBuilder(Tpl);
      applyPreviewLayout(root, { fontSize: '9', baseFontSize: '11pt' });

      const sizes = lineSizes(root);
      for (const text of ['Plain text field', 'Textarea field', 'https://custom.example.com', 'List one', 'List two']) {
        expect(sizes.get('9pt')?.join('|'), `"${text}" is not drawn at the chosen size`).toContain(text);
      }
    });
  });

  describe.each(GALLERY)('%s', (_name, Tpl) => {
    it.each(VARIANTS)('layout %s: only 14pt (name), 12pt (headings) and the chosen size are drawn at font size 9', variant => {
      const root = renderGallery(Tpl, variant);
      applyPreviewLayout(root, { fontSize: '9', baseFontSize: '11pt' });

      const sizes = lineSizes(root);
      const allowed = new Set(['14pt', '12pt', '9pt']);
      const stray = [...sizes].filter(([s]) => !allowed.has(s));
      expect(stray, `lines at a size the export never prints: ${JSON.stringify(stray)}`).toEqual([]);
    });
  });

  it('the name and the section headings keep 14pt and 12pt at every font size', () => {
    for (const size of CHOSEN) {
      const root = renderBuilder(TemplateTwo);
      applyPreviewLayout(root, { fontSize: size, baseFontSize: '11pt' });
      const sizes = lineSizes(root);
      expect(sizes.get('14pt')?.join(' ')).toContain('Ana Rao');
      expect(sizes.get('12pt')?.join(' ')).toMatch(/EXPERIENCE|EDUCATION/i);
      cleanup();
    }
  });
});
