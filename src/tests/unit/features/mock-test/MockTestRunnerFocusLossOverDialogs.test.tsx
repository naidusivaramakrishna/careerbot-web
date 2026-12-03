// Review finding (PR #423): the "Focus lost" proctoring warning must block the
// test until the candidate acknowledges it. The early-submit confirmation and
// the exit confirmation used the same z-100 layer and render after it, so an
// open dialog covered the warning — the candidate could click "YES, SUBMIT"
// past it, and advancing the phase removed the warning unacknowledged.
// The warning now sits above every runner dialog and takes keyboard focus, a
// focus loss closes the early-submit confirmation, the exit confirmation is
// held back until the warning is acknowledged, and no submit (dialog, button
// or S shortcut) can start while the warning is up.
//
// Cost: the runner is rendered ONCE and walked through every scenario in
// order (each scenario acknowledges the warning before the next), because a
// render plus answering three questions is most of the cost of a case. Dialogs
// and buttons are found with queryRole (below) instead of *ByRole, which costs
// seconds per call on this page under CI load.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, isInaccessible, render, screen, waitFor } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams('categories=arithmetic&difficulty=easy&parentSessionId=parent-1'),
}));
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({
    isRecording: true, status: 'recording', fileExtension: 'webm',
    start: vi.fn(async () => {}), stop: vi.fn(async () => null),
  }),
}));

const api = vi.hoisted(() => ({
  getActiveSession: vi.fn(async () => null),
  submitAnswer: vi.fn(async (): Promise<null> => null),
  generateMockTest: vi.fn(async () => ({ session_id: 'child-1', sections: [{ section_id: 'sec-1' }] })),
  getSectionQuestions: vi.fn(async () => [
    { question_id: 'q1', question_text: 'Question one', options: ['1', '2', '3', '4'] },
    { question_id: 'q2', question_text: 'Question two', options: ['1', '2', '3', '4'] },
    { question_id: 'q3', question_text: 'Question three', options: ['1', '2', '3', '4'] },
  ]),
  submitSection: vi.fn(async () => {}),
  submitTest: vi.fn(async () => {}),
  submitParentSession: vi.fn(async () => {}),
  uploadSessionVideo: vi.fn(async () => {}),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()), ...api,
}));

import MockTestPage from '@/app/(interview)/mock-test/[id]/page';

// Generous async timeout: the runner is slow to re-render under CI load, and a
// passing wait returns as soon as its condition holds.
const wait = { timeout: 10_000 };
const norm = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
// Accessible name as this page sets it: aria-labelledby (space-separated ids),
// else aria-label, else the text content.
const accessibleName = (el: Element) => {
  const ids = el.getAttribute('aria-labelledby');
  if (ids) return norm(ids.split(/\s+/).map(id => document.getElementById(id)?.textContent ?? '').join(' '));
  return norm(el.getAttribute('aria-label') ?? el.textContent);
};
const ROLE_SELECTOR = { button: 'button:not([role]), [role="button"]', dialog: '[role="dialog"], dialog:not([role])' };
// What getByRole/queryByRole match: the role, the accessible name, and only
// elements exposed to assistive tech (Testing Library's own isInaccessible, so
// hidden/aria-hidden elements are skipped); more than one match throws. It
// avoids the page-wide role computation that makes *ByRole cost seconds per
// call on this page under CI load.
const queryRole = (role: keyof typeof ROLE_SELECTOR, name: RegExp, root: ParentNode = document.body) => {
  const matches = Array.from(root.querySelectorAll<HTMLElement>(ROLE_SELECTOR[role]))
    .filter(el => name.test(accessibleName(el)) && !isInaccessible(el));
  if (matches.length > 1) throw new Error(`${matches.length} ${role}s named ${name}`);
  return matches[0] ?? null;
};
const getRole = (role: keyof typeof ROLE_SELECTOR, name: RegExp, root?: ParentNode) => {
  const el = queryRole(role, name, root);
  if (!el) throw new Error(`no accessible ${role} named ${name}`);
  return el;
};
const button = (name: RegExp, root?: ParentNode) => getRole('button', name, root);
const findButton = (name: RegExp) => waitFor(() => button(name), wait);
const optionInput = (label: string) =>
  screen.getAllByLabelText(label).find(el => el.tagName === 'INPUT') as HTMLInputElement;
const bottomRow = () => button(/^prev$/i).parentElement as HTMLElement;
const bottomSubmit = () => waitFor(() => button(/^submit (section|test)$/i, bottomRow()), wait);
const CONFIRM = /^submit this (section|test)\?$/i;
const EXIT = /^exit the test\?$/i;
const FOCUS_LOST = /^focus lost$/i;
const dialog = (name: RegExp) => queryRole('dialog', name);
const findDialog = (name: RegExp) => waitFor(() => getRole('dialog', name), wait);
// A single-section custom test: a submitted section lands on Review & Submit.
const sectionWasSubmitted = () => queryRole('button', /^submit full test$/i);
const onQuestion = (text: string) => screen.queryByText(text);
// The z-index of the fixed overlay a dialog sits on (jsdom has no layout, so
// the stacking order is read from the overlay's z-<n> class).
const overlayZ = (el: HTMLElement) => {
  const overlay = el.closest('.fixed') as HTMLElement;
  const m = overlay.className.match(/(?:^|\s)z-(\d+)(?:\s|$)/);
  return m ? Number(m[1]) : NaN;
};
const loseFocus = () => fireEvent.blur(window);
// Lets any submit a click/shortcut may have started run (the mocks resolve at once).
const settle = () => act(() => new Promise(r => setTimeout(r, 20)));
const acknowledge = async (warning: HTMLElement) => {
  fireEvent.click(button(/resume in fullscreen/i, warning));
  await waitFor(() => expect(dialog(FOCUS_LOST), 'the warning did not close on Resume').toBeNull(), wait);
};

