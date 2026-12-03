import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { signOut } from '@/modules/foundation/auth/doors/sessionAuth';

/**
 * signOut() must not leave Job Match session state behind for the next user.
 *
 * THE REGRESSION: signOut() cleared sessionStorage by an explicit ALLOW-LIST of
 * jm_* keys, so a newly added key was RETAINED BY DEFAULT. `jm_analysisDraft`
 * was added with the analysis-draft feature and never registered, so a draft
 * derived from one user's resume and JD survived sign-out and was restored on
 * mount for the next user signing in to the SAME TAB
 * (AnalysisContent.tsx reads it on mount).
 *
 * sessionStorage is per-tab, which bounds the blast radius — but it explicitly
 * survives logout -> login in the same tab, which is exactly the shared-machine
 * case.
 *
 * This asserts the PREFIX SWEEP through signOut(), not a list. A list is what
 * drifted.
 */

const originalLocation = window.location;

describe('signOut sessionStorage sweep', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true } as Response);
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: { href: '' },
    });
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('removes every jm_* key, including ones added after the sweep was written', async () => {
    // The four that were always in the allow-list...
    sessionStorage.setItem('jm_matchResults', 'A');
    sessionStorage.setItem('jm_parsedResumeData', 'A');
    sessionStorage.setItem('jm_parsedJDData', 'A');
    sessionStorage.setItem('jm_jdText', 'A');
    // ...the one that was missed...
    sessionStorage.setItem('jm_analysisDraft', 'A');
    // ...and one nobody has written yet.
    sessionStorage.setItem('jm_somethingAddedNextQuarter', 'A');

    await signOut();

    const leaked = Object.keys(sessionStorage).filter((k) => k.startsWith('jm_'));
    expect(leaked).toEqual([]);
  });

  it('removes the active college session so the next account cannot act as this one', async () => {
    // careerbot_institution_session holds a college token for THIS account's
    // membership; the college API sends it as Authorization. It used to survive
    // sign-out, so the next login on the same tab inherited the previous
    // account's college and its role.
    sessionStorage.setItem('careerbot_institution_session', JSON.stringify({
      access_token: 'token-of-account-A', institution_id: 'lbrce',
      membership_id: 'm-a-lbrce', role: 'cpo', token_type: 'bearer',
    }));

    await signOut();

    expect(sessionStorage.getItem('careerbot_institution_session')).toBeNull();
  });

  it('forgets the ATS report and resume editor the user was on, so the next account does not land on them', async () => {
    // "ATS Scan" and "Resume" in the sidebar take the user back to the report / resume they were on
    // (resumeNavMemory.ts). Those paths name the previous account's resume.
    sessionStorage.setItem('last_ats_path', '/atslogin/report?resume_id=account-A-resume');
    sessionStorage.setItem('last_resume_path', '/builder/creation/account-A-resume');

    await signOut();

    expect(sessionStorage.getItem('last_ats_path')).toBeNull();
    expect(sessionStorage.getItem('last_resume_path')).toBeNull();
  });

  it('leaves non-Job-Match session keys alone', async () => {
    sessionStorage.setItem('jm_matchResults', 'A');
    sessionStorage.setItem('unrelated_session_state', '123');
    sessionStorage.setItem('uploaded_resume_filename', 'cv.pdf');

    await signOut();

    expect(sessionStorage.getItem('jm_matchResults')).toBeNull();
    expect(sessionStorage.getItem('unrelated_session_state')).toBe('123');
    expect(sessionStorage.getItem('uploaded_resume_filename')).toBe('cv.pdf');
  });

  it('iterates backwards so removeItem re-indexing cannot skip a key', async () => {
    // A forward loop skips every other match, because removeItem() shifts the
    // remaining keys down while the index keeps advancing.
    for (let i = 0; i < 6; i++) sessionStorage.setItem(`jm_k${i}`, 'A');

    await signOut();

    expect(Object.keys(sessionStorage).filter((k) => k.startsWith('jm_'))).toEqual([]);
  });

  it('handles an empty store', async () => {
    await expect(signOut()).resolves.not.toThrow();
    expect(Object.keys(sessionStorage).filter((k) => k.startsWith('jm_'))).toEqual([]);
  });
});
