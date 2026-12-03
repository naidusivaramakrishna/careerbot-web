import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import TemplateShowcase from '@/modules/b2c/marketing/landing/TemplateShowcase';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/modules/foundation/auth/doors/isAuthenticated', () => ({
  isAuthenticated: vi.fn(),
}));

const FIRST = 'Software Engineering resume template';
const PREVIEW = '/assets/templates/previews/software_engineering_early_career_resume.png';
const FALLBACK = '/assets/templates/software_engineering.png';

// jsdom loads no pictures, so the test says what state the browser left them in.
function pictures(complete: boolean, naturalWidth: number) {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(complete);
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(naturalWidth);
}

const source = (img: Element) => img.getAttribute('src') ?? '';

describe('TemplateShowcase pictures', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('shows the backup picture when the first one failed before React started', async () => {
    const container = document.createElement('div');
    container.innerHTML = renderToString(<TemplateShowcase onRequireLogin={vi.fn()} />);
    document.body.appendChild(container);
    const first = container.querySelector(`img[alt="${FIRST}"]`)!;
    expect(source(first).endsWith(PREVIEW)).toBe(true);

    // the browser has already tried and failed; no further error event will come
    pictures(true, 0);
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, <TemplateShowcase onRequireLogin={vi.fn()} />);
    });

    expect(source(first)).toBe(FALLBACK);
    act(() => root.unmount());
  });

  it('shows the backup picture when a picture fails after React started', () => {
    pictures(false, 0);
    render(<TemplateShowcase onRequireLogin={vi.fn()} />);
    const first = screen.getByAltText(FIRST);

    fireEvent.error(first);

    expect(source(first)).toBe(FALLBACK);
  });

  it.each([
    ['has loaded', true, 671],
    ['is still loading', false, 0],
  ])('keeps the preview of a picture that %s', (_state, complete, naturalWidth) => {
    pictures(complete, naturalWidth);
    render(<TemplateShowcase onRequireLogin={vi.fn()} />);

    expect(source(screen.getByAltText(FIRST)).endsWith(PREVIEW)).toBe(true);
  });
});
