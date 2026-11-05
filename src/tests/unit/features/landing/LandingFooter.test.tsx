import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import LandingFooter from '@/modules/b2c/marketing/landing/LandingFooter';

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
