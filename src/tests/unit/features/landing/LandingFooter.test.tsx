import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import LandingFooter from '@/modules/b2c/marketing/landing/LandingFooter';
import BrandLogo from '@/modules/b2c/marketing/landing/BrandLogo';

const hrefOf = (container: HTMLElement, label: string) =>
  Array.from(container.querySelectorAll('footer a'))
    .find((a) => a.textContent?.trim() === label)
    ?.getAttribute('href');

describe('LandingFooter links', () => {
  it('keeps the pages the old footer linked to that the six header menus do not cover', () => {
    const { container } = render(<LandingFooter />);

    expect(hrefOf(container, 'Blog')).toBe('/blog');
    expect(hrefOf(container, 'Pricing')).toBe('/payments');
    expect(hrefOf(container, 'All Mock Tests')).toBe('/mock-test');
    expect(hrefOf(container, 'Contact Us')).toBe('mailto:support@careerbot.com');
  });

  it('lists the link groups in the header menu order, then Explore', () => {
    const { container } = render(<LandingFooter />);

    const headings = Array.from(container.querySelectorAll('footer nav h3')).map((h) => h.textContent);
    expect(headings).toEqual([
      'Resume Tools',
      'Mock Interview',
      'Mock Test',
      'Coding Practice',
      'Cover Letter',
      'Jobs',
      'Explore',
    ]);
  });

  it('sends the Mock Test category links to the browse page, not to a ?category= URL the custom-test page ignores', () => {
    const { container } = render(<LandingFooter />);

    const hrefs = Array.from(container.querySelectorAll('footer a')).map((a) => a.getAttribute('href'));
    expect(hrefs.filter((href) => href?.includes('category='))).toEqual([]);
    expect(hrefOf(container, 'Arithmetic')).toBe('/mock-test/browse');
  });
});

// The logo mark: the dashed ring, the centre disc, the check.
const mark = (root: ParentNode) => {
  const [ring, disc] = Array.from(root.querySelectorAll('svg circle'));
  return { ring: ring.getAttribute('stroke'), disc: disc.getAttribute('fill'), check: root.querySelector('svg path')?.getAttribute('stroke') };
};

describe('the logo in the footer', () => {
  it('draws a white disc with a blue check, so the mark shows on the brand-blue footer', () => {
    const { container } = render(<LandingFooter />);

    expect(container.querySelector('footer')?.className).toContain('bg-[#2557a7]');
    const logo = container.querySelector('footer a[aria-label="CareerBOT home"]')!;
    expect(mark(logo)).toEqual({ ring: '#fff', disc: '#fff', check: '#2557a7' });
  });

  it('keeps the brand-blue disc with a white check everywhere else (light and brand tones)', () => {
    expect(mark(render(<BrandLogo />).container)).toEqual({ ring: '#2557a7', disc: '#2557a7', check: '#fff' });
    expect(mark(render(<BrandLogo tone="light" />).container)).toEqual({ ring: '#fff', disc: '#2557a7', check: '#fff' });
  });
});
