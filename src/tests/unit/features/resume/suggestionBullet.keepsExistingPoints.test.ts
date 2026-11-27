/**
 * Adding an AI point must not change how the points already in the box are shown.
 *
 * The resume templates draw a description with NO markup (plain text, one point per line) as bullets, but when the
 * description holds HTML they draw only list items as bullets and anything outside a list as a plain paragraph. The
 * box appended the new point as a <ul> after the existing plain text, so the saved description flipped from "plain
 * text" to "HTML": the points that were bullets turned into a paragraph and only the new ones kept their bullets.
 * Appending now moves everything already in the box into the list as well, so all of it stays bullets.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { appendSuggestionBullet } from '@/modules/candidate-features/resume-builder/creation/_lib/appendSuggestionBullet';

let el: HTMLElement;
beforeEach(() => {
  el = document.createElement('div');
  document.body.appendChild(el);
});

const items = () => [...el.querySelectorAll('li')].map((n) => n.textContent);
/** Anything in the box that is not inside a list: what a template would print as a paragraph. */
const outsideAList = () =>
  [...el.childNodes].filter((n) => !(n instanceof HTMLElement && (n.tagName === 'UL' || n.tagName === 'OL')) && (n.textContent ?? '').trim());

describe('appendSuggestionBullet keeps the points already there as bullets', () => {
  it('plain text (the first point, as on the screenshot) becomes the first bullet', () => {
    el.textContent = 'Built an intelligent resume parsing system with 95% accuracy.';
    appendSuggestionBullet(el, 'Developed a React interface backed by FastAPI.');

    expect(items()).toEqual(['Built an intelligent resume parsing system with 95% accuracy.', 'Developed a React interface backed by FastAPI.']);
    expect(outsideAList()).toEqual([]);
  });

  it('plain text with one point per line becomes one bullet per line', () => {
    el.textContent = 'First point\nSecond point\n\nThird point';
    appendSuggestionBullet(el, 'Fourth point');

    expect(items()).toEqual(['First point', 'Second point', 'Third point', 'Fourth point']);
    expect(outsideAList()).toEqual([]);
  });

  it('lines separated by <br> or wrapped in <div>/<p> each become a bullet', () => {
    el.innerHTML = 'One<br>Two<div>Three</div><p>Four</p>';
    appendSuggestionBullet(el, 'Five');

    expect(items()).toEqual(['One', 'Two', 'Three', 'Four', 'Five']);
    expect(outsideAList()).toEqual([]);
  });

  it('text typed above an existing list joins that list, in order', () => {
    el.innerHTML = 'Intro line<ul><li>Bullet A</li><li>Bullet B</li></ul>';
    appendSuggestionBullet(el, 'Bullet C');

    expect(el.querySelectorAll('ul')).toHaveLength(1);
    expect(items()).toEqual(['Intro line', 'Bullet A', 'Bullet B', 'Bullet C']);
    expect(outsideAList()).toEqual([]);
  });

  it('keeps bold, italic and underline inside a point', () => {
    el.innerHTML = 'Cut load time by <b>60%</b> using <i>caching</i>';
    appendSuggestionBullet(el, 'Next');

    const first = el.querySelector('li')!;
    expect(first.textContent).toBe('Cut load time by 60% using caching');
    expect(first.querySelector('b')?.textContent).toBe('60%');
    expect(first.querySelector('i')?.textContent).toBe('caching');
  });

  it('does not touch a box that is already a clean list', () => {
    el.innerHTML = '<ul><li>One</li><li>Two</li></ul>';
    appendSuggestionBullet(el, 'Three');

    expect(el.innerHTML).toBe('<ul><li>One</li><li>Two</li><li>Three</li></ul>');
  });

  it('adding several in a row keeps every earlier point', () => {
    el.textContent = 'Original point';
    appendSuggestionBullet(el, 'AI one');
    appendSuggestionBullet(el, 'AI two');
    appendSuggestionBullet(el, 'AI three');

    expect(items()).toEqual(['Original point', 'AI one', 'AI two', 'AI three']);
    expect(el.querySelectorAll('ul')).toHaveLength(1);
  });

  it('still builds nodes rather than parsing the suggestion (no live element from an unclosed tag)', () => {
    el.textContent = 'Existing';
    appendSuggestionBullet(el, '<img src=x onerror=alert(1)');

    expect(el.querySelector('img')).toBeNull();
    expect(items()[0]).toBe('Existing');
  });

  it('an empty box or a lone <br> still just gets the first bullet', () => {
    appendSuggestionBullet(el, 'Only');
    expect(el.innerHTML).toBe('<ul><li>Only</li></ul>');

    el.innerHTML = '<br>';
    appendSuggestionBullet(el, 'Again');
    expect(el.innerHTML).toBe('<ul><li>Again</li></ul>');
  });
});

describe('appendSuggestionBullet keeps a list as the kind of list it is', () => {
  it('a numbered list stays numbered: the point is added to the same <ol>', () => {
    el.innerHTML = '<ol><li>First</li><li>Second</li></ol>';
    appendSuggestionBullet(el, 'Third point.');

    expect(el.querySelectorAll('ol')).toHaveLength(1);
    expect(el.querySelectorAll('ul')).toHaveLength(0);
    expect(items()).toEqual(['First', 'Second', 'Third point.']);
  });

  it('a list wrapped in a block (what contentEditable can produce) gives its items, not one item holding a list', () => {
    el.innerHTML = '<div><ul><li>x</li><li>y</li></ul></div>';
    appendSuggestionBullet(el, 'z');

    expect(items()).toEqual(['x', 'y', 'z']);
    expect(el.querySelectorAll('li li')).toHaveLength(0);
  });

  it('a block with text before and after a list keeps all three parts as points', () => {
    el.innerHTML = '<div>Intro<ul><li>one</li></ul>Outro</div>';
    appendSuggestionBullet(el, 'new');

    expect(items()).toEqual(['Intro', 'one', 'Outro', 'new']);
  });

  it('a numbered list wrapped in a block stays numbered', () => {
    el.innerHTML = '<div><ol><li>First</li><li>Second</li></ol></div>';
    appendSuggestionBullet(el, 'Third point.');

    expect(el.querySelectorAll('ol')).toHaveLength(1);
    expect(el.querySelectorAll('ul')).toHaveLength(0);
    expect(items()).toEqual(['First', 'Second', 'Third point.']);
  });

  it('a numbered list next to plain text becomes bullets (a mixed box has no one numbering to keep)', () => {
    el.innerHTML = 'Intro<ol><li>First</li></ol>';
    appendSuggestionBullet(el, 'Second');

    expect(el.querySelectorAll('ol')).toHaveLength(0);
    expect(items()).toEqual(['Intro', 'First', 'Second']);
  });

  it('lines separated by <br> inside a block each become a bullet', () => {
    el.innerHTML = '<div>First<br>Second</div>';
    appendSuggestionBullet(el, 'Third');

    expect(items()).toEqual(['First', 'Second', 'Third']);
    expect(el.querySelectorAll('li br')).toHaveLength(0);
  });
});
