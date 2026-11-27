/**
 * What the "Analyzing Your Resume" checklist says it found comes from the real parse and enhance responses,
 * read through the same mapper the editor uses. Nothing is estimated.
 */
import { describe, it, expect } from 'vitest';
import { describeParsedResume, describeSections } from '@/modules/candidate-features/resume-builder/start/_components/importProgress';

describe('describeParsedResume', () => {
  it('names the contact details that were found, and counts the roles and skills', () => {
    const facts = describeParsedResume({
      contact: { name: 'Avery Dev', email: 'avery@example.com', phone: '+911234567890' },
      experience: [{ company: 'Acme', title: 'Engineer' }, { company: 'Beta', title: 'Intern' }],
      technical_skills: [
        { skill: 'React', category: 'programming_languages' },
        { skill: 'Go', category: 'programming_languages' },
        { skill: 'Docker', category: 'tools' },
      ],
      soft_skills: ['Communication'],
    });

    expect(facts.personal).toBe('Name, email, phone found');
    expect(facts.experience).toBe('2 roles · 4 skills');
  });

  it('lists only what is there', () => {
    expect(describeParsedResume({ contact: { name: 'Avery', email: '' } }).personal).toBe('Name found');
    expect(describeParsedResume({ contact: { email: 'a@b.co', phone: '123' } }).personal).toBe('Email, phone found');
  });

  it('says so when there is no contact detail, rather than claiming one', () => {
    expect(describeParsedResume({}).personal).toBe('No contact details found');
    expect(describeParsedResume({ contact: { name: '  ', email: '' } }).personal).toBe('No contact details found');
  });

  it('uses the singular for one role or one skill, and counts none as none', () => {
    expect(describeParsedResume({ experience: [{ company: 'Acme', title: 'Engineer' }], soft_skills: ['Teamwork'] }).experience)
      .toBe('1 role · 1 skill');
    expect(describeParsedResume({}).experience).toBe('0 roles · 0 skills');
  });

  it('does not count a blank role the parser returned', () => {
    expect(describeParsedResume({ experience: [{}, { company: 'Acme', title: 'Engineer' }, { company: '', title: '' }] }).experience)
      .toBe('1 role · 0 skills');
  });

  it('gives nothing for input it cannot read', () => {
    expect(describeParsedResume(null)).toBeDefined();
    expect(() => describeParsedResume('not a resume')).not.toThrow();
  });
});

describe('describeSections', () => {
  it('counts the sections that hold content: summary, skills and each filled list section', () => {
    const text = describeSections({
      summary: 'Backend engineer',
      experience: [{ company: 'Acme', title: 'Engineer' }],
      education: [{ school: 'State U', degree: 'BS' }],
      technical_skills: [{ skill: 'Go', category: 'programming_languages' }],
      projects: [{ name: 'Quiz app' }],
    });

    expect(text).toBe('5 sections');
  });

  it('does not count a section whose only entries are blank', () => {
    expect(describeSections({ summary: 'Backend engineer', internships: [{}], projects: [''] })).toBe('1 section');
  });

  it('says 0 sections for an empty resume, and nothing for input it cannot read', () => {
    expect(describeSections({})).toBe('0 sections');
    expect(describeSections(undefined)).toBe('0 sections');
  });
});
