/**
 * PR #96 ai-review (58ef79ee) P1 — domain skill categories must survive a
 * reload. Adding a skill sends the category label; careerbot-api stores it
 * under custom_skills[slugify_category(label)] (app/shared/skills_taxonomy.py).
 * mapBackendSkillsToCategorized must map that slug back to the editor key of
 * the active domain instead of turning it into a custom category.
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/modules/candidate-features/resume-core/resumeApi', () => ({ getResumeById: vi.fn(), getDefaultTemplate: vi.fn() }));
vi.mock('@/modules/candidate-features/enhancer/enhancerApi', () => ({ getEnhancedResume: vi.fn(), applyFix: vi.fn() }));

import { mapBackendSkillsToCategorized } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
import {
  DOMAIN_SKILLS,
  skillCategoryApiName,
  slugifySkillCategory,
  domainSkillKeyForSlug,
} from '@/modules/candidate-features/resume-core/domainSkills';
import { filterSkillsByDomain } from '@/modules/candidate-features/resume-builder/templates/skillsFilterByDomain';

const FIXED = ['programming_languages', 'frameworks', 'soft_skills', 'project_management', 'marketing_sales'];

describe('mapBackendSkillsToCategorized — domain categories round-trip', () => {
  const backend = {
    programmingLanguages: [],
    softSkills: [{ id: 's0', name: 'Empathy' }],
    customSkills: {
      clinical_skills_diagnostics: [{ id: 's1', name: 'Triage' }],
      devops_tools: [{ id: 's2', name: 'Docker' }],
    },
  };

  it('maps the label slug back to the healthcare editor key, with skill ids', () => {
    const out = mapBackendSkillsToCategorized(backend, 'healthcare') as Record<string, unknown>;
    expect(out.clinical_skills).toEqual(['Triage']);
    expect((out.skill_id_map as Record<string, string>)['clinical_skills:Triage']).toBe('s1');
    const customNames = ((out.custom_categories || []) as Array<{ name: string }>).map((c) => c.name);
    expect(customNames).toEqual(['Devops tools']);
  });

  it('leaves it a custom category when the resume is not in that domain (nothing hidden)', () => {
    const out = mapBackendSkillsToCategorized(backend, 'legal') as Record<string, unknown>;
    expect(out.clinical_skills).toBeUndefined();
    const ids = ((out.custom_categories || []) as Array<{ id: string }>).map((c) => c.id);
    expect(ids).toContain('custom_backend_clinical_skills_diagnostics');
  });

  it('every non-fixed domain category round-trips add → reload → same key', () => {
    for (const [domain, cats] of Object.entries(DOMAIN_SKILLS)) {
      for (const c of cats) {
        if (FIXED.includes(c.key)) continue;
        const slug = slugifySkillCategory(skillCategoryApiName(c.key));
        expect(domainSkillKeyForSlug(slug, domain), `${domain}.${c.key}`).toBe(c.key);
      }
    }
  });
});

describe('category names the skills API refuses are not sent', () => {
  // careerbot-api accepts a category only when one of its words is a professional term it knows (_validate_category_name);
  // "frameworks" / "libraries" / "pedagogical" are not in that list, so a label made of them alone is refused (HTTP 400).
  it('sends a name with a known word for Frameworks & Libraries (software engineering) and Pedagogical Expertise (education)', () => {
    expect(skillCategoryApiName('frameworks_libraries')).toBe('Software Frameworks & Libraries');
    expect(skillCategoryApiName('pedagogical_expertise')).toBe('Pedagogical Design Expertise');
    expect(skillCategoryApiName('frameworks_libraries')).not.toBe('Frameworks & Libraries');
  });

  it('still shows the label in the editor, and loads the skills back under the same key', () => {
    const softwareLabel = DOMAIN_SKILLS.software_engineering.find((c) => c.key === 'frameworks_libraries')!.label;
    expect(softwareLabel).toBe('Frameworks & Libraries');
    const out = mapBackendSkillsToCategorized(
      { customSkills: { software_frameworks_libraries: [{ id: 'f1', name: 'React' }] } },
      'software_engineering',
    ) as Record<string, unknown>;
    expect(out.frameworks_libraries).toEqual(['React']);
    expect((out.skill_id_map as Record<string, string>)['frameworks_libraries:React']).toBe('f1');
    expect(out.custom_categories ?? []).toEqual([]);
  });

  it('still loads skills a record holds under the label slug (parsed, AI-written or saved earlier)', () => {
    expect(domainSkillKeyForSlug('frameworks_libraries', 'software_engineering')).toBe('frameworks_libraries');
    expect(domainSkillKeyForSlug('pedagogical_expertise', 'education')).toBe('pedagogical_expertise');
  });

  it('keeps the other categories under the name they always had', () => {
    expect(skillCategoryApiName('frameworks')).toBe('frameworks');
    expect(skillCategoryApiName('clinical_skills')).toBe('Clinical Skills & Diagnostics');
  });
});

describe('slugifySkillCategory mirrors careerbot-api slugify_category', () => {
  // Expected values produced by running develop2 app/shared/skills_taxonomy.py.
  it.each([
    ['Clinical Skills & Diagnostics', 'clinical_skills_diagnostics'],
    ['Cloud & DevOps', 'cloud_dev_ops'],
    ['Compliance, GRC & Risk Management', 'compliance_grc_risk_management'],
    ['HR Operations & Administration', 'hr_operations_administration'],
    ['Cross-Functional Leadership', 'cross_functional_leadership'],
    ['Digital & VLSI Design', 'digital_vlsi_design'],
  ])('%s → %s', (label, slug) => {
    expect(slugifySkillCategory(label)).toBe(slug);
  });
});

describe('core_engineering Project Management', () => {
  it('uses the fixed project_management key the backend stores it under, and the preview keeps it', () => {
    const keys = DOMAIN_SKILLS.core_engineering.map((c) => c.key);
    expect(keys).toContain('project_management');
    expect(skillCategoryApiName('project_management')).toBe('projectManagement');
    const out = filterSkillsByDomain(
      { programming_languages: [], frameworks: [], soft_skills: [], project_management: ['Scrum'], marketing_sales: [] },
      'core_engineering',
    ) as Record<string, unknown>;
    expect(out.project_management).toEqual(['Scrum']);
  });
});
