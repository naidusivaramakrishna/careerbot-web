import { useEffect, useRef, useState } from 'react';

// Set while a section page is mounted and removed when it unmounts. A hard
// reload skips React cleanup, so the marker survives only for the section
// that was open when the page was reloaded.
const ACTIVE_SECTION_KEY = 'comm_active_section';

/**
 * True when the current section page itself was hard-reloaded mid-test.
 * The navigation entry describes the whole document and stays 'reload' after
 * later client-side router.push moves, so it only counts for the route the
 * document was loaded on while that section was still open; every later
 * section (or a new attempt reaching the same route) shows its start modal.
 */
function isSectionReload(): boolean {
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (!localStorage.getItem('test_start_date') || navigation?.type !== 'reload') return false;
  try {
    const path = window.location.pathname;
    return new URL(navigation.name, window.location.href).pathname === path
      && sessionStorage.getItem(ACTIVE_SECTION_KEY) === path;
  } catch {
    return false;
  }
}

export function shouldShowSectionStartModal(): boolean {
  if (typeof window === 'undefined') return true;
  return !isSectionReload();
}

const progressKey = (section: string) => `comm_section_question_number:${section}`;

function readSavedQuestionNumber(section: string): number {
  try {
    const saved = Number(sessionStorage.getItem(progressKey(section)));
    return Number.isInteger(saved) && saved >= 1 ? saved : 1;
  } catch {
    return 1;
  }
}

/**
 * Section-local question number ("3 / 8") that survives a reload of the
 * section: the backend resumes at the current question, so the counter must
 * resume too instead of restarting at 1. A fresh section start (modal shown)
 * begins at 1 and overwrites any number left from an earlier attempt.
 * Every section page calls it, so it also keeps the active-section marker.
 */
export function useSectionQuestionNumber(section: string, resumeOnReload: boolean) {
  const [questionNumber, setQuestionNumber] = useState(1);
  const restoredRef = useRef(!resumeOnReload);

  useEffect(() => {
    const path = window.location.pathname;
    try {
      sessionStorage.setItem(ACTIVE_SECTION_KEY, path);
    } catch {
      // Storage unavailable: a reload then shows the start modal again.
    }
    return () => {
      try {
        if (sessionStorage.getItem(ACTIVE_SECTION_KEY) === path) sessionStorage.removeItem(ACTIVE_SECTION_KEY);
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    if (!restoredRef.current) {
      restoredRef.current = true;
      const saved = readSavedQuestionNumber(section);
      if (saved !== questionNumber) {
        setQuestionNumber(saved);
        return;
      }
    }
    try {
      sessionStorage.setItem(progressKey(section), String(questionNumber));
    } catch {
      // Storage unavailable: progress simply restarts at 1 after a reload.
    }
  }, [section, questionNumber]);

  return [questionNumber, setQuestionNumber] as const;
}
