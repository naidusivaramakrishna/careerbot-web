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

describe('LandingNavbar scroll shadow', () => {
  it('registers one passive scroll listener on mount and removes that same listener on unmount', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    try {
      const { unmount } = render(<LandingNavbar />);
      const scrollAdds = addSpy.mock.calls.filter(([type]) => type === 'scroll');
      expect(scrollAdds).toHaveLength(1);
      expect(scrollAdds[0][2]).toEqual({ passive: true });
      const handler = scrollAdds[0][1];

      unmount();
      expect(removeSpy).toHaveBeenCalledWith('scroll', handler);
    } finally {
      addSpy.mockRestore();
      removeSpy.mockRestore();
    }
  });

  it('adds the header shadow once the page scrolls past 4px and drops it when back at the top', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'scrollY');
    const setScrollY = (y: number) => Object.defineProperty(window, 'scrollY', { value: y, configurable: true });

    try {
      setScrollY(0);
      const { container } = render(<LandingNavbar />);
      const shadowed = () => container.querySelector('header')!.className.includes('shadow-[0_4px_16px');
      expect(shadowed()).toBe(false);

      setScrollY(5);
      act(() => {
        window.dispatchEvent(new Event('scroll'));
      });
      expect(shadowed()).toBe(true);

      setScrollY(4);
      act(() => {
        window.dispatchEvent(new Event('scroll'));
      });
      expect(shadowed()).toBe(false);
    } finally {
      // Put jsdom's own scrollY back so later tests in this file see the real property, not a fixed value.
      if (original) Object.defineProperty(window, 'scrollY', original);
      else delete (window as { scrollY?: number }).scrollY;
    }
  });
});

describe('LandingNavbar width breakpoint', () => {
  // The desktop row (logo, six menu labels with 44px targets, Sign In/Dashboard) needs about 1,100px; a 1024px (lg)
  // screen leaves 976px, so the row overflowed there. It shows from xl (1280px); smaller screens get the drawer.
  it('shows the desktop menu row and auth button from xl, and the drawer button below xl', () => {
    render(<LandingNavbar />);

    const desktopRow = menuButton('Resume Tools').parentElement!.parentElement!;
    expect(desktopRow.className).toContain('xl:flex');
    expect(desktopRow.className).not.toContain('lg:flex');
    expect(screen.getByRole('button', { name: 'Sign In' }).parentElement!.className).toContain('xl:flex');
    expect(screen.getByRole('button', { name: 'Open menu' }).className).toContain('xl:hidden');
    expect(screen.getByRole('button', { name: 'Open menu' }).className).not.toContain('lg:hidden');
  });
});
