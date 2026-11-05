import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import LandingNavbar from '@/modules/b2c/marketing/landing/LandingNavbar';

const menuButton = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

// A browser sends pointerenter and then the compatibility mouseenter for every pointer, mouse or finger alike.
const pointerEnters = (el: Element, pointerType: 'mouse' | 'touch') => {
  fireEvent.pointerEnter(el, { pointerType });
  fireEvent.mouseEnter(el);
};

describe('LandingNavbar mega menu', () => {
  it('opens when a mouse pointer hovers the label', () => {
    render(<LandingNavbar />);

    pointerEnters(menuButton('Resume Tools').parentElement!, 'mouse');

    expect(menuButton('Resume Tools')).toHaveAttribute('aria-expanded', 'true');
  });

  it('stays open when the label is clicked after hovering it', () => {
    render(<LandingNavbar />);
    const wrapper = menuButton('Resume Tools').parentElement!;

    pointerEnters(wrapper, 'mouse');
    fireEvent.click(menuButton('Resume Tools'));

    expect(menuButton('Resume Tools')).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes on a second click once it was pinned open by a click', () => {
    render(<LandingNavbar />);
    const wrapper = menuButton('Resume Tools').parentElement!;

    pointerEnters(wrapper, 'mouse');
    fireEvent.click(menuButton('Resume Tools'));
    fireEvent.click(menuButton('Resume Tools'));

    expect(menuButton('Resume Tools')).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens on a touch tap, which sends a pointer event, a compatibility mouseenter and a click', () => {
    render(<LandingNavbar />);
    const wrapper = menuButton('Resume Tools').parentElement!;

    pointerEnters(wrapper, 'touch');
    fireEvent.click(menuButton('Resume Tools'));

    expect(menuButton('Resume Tools')).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes on a second touch tap', () => {
    render(<LandingNavbar />);
    const wrapper = menuButton('Resume Tools').parentElement!;
    const tap = () => {
      pointerEnters(wrapper, 'touch');
      fireEvent.click(menuButton('Resume Tools'));
    };

    tap();
    tap();

    expect(menuButton('Resume Tools')).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens with the keyboard and closes with a second Enter press (a click on the focused button)', () => {
    render(<LandingNavbar />);

    fireEvent.click(menuButton('Mock Test'));
    expect(menuButton('Mock Test')).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(menuButton('Mock Test'));
    expect(menuButton('Mock Test')).toHaveAttribute('aria-expanded', 'false');
  });

  it('does not let the hover-leave timer of the previous menu close the one just tapped open', () => {
    vi.useFakeTimers();
    try {
      render(<LandingNavbar />);
      const first = menuButton('Resume Tools').parentElement!;
      const second = menuButton('Mock Test').parentElement!;

      fireEvent.click(menuButton('Resume Tools'));
      // Tapping another label sends mouseleave for the old one, then the click for the new one.
      fireEvent.mouseLeave(first);
      pointerEnters(second, 'touch');
      fireEvent.click(menuButton('Mock Test'));
      act(() => {
        vi.advanceTimersByTime(500);
      });

      expect(menuButton('Mock Test')).toHaveAttribute('aria-expanded', 'true');
      expect(menuButton('Resume Tools')).toHaveAttribute('aria-expanded', 'false');
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends the Mock Test category items to the browse page, not to a ?category= URL the custom-test page ignores', () => {
    const { container } = render(<LandingNavbar />);

    const hrefs = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs.filter((href) => href?.includes('category='))).toEqual([]);
    expect(hrefs.filter((href) => href === '/mock-test/browse')).toHaveLength(4);
  });
});