describe('mock-test runner: the focus-loss warning stays above every dialog', { timeout: 180_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let now = 1_000_000; // each Date.now() advances 10s, clearing the per-pick 3s minimum
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('no submit, shortcut or dialog gets past the warning, and every dialog returns to normal after it', async () => {
    // Answer all three questions; ends on question 3, the literal last one.
    render(<MockTestPage />);
    fireEvent.click(await findButton(/start arithmetic/i));
    for (const [i, text] of (['Question one', 'Question two', 'Question three'] as const).entries()) {
      await screen.findByText(text, undefined, wait);
      fireEvent.click(optionInput('Option A: 1'));
      await waitFor(() => expect(api.submitAnswer).toHaveBeenCalledTimes(i + 1), wait);
      if (i < 2) fireEvent.click(button(/^next$/i));
    }

    // 1. Last question (one-click Submit): Submit, S and P behind the warning
    //    neither submit nor navigate.
    const lastSubmit = await bottomSubmit();
    loseFocus();
    let warning = await findDialog(FOCUS_LOST);
    fireEvent.click(lastSubmit);
    fireEvent.keyDown(window, { key: 's' });
    fireEvent.keyDown(window, { key: 'p' });
    await settle();
    expect(sectionWasSubmitted(), '[last question] Submit/S behind the warning submitted the section').toBeNull();
    expect(onQuestion('Question three'), '[last question] P behind the warning navigated away').not.toBeNull();
    await acknowledge(warning);

    fireEvent.click(button(/^prev$/i));
    await screen.findByText('Question two', undefined, wait);

    // 2. Question 2 of 3: Submit (e.g. Enter on a still-focused button) and S
    //    behind the warning cannot open or skip the confirmation.
    const submit = await bottomSubmit();
    loseFocus();
    warning = await findDialog(FOCUS_LOST);
    fireEvent.click(submit);
    fireEvent.keyDown(window, { key: 's' });
    await settle();
    expect(dialog(CONFIRM), '[Q2] Submit/S behind the warning opened the confirmation').toBeNull();
    expect(sectionWasSubmitted(), '[Q2] Submit/S behind the warning submitted the section').toBeNull();
    await acknowledge(warning);
    await settle();
    expect(dialog(CONFIRM), '[Q2] a Submit/S pressed behind the warning was queued and popped up afterwards').toBeNull();
    expect(sectionWasSubmitted(), '[Q2] a Submit/S pressed behind the warning submitted afterwards').toBeNull();

    // 3. Exit confirmation (Back button): the warning sits above it, it is held
    //    back (not reachable by pointer or keyboard) while the warning is up,
    //    and it returns unchanged once the warning is acknowledged.
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    const exitZ = overlayZ(await findDialog(EXIT));
    loseFocus();
    warning = await findDialog(FOCUS_LOST);
    expect(overlayZ(warning), '[exit] the warning layer is not above the exit confirmation').toBeGreaterThan(exitZ);
    await waitFor(() => expect(dialog(EXIT), '[exit] the exit confirmation stayed up behind the warning').toBeNull(), wait);
    await acknowledge(warning);
    const exitAgain = await findDialog(EXIT).catch(() => null);
    expect(exitAgain, '[exit] the exit confirmation did not return after the warning').not.toBeNull();
    expect(onQuestion('Question two'), '[exit] the question changed behind the warning').not.toBeNull();
    fireEvent.click(button(/stay in test/i, exitAgain as HTMLElement));
    await waitFor(() => expect(dialog(EXIT), '[exit] STAY IN TEST did not close the exit confirmation').toBeNull(), wait);

    // 4. Early-submit confirmation open, then focus is lost.
    fireEvent.click(await bottomSubmit());
    const confirm = await findDialog(CONFIRM);
    const confirmZ = overlayZ(confirm);
    loseFocus();
    // Same tick as the focus loss: AnimatePresence may still hold the old
    // dialog (with its old click handler) mounted for its exit animation.
    const staleYes = queryRole('button', /yes, submit/i, confirm);
    if (staleYes && staleYes.isConnected) fireEvent.click(staleYes);
    warning = await findDialog(FOCUS_LOST);
    await settle();
    expect(sectionWasSubmitted(), '[confirm] YES on the fading confirmation submitted behind the warning').toBeNull();
    expect(api.submitSection).not.toHaveBeenCalled();
    expect(overlayZ(warning), '[confirm] the warning layer is not above the early-submit confirmation').toBeGreaterThan(confirmZ);
    // Keyboard focus moves onto the warning, off the controls behind it.
    expect(document.activeElement, '[confirm] the warning did not take keyboard focus').toBe(button(/resume in fullscreen/i, warning));
    // The confirmation is withdrawn; it never sits above (or beside) the warning.
    await waitFor(() => expect(dialog(CONFIRM), '[confirm] the confirmation was not withdrawn by the focus loss').toBeNull(), wait);

    // Acknowledging the warning returns to the live section, same question.
    await acknowledge(warning);
    expect(onQuestion('Question two'), '[confirm] acknowledging did not return to the same question').not.toBeNull();
    expect(dialog(CONFIRM), '[confirm] the withdrawn confirmation came back after the warning').toBeNull();
    expect(sectionWasSubmitted(), '[confirm] the section was submitted by acknowledging the warning').toBeNull();

    // 5. Once acknowledged, submitting works again (the guard does not stick).
    fireEvent.click(await bottomSubmit());
    fireEvent.click(button(/yes, submit/i, await findDialog(CONFIRM)));
    expect(
      await findButton(/^submit full test$/i).catch(() => null),
      'submitting after the warning was acknowledged did not work',
    ).not.toBeNull();
  });
});
