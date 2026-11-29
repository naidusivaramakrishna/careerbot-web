import { describe, it, expect } from 'vitest';
import { withResumeTypeScale } from '@/modules/candidate-features/resume-builder/creation/_utils/typography';

// The preview prints the export's type scale (careerbot-api resume_export/_shared.py RESUME_*_SIZE_PT):
// name 14pt, section headings 12pt, body 11pt, whatever the template or catalogue set.
describe('withResumeTypeScale', () => {
  it('replaces template / catalogue sizes with 14 / 12 / 11pt and keeps every other field', () => {
    const style = { nameFontSize: '20px', headingFontSize: '16px', bodyFontSize: '10px', headingColor: '#123456', fontFamily: 'Arial' };

    expect(withResumeTypeScale(style)).toEqual({
      nameFontSize: '14pt', headingFontSize: '12pt', bodyFontSize: '11pt', headingColor: '#123456', fontFamily: 'Arial',
    });
    expect(style.nameFontSize).toBe('20px'); // the input is not mutated
  });

  it('replaces a single size that is off the scale', () => {
    expect(withResumeTypeScale({ nameFontSize: '14pt', headingFontSize: '12pt', bodyFontSize: '9pt' }).bodyFontSize).toBe('11pt');
  });

  it('returns the same object when the sizes already match (stable for useMemo consumers)', () => {
    const style = { nameFontSize: '14pt', headingFontSize: '12pt', bodyFontSize: '11pt' };
    expect(withResumeTypeScale(style)).toBe(style);
  });
});
