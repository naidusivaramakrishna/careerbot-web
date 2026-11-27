/**
 * The resume editor's suggestion dropdowns (AutocompleteInput, TechnologyChipsInput) select with ONE tap on a touch
 * screen, as they do with one mouse click.
 *
 * A touch browser sends a simulated "hover" before the click. When the suggestion changed on that hover (the old
 * onMouseEnter highlight) the browser took the first tap as the hover and only sent the click on a second tap. So:
 *  - the highlight now follows a real mouse only (pointerType "mouse"), never a touch;
 *  - pressing a suggestion does not take focus from the input (mousedown is cancelled), so there is no blur, the list
 *    stays and the keyboard stays, and the list no longer needs a timer to survive the click.
 */
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import React, { useState } from 'react';
import AutocompleteInput from '@/modules/candidate-features/resume-builder/creation/_components/editor/AutocompleteInput';
import TechnologyChipsInput from '@/modules/candidate-features/resume-builder/creation/_components/editor/TechnologyChipsInput';

// jsdom has no PointerEvent: a minimal one that carries `pointerType`, which is what the components read.
class TestPointerEvent extends MouseEvent {
  pointerType: string;
  constructor(type: string, init: MouseEventInit & { pointerType?: string } = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? '';
  }
}

beforeAll(() => {
  (window as unknown as { PointerEvent: unknown }).PointerEvent = TestPointerEvent;
  // jsdom does not implement scrolling; a highlighted suggestion is scrolled into view.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

const SUGGESTIONS = ['Java', 'JavaScript', 'Python'];

const options = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>('div.z-50 > div'));

/** Each case starts from the same place: "ja" typed, so Java and JavaScript are offered. */
function typeJa(container: HTMLElement) {
  fireEvent.change(container.querySelector('input') as HTMLInputElement, { target: { value: 'ja' } });
  const list = options(container);
  expect(list.map(o => o.textContent)).toEqual(['Java', 'JavaScript']);
  return list;
}

const CASES = [
  {
    name: 'AutocompleteInput',
    highlighted: 'bg-[#2557a7]',
    setup: () => {
      const onPick = vi.fn();
      const onBlur = vi.fn();
      const Harness = () => {
        const [value, setValue] = useState('');
        return <AutocompleteInput value={value} onChange={v => { setValue(v); onPick(v); }} onBlur={onBlur} suggestions={SUGGESTIONS} />;
      };
      const view = render(<Harness />);
      return { ...view, picked: () => onPick.mock.calls.map(c => c[0]), onBlur };
    },
  },
  {
    name: 'TechnologyChipsInput',
    highlighted: 'bg-blue-500',
    setup: () => {
      const onChange = vi.fn();
      const view = render(<TechnologyChipsInput selectedTechnologies={[]} onTechnologiesChange={onChange} suggestions={SUGGESTIONS} />);
      return { ...view, picked: () => onChange.mock.calls.map(c => c[0]), onBlur: undefined };
    },
  },
] as const;

describe.each(CASES)('$name: suggestions on touch and mouse', ({ highlighted, setup }) => {
  it('selects on the first tap of a touch screen, with no second tap', async () => {
    const view = setup();
    const [java] = typeJa(view.container);

    // What a touch browser sends for one tap, in its order: the simulated hover, then press, release, click.
    fireEvent.pointerEnter(java, { pointerType: 'touch' });
    expect(java.className).not.toContain(highlighted);          // a touch never highlights, so the click is not held back
    const pressNotPrevented = fireEvent.mouseDown(java);
    fireEvent.mouseUp(java);
    fireEvent.click(java);

    expect(pressNotPrevented).toBe(false);                      // the press is cancelled: the input keeps focus
    await waitFor(() => expect(view.picked().at(-1)).toEqual(expect.anything()));
    expect(JSON.stringify(view.picked().at(-1))).toContain('Java');
    expect(options(view.container)).toHaveLength(0);            // and the list closed after that one tap
  });

  it('still highlights the suggestion under a real mouse', () => {
    const view = setup();
    const [java, script] = typeJa(view.container);

    fireEvent.pointerEnter(java, { pointerType: 'mouse' });
    expect(java.className).toContain(highlighted);

    fireEvent.pointerLeave(java, { pointerType: 'mouse' });
    fireEvent.pointerEnter(script, { pointerType: 'mouse' });
    expect(java.className).not.toContain(highlighted);
    expect(script.className).toContain(highlighted);
  });

  it('selects on one mouse click', async () => {
    const view = setup();
    const [, script] = typeJa(view.container);

    fireEvent.pointerEnter(script, { pointerType: 'mouse' });
    fireEvent.mouseDown(script);
    fireEvent.mouseUp(script);
    fireEvent.click(script);

    await waitFor(() => expect(JSON.stringify(view.picked().at(-1))).toContain('JavaScript'));
    expect(options(view.container)).toHaveLength(0);
  });

  it('closes the list as soon as the input loses focus, without waiting on a timer', () => {
    const view = setup();
    typeJa(view.container);

    fireEvent.blur(view.container.querySelector('input') as HTMLInputElement);

    expect(options(view.container)).toHaveLength(0);            // no fake timers, no waiting: it is already closed
    if (view.onBlur) expect(view.onBlur).toHaveBeenCalledTimes(1);
  });
});

describe('AutocompleteInput: the value a tap picks', () => {
  it('puts exactly the tapped suggestion in the field', async () => {
    const onPick = vi.fn();
    const Harness = () => {
      const [value, setValue] = useState('');
      return <AutocompleteInput value={value} onChange={v => { setValue(v); onPick(v); }} suggestions={SUGGESTIONS} />;
    };
    const { container } = render(<Harness />);
    const [, script] = typeJa(container);

    fireEvent.pointerEnter(script, { pointerType: 'touch' });
    fireEvent.mouseDown(script);
    fireEvent.click(script);

    expect(onPick).toHaveBeenLastCalledWith('JavaScript');
    expect(screen.getByDisplayValue('JavaScript')).toBeTruthy();
  });
});
