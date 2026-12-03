/**
 * PR #745: a loading.tsx is the fallback for its own page AND every route nested below it, and on a navigation Next shows the
 * outermost new boundary. Each Coding Practice loading.tsx must therefore show the skeleton of the page being opened: the hub
 * skeleton only for /coding-test, the Language Home skeleton only for /coding-test/lang/<language>, the questions skeleton only for
 * /coding-test/lang/<language>/<topic>, the All Topics skeleton for /coding-test/lang/<language>/topics, and a plain spinner
 * (no page skeleton) for the other routes (problems, history, playground, the editor, a problem workspace).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { ComponentType } from 'react';

// These render whole pages; give them room on a busy CI host.
vi.setConfig({ testTimeout: 120000 });

const { route } = vi.hoisted(() => ({ route: { pathname: '/coding-test' } }));
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

import HubLoading from '@/app/coding-test/loading';
import LangLoading from '@/app/coding-test/lang/loading';
import LanguageHomeLoading from '@/app/coding-test/lang/[language]/loading';
import TopicQuestionsLoading from '@/app/coding-test/lang/[language]/[topic]/loading';

afterEach(cleanup);

/** What `Loading` shows while `pathname` loads: the skeleton's status label and markup, or null for none. */
function shownFor(Loading: ComponentType, pathname: string) {
  route.pathname = pathname;
  const { container, unmount } = render(<Loading />);
  const status = container.querySelector('[role="status"][aria-busy="true"]');
  const shown = {
    label: status?.getAttribute('aria-label') ?? null,
    markup: status?.innerHTML ?? null,
    bones: container.querySelectorAll('.animate-pulse').length,
  };
  unmount();
  return shown;
}

const HUB = 'Loading Coding Practice…';
const LANGUAGE = 'Loading language…';
const TOPIC = 'Loading questions…';
const TOPICS = 'Loading topics…';
const SPINNER = 'Loading…';
const spinner = (shown: ReturnType<typeof shownFor>) => shown.label === SPINNER && shown.bones === 0 && /animate-spin/.test(shown.markup ?? '');

describe('Coding Practice loading skeletons (PR #745)', () => {
  it('each loading.tsx shows a skeleton on its own page (control)', () => {
    expect(shownFor(HubLoading, '/coding-test').bones).toBeGreaterThan(0);
    expect(shownFor(LanguageHomeLoading, '/coding-test/lang/python').bones).toBeGreaterThan(0);
    expect(shownFor(TopicQuestionsLoading, '/coding-test/lang/python/Arrays').bones).toBeGreaterThan(0);
  });

  it('the hub loading.tsx shows the hub skeleton only for the hub (a trailing slash is the hub too), a spinner elsewhere', () => {
    expect(shownFor(HubLoading, '/coding-test').label).toBe(HUB);
    expect(shownFor(HubLoading, '/coding-test/').label).toBe(HUB);
    for (const other of ['/coding-test/problems', '/coding-test/history', '/coding-test/playground', '/coding-test/two-sum',
      '/coding-test/advanced', '/coding-test/lang', '/coding-test/lang/python/Arrays/two-sum']) {
      expect(spinner(shownFor(HubLoading, other)), other).toBe(true);
    }
    expect(shownFor(HubLoading, '/dashboard')).toEqual({ label: null, markup: null, bones: 0 });
  });

  it('the hub loading.tsx (the outermost boundary) shows the Language Home and questions skeletons for those pages', () => {
    const language = shownFor(LanguageHomeLoading, '/coding-test/lang/python');
    const topic = shownFor(TopicQuestionsLoading, '/coding-test/lang/python/Variables%20%26%20Data%20Types');
    expect(language.label).toBe(LANGUAGE);
    expect(topic.label).toBe(TOPIC);
    expect(shownFor(HubLoading, '/coding-test/lang/java')).toEqual(language);
    expect(shownFor(HubLoading, '/coding-test/lang/java/Arrays')).toEqual(topic);
    const topics = shownFor(LanguageHomeLoading, '/coding-test/lang/java/topics');
    expect(topics.label).toBe(TOPICS);
    expect(topics.bones).toBeGreaterThan(0);
    expect(shownFor(HubLoading, '/coding-test/lang/java/topics')).toEqual(topics);
  });

  it('the hub loading.tsx keeps its skeleton at the dashboard content offset (the chrome is not mounted yet)', () => {
    route.pathname = '/coding-test';
    const { container } = render(<HubLoading />);
    const status = container.querySelector('[role="status"]') as HTMLElement;
    const offset = status.parentElement as HTMLElement;
    expect(offset).toHaveClass('pt-14');
    expect(offset.style.marginLeft).toBe('var(--sidebar-width, 56px)');
  });

  it('the hub loading.tsx shows the spinner of a full-viewport page (no dashboard chrome) without that offset', () => {
    for (const path of ['/coding-test/problems', '/coding-test/two-sum', '/coding-test/playground']) {
      route.pathname = path;
      const { container, unmount } = render(<HubLoading />);
      expect(container.firstElementChild, path).toHaveAttribute('role', 'status');
      expect(container.querySelector('.pt-14'), path).toBeNull();
      unmount();
    }
    route.pathname = '/coding-test/lang/python';
    const { container } = render(<HubLoading />);
    expect(container.firstElementChild).toHaveClass('pt-14');
  });

  it('the language loading.tsx files show the All Topics, questions or spinner fallback, never the Language Home skeleton, below it', () => {
    for (const Loading of [LangLoading, LanguageHomeLoading]) {
      expect(shownFor(Loading, '/coding-test/lang/c').label).toBe(LANGUAGE);
      expect(shownFor(Loading, '/coding-test/lang/c/topics').label).toBe(TOPICS);
      expect(shownFor(Loading, '/coding-test/lang/c/Loops').label).toBe(TOPIC);
      expect(spinner(shownFor(Loading, '/coding-test/lang/c/Loops/sum-of-n'))).toBe(true);
    }
  });

  it('the topic loading.tsx shows a spinner, not the questions skeleton, for a problem page below it', () => {
    expect(shownFor(TopicQuestionsLoading, '/coding-test/lang/cpp/Arrays').label).toBe(TOPIC);
    expect(spinner(shownFor(TopicQuestionsLoading, '/coding-test/lang/cpp/Arrays/two-sum'))).toBe(true);
  });
});
