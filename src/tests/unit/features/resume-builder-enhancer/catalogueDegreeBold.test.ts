import { describe, it, expect } from 'vitest';
import { catalogueDegreeBold } from '@/modules/candidate-features/resume-builder/creation/_utils/templateStyles';

// The preview reads the same `degree_bold` setting the export does (catalogues.json: Slate turns it off).
describe('catalogueDegreeBold', () => {
  it('is bold when the template says degree_bold: true (Galaxy)', () => {
    expect(catalogueDegreeBold({ key: 'galaxy', styling: { degree_bold: true } })).toBe(true);
  });

  it('is regular only when the template says degree_bold: false (Slate)', () => {
    expect(catalogueDegreeBold({ key: 'slate', styling: { degree_bold: false } })).toBe(false);
  });

  it.each([
    ['a template with no setting (Eclipse, Crimson, Forest)', { key: 'eclipse', styling: {} }],
    ['a template with no styling at all', { key: 'eclipse' }],
    ['a catalogue that is not loaded yet', undefined],
    ['null', null],
    ['a styling that is not an object', { styling: 'oops' }],
  ])('is bold for %s, as in the export', (_name, catalogue) => {
    expect(catalogueDegreeBold(catalogue)).toBe(true);
  });
});
