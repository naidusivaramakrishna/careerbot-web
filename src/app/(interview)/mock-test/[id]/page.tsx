'use client';

import { useState, useEffect, useLayoutEffect, useCallback, useRef, memo } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, EyeOff, AlertTriangle, CheckCircle, Star, LogOut } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { resolveCompanyId, resolveCompanyInfo, sectionConfigFor, CATEGORY_SUBCATEGORIES, parseSubcategoriesParam } from '@/modules/candidate-features/practice/mockTestConstants';
import { addSeenQuestionIds } from '@/modules/candidate-features/practice/seenQuestionIds';
import { useAttemptRecorder } from '@/modules/assessment-runner/kit/useAttemptRecorder';
import {
  generateMockTest,
  getSectionQuestions,
  submitAnswer,
  submitParentSession,
  reportIssue,
  getActiveSession,
  getParentSessionResult,
  parseMockTestError,
  uploadSessionVideo,
  VideoTooLargeError,
  MockTestSection,
  MockTestSession,
  MockTestApiError,
  AnswerFeedback,
} from '@/modules/candidate-features/practice/mockTestApi';
import { isAiServiceUnavailable } from '@/modules/foundation/http/http';

// ─── Types ───────────────────────────────────────────────────────────────────

/**
 * Resolve a stored answer to the full option text.
 *
 * The runner submits the candidate's choice as a bare letter ("B"), while the
 * options and correct_answer carry the full label ("B. 20%"). A plain equality
 * check therefore never matched the candidate's pick. Handles: exact text,
 * bare letter, "B." / "B)" prefixes, and case-insensitive text.
 *
 * Mirrors the same helper in results/[id]/page.tsx — kept local here rather
 * than shared so this file doesn't take on a cross-page import for one
 * small pure function.
 */
function resolveOptionText(value: string | undefined | null, options: string[]): string | null {
  if (!value) return null;
  const v = String(value).trim();
  if (!v) return null;

  const exact = options.find(o => o === v);
  if (exact) return exact;

  const byLetter = (letter: string): string | null => {
    const idx = letter.toUpperCase().charCodeAt(0) - 65;
    return idx >= 0 && idx < options.length ? options[idx] : null;
  };

  if (/^[A-Za-z]$/.test(v)) {
    const hit = byLetter(v);
    if (hit) return hit;
  }

  const prefixed = v.match(/^([A-Za-z])\s*[.)]\s*/);
  if (prefixed) {
    const hit = byLetter(prefixed[1]);
    if (hit) return hit;
  }

  const ci = options.find(o => o.trim().toLowerCase() === v.toLowerCase());
  return ci ?? null;
}

// Client-only stand-in id for a question the backend sent without a
// question_id (see handleStartSection). It exists so the per-question
// tracking maps stay distinct; it identifies nothing on the backend, so it is
// never sent there (handleSelectAnswer keeps such a pick local, and
// handleReportIssue refuses it), and an unsaved pick for it can therefore
// never sit in failedPicksRef and block the section submit.
const SYNTHETIC_QUESTION_ID_PREFIX = '__no_question_id__';
const syntheticQuestionId = (idx: number) => `${SYNTHETIC_QUESTION_ID_PREFIX}${idx}`;
const isSyntheticQuestionId = (id: number | string) =>
  typeof id === 'string' && id.startsWith(SYNTHETIC_QUESTION_ID_PREFIX);

interface Question {
  id: number | string;
  section: string;
  text: string;
  options: string[];
  selected: string | null;
  markedForReview: boolean;
  // True once submitAnswer has succeeded for this question. Locked questions
  // cannot be cleared or re-selected — preserves assessment integrity once the
  // user has seen the correct answer in the feedback.
  locked: boolean;
}

type Phase = 'loading' | 'section_intro' | 'section_testing' | 'results_summary' | 'submitting';

// A completed attempt regrouped by section for review mode — the backend's flat
// questions[] carries section_id/category per question, so the candidate reviews
// one section's worth at a time (matching how they took it) instead of every section's questions at once.
interface ReviewSection {
  name: string;
  questions: Question[];
  feedback: Record<string, AnswerFeedback>;
}

interface SectionResult {
  /** Position in SECTION_PROGRESSION. This is the row's IDENTITY — results are
   *  upserted by it, so a section can never be recorded twice or land out of
   *  order in the Review & Submit list. */
  index: number;
  name: string;
  answered: number;
  total: number;
}

// ─── Static maps ─────────────────────────────────────────────────────────────


const negMarkingSections: Record<string, string[]> = {
  '1': ['Quantitative Aptitude', 'Reasoning Ability', 'Programming Logic'],
};

// ─── Question palette ────────────────────────────────────────────────────────
// A technical section can run 100 questions, rendered twice (mobile strip +
// desktop rail) — 200 buttons. The section timer ticks setTimeRemaining every
// second for the whole section, and every answer pick/navigation is its own
// setState too, so the containing page re-renders far more often than any one
// button's own look actually changes. Without memoisation every one of those
// re-renders recomputed and re-painted all 200 buttons just to update the one
// whose current/answered/flagged state actually moved — the lag candidates
// reported at section start, when picks and navigation are the most frequent.
// `onSelect` must stay referentially stable (useCallback wrapping the state
// setter directly) or passing a fresh closure per render defeats the memo.
interface PaletteButtonProps {
  index: number;
  isCurrent: boolean;
  isAnswered: boolean;
  isFlagged: boolean;
  onSelect: (index: number) => void;
  variant: 'mobile' | 'desktop';
}

const paletteSwatchStyle = (isCurrent: boolean, isFlagged: boolean, isAnswered: boolean): React.CSSProperties => ({
  background: isCurrent ? '#22c55e' : isFlagged ? '#fbbf24' : isAnswered ? '#1e3a8a' : '#e0f2fe',
  color:      isCurrent ? '#ffffff' : isFlagged ? '#78350f' : isAnswered ? '#ffffff' : '#0369a1',
  border:     isCurrent ? '2px solid #16a34a' : isFlagged ? '1px solid #f59e0b' : isAnswered ? '1px solid #1e3a8a' : '1px solid #06b6d4',
  boxShadow:  isCurrent ? '0 0 0 2px #dcfce7' : 'none',
});

const paletteSwatchLabel = (index: number, isFlagged: boolean, isAnswered: boolean): string => {
  const state = isFlagged ? 'marked for review' : isAnswered ? 'answered' : 'not answered';
  return `Question ${index + 1}, ${state}`;
};

const PaletteButton = memo(function PaletteButton({ index, isCurrent, isAnswered, isFlagged, onSelect, variant }: PaletteButtonProps) {
  const label = paletteSwatchLabel(index, isFlagged, isAnswered);
  const swatch = paletteSwatchStyle(isCurrent, isFlagged, isAnswered);
  const handleClick = () => onSelect(index);

  if (variant === 'mobile') {
    return (
      <button
        onClick={handleClick}
        aria-label={label}
        aria-current={isCurrent ? 'true' : undefined}
        className="w-11 h-11 rounded-lg text-xs font-bold flex items-center justify-center transition shrink-0"
        style={swatch}
      >
        {index + 1}
      </button>
    );
  }
  return (
    <button
      onClick={handleClick}
      aria-label={label}
      aria-current={isCurrent ? 'true' : undefined}
      className="text-[11px] font-bold flex items-center justify-center transition hover:shadow-sm"
      title={label}
      style={{
        ...swatch,
        width: '52px',
        height: '52px',
        padding: '0px',
        lineHeight: '1',
        borderRadius: '3px',
        boxSizing: 'border-box',
      }}
    >
      {index + 1}
    </button>
  );
});

// ─── Answer option ───────────────────────────────────────────────────────────
// Memoised for the same reason as PaletteButton: the timer re-renders the page
// every second, and each re-render of a controlled radio makes React rewrite
// its `name` and `type` attributes -- on every option, with nobody touching the
// screen (the reported flickering options). `onSelect` must stay referentially
// stable.
interface AnswerOptionProps {
  option: string;
  index: number;
  isSelected: boolean;
  isCorrect: boolean;
  isWrong: boolean;
  isLocked: boolean;
  isSaving: boolean;
  onSelect: (option: string) => void;
}

const AnswerOption = memo(function AnswerOption({ option, index, isSelected, isCorrect, isWrong, isLocked, isSaving, onSelect }: AnswerOptionProps) {
  const letter = String.fromCharCode(65 + index);
  // isCorrect / isWrong are only ever set in review mode.
  const accent = isCorrect ? '#22c55e' : isWrong ? '#ef4444' : isSelected ? '#1e3a8a' : null;
  const textColor = isCorrect ? '#15803d' : isWrong ? '#991b1b' : '#1f2937';

  return (
    <label
      aria-label={`Option ${letter}: ${option}`}
      // min-h-[52px] + horizontal padding: the row was py-2.5 only,
      // which fell under the 44px minimum tap target on phones.
      // Not gated on isSaving: that flag covers the backend's enforced
      // 3s-minimum-per-question wait PLUS the network round trip, not just the
      // request itself. Disabling the option here for that whole window is what
      // candidates saw as "answers become temporarily unresponsive after picking
      // one" — the options were never broken, just locked for seconds at a time
      // for no reason a candidate could see. A newer pick made while an older one
      // is still saving already correctly supersedes it (handleSelectAnswer
      // chains onto inFlightAnswerSubmitsRef), so nothing requires blocking
      // input here.
      className={`flex items-center gap-3.5 min-h-[52px] px-3 -mx-3 py-2.5 rounded-lg transition ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-slate-50'}`}
    >
      <span
        className="w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition"
        style={{ borderColor: accent ?? '#d1d5db', background: 'transparent' }}
        aria-hidden="true"
      >
        {(isSelected || isCorrect) && (
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: accent ?? 'transparent' }} />
        )}
      </span>
      <input
        type="radio"
        name="answer"
        value={option}
        checked={isSelected}
        onChange={() => onSelect(option)}
        disabled={isLocked}
        aria-label={`Option ${letter}: ${option}`}
        className="sr-only"
      />
      <span className="flex-1 text-sm font-medium" style={{ color: textColor }}>{option}</span>
      {isCorrect && <CheckCircle size={15} style={{ color: '#22c55e', flexShrink: 0 }} />}
      {isWrong   && <span className="font-bold shrink-0" style={{ color: '#ef4444' }}>✗</span>}
      {isSaving && (
        <div className="w-4 h-4 border-2 border-t-transparent rounded-full animate-spin shrink-0" style={{ borderColor: '#1e3a8a' }} />
      )}
    </label>
  );
});

// ─── Component ───────────────────────────────────────────────────────────────

export default function MockTestPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const urlTestId = params.id as string;
  const initialSessionId = searchParams.get('sessionId');
  // Parent session ID pre-generated by custom builder so all sections share one parent
  const initialParentSessionId = searchParams.get('parentSessionId');

  // Review mode: a COMPLETED attempt (Review Mistakes / Review answers), not a
  // live test — skips session init/timer/proctoring/lockdown, loads read-only.
  const reviewParentSessionId = searchParams.get('reviewParentSession');
  const isReviewMode = !!reviewParentSessionId;

  const isCustomTest = urlTestId === 'custom-test';
  const testId = resolveCompanyId(urlTestId);

  // Custom test config from query params
  const customCategories = isCustomTest
    ? (searchParams.get('categories') ?? 'arithmetic').split(',').filter(Boolean)
    : null;
  // Optional: focus the custom test on a single subcategory/topic (e.g. when
  // launched from Weak Areas → "Practice this topic"). Falls back to a random
  // subcategory of the section's category when absent or invalid.
  const customSubcategory = isCustomTest ? searchParams.get('subcategory') : null;
  // Per-category topic narrowing from the Custom Builder — see parseSubcategoriesParam.
  const rawSubcategoriesParam = isCustomTest ? searchParams.get('subcategories') : null;

  // Section progression: Arithmetic(0) → Aptitude(1) → Reasoning(2) → Technical(3)

  const STATIC_SECTION_PROGRESSION = [
    { name: 'arithmetic', subcategories: CATEGORY_SUBCATEGORIES['arithmetic'] },
    { name: 'aptitude',   subcategories: CATEGORY_SUBCATEGORIES['aptitude'] },
    { name: 'reasoning',  subcategories: CATEGORY_SUBCATEGORIES['reasoning'] },
    { name: 'technical',  subcategories: CATEGORY_SUBCATEGORIES['technical'] },
  ];

  const SECTION_PROGRESSION = isCustomTest && customCategories && customCategories.length > 0
    ? customCategories.map((cat, idx) => {
        const validSubs = CATEGORY_SUBCATEGORIES[cat] ?? [cat];
        const picked = parseSubcategoriesParam(rawSubcategoriesParam, idx, validSubs);
        return {
          name: cat,
          subcategories: picked.length > 0 ? picked : validSubs,
        };
      })
    : STATIC_SECTION_PROGRESSION;

  // Core state
  const [phase, setPhase] = useState<Phase>('loading');
  const [sessionId, setSessionId] = useState<string | null>(initialSessionId);
  const [currentBackendSectionId, setCurrentBackendSectionId] = useState<string | null>(null);
  const [currentSectionProgressionIndex, setCurrentSectionProgressionIndex] = useState(0); // Track which section in progression (0-3)

  // Review mode: the completed attempt regrouped by section. `currentSectionProgressionIndex`
  // doubles as the review section pointer — the live init flow that also uses it never
  // runs in review mode, so there's no conflict.
  const [reviewSections, setReviewSections] = useState<ReviewSection[]>([]);


  // Per-section question state (active section)
  const [questions, setQuestions] = useState<Question[]>([]);
  // Always-current mirror of `questions`. The timer's auto-submit closure is created
  // once per section (effect dep [phase]) and would otherwise capture a stale snapshot
  // where every answer is still unselected — recording "0 answered" even though the
  // answers were saved to the backend. Reading the ref avoids that staleness.
  const questionsRef = useRef<Question[]>([]);
  questionsRef.current = questions;
  const [currentQ, setCurrentQ] = useState(0);
  // Stable identity across renders (wraps the setState function directly, no
  // closed-over deps) — required for the memoised PaletteButton below to
  // actually skip re-rendering on unrelated state changes like the per-second
  // timer tick; a fresh `(i) => setCurrentQ(i)` closure every render would
  // defeat the memo just as surely as not memoising at all. Declared here,
  // unconditionally, rather than further down past this component's several
  // phase-gated early returns — a hook after one of those only runs on the
  // renders that reach it, which React (correctly) treats as a crash.
  const handleSelectPaletteQuestion = useCallback((i: number) => setCurrentQ(i), []);

  // Timer — starts when "Start Now" is clicked
  const [timeRemaining, setTimeRemaining] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Bounds handleStartSection's self-retry on AI_SERVICE_UNAVAILABLE so an outage
  // can't loop forever, and lets the pending retry be cancelled on unmount.
  const aiRetryCountRef = useRef(0);
  // The subcategory the first attempt of this Start picked. A retry re-sends it
  // instead of rolling a new random one: the point of retrying is that the SAME
  // topic is generated/cached server-side by then, and a different topic can be
  // cold again. Cleared on every manual Start (handleStartSection(false)).
  const retrySubcategoryRef = useRef<string | null>(null);
  const aiRetryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set when the candidate abandons the section-start flow ("Skip & View Results")
  // or the page unmounts. Clearing aiRetryTimeoutRef stops a retry that has not
  // fired yet, but it cannot stop a generate/questions request already in flight:
  // that request's response still lands, and used to call setPhase/setQuestions and
  // drag a candidate who had already moved on back into the section. So
  // handleStartSection re-checks this ref after EVERY await before touching state.
  const startCancelledRef = useRef(false);
  // The finished recording, kept for a Retry after a failed submit. recorder.stop() hands it over once (its
  // cleanup() clears the chunks), so stopping again on Retry resolved null and the video was never uploaded.
  const attemptVideoRef = useRef<Blob | null>(null);
  useEffect(() => {
    return () => {
      startCancelledRef.current = true;
      if (aiRetryTimeoutRef.current) clearTimeout(aiRetryTimeoutRef.current);
    };
  }, []);

  // Tracks when the current question was first shown (for 3s minimum rule)
  const questionStartTimeRef = useRef<number>(Date.now());

  // UUID shared across all sections of this test run.
  // Generated once when the page mounts — a new UUID is created every time
  // the user navigates to the test page (i.e. every "Start Test" click).
  // Use the parent session ID from custom builder if provided, so the pre-built
  // first section shares the same parent as all subsequent generated sections.
  const parentSessionIdRef = useRef<string>(initialParentSessionId ?? crypto.randomUUID());

  // Anti-cheating
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [showTabWarning, setShowTabWarning] = useState(false);
  // Synchronous mirror of showTabWarning for click handlers that can outlive
  // their render: AnimatePresence keeps a closing dialog (and its old onClick,
  // which saw showTabWarning === false) mounted while it fades out.
  const tabWarningRef = useRef(false);
  useEffect(() => { tabWarningRef.current = showTabWarning; }, [showTabWarning]);

  // Fullscreen didn't actually engage when the section started. requestFullscreen
  // is called from a genuine click/keydown every time (see handleStartSection),
  // but when that call comes from the AI/bare-500 retry's setTimeout instead of
  // a user gesture, the browser silently rejects it (no transient activation) —
  // the exam proceeds in windowed mode with nothing telling the candidate why.
  // This is the "inconsistent fullscreen in Edge" report: it works whenever the
  // first generate attempt succeeds directly from the click, and silently fails
  // whenever a retry was needed. Unlike showTabWarning, reaching this is not the
  // candidate's doing, so it must not count as a violation or log one.
  const [showFullscreenPrompt, setShowFullscreenPrompt] = useState(false);

  // Section submit modal
  const [sectionSubmitting, setSectionSubmitting] = useState(false);
  // Per-question state, keyed by question id. These MUST NOT be global: a single
  // shared flag meant that while one question's answer was mid-submit (it waits out
  // a 3s backend minimum, then a network round-trip), navigating to another question
  // showed that question's options as disabled/"frozen" and could flash the wrong
  // question's feedback. Keying by id isolates each question.
  const [submittingIds, setSubmittingIds] = useState<Set<string>>(new Set());
  const [feedbackByQ, setFeedbackByQ] = useState<Record<string, AnswerFeedback>>({});
  const [loadingSection, setLoadingSection] = useState(false);

  // Review mode: explanation is opt-in via a "Solution" button, not always-on;
  // collapses again on every question change so it doesn't carry over.
  const [showSolution, setShowSolution] = useState(false);

  // Init error (fatal — shown instead of spinner when session cannot be created)
  const [initError, setInitError] = useState<string | null>(null);

  // Why a section failed to start. Persisted (rather than only toasted) because
  // the common cause is running out of credits, which the user has to act on —
  // a toast that fades after 4s left the intro screen looking simply broken.
  const [sectionError, setSectionError] = useState<MockTestApiError | null>(null);

  // Why the final "Submit Full Test" failed, shown on the Review & Submit screen
  // so a failed submission is visible and retryable instead of silent.
  const [finalSubmitError, setFinalSubmitError] = useState<string | null>(null);

  // ── Proctoring: webcam recording of the attempt ──────────────────────────
  // Camera access is REQUIRED to start a section. The recording spans the whole
  // attempt (it keeps running across section intros) and is uploaded to
  // /mock-test/{session}/video-evaluation once the test is submitted.
  const recorder = useAttemptRecorder();

  // Report issue modal
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  // Mid-test exit modal
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // Review & Submit's "Back to Tests" confirmation. Every section is already
  // submitted by this point, but the full test's final report/notification
  // (finalSubmit -> submitParentSession) has not run yet — leaving here
  // abandons that without ever asking.
  const [showLeaveReviewConfirm, setShowLeaveReviewConfirm] = useState(false);

  // Early section-submit confirmation. Once every question is answered, the
  // Next slot turns into Submit on every question, not only the last one. A
  // candidate stepping back through answered questions would otherwise submit
  // the section, and lose its remaining time, with one click where Next used
  // to be. Holds the progression index the confirmation was opened for, so it
  // can never carry over into a later section.
  const [earlySubmitConfirmFor, setEarlySubmitConfirmFor] = useState<number | null>(null);
  const [exitSubmitting, setExitSubmitting] = useState(false);

  // Completed section results (for transition screen)
  const [sectionResults, setSectionResults] = useState<SectionResult[]>([]);

  // Each section's size comes from its category (see SECTION_CONFIG) — company
  // and custom tests share it, since both run through this same runner.
  const questionCountFor = (sectionIdx: number): number =>
    sectionConfigFor(SECTION_PROGRESSION[sectionIdx]?.name ?? '').questions;
  const minutesFor = (sectionIdx: number): number =>
    sectionConfigFor(SECTION_PROGRESSION[sectionIdx]?.name ?? '').minutes;

  // Use SECTION_PROGRESSION as the source of truth for section names
  const currentSectionProgression = SECTION_PROGRESSION[currentSectionProgressionIndex];
  const currentSection = {
    section_id: currentSectionProgression?.name || 'unknown',
    section_name: currentSectionProgression ?
      currentSectionProgression.name.charAt(0).toUpperCase() + currentSectionProgression.name.slice(1)
      : 'Unknown',
    duration_minutes: minutesFor(currentSectionProgressionIndex),
    question_count: questionCountFor(currentSectionProgressionIndex),
  };
  const isLastSection = currentSectionProgressionIndex === SECTION_PROGRESSION.length - 1;
  const testName = isCustomTest ? 'Custom Test' : resolveCompanyInfo(testId).name;

  // ── Sections derived from SECTION_PROGRESSION ─────────────────────────────
  const EDUCATIONAL_SECTIONS: MockTestSection[] = SECTION_PROGRESSION.map((s, idx) => ({
    section_id: s.name,
    section_name: s.name.charAt(0).toUpperCase() + s.name.slice(1),
    duration_minutes: minutesFor(idx),
    question_count: questionCountFor(idx),
  }));

  type RawQ = { question_id?: number | string; question_text?: string; text?: string; options?: string[]; choices?: string[] };

  // ── Step 1: Show intro screen — no session created here
  // Sessions are created per-section when the user clicks "Start Now"
  useEffect(() => {
    if (isReviewMode) return; // handled by the review-mode loader below

    const init = async () => {
      try {
        // Re-use an existing active session if one is already open for this company
        if (initialSessionId) {
          setSessionId(initialSessionId);
        } else {
          try {
            const activeSession = await getActiveSession();
            if (activeSession?.session_id && activeSession?.company_id === testId) {
              setSessionId(activeSession.session_id);
            }
          } catch {
            // No active session — fine, handleStartSection will create one
          }
        }

        setPhase('section_intro');
      } catch (err: unknown) {
        setInitError((err as { message?: string })?.message || 'Failed to load mock test. Please try again.');
        setPhase('loading');
      }
    };
    init();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testId, isReviewMode]);

  // ── Review mode: load a COMPLETED attempt, grouped by section, read-only ───
  // Reuses the live section_testing Question[]/feedbackByQ[] rendering (every
  // question arrives pre-`locked`); the flat report is regrouped by section_id/
  // category so the candidate reviews one section at a time, as they took it.
  useEffect(() => {
    if (!isReviewMode || !reviewParentSessionId) return;
    let cancelled = false;

    const loadReview = async () => {
      try {
        const result = await getParentSessionResult(reviewParentSessionId);
        if (cancelled) return;

        const rows = result.questions ?? [];
        const order: string[] = [];
        const buckets: Record<string, { question: Question; feedback: AnswerFeedback }[]> = {};

        rows.forEach((q, idx) => {
          const opts = q.options ?? [];
          const correctText = resolveOptionText(q.correct_answer, opts) ?? q.correct_answer ?? '';
          const correctIdx = opts.findIndex(o => o === correctText);
          // Options-rendering below reads correct_answer's first char as a letter
          // (A/B/C/D), matching live submitAnswer(); empty (not correctText) when
          // unmatched, so an unresolved answer's first char isn't misread as one.
          const correctLetter = correctIdx >= 0 ? String.fromCharCode(65 + correctIdx) : '';
          // Bug report: when correct_answer can't be matched to any option by
          // text (resolveOptionText failed, e.g. a Technical answer formatted
          // differently from its own options list), correctLetter above is
          // deliberately empty -- so no option gets the green highlight AND
          // the badge next to "INCORRECT" (which reads correct_answer
          // directly) shows nothing either. The candidate sees a red wrong
          // answer with no indication at all of what the right one was.
          // model_answer already has a dedicated, unused-until-now display
          // slot (the "MODEL ANSWER" panel, review mode only) -- fill it with
          // the raw text in exactly this one case, so there is still
          // something to read even though which specific option it was
          // can't be highlighted.
          const modelAnswerFallback = correctIdx < 0 && typeof q.correct_answer === 'string' && q.correct_answer.trim()
            ? q.correct_answer.trim()
            : '';
          // Same reasoning as handleStartSection's uniqueQs.map: a bare `idx`
          // fallback could equal a DIFFERENT row's real question_id elsewhere
          // in this flat, all-sections `rows` array, conflating their review
          // feedback. Immediately overwritten below by `id: key` anyway, but
          // kept consistent with it rather than leaving two different
          // fallback shapes for the same missing-id case in one function.
          const key = String(q.question_id ?? syntheticQuestionId(idx));

          const question: Question = {
            id: q.question_id ?? syntheticQuestionId(idx),
            section: q.category ?? '',
            text: q.question_text ?? `Question ${idx + 1}`,
            options: opts,
            selected: resolveOptionText(q.user_answer, opts),
            markedForReview: false,
            locked: true,
          };
          const feedback: AnswerFeedback = {
            saved: true,
            is_correct: !!q.is_correct,
            score: q.is_correct ? 1 : 0,
            accuracy: 0,
            completeness: 0,
            clarity: 0,
            feedback: '',
            explanation: q.explanation ?? '',
            solution_steps: q.solution_steps ?? [],
            common_mistakes: q.common_mistakes ?? [],
            correct_answer: correctLetter,
            model_answer: modelAnswerFallback,
          };

          const groupKey = q.section_id || q.category || 'general';
          if (!buckets[groupKey]) { buckets[groupKey] = []; order.push(groupKey); }
          buckets[groupKey].push({ question: { ...question, id: key }, feedback });
        });

        const sections: ReviewSection[] = order.map(groupKey => {
          const items = buckets[groupKey];
          const rawName = items[0]?.question.section || groupKey;
          const name = rawName.charAt(0).toUpperCase() + rawName.slice(1);
          const fb: Record<string, AnswerFeedback> = {};
          items.forEach(({ question, feedback }) => { fb[String(question.id)] = feedback; });
          return { name, questions: items.map(i => i.question), feedback: fb };
        });

        if (sections.length === 0) {
          setInitError('This attempt has no reviewable questions.');
          setPhase('loading');
          return;
        }

        setReviewSections(sections);
        setCurrentSectionProgressionIndex(0);
        setPhase('section_testing');
      } catch (err: unknown) {
        if (cancelled) return;
        setInitError((err as { message?: string })?.message || 'Failed to load this attempt for review.');
        setPhase('loading');
      }
    };

    loadReview();
    return () => { cancelled = true; };
  }, [isReviewMode, reviewParentSessionId]);

  // ── Review mode: load the active section's questions whenever the pointer moves.
  useEffect(() => {
    if (!isReviewMode || reviewSections.length === 0) return;
    const section = reviewSections[currentSectionProgressionIndex];
    if (!section) return;
    setQuestions(section.questions);
    setFeedbackByQ(section.feedback);
    setCurrentQ(0);
  }, [isReviewMode, reviewSections, currentSectionProgressionIndex]);

  // ── Review mode: move to the next section, or exit review on the last one.
  const handleReviewNextSection = () => {
    if (currentSectionProgressionIndex < reviewSections.length - 1) {
      setCurrentSectionProgressionIndex(i => i + 1);
    } else {
      handleBackToResults();
    }
  };


  // ── Step 2: "Start Now" — fetch real questions from backend ─────────────
  const handleStartSection = async (isRetry = false) => {
    if (!currentSection) return;
    // A retry that comes due after the candidate left (or after unmount) must not
    // call generate again. The Skip handler clears the timeout, but belt-and-braces:
    // the ref is the single thing both Skip and unmount set.
    if (isRetry && startCancelledRef.current) return;
    if (!isRetry) {
      aiRetryCountRef.current = 0;
      retrySubcategoryRef.current = null;
      // A manual Start re-arms the flow after a Skip (the candidate is choosing to
      // be here), so the cancellation flag is cleared on an explicit start only.
      startCancelledRef.current = false;
      // A manual Start cancels any retry left pending from a previous failure —
      // otherwise both this call and the stale retry can call generate.
      if (aiRetryTimeoutRef.current) {
        clearTimeout(aiRetryTimeoutRef.current);
        aiRetryTimeoutRef.current = null;
      }
    }
    let retryScheduled = false;
    // Set once generate has returned a session. A bare 500/503 after that point
    // came from the questions fetch, and re-running generate for it would leave
    // the session just created behind as a stray child of the parent.
    let generateSucceeded = false;

    // Enter fullscreen — must run synchronously from the user-gesture click,
    // before any awaits, or the browser strips the gesture context.
    if (typeof document !== 'undefined' && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => { /* denied or unsupported */ });
    }

    // Proctoring gate: the camera is REQUIRED. Started here, still inside the
    // click gesture, and only once — the recording continues across every
    // section so the upload covers the whole attempt rather than the last part.
    // A refusal aborts the section instead of silently running unproctored.
    if (!recorder.isRecording) {
      attemptVideoRef.current = null; // a new recording: never upload an earlier attempt's video with it
      try {
        await recorder.start();
      } catch (camErr: unknown) {
        if (startCancelledRef.current) return;
        const message = (camErr as { message?: string })?.message
          ?? 'Camera access is required to start this proctored test.';
        setSectionError({ message, insufficientCredits: false });
        toast.error(message);
        return;
      }
    }

    setLoadingSection(true);
    setSectionError(null);
    try {
      // Generate a fresh session per section — backend returns real questions only
      // when called with a specific category + subcategory combination.
      const sectionInfo = SECTION_PROGRESSION[currentSectionProgressionIndex];
      const activeCategory = isCustomTest && customCategories
        ? customCategories[currentSectionProgressionIndex % customCategories.length]
        : sectionInfo.name;
      // Narrow to the Custom Builder's picked topics for this section, if any.
      const narrowedSubcategories = parseSubcategoriesParam(rawSubcategoriesParam, currentSectionProgressionIndex, sectionInfo.subcategories);
      const subcategoryPool = narrowedSubcategories.length > 0 ? narrowedSubcategories : sectionInfo.subcategories;
      // Prefer the focused subcategory (from Weak Areas) when it's valid for
      // this section's category; otherwise pick a random one from the pool.
      const retrySubcategory = isRetry ? retrySubcategoryRef.current : null;
      const chosenSubcategory = retrySubcategory && (subcategoryPool.includes(retrySubcategory) || sectionInfo.subcategories.includes(retrySubcategory))
        ? retrySubcategory
        : (customSubcategory && sectionInfo.subcategories.includes(customSubcategory))
          ? customSubcategory
          : subcategoryPool[Math.floor(Math.random() * subcategoryPool.length)];
      retrySubcategoryRef.current = chosenSubcategory;
      // A company test (TCS NQT, Accenture, ...) sends no subcategory at all,
      // so its section draws across every topic stored for that section
      // instead of one narrowed topic — only the custom builder narrows.
      const subcategoriesToSend = isCustomTest ? [chosenSubcategory] : [];

      let newSession: MockTestSession;
      try {
        newSession = await generateMockTest(testId, [activeCategory], subcategoriesToSend, parentSessionIdRef.current, 180000, currentSection.question_count, currentSection.duration_minutes);
      } catch (genErr: unknown) {
        // careerbot-api's real envelope nests this under `error`
        // ({ success: false, error: { error_code, ... } }) -- same shape
        // parseMockTestError and generateMockTest's own error logging read
        // (mockTestApi.ts's `d?.error?.error_code`). A flat `data.error_code`
        // is also accepted defensively, but the nested one is the documented,
        // actually-sent shape.
        const _genErr = genErr as { response?: { data?: { error_code?: string; error?: { error_code?: string } } } };
        const genErrCode = _genErr?.response?.data?.error?.error_code ?? _genErr?.response?.data?.error_code;
        if (genErrCode === 'ACTIVE_SESSION_EXISTS') {
          // There's no backend endpoint to close a session by id mid-test
          // (careerbot-api only exposes section-submit and parent-submit, and
          // this retry has no section/parent id for the STALE session to call
          // those with) — so this retry can still hit ACTIVE_SESSION_EXISTS
          // again until the backend adds a real "close this session" route.
          newSession = await generateMockTest(testId, [activeCategory], subcategoriesToSend, parentSessionIdRef.current, 180000, currentSection.question_count, currentSection.duration_minutes);
        } else {
          throw genErr;
        }
      }
      generateSucceeded = true;

      // The candidate left while generate was in flight: the session exists on the
      // backend, but nothing here may touch state — setSessionId/setPhase below
      // would pull them back out of the results screen they chose.
      if (startCancelledRef.current) return;

      const newSections = newSession.sections ?? [];
      const backendSectionId: string = newSections[0]?.section_id ?? '';

      if (!backendSectionId) {
        toast.error(`No section data for ${currentSection.section_name}. Please try again.`);
        return;
      }

      const activeSessionId = newSession.session_id;
      setSessionId(activeSessionId);
      setCurrentBackendSectionId(backendSectionId);

      let qs: RawQ[] = [];
      try {
        const raw = await getSectionQuestions(activeSessionId, backendSectionId);
        qs = Array.isArray(raw) ? raw : ((raw as { questions?: RawQ[] })?.questions ?? []);
        if (qs.length === 0) throw new Error('No questions returned from backend');
      } catch (questionsErr: unknown) {
        if ((questionsErr as { response?: { status?: number } })?.response?.status === 404) {
          toast.error('Session or section not found. Please refresh and start a new test.');
        }
        throw questionsErr;
      }

      // Second cancellation checkpoint: the questions fetch is the last await
      // before setQuestions/setPhase, so a Skip during it must stop here too.
      if (startCancelledRef.current) return;

      // Deduplicate questions by question_id to prevent the same question from appearing multiple times.
      // A question without an id (seen with some AI-generated sets) is never treated as a duplicate of
      // another missing-id question — only real, matching ids are deduped.
      const seenIds = new Set<string | number>();
      const uniqueQs = qs.filter(q => {
        const id = q.question_id;
        if (id == null) return true;
        if (seenIds.has(id)) return false;
        seenIds.add(id);
        return true;
      });

      if (uniqueQs.length < qs.length) {
        console.warn(`[handleStartSection] Removed ${qs.length - uniqueQs.length} duplicate question(s)`);
      }

      const missingIdCount = uniqueQs.filter(q => q.question_id == null).length;
      if (missingIdCount > 0) {
        console.warn(`[handleStartSection] ${missingIdCount} question(s) arrived with no question_id`);
      }

      // Bug report: on a large (100-question) AI-generated set, a question
      // missing question_id used to fall back to its own position (idx + 1)
      // as a bare number -- which can coincidentally equal a DIFFERENT
      // question's real question_id elsewhere in this same array. Every
      // answer-tracking map keyed by this id (submitAnswer's payload,
      // savedPicksRef, feedbackByQ, inFlightAnswerSubmitsRef) then conflated
      // the two questions: picking an answer for the id-less one could send
      // it under the colliding real id, leaving the real question's own
      // answer unsaved server-side -- it showed as "not attempted" in review
      // despite having been answered, while an unrelated nearby question
      // (whose real id never collided) reviewed correctly. A string with a
      // marker no real backend id would ever equal rules this out entirely,
      // rather than merely making a collision statistically less likely.
      const questions: Question[] = uniqueQs.map((q, idx) => ({
        id: q.question_id ?? syntheticQuestionId(idx),
        section: currentSection.section_name,
        text: q.question_text ?? q.text ?? `Question ${idx + 1}`,
        options: q.options ?? q.choices ?? [],
        selected: null,
        markedForReview: false,
        locked: false,
      }));

      // Record the question IDs the user is about to see so the next
      // /mock-test/generate call for this company excludes them and the
      // user doesn't get the same questions on a retake.
      addSeenQuestionIds(testId, qs.map(q => q.question_id ?? null));

      if (questions.length < currentSection.question_count) {
        toast.info(`This section has ${questions.length} questions. Attempt all to proceed.`);
      }

      setQuestions(questions);
      setCurrentQ(0);
      // Fresh section — drop any per-question feedback/submitting state from the
      // previous one so nothing carries over.
      setFeedbackByQ({});
      setSubmittingIds(new Set());
      // Per-question pick tracking is keyed by question id, and the fallback id
      // (question_id ?? syntheticQuestionId(idx)) repeats across sections, so a previous section's
      // saved / cleared / failed / in-flight state must not carry over.
      savedPicksRef.current.clear();
      clearedGenRef.current.clear();
      sendingPicksRef.current.clear();
      failedPicksRef.current.clear();
      inFlightAnswerSubmitsRef.current.clear();
      setTimeRemaining((currentSection.duration_minutes ?? 30) * 60);

      setPhase('section_testing');
      // By now, every await above (camera, generate, fetch) has given the
      // earlier requestFullscreen() call time to settle — enough to tell
      // whether it actually landed, not just whether it was attempted.
      setShowFullscreenPrompt(typeof document !== 'undefined' && !document.fullscreenElement);
    } catch (err: unknown) {
      const _err = err as { response?: { status?: number; data?: unknown }; message?: string };
      // parseMockTestError unwraps the { error: { message, details } } envelope.
      // Reading `data.error` directly used to yield an object, so every failure —
      // including a routine out-of-credits 402 — surfaced as "[object Object]".
      const parsed = parseMockTestError(err);

      console.error('[handleStartSection] failed:', _err?.response?.status, _err?.response?.data ?? _err?.message);

      // Cancelled mid-flight: log it (above) but neither schedule another retry
      // nor surface an error for a section the candidate has already left.
      // `retryScheduled` stays false, so the finally below still re-enables Start.
      if (startCancelledRef.current) return;

      // Retry temporary AI-service unavailability with backoff, capped so an
      // outage can't loop forever and keep calling /mock-test/generate (which
      // creates sessions and may spend credits) after the user has moved on.
      // This is the ONLY retry layer for /mock-test/generate: the HTTP
      // interceptor's own AI retry is opted out of in api/mockTestApi.ts via
      // _skipAiRetry, so attempts are 1 + 3 here, not 4 x 4 = 16.
      const AI_MAX_RETRIES = 3;
      // Same matcher as the interceptor this call opts out of (_skipAiRetry):
      // the code can sit in error.error_code OR error.details.error.
      // ALSO retry a 500/503 with NO structured error body at all (not just one
      // that omits AI_SERVICE_UNAVAILABLE — a real app error still has a
      // structured `{ error: {...} }` body and must NOT be silently retried).
      // A cold AI generation for a full section (20Q) can take longer than the
      // gateway's own timeout, which kills the connection and returns a bare
      // "Internal Server Error" with no JSON at all. Confirmed live: the
      // identical request, retried seconds later, succeeds in well under a
      // second once the backend has generated/cached that topic. Without this,
      // that specific failure mode skipped the retry entirely and dead-ended
      // on "Couldn't start <section>" even though a retry would have worked.
      // Scope of the bare-error retry:
      // - generate only: a bare 500/503 from getSectionQuestions (generateSucceeded)
      //   must not re-run generate and strand the session it just created;
      // - "bare" = a string or empty body. Any non-empty JSON object ({ error },
      //   { detail }, { message }) is an app error that parseMockTestError reads;
      // - the retry re-sends the same subcategory (retrySubcategoryRef) and parent id.
      // A body-less 500/503 can be the gateway/proxy giving up while generate is
      // still running, so the first generate may still finish on the server. The
      // retry then adds a second child session under the same parent (careerbot-api
      // claims billing once per parent_session_id, but the extra child counts in the
      // parent's aggregate). A manual Start does the same today; a per-parent,
      // per-section idempotent generate needs the API.
      const errorBody = _err?.response?.data;
      const hasStructuredErrorBody = !!errorBody && typeof errorBody === 'object' && Object.keys(errorBody as object).length > 0;
      const isBareServerError = !generateSucceeded && (_err?.response?.status === 500 || _err?.response?.status === 503) && !hasStructuredErrorBody;
      const isAiUnavailable = isAiServiceUnavailable(err);
      if ((isAiUnavailable || isBareServerError) && aiRetryCountRef.current < AI_MAX_RETRIES) {
        aiRetryCountRef.current += 1;
        const delaySec = aiRetryCountRef.current * 2; // 2s, 4s, 6s
        // Only an AI_SERVICE_UNAVAILABLE body names the AI service; a bare
        // gateway error does not say what failed.
        toast.info(isAiUnavailable
          ? `AI service temporarily unavailable. Retrying in ${delaySec}s… (${aiRetryCountRef.current}/${AI_MAX_RETRIES})`
          : `Couldn't start ${currentSection.section_name} yet. Retrying in ${delaySec}s… (${aiRetryCountRef.current}/${AI_MAX_RETRIES})`);
        retryScheduled = true;
        aiRetryTimeoutRef.current = setTimeout(() => {
          handleStartSection(true);
        }, delaySec * 1000);
        return;
      }

      setSectionError(parsed);
      toast.error(
        parsed.insufficientCredits
          ? parsed.message
          : `Failed to load ${currentSection.section_name}: ${parsed.message}`
      );
    } finally {
      // Keep Start disabled while a retry is pending — otherwise the button
      // re-enables, a manual click can fire its own generate call, and the
      // pending retry fires a second one when it elapses (two sessions/charges).
      if (!retryScheduled) setLoadingSection(false);
    }
  };

  // ── Timer (runs only during section_testing) ───────────────────────────────
  useEffect(() => {
    if (phase !== 'section_testing' || isReviewMode) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    // The updater stays PURE — it only decrements. Auto-submit used to be called
    // from inside it, but React treats updaters as replayable and may invoke them
    // more than once, which could fire the submit (and its setSectionResults)
    // twice for a single section. The expiry is handled by its own effect below.
    timerRef.current = setInterval(() => {
      setTimeRemaining(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [phase, isReviewMode]);

  // ── beforeunload warning ───────────────────────────────────────────────────
  // Never fires in review mode — nothing is in progress that could be lost.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isReviewMode && (phase === 'section_testing' || phase === 'section_intro')) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [phase, isReviewMode]);

  // ── Browser Back/Forward guard ─────────────────────────────────────────────
  // beforeunload only fires for a real tab-close/refresh/URL navigation — it
  // never fires for the browser's Back button, which Next.js handles as
  // in-app history navigation. That gap let Back silently exit the exam
  // (including mid-transition, e.g. while the next section is loading,
  // since that's still `section_intro` with a spinner, not its own phase).
  // A dummy history entry lets a Back press land on our own popstate handler
  // instead of actually leaving, so it can show the same exit-confirm modal
  // the visible Exit button uses rather than a silent, unconfirmed exit.
  const historyGuardPushedRef = useRef(false);
  useEffect(() => {
    // Mirrors the beforeunload guard above, including its review-mode
    // exclusion: in review mode there's no live attempt to lose, so Back
    // should behave normally instead of popping the exit-confirm modal.
    const guarded = !isReviewMode && (phase === 'section_testing' || phase === 'section_intro');
    if (!guarded) return;
    if (!historyGuardPushedRef.current) {
      window.history.pushState(null, '', window.location.href);
      historyGuardPushedRef.current = true;
    }
    const onPopState = () => {
      window.history.pushState(null, '', window.location.href);
      setShowExitConfirm(true);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [phase, isReviewMode]);

  // ── Lockdown: tab-switch / window-blur detection ───────────────────────────
  // The browser cannot truly block OS-level Alt-Tab or new-tab shortcuts;
  // we detect focus loss during testing and force the user to acknowledge it
  // via the blocking modal below. Not applicable in review mode — reviewing a
  // finished attempt is not proctored.
  useEffect(() => {
    if (phase !== 'section_testing' || isReviewMode) return;
    const flag = () => {
      setTabSwitchCount(p => p + 1);
      setShowTabWarning(true);
      tabWarningRef.current = true; // before React re-renders, see tabWarningRef
      // A pending early-submit confirmation is withdrawn: the candidate must
      // acknowledge the warning first, then press Submit again.
      setEarlySubmitConfirmFor(null);
      // The tab-switch warning's own "Resume in Fullscreen" button already
      // covers re-entering fullscreen; showing both at once would be two
      // prompts asking for the same thing.
      setShowFullscreenPrompt(false);
    };
    const onVisibility = () => { if (document.hidden) flag(); };
    const onBlur = () => flag();
    const onFullscreenChange = () => { if (!document.fullscreenElement) flag(); };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [phase, isReviewMode]);

  // ── Exit fullscreen when the test ends or the page unmounts ────────────────
  useEffect(() => {
    if (phase === 'results_summary') {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      setShowFullscreenPrompt(false); // nothing left in this attempt to resume into
    }
  }, [phase]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  // ── Reset submit state when entering a new section ──────────────────────────
  useEffect(() => {
    if (phase === 'section_intro') {
      setSectionSubmitting(false);
    }
  }, [phase, currentSectionProgressionIndex]);

  // ── Disable right-click ────────────────────────────────────────────────────
  // Not applied in review mode — nothing to protect, and the candidate may
  // want to copy a question to look something up.
  useEffect(() => {
    const prevent = (e: MouseEvent) => { if (phase === 'section_testing' && !isReviewMode) e.preventDefault(); };
    document.addEventListener('contextmenu', prevent);
    return () => document.removeEventListener('contextmenu', prevent);
  }, [phase, isReviewMode]);

  // ── Escape closes whichever modal is open ──────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showReportModal) { setShowReportModal(false); return; }
      if (showExitConfirm) { setShowExitConfirm(false); return; }
      if (earlySubmitConfirmFor !== null) { setEarlySubmitConfirmFor(null); return; }
      if (showTabWarning)  { setShowTabWarning(false);  return; }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showReportModal, showExitConfirm, earlySubmitConfirmFor, showTabWarning]);

  // ── Block copy / paste / cut while testing ────────────────────────────────
  useEffect(() => {
    if (phase !== 'section_testing' || isReviewMode) return;
    const block = (e: ClipboardEvent) => e.preventDefault();
    document.addEventListener('copy',  block);
    document.addEventListener('paste', block);
    document.addEventListener('cut',   block);
    return () => {
      document.removeEventListener('copy',  block);
      document.removeEventListener('paste', block);
      document.removeEventListener('cut',   block);
    };
  }, [phase, isReviewMode]);

  // ── Keyboard shortcuts ─────────────────────────────────────────────────────
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (phase === 'section_intro') {
        if (e.code === 'Space') { e.preventDefault(); if (!loadingSection) handleStartSection(); }
        return;
      }
      if (phase !== 'section_testing') return;

      // Block clipboard / browser-action shortcuts during the test:
      //   Ctrl/Cmd + C / V / X / A / P / S / U   (copy, paste, cut, select-all, print, save, view-source)
      //   F12 and Ctrl+Shift+I/J/C               (DevTools)
      // OS-level shortcuts (Alt+Tab, Ctrl+T, Ctrl+W, Windows key) cannot be
      // blocked from a web page — browsers reserve them. Tab-switch / focus-loss
      // detection above catches those cases instead.
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'a', 'p', 's', 'u'].includes(k)) {
        e.preventDefault();
        return;
      }
      if (e.key === 'F12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(k))) {
        e.preventDefault();
        return;
      }

      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      // The focus-loss warning blocks the test until acknowledged: no shortcut
      // may submit, navigate or flag behind it.
      if (showTabWarning) return;
      // While the early-submit confirmation is open, no shortcut may act behind
      // it: S would submit without the confirmation, N/P/F would change the
      // question the dialog is asking about.
      if (earlySubmitConfirmFor === currentSectionProgressionIndex) return;
      if (e.key === 'ArrowRight' || e.key === 'n' || e.key === 'N') handleNext();
      if (e.key === 'ArrowLeft'  || e.key === 'p' || e.key === 'P') handlePrevious();
      // Neither action applies to a completed, read-only attempt: there is
      // nothing left to flag, and 'S' must never trigger a live-test submit
      // while reviewing.
      if (!isReviewMode && (e.key === 'f' || e.key === 'F')) handleMarkForReview();
      if (!isReviewMode && (e.key === 's' || e.key === 'S')) requestSectionSubmit();
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, currentQ, questions, loadingSection, isReviewMode, earlySubmitConfirmFor, currentSectionProgressionIndex, showTabWarning]);

  // ── Reset question start time whenever the displayed question changes ────────
  useEffect(() => {
    questionStartTimeRef.current = Date.now();
    setShowSolution(false);
  }, [currentQ]);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const answered = questions.filter(q => q.selected !== null).length;
  const notAnswered = questions.filter(q => q.selected === null).length;
  const flagged = questions.filter(q => q.markedForReview).length;
  const currentQuestion = questions[currentQ];
  // Derived from the per-question maps so the rest of the render can keep using
  // `answerFeedback` / `answerSubmitting` unchanged — but now they reflect ONLY
  // the question on screen, never another question's in-flight submit.
  const currentQId = currentQuestion ? String(currentQuestion.id) : '';
  // Gated to review mode — the backend returns is_correct/correct_answer on
  // every per-question submit, but revealing that during a live attempt turns
  // the exam into an answer key. Review mode runs in phase section_testing
  // (results_summary returns before the question view), so a phase check here
  // would hide the verdict from review too. Every other reveal-only field below
  // (explanation, solution_steps, ...) already checks isReviewMode; this is the
  // single point that makes the CORRECT/INCORRECT banner and the per-option
  // color/checkmark follow the same rule. The live pick path never writes
  // feedbackByQ, so this is a second guard, not the only one.
  const answerFeedback: AnswerFeedback | null = isReviewMode ? (feedbackByQ[currentQId] ?? null) : null;
  const answerSubmitting = submittingIds.has(currentQId);
  const hasNegMarking = (negMarkingSections[testId] ?? []).includes(currentSection?.section_name ?? '');

  // ── Answer handlers ────────────────────────────────────────────────────────
  // Per question: the pick submit in flight (set synchronously) and the latest failed pick.
  // The backend scores only saved picks, so flushPicks waits for the first, re-sends the second.
  const inFlightAnswerSubmitsRef = useRef<Map<string, Promise<void>>>(new Map());
  const failedPicksRef = useRef<Map<string, () => Promise<unknown>>>(new Map());
  // Bumped by Clear. A pick captures it when made; a queued send (still waiting
  // out the 3s minimum) and a failed send's re-queue both check it, so a
  // cleared pick is never sent or re-sent.
  const clearedGenRef = useRef<Map<string, number>>(new Map());
  // Questions whose pick request is on the wire right now. That one can't be
  // withdrawn (no delete endpoint; the upsert will land), so Clear refuses it.
  const sendingPicksRef = useRef<Set<string>>(new Set());
  // Questions with ANY pick saved on the backend (initial send or a flushPicks
  // re-send). There is no delete, so from then on the question has a scored
  // answer and Clear must refuse, whatever state a newer pick is in.
  const savedPicksRef = useRef<Set<string>>(new Set());
  // failFast (manual submit): throws on the first unsaved pick so the caller
  // keeps the candidate on the section. Best-effort (timer expiry): retries
  // every failed pick instead of stopping at the first; returns the leftover count.
  const flushPicks = useCallback(async (failFast = true): Promise<{ stillFailed: number }> => {
    await Promise.allSettled(Array.from(inFlightAnswerSubmitsRef.current.values()));
    // A re-send is a second sender for the same pick: mark it on the wire like
    // the initial send, so Clear treats it the same way.
    const resendOnWire = async (qId: string, resend: () => Promise<unknown>) => {
      sendingPicksRef.current.add(qId);
      try { return await resend(); } finally { sendingPicksRef.current.delete(qId); }
    };
    if (failFast) {
      for (const [qId, resend] of Array.from(failedPicksRef.current)) {
        await resendOnWire(qId, resend); // throws while still unsaved: the caller must not advance
        failedPicksRef.current.delete(qId);
      }
      return { stillFailed: 0 };
    }
    const entries = Array.from(failedPicksRef.current);
    const results = await Promise.allSettled(entries.map(([qId, resend]) => resendOnWire(qId, resend)));
    let stillFailed = 0;
    results.forEach((r, i) => {
      const [qId] = entries[i];
      if (r.status === 'fulfilled') {
        failedPicksRef.current.delete(qId);
      } else {
        stillFailed += 1;
      }
    });
    return { stillFailed };
  }, []);

  const handleSelectAnswer = (option: string) => {
    const q = questions[currentQ];
    // Review questions arrive pre-locked; a live one can be re-picked freely until
    // submit (each pick upserts). Frozen while the section submits so a newer pick
    // can't race a flushPicks re-send.
    if (q?.locked || [submitLatchRef.current, autoSubmittedForRef.current].includes(currentSectionProgressionIndex)) return;
    setQuestions(prev => prev.map((item, i) =>
      i === currentQ ? { ...item, selected: option } : item
    ));

    if (!sessionId) {
      return;
    }

    if (!q) return; // defensive: q.id below would throw on an out-of-range index
    const qId = String(q.id);
    // No backend id to save this pick under: keep it on screen only, and say
    // so. Sending the stand-in id would be rejected, parked in failedPicksRef
    // and then fail every manual section submit in flushPicks.
    if (isSyntheticQuestionId(q.id)) {
      console.warn(`[handleSelectAnswer] question ${currentQ + 1} has no question_id; its answer is kept on screen but cannot be saved`);
      // One toast per question (sonner replaces a toast with the same id).
      toast.warning(
        `Question ${currentQ + 1} arrived without an ID, so this answer cannot be saved and will not be scored.`,
        { id: `unsavable-answer-${qId}` },
      );
      return;
    }
    failedPicksRef.current.delete(qId); // superseded by this pick
    const clearedGen = clearedGenRef.current.get(qId) ?? 0;
    const wasCleared = () => (clearedGenRef.current.get(qId) ?? 0) !== clearedGen;
    // Chain onto any pick still in flight for this question, so requests reach
    // the backend in pick order rather than racing (the upsert has no ordering of its own).
    const priorSubmit = inFlightAnswerSubmitsRef.current.get(qId) ?? Promise.resolve();
    // `let`: the finally below reads it, where a const could still be in its TDZ.
    let submitPromise: Promise<void> | null = null;
    submitPromise = priorSubmit.catch(() => {}).then(async () => {
      // Backend requires at least 3 seconds elapsed per question.
      // Wait out any remaining time, then pass the actual elapsed seconds in the payload.
      const MIN_ANSWER_MS = 3000;
      const elapsedMs = Date.now() - questionStartTimeRef.current;
      const waitMs = Math.max(0, MIN_ANSWER_MS - elapsedMs);

      setSubmittingIds(prev => new Set(prev).add(qId));
      try {
        if (waitMs > 0) {
          await new Promise(resolve => setTimeout(resolve, waitMs));
        }

        // Calculate final elapsed seconds after any wait, clamped to minimum 3
        const timeTakenSeconds = Math.max(3, Math.round((Date.now() - questionStartTimeRef.current) / 1000));

        const answerIndex = q.options.findIndex(opt => opt === option);
        let answerLetter = 'A';
        if (answerIndex >= 0) {
          answerLetter = String.fromCharCode(65 + answerIndex);
        }

        const send = () => submitAnswer(sessionId, qId, answerLetter, timeTakenSeconds)
          .then((res) => { savedPicksRef.current.add(qId); return res; });
        // The resolved body is DELIBERATELY discarded — do not re-introduce a
        // setFeedbackByQ here. POST /mock-test/{session}/answer answers with the
        // verdict (is_correct, score, correct_answer, model_answer), and picks are
        // editable in this PR, so holding the verdict mid-attempt turns a per-pick
        // save into an answer-key lookup: select A, see it is wrong, switch.
        // feedbackByQ is populated for REVIEW mode only (the review-mode loader
        // effect above builds it from the completed attempt), which is the one place
        // revealing the answer is the point.
        //
        // This does NOT close the hole on its own: the verdict is still in the HTTP
        // response body and readable in DevTools whatever this component does with
        // it. careerbot-api must stop sending those fields while the session is
        // in_progress — see the backend ticket referenced in the PR description.
        if (wasCleared()) return; // cleared while waiting out the minimum: never send it
        sendingPicksRef.current.add(qId);
        await send().catch(() => { // keep only the latest pick to re-send
          if (inFlightAnswerSubmitsRef.current.get(qId) === submitPromise && !wasCleared()) {
            failedPicksRef.current.set(qId, send);
          }
          return null;
        });
      } finally {
        sendingPicksRef.current.delete(qId);
        setSubmittingIds(prev => {
          const next = new Set(prev);
          next.delete(qId);
          return next;
        });
        // Drop only our own entry: a newer pick's must still be waited for.
        if (inFlightAnswerSubmitsRef.current.get(qId) === submitPromise) {
          inFlightAnswerSubmitsRef.current.delete(qId);
        }
      }
    });
    inFlightAnswerSubmitsRef.current.set(qId, submitPromise);
  };

  // One identity for the memoised options, always calling the latest handler.
  const selectAnswerRef = useRef(handleSelectAnswer);
  useLayoutEffect(() => { selectAnswerRef.current = handleSelectAnswer; });
  const handleOptionSelect = useCallback((option: string) => selectAnswerRef.current(option), []);

  const handleClearAnswer = () => {
    // Review mode's questions arrive pre-locked (read-only) and can't be cleared.
    // Frozen while the section submits, exactly like handleSelectAnswer: the
    // flush is re-sending picks and a Clear now would race it.
    if (questions[currentQ]?.locked || [submitLatchRef.current, autoSubmittedForRef.current].includes(currentSectionProgressionIndex)) return;
    const q = questions[currentQ];
    if (!q) return;
    const qId = String(q.id);
    // A pick for a question with no backend id was never sent (see
    // handleSelectAnswer), so there is nothing server-side to protect.
    if (isSyntheticQuestionId(q.id)) {
      setQuestions(prev => prev.map((item, i) =>
        i === currentQ ? { ...item, selected: null } : item
      ));
      return;
    }
    // A pick that has already REACHED the backend cannot be withdrawn: there is
    // no delete endpoint and answers are upserted (careerbot-api
    // repository.upsert_answer). Clearing such a pick locally showed the
    // candidate an empty answer that still scored at submit time. Only a pick
    // that is still in flight, still queued for re-send, or never sent at all
    // can honestly be cleared.
    // An EARLIER pick for this question is already saved: clearing the newer one
    // would show the question unanswered while that earlier pick still scores.
    if (q.selected && savedPicksRef.current.has(qId)) {
      toast.info('An answer to this question is already saved and cannot be cleared — pick a different option to change it.');
      return;
    }
    // A request already on the wire will land too, so it is treated as saved.
    if (q.selected && sendingPicksRef.current.has(qId)) {
      toast.info('This answer is already being saved and cannot be cleared — pick a different option to change it.');
      return;
    }
    const neverReachedBackend =
      inFlightAnswerSubmitsRef.current.has(qId) || failedPicksRef.current.has(qId);
    if (q.selected && !neverReachedBackend) {
      toast.info('This answer is already saved and cannot be cleared — pick a different option to change it.');
      return;
    }
    setQuestions(prev => prev.map((item, i) =>
      i === currentQ ? { ...item, selected: null } : item
    ));
    // A send still waiting out the 3s minimum checks this and drops itself, and
    // a failed one is not re-queued; otherwise flushPicks would re-send it.
    clearedGenRef.current.set(qId, (clearedGenRef.current.get(qId) ?? 0) + 1);
    failedPicksRef.current.delete(qId);
  };

  const handleMarkForReview = () => {
    setQuestions(prev => prev.map((item, i) =>
      i === currentQ ? { ...item, markedForReview: !item.markedForReview } : item
    ));
  };

  const handleNext = async () => {
    if (currentQ < questions.length - 1) {
      setCurrentQ(p => p + 1);
    }
  };

  const handlePrevious = () => {
    if (currentQ > 0) {
      setCurrentQ(p => p - 1);
    }
  };

  // ── Review mode: return to the results page this attempt was reviewed from.
  const handleBackToResults = () => {
    router.push(`/mock-test/results/${testId}?parentSession=${reviewParentSessionId}`);
  };

  // ── Mid-test exit: go to dashboard. Nothing needs to explicitly close the
  // session here — careerbot-api abandons any existing active session itself
  // the next time this candidate starts a fresh top-level test.
  const handleExitTest = async () => {
    setExitSubmitting(true);
    // Release the camera/mic explicitly rather than relying on this
    // component unmounting to trigger it. Next.js's client-side router
    // cache can keep a previously-visited page mounted (not torn down)
    // for a while after navigating away, so the unmount cleanup effect
    // does not reliably fire right when the candidate leaves — exactly
    // the reported "camera sometimes stays on, intermittently" symptom.
    recorder.cleanup();
    // Reset phase so the page-unload guard (beforeunload) and fullscreen
    // cleanup don't fight the navigation.
    setPhase('loading');
    router.push('/dashboard');
  };

  // ── Section submit ─────────────────────────────────────────────────────────

  /**
   * Record one section's outcome, keyed by its position in SECTION_PROGRESSION.
   *
   * Upsert, not append. The previous code pushed unconditionally, so anything
   * that ran the submit path twice for one section (timer expiry racing a manual
   * submit, a held-down "S" key repeating keydown, a double-click) added a second
   * row. Review & Submit then listed 5+ rows for a 4-section test, with the extra
   * one showing a partial count — which is exactly the "not all sections at 100%"
   * report. Keying by index makes a repeat submission a no-op overwrite.
   */
  /** Index of the section already submitted, so a repeat submit is a no-op. */
  const submitLatchRef = useRef<number | null>(null);

  const recordSectionResult = useCallback((index: number, name: string, qs: Question[]) => {
    const result: SectionResult = {
      index,
      name,
      answered: qs.filter(q => q.selected !== null).length,
      total: qs.length,
    };
    setSectionResults(prev => [...prev.filter(r => r.index !== index), result].sort((a, b) => a.index - b.index));
  }, []);

  const advanceAfterSection = useCallback((fromIndex: number) => {
    setEarlySubmitConfirmFor(null); // a confirmation never outlives its section
    const nextProgressionIndex = fromIndex + 1;
    if (nextProgressionIndex >= SECTION_PROGRESSION.length) {
      setPhase('results_summary');
    } else {
      setCurrentSectionProgressionIndex(nextProgressionIndex);
      setQuestions([]);
      setCurrentQ(0);
      setPhase('section_intro');
    }
  }, [SECTION_PROGRESSION.length]);

  // No section-submit call: careerbot-api's body (SubmitTestRequest, extra='forbid')
  // 422s on `answers`; the backend scores the per-pick upserts (see flushPicks).
  const handleAutoSubmitSection = useCallback(async () => {
    // Time is up: the section is submitted regardless, so a pending early-submit
    // confirmation is moot and must not offer a second, manual submit.
    setEarlySubmitConfirmFor(null);
    // Time is up, so advance even if a pick can't be saved (its session has expired).
    const { stillFailed } = await flushPicks(false);
    if (stillFailed > 0) {
      toast.error(`${stillFailed} answer${stillFailed > 1 ? 's' : ''} could not be saved before time ran out.`);
    }
    failedPicksRef.current.clear(); // section's over regardless; don't carry stragglers forward
    // Read the latest questions from the ref — the timer closure that calls this is
    // created at section start and would otherwise see a stale, all-unanswered snapshot.
    const qs = questionsRef.current;
    recordSectionResult(currentSectionProgressionIndex, currentSection.section_name, qs);
    advanceAfterSection(currentSectionProgressionIndex);
  }, [currentSection, currentSectionProgressionIndex, recordSectionResult, advanceAfterSection, flushPicks]);

  // Timer expiry → auto-submit. Lives here rather than inside the interval's
  // state updater so it runs exactly once per section. The ref latch also stops a
  // re-render at timeRemaining === 0 from submitting the same section again.
  const autoSubmittedForRef = useRef<number | null>(null);
  useEffect(() => {
    if (phase !== 'section_testing' || isReviewMode) return;
    if (timeRemaining !== 0) return;
    if (autoSubmittedForRef.current === currentSectionProgressionIndex) return;
    autoSubmittedForRef.current = currentSectionProgressionIndex;
    handleAutoSubmitSection();
  // handleAutoSubmitSection is intentionally omitted: it depends on currentSection,
  // which is rebuilt every render, so including it would re-run this effect on every
  // render. The expiry condition + ref latch above are what gate the call.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeRemaining, currentSectionProgressionIndex, isReviewMode]);

  const handleSectionSubmit = async () => {
    // Re-entrancy latch. A ref, not the `sectionSubmitting` state: that state is
    // set and cleared inside this same function, so a second call would still read
    // the pre-render value and sail straight through. A held "S" key repeats
    // keydown, and the disabled button only disables after a re-render.
    if (submitLatchRef.current === currentSectionProgressionIndex) return;
    // Timer expiry already owns this section's submit (handleAutoSubmitSection).
    if (autoSubmittedForRef.current === currentSectionProgressionIndex) return;

    // Refuse to record a section that has no questions loaded. Without this the
    // "all answered" check below silently passes — filtering an empty array
    // yields an empty array — and the section is recorded as 0 answered of 0,
    // which renders on Review & Submit as "Skipped / 0%" even though the user
    // never had anything to answer. That is indistinguishable from the reported
    // "section shows an incorrect completion percentage".
    if (questions.length === 0) {
      toast.error('This section has no questions loaded. Please restart the section.');
      return;
    }

    // Validate that all questions have been attempted
    const unattemptedQuestions = questions.filter(q => q.selected === null);

    if (unattemptedQuestions.length > 0) {
      toast.warning(`${unattemptedQuestions.length} question${unattemptedQuestions.length > 1 ? 's' : ''} unanswered. Answer all questions before submitting.`);
      return;
    }

    submitLatchRef.current = currentSectionProgressionIndex;
    setSectionSubmitting(true); // stays set through the phase change, so the button can't "hang"
    // Time can run out while the flush waits; auto-submit then records and
    // advances this section itself. Check after the await so this path neither
    // advances twice nor tells a candidate already on the next section to
    // "submit again".
    const sectionIndex = currentSectionProgressionIndex;
    try { await flushPicks(); } catch {
      if (autoSubmittedForRef.current === sectionIndex) return;
      submitLatchRef.current = null;
      setSectionSubmitting(false);
      toast.error('Some answers could not be saved. Check your connection and submit again.');
      return;
    }
    if (autoSubmittedForRef.current === sectionIndex) return;
    if (timerRef.current) clearInterval(timerRef.current);

    // Record the section result and advance synchronously
    recordSectionResult(currentSectionProgressionIndex, currentSection.section_name, questions);
    advanceAfterSection(currentSectionProgressionIndex);
  };

  // Entry point for a candidate-initiated submit (bottom button, S shortcut).
  // Every question answered but not on the last one: this is the slot where
  // Next used to be, so confirm before submitting. Otherwise submit directly;
  // handleSectionSubmit still validates and toasts on unanswered questions.
  const requestSectionSubmit = () => {
    if (submitLatchRef.current === currentSectionProgressionIndex) return;
    if (tabWarningRef.current) return; // acknowledge the focus-loss warning first
    const allAnswered = questions.length > 0 && questions.every(q => q.selected !== null);
    if (allAnswered && currentQ < questions.length - 1) {
      setEarlySubmitConfirmFor(currentSectionProgressionIndex);
      return;
    }
    handleSectionSubmit();
  };

  // ── Final test submission ──────────────────────────────────────────────────
  const finalSubmitLatchRef = useRef(false);

  const finalSubmit = async () => {
    // Re-entrancy latch. Without it a second click started a second submit and a
    // second delayed navigation.
    if (finalSubmitLatchRef.current) return;
    finalSubmitLatchRef.current = true;

    setFinalSubmitError(null);
    setPhase('submitting');

    // Stop the proctoring recording BEFORE submitting, so the camera light goes
    // out as soon as the test is over and the blob is ready to upload.
    let attemptVideo: Blob | null = attemptVideoRef.current;
    if (!attemptVideo) {
      try {
        attemptVideo = await recorder.stop();
        attemptVideoRef.current = attemptVideo;
      } catch (recErr) {
        console.error('[finalSubmit] could not finalise recording:', recErr);
      }
    }

    try {
      await flushPicks(); // so the report has every final pick
      await submitParentSession(parentSessionIdRef.current);
    } catch (err: unknown) {
      // Previously this was a bare `catch {}` that swallowed EVERY failure and
      // navigated on regardless — so a failed submit looked like a dead button:
      // the user waited on a spinner, landed on a results page that could not
      // load, and was never told the report had not been submitted.
      const parsed = parseMockTestError(err);
      console.error('[finalSubmit] parent submit failed:', err);
      finalSubmitLatchRef.current = false;
      setFinalSubmitError(parsed.message);
      setPhase('results_summary');   // hand the screen back so they can retry
      toast.error(`Could not submit your test: ${parsed.message}`);
      return;
    }
    attemptVideoRef.current = null; // submitted: the upload below holds the only reference it needs

    // Upload the proctoring recording WITHOUT awaiting it.
    //
    // This used to block the navigation below. Reaching 100% only means the bytes
    // are sent — the backend then forwards the file to the AI evaluator, which is
    // allowed up to 600s for a long recording. So the user sat on
    // "Uploading proctoring recording — 100%" for minutes before their results
    // appeared, for a file that has no bearing on their score.
    //
    // A client-side route change does not tear down an in-flight XHR, so the
    // upload carries on after we navigate and reports its outcome by toast.
    // A header-only blob is not a playable video and the evaluator will reject it
    // as corrupt, so don't spend an upload on it — say what happened instead.
    // No toast for the upload starting or succeeding: the student didn't start
    // it, has nothing to do when it finishes, and the "Scoring your test"
    // screen already tells them what's happening. A message only belongs here
    // when the recording did NOT get saved — one plain line, no byte counts or
    // technical error text, since there is nothing the student can act on.
    const PROCTORING_SAVE_FAILED_MESSAGE =
      "Your answers were submitted and scored. We couldn't save the proctoring recording. If your college needs it, please contact your coordinator.";
    const MIN_PLAUSIBLE_VIDEO_BYTES = 16 * 1024;
    if (attemptVideo && attemptVideo.size > 0 && attemptVideo.size < MIN_PLAUSIBLE_VIDEO_BYTES) {
      console.error('[finalSubmit] recording too small to be valid', {
        bytes: attemptVideo.size, type: attemptVideo.type,
      });
      toast.warning(PROCTORING_SAVE_FAILED_MESSAGE);
    } else if (attemptVideo && attemptVideo.size > 0) {
      // Logged so a rejection can be tied to the exact container and size produced.
      console.info('[finalSubmit] uploading recording', {
        bytes: attemptVideo.size, type: attemptVideo.type, extension: recorder.fileExtension,
      });
      void uploadSessionVideo(
        parentSessionIdRef.current,          // backend resolves parent → child session
        attemptVideo,
        `attempt-${parentSessionIdRef.current}${recorder.fileExtension}`,
      )
        .catch((videoErr: unknown) => {
          console.error('[finalSubmit] proctoring upload failed:', videoErr);
          // A too-large rejection carries the real size limit (or the fallback
          // "too large" wording); surface it, since it is the one fact the
          // candidate can act on. Every other failure stays the plain message.
          toast.warning(videoErr instanceof VideoTooLargeError
            ? `${PROCTORING_SAVE_FAILED_MESSAGE} ${videoErr.message}`
            : PROCTORING_SAVE_FAILED_MESSAGE);
        });
    }

    // No artificial delay. The old code slept 4s before navigating, which made a
    // ~60ms submit feel broken. The results page already polls while the backend
    // finishes scoring, so there is nothing to wait for here.
    const resultUrl = `/mock-test/results/${testId}?parentSession=${parentSessionIdRef.current}`;
    router.push(resultUrl);
  };

  // ── Report issue ───────────────────────────────────────────────────────────
  const handleReportIssue = async () => {
    if (!reportReason.trim() || !sessionId || !currentQuestion) {
      return;
    }


    // The backend looks the question up by id and would reject the stand-in one.
    if (isSyntheticQuestionId(currentQuestion.id)) {
      toast.error('This question arrived without an ID, so it cannot be reported from here.');
      return;
    }

    setReportSubmitting(true);
    try {
      await reportIssue(sessionId, currentQuestion.id, reportReason);

      toast.success('Issue reported. Our team will review it shortly.');
      setReportReason('');
      setShowReportModal(false);
    } catch (err: unknown) {

      toast.error(`Failed to report issue: ${(err as { message?: string } | null)?.message || 'Unknown error'}`);
    } finally {
      setReportSubmitting(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────

  // ── Loading ────────────────────────────────────────────────────────────────
  if (phase === 'loading') {
    if (initError) {
      return (
        <div className="w-full bg-white min-h-screen flex flex-col items-center justify-center gap-4 p-6">
          <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
            <AlertTriangle size={32} className="text-red-500" />
          </div>
          <div className="text-center max-w-md">
            <h2 className="text-xl font-bold text-slate-900 mb-2">Failed to Load Test</h2>
            <p className="text-slate-500 mb-6">{initError}</p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => { setInitError(null); router.push('/mock-test'); }}
                className="px-5 py-2.5 border border-slate-300 text-slate-700 font-semibold rounded-lg hover:bg-slate-50 transition text-sm"
              >
                Back to Tests
              </button>
              <button
                onClick={() => { setInitError(null); window.location.reload(); }}
                className="px-5 py-2.5 bg-[#1e3a8a] text-white font-semibold rounded-lg hover:bg-[#172554] transition text-sm"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="w-full bg-white min-h-screen flex flex-col items-center justify-center gap-4">
        <div className="w-12 h-12 border-4 border-[#1e3a8a] border-t-transparent rounded-full animate-spin" />
        <p className="text-slate-600 font-semibold text-lg">Preparing your test...</p>
        <p className="text-slate-400 text-sm">Generating questions from the bank</p>
      </div>
    );
  }

  // ── Results Summary ───────────────────────────────────────────────────────
  if (phase === 'results_summary') {
    // Drive the list from SECTION_PROGRESSION — the authoritative set of sections
    // for this test — instead of from whatever happened to get recorded. A
    // 4-section test therefore ALWAYS renders 4 rows, in order, even if a section
    // was skipped or its result failed to record. Previously the page rendered
    // sectionResults directly, so a missing entry silently dropped a whole row and
    // a duplicate entry added a spurious one.
    const summaryRows = SECTION_PROGRESSION.map((s, i) => {
      const recorded = sectionResults.find(r => r.index === i);
      const name = s.name.charAt(0).toUpperCase() + s.name.slice(1);
      return {
        index: i,
        name: recorded?.name ?? name,
        answered: recorded?.answered ?? 0,
        total: recorded?.total ?? 0,
        attempted: !!recorded && recorded.total > 0,
      };
    });

    const totalQuestions = summaryRows.reduce((sum, r) => sum + r.total, 0);
    const totalAnswered = summaryRows.reduce((sum, r) => sum + r.answered, 0);
    const percentage = totalQuestions > 0 ? Math.round((totalAnswered / totalQuestions) * 100) : 0;
    const allComplete = summaryRows.every(r => r.attempted && r.answered === r.total);

    // Why a section is not at 100%. Reading the code cannot distinguish "the
    // section timed out with answers missing" from "the section was never
    // recorded", and both render as a non-100% row — so state it on screen and in
    // the console. A bug report or screenshot then carries its own diagnosis.
    const shortfallReason = (row: typeof summaryRows[number]): string => {
      if (!row.attempted) return 'no result was recorded for this section';
      if (row.answered < row.total) return `${row.total - row.answered} question(s) left unanswered when the section ended`;
      return '';
    };
    if (!allComplete) {
      console.warn('[review-submit] sections not at 100%', {
        recorded: sectionResults,
        rendered: summaryRows,
        sectionCount: SECTION_PROGRESSION.length,
      });
    }

    const now    = new Date();
    const dayStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
    const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });

    return (
      <div className="min-h-screen" style={{ background: '#F8F9FB' }}>
        <div className="max-w-5xl mx-auto px-6 md:px-10 pt-10 pb-16">

          {/* Breadcrumb — same shape as section intro */}
          <div className="mb-6 text-sm flex items-center gap-2">
            <span style={{ color: '#64748B' }}>Mock Tests</span>
            <span style={{ color: '#CBD5E1' }}>›</span>
            <span style={{ color: '#64748B' }}>{testName}</span>
            <span style={{ color: '#CBD5E1' }}>›</span>
            <span className="font-semibold" style={{ color: '#0F172A' }}>Review &amp; Submit</span>
          </div>

          {/* Main card */}
          <div
            className="bg-white rounded-2xl border p-8 md:p-10"
            style={{
              borderColor: '#E5E7EB',
              boxShadow: '0 1px 2px rgba(15,23,42,0.04), 0 8px 24px -12px rgba(15,23,42,0.06)',
            }}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 mb-7 flex-wrap">
              <div>
                {/* Badge and copy now follow the actual data. They previously
                    asserted "Test Complete / All N sections attempted"
                    unconditionally, even when a section was partial or missing. */}
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase mb-3"
                  style={allComplete
                    ? { background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0' }
                    : { background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' }}
                >
                  {allComplete
                    ? <><CheckCircle size={11} /> Test Complete</>
                    : <><AlertTriangle size={11} /> Incomplete</>}
                </span>
                <h2 className="text-2xl font-bold tracking-tight" style={{ color: '#0F172A', letterSpacing: '-0.02em' }}>
                  Review your attempt
                </h2>
                <p className="text-sm mt-1.5" style={{ color: '#64748B' }}>
                  {allComplete
                    ? `All ${SECTION_PROGRESSION.length} sections completed. Submit to receive your full score report.`
                    // A section only lands here partial or skipped via the timer running
                    // out or Skip & View Results — never by a plain Submit click, which
                    // always requires every question in that section to be answered first.
                    : `${summaryRows.filter(r => r.attempted && r.answered === r.total).length} of ${SECTION_PROGRESSION.length} sections fully answered. You can still submit the test — a skipped or timed-out section scores zero on its unanswered questions.`}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: '#94A3B8' }}>Submitted</p>
                <p className="text-xs font-semibold mt-0.5" style={{ color: '#475569' }}>{dayStr} · {timeStr}</p>
              </div>
            </div>

            {/* Numbered section list — same shape as section intro instructions */}
            <ol className="space-y-4 mb-7">
              {summaryRows.map((result, i) => {
                // `done` now requires total > 0. It used to be a bare
                // `answered === total`, which is TRUE for 0 === 0 — so a section
                // with no recorded questions rendered a green "complete" tick
                // next to 0%, contradicting itself.
                const pct  = result.total > 0 ? Math.round((result.answered / result.total) * 100) : 0;
                const done = result.attempted && result.answered === result.total;
                return (
                  <li key={result.index} className="flex gap-3 text-[15px] leading-relaxed">
                    <span className="font-semibold tabular-nums shrink-0 w-5" style={{ color: '#475569' }}>{i + 1}.</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div>
                          <span className="font-bold" style={{ color: '#000' }}>{result.name}:</span>{' '}
                          <span style={{ color: '#2d2d2d' }}>
                            {result.attempted ? `${result.answered} of ${result.total} answered` : 'not attempted'}
                          </span>
                          {/* Spell out the shortfall rather than leaving the user to
                              infer it from a percentage. */}
                          {!done && (
                            <span className="block text-xs mt-0.5" style={{ color: '#b45309' }}>
                              {shortfallReason(result)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="w-32" aria-hidden>
                            <div className="w-full rounded-full overflow-hidden" style={{ height: 5, background: '#f1f5f9' }}>
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${pct}%`, background: done ? '#22c55e' : '#1e3a8a' }}
                              />
                            </div>
                          </div>
                          <span className="text-xs font-bold tabular-nums w-10 text-right" style={{ color: done ? '#15803d' : '#1e3a8a' }}>{pct}%</span>
                          {done
                            ? <CheckCircle size={16} style={{ color: '#22c55e' }} />
                            : <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider" style={{ background: '#fef3c7', color: '#92400e' }}>
                                {result.attempted ? 'Partial' : 'Skipped'}
                              </span>
                          }
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* Summary highlight box — mirrors the section intro "1 Score = 1 Point" box */}
            <div
              className="rounded-xl px-5 py-4 flex items-center justify-between gap-4 flex-wrap"
              style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}
            >
              <p className="text-sm leading-relaxed" style={{ color: '#2d2d2d' }}>
                Once submitted, your answers cannot be changed.<br />
                Results will be available immediately after submission.
              </p>
              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right">
                  <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: '#94A3B8' }}>Answered</p>
                  <p className="text-2xl font-bold tabular-nums" style={{ color: '#1E3A8A' }}>{totalAnswered}<span className="text-base font-bold" style={{ color: '#60A5FA' }}>/{totalQuestions}</span></p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: '#94A3B8' }}>Completion</p>
                  <p className="text-2xl font-bold tabular-nums" style={{ color: percentage === 100 ? '#15803d' : '#b45309' }}>{percentage}%</p>
                </div>
              </div>
            </div>
          </div>

          {/* Completed pills — driven by the same summaryRows as the list above so
              the two can never disagree about a section's status. */}
          <div className="flex flex-wrap gap-2 mt-5">
            {summaryRows.map(r => {
              const done = r.attempted && r.answered === r.total;
              return (
                <div
                  key={r.index}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
                  style={done
                    ? { background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }
                    : { background: '#FFFBEB', color: '#B45309', border: '1px solid #FDE68A' }}
                >
                  {/* Green check only when fully answered; a partial section (e.g. timer
                      expired at 8/10) shows an amber pill, never a completed tick. */}
                  {done
                    ? <><CheckCircle size={11} /> {r.name}: {r.answered}/{r.total}</>
                    : <><AlertTriangle size={11} /> {r.name}: {r.attempted ? `${r.answered}/${r.total} partial` : 'skipped'}</>}
                </div>
              );
            })}
          </div>

          {/* Submission failure. Kept on screen (not just a toast) so the user
              can see the report was NOT submitted and act on it. */}
          {finalSubmitError && (
            <div
              className="mt-5 rounded-xl px-5 py-4 flex items-start gap-3"
              style={{ background: '#fef2f2', border: '1px solid #fecaca' }}
              role="alert"
            >
              <AlertTriangle size={18} style={{ color: '#dc2626' }} className="shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold mb-0.5" style={{ color: '#991b1b' }}>
                  Your test was not submitted
                </p>
                <p className="text-sm leading-relaxed" style={{ color: '#7f1d1d' }}>
                  {finalSubmitError} Your answers are saved — press Retry Submit to try again.
                </p>
              </div>
            </div>
          )}

          {/* Bottom action row — same shape as section intro */}
          <div className="mt-6 flex items-center justify-between flex-wrap gap-3">
            <button
              onClick={() => setShowLeaveReviewConfirm(true)}
              className="text-sm font-medium hover:underline"
              style={{ color: '#475569' }}
            >
              ← Back to Tests
            </button>

            <button
              onClick={finalSubmit}
              className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white transition hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-6px_rgba(30,58,138,0.5)]"
              style={{ background: '#1e3a8a', boxShadow: '0 4px 14px -4px rgba(30,58,138,0.35)' }}
            >
              <CheckCircle size={16} />
              {finalSubmitError ? 'Retry Submit' : 'Submit Full Test'}
            </button>
          </div>
        </div>

        {/* "Back to Tests" confirmation — every section is already
            submitted, but the full test itself is not yet. */}
        <AnimatePresence>
          {showLeaveReviewConfirm && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-100 flex items-center justify-center p-6"
              style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
            >
              <div className="bg-white rounded-2xl p-7 max-w-md w-full shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="leave-review-title">
                <div className="flex items-start gap-3 mb-4">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: '#fef3c7' }}>
                    <AlertTriangle size={20} style={{ color: '#d97706' }} />
                  </div>
                  <div className="flex-1">
                    <h2 id="leave-review-title" className="text-lg font-bold mb-1" style={{ color: '#000' }}>Leave without submitting?</h2>
                    <p className="text-sm" style={{ color: '#2d2d2d' }}>
                      Your test is completed but not submitted yet. Are you sure you want to leave this page?
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 mt-5">
                  <button
                    autoFocus
                    onClick={() => setShowLeaveReviewConfirm(false)}
                    className="flex-1 py-2.5 rounded-lg border text-sm font-bold hover:bg-slate-50 transition"
                    style={{ borderColor: '#d1d5db', color: '#2d2d2d' }}
                  >
                    STAY ON REVIEW
                  </button>
                  <button
                    onClick={() => {
                      // Recording is still active here (it stops only in
                      // finalSubmit, on an actual Submit) — release it
                      // explicitly rather than counting on this component
                      // unmounting to do it.
                      recorder.cleanup();
                      router.push('/mock-test');
                    }}
                    className="flex-1 py-2.5 rounded-lg text-white text-sm font-bold transition hover:opacity-90"
                    style={{ background: '#dc2626' }}
                  >
                    LEAVE WITHOUT SUBMITTING
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ── Submitting ─────────────────────────────────────────────────────────────
  if (phase === 'submitting') {
    return (
      <div className="w-full min-h-screen flex flex-col items-center justify-center gap-5" style={{ background: '#ffffff' }}>
        <div className="w-12 h-12 border-4 rounded-full animate-spin" style={{ borderColor: '#dbeafe', borderTopColor: '#1e3a8a' }} />
        <p className="font-bold text-xs tracking-widest uppercase" style={{ color: '#1e3a8a' }}>Scoring your test</p>
        <p className="text-sm" style={{ color: '#9ca3af' }}>Please wait while we calculate your results</p>
      </div>
    );
  }

  // ── Loading Next Section (removed - sections load in background) ───────────

  // ── Section Intro ──────────────────────────────────────────────────────────
  if (phase === 'section_intro') {
    const sName     = currentSection?.section_name ?? 'Section';
    const qCount    = currentSection?.question_count ?? sectionConfigFor('').questions;
    const dur       = currentSection?.duration_minutes ?? sectionConfigFor('').minutes;
    const passCount = Math.ceil(qCount * 0.6);
    const passPct   = Math.round((passCount / qCount) * 100);

    return (
      <div className="min-h-screen" style={{ background: '#F8F9FB' }}>
        <div className="max-w-5xl mx-auto px-6 md:px-10 pt-10 pb-16">

          {/* Breadcrumb */}
          <div className="mb-6 text-sm flex items-center gap-2">
            <span style={{ color: '#64748B' }}>Mock Tests</span>
            <span style={{ color: '#CBD5E1' }}>›</span>
            <span className="font-semibold" style={{ color: '#0F172A' }}>{testName} — {sName}</span>
          </div>

          {/* Instructions card */}
          <div
            className="bg-white rounded-2xl border p-8 md:p-10"
            style={{
              borderColor: '#E5E7EB',
              boxShadow: '0 1px 2px rgba(15,23,42,0.04), 0 8px 24px -12px rgba(15,23,42,0.06)',
            }}
          >
            <h2 className="text-xl font-bold mb-7" style={{ color: '#0F172A' }}>Instructions:</h2>

            <ol className="space-y-5 mb-7">
              {[
                { label: 'Number of Questions', value: String(qCount) },
                { label: 'Type of Questions',   value: 'Multiple Choice (MCQ) · 4 options each' },
                { label: 'Duration',            value: `${dur} mins` },
                {
                  label: 'Marking Scheme',
                  value: hasNegMarking
                    ? '1 mark for each correct answer · 1/3 mark deducted for each wrong answer'
                    : '1 mark for each correct answer · No negative marking',
                },
                { label: 'Attempts',     value: 'Each section can be attempted once in this session' },
                { label: 'Cutoff Marks', value: `You need to score a minimum of ${passCount} marks (${passPct}%) to pass` },
              ].map((item, i) => (
                <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
                  <span className="font-semibold tabular-nums shrink-0 w-5" style={{ color: '#475569' }}>{i + 1}.</span>
                  <div style={{ color: '#2d2d2d' }}>
                    <span className="font-bold" style={{ color: '#000' }}>{item.label}:</span> {item.value}
                  </div>
                </li>
              ))}
            </ol>

            {/* Highlight box — points/score */}
            <div
              className="rounded-xl px-5 py-4 flex items-center justify-between gap-4 flex-wrap"
              style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}
            >
              <p className="text-sm leading-relaxed" style={{ color: '#2d2d2d' }}>
                Points will be awarded based on your<br />score in MCQ questions
              </p>
              <div className="flex items-center gap-2 font-bold shrink-0" style={{ color: '#0F172A' }}>
                <span>1 Score</span>
                <span>=</span>
                <span className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: '#1E3A8A' }}>
                  <Star size={14} fill="#fff" stroke="#fff" />
                </span>
                <span>1 Point</span>
              </div>
            </div>
          </div>

          {/* Proctoring consent. Shown BEFORE the camera prompt so the browser's
              permission dialog is expected rather than a surprise, and so the
              user knows what is recorded and why before they commit. */}
          {!recorder.isRecording && (
            <div
              className="mt-5 rounded-xl px-5 py-4 flex items-start gap-3"
              style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}
            >
              <EyeOff size={18} style={{ color: '#1e3a8a' }} className="shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold mb-0.5" style={{ color: '#0F172A' }}>
                  This test is proctored
                </p>
                <p className="text-sm leading-relaxed" style={{ color: '#2d2d2d' }}>
                  Your camera and microphone are recorded for the duration of the test and the
                  recording is submitted for automated review. Your browser will ask for
                  permission when you start — the test cannot begin without it.
                </p>
              </div>
            </div>
          )}

          {/* Why the section could not start. Stays on screen until the next
              attempt — an out-of-credits 402 needs an action, not a toast. */}
          {sectionError && (
            <div
              className="mt-5 rounded-xl px-5 py-4 flex items-start gap-3 flex-wrap"
              style={{ background: '#fef2f2', border: '1px solid #fecaca' }}
              role="alert"
            >
              <AlertTriangle size={18} style={{ color: '#dc2626' }} className="shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold mb-0.5" style={{ color: '#991b1b' }}>
                  {sectionError.insufficientCredits ? 'Not enough credits' : `Couldn't start ${sName}`}
                </p>
                <p className="text-sm leading-relaxed" style={{ color: '#7f1d1d' }}>
                  {sectionError.message}
                </p>
              </div>
              {sectionError.insufficientCredits && (
                <button
                  onClick={() => router.push('/settings/subscription')}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-white transition hover:opacity-90 shrink-0"
                  style={{ background: '#dc2626' }}
                >
                  Get credits
                </button>
              )}
            </div>
          )}

          {/* Previously completed pills */}
          {sectionResults.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-5">
              {sectionResults.map(r => {
                // total > 0 guard: `answered === total` alone is true for 0 === 0,
                // so an empty section rendered a green "complete" tick.
                const done = r.total > 0 && r.answered === r.total;
                return (
                  <div
                    key={r.index}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
                    style={done
                      ? { background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }
                      : { background: '#FFFBEB', color: '#B45309', border: '1px solid #FDE68A' }}
                  >
                    {/* Green check only when fully answered; a partial section (e.g. timer
                        expired at 8/10) shows an amber "partial" pill, never a completed tick. */}
                    {done
                      ? <><CheckCircle size={11} /> {r.name}: {r.answered}/{r.total}</>
                      : <><AlertTriangle size={11} /> {r.name}: {r.answered}/{r.total} partial</>}
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom action row */}
          <div className="mt-6 flex items-center justify-between flex-wrap gap-3">
            <button
              onClick={() => {
                // Recording started on section 1 and runs continuously across
                // the whole attempt — from any later section's intro, leaving
                // here abandons an ACTIVE recording. Release explicitly rather
                // than counting on this component unmounting to do it (Next.js's
                // client-side router cache can keep it mounted for a while after
                // navigating away) — the same fix as the mid-test exit button.
                recorder.cleanup();
                router.push('/mock-test');
              }}
              className="text-sm font-medium hover:underline"
              style={{ color: '#475569' }}
            >
              ← Back
            </button>

            <div className="flex items-center gap-3">
              {sectionResults.length > 0 && (
                <button
                  onClick={() => {
                    // Cancel a pending AI-retry, or it still fires generate() after we've left.
                    if (aiRetryTimeoutRef.current) {
                      clearTimeout(aiRetryTimeoutRef.current);
                      aiRetryTimeoutRef.current = null;
                    }
                    // Clearing the timeout is not enough on its own: a generate or
                    // questions request may already be in flight, and its response
                    // would still run setQuestions/setPhase('section_testing') and
                    // yank the candidate back out of the results screen.
                    // handleStartSection re-reads this after every await.
                    startCancelledRef.current = true;
                    setLoadingSection(false);
                    setPhase('results_summary');
                  }}
                  className="text-sm font-medium px-4 py-2.5 rounded-xl border bg-white"
                  style={{ borderColor: '#E5E7EB', color: '#2d2d2d' }}
                >
                  Skip &amp; View Results
                </button>
              )}
              <button
                onClick={() => handleStartSection()}
                disabled={loadingSection}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white transition hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-6px_rgba(30,58,138,0.5)] disabled:opacity-60 disabled:hover:translate-y-0"
                style={{ background: '#1e3a8a', boxShadow: '0 4px 14px -4px rgba(30,58,138,0.35)' }}
              >
                {loadingSection ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Starting…
                  </>
                ) : (
                  <>
                    Start {sName}
                    <ChevronRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Section Testing ────────────────────────────────────────────────────────
  const isTimerWarning  = timeRemaining > 0 && timeRemaining <= 300;
  const isTimerCritical = timeRemaining > 0 && timeRemaining <= 60;

  // On the final question the Submit action moves from the header down into the
  // Next slot, so exactly one Submit button is on screen at any time.
  const isOnLastQuestion = questions.length > 0 && currentQ === questions.length - 1;
  // Every question answered (in any order — a skipped question answered later
  // still counts) is just as valid a reason to offer Submit as being
  // positionally on the last question. Without this, a candidate who skips
  // Q4, answers 5-20, then goes back and answers Q4 keeps seeing "Next" on
  // Q4 even though nothing is left to answer, and has to click through every
  // remaining question again just to reach the Submit button at Q20.
  // Review mode has no "answered" concept to race ahead on — it must stay
  // purely positional, or the Next-Section/Back-to-Results action could fire
  // before the candidate has actually stepped through every question.
  const allQuestionsAnswered = questions.length > 0 && answered === questions.length;
  const showSubmitAction = isReviewMode ? isOnLastQuestion : (isOnLastQuestion || allQuestionsAnswered);

  // The answer feedback body is rendered in two places — the desktop side rail
  // and, below lg where that rail is hidden, inline under the question. Building
  // it once keeps them identical.
  const feedbackBody = answerFeedback ? (
    <div className="flex-1 flex flex-col">
      <div
        className="flex items-center gap-2 px-4 py-3"
        style={{ background: answerFeedback.is_correct ? '#dcfce7' : '#fee2e2', borderBottom: `1px solid ${answerFeedback.is_correct ? '#bbf7d0' : '#fecaca'}` }}
      >
        {answerFeedback.is_correct
          ? <CheckCircle size={15} style={{ color: '#15803d' }} />
          : <span className="font-bold text-base leading-none" style={{ color: '#991b1b' }}>✗</span>
        }
        <span className="font-bold text-xs tracking-widest" style={{ color: answerFeedback.is_correct ? '#15803d' : '#991b1b' }}>
          {answerFeedback.is_correct ? 'CORRECT' : 'INCORRECT'}
        </span>
        {/* Only show correct answer after test submission to prevent cheating during active test */}
        {/* Only shown once the candidate can no longer act on it: after the
            live test is over (review mode), never mid-attempt. */}
        {!answerFeedback.is_correct && answerFeedback.correct_answer && isReviewMode && (
          <span className="ml-auto text-xs font-semibold" style={{ color: '#7f1d1d' }}>{answerFeedback.correct_answer}</span>
        )}
      </div>

      <div className="p-4 space-y-4 flex-1 overflow-y-auto">
        {/* EXPLANATION */}
        {answerFeedback.explanation && isReviewMode && (
          <div className="pb-2 border-b" style={{ borderColor: '#e5e7eb' }}>
            <p className="text-[10px] font-bold tracking-widest mb-2" style={{ color: '#9ca3af' }}>EXPLANATION</p>
            <p className="text-xs leading-relaxed" style={{ color: '#2d2d2d', lineHeight: '1.6' }}>
              {answerFeedback.explanation}
            </p>
          </div>
        )}

        {/* SOLUTION STEPS */}
        {answerFeedback.solution_steps && answerFeedback.solution_steps.length > 0 && isReviewMode && (
          <div className="pb-2 border-b" style={{ borderColor: '#e5e7eb' }}>
            <p className="text-[10px] font-bold tracking-widest mb-3" style={{ color: '#9ca3af' }}>SOLUTION STEPS</p>
            <div className="space-y-2.5">
              {answerFeedback.solution_steps.map((step, i) => (
                <div key={i} className="flex gap-3">
                  <div
                    className="flex items-center justify-center font-bold text-white text-[11px] flex-shrink-0"
                    style={{ background: '#1e3a8a', width: '22px', height: '22px', borderRadius: '50%' }}
                  >
                    {i + 1}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: '#2d2d2d', paddingTop: '1px' }}>
                    {step}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* COMMON MISTAKES */}
        {answerFeedback.common_mistakes && answerFeedback.common_mistakes.length > 0 && isReviewMode && (
          <div className="pb-2 border-b" style={{ borderColor: '#e5e7eb' }}>
            <p className="text-[10px] font-bold tracking-widest mb-2" style={{ color: '#dc2626' }}>❌ COMMON MISTAKES</p>
            <ul className="space-y-2">
              {answerFeedback.common_mistakes.map((mistake, i) => (
                <li key={i} className="flex gap-2 text-xs" style={{ color: '#7f1d1d' }}>
                  <span className="font-bold flex-shrink-0" style={{ color: '#dc2626' }}>•</span>
                  <span className="leading-relaxed">{mistake}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* AI INSIGHTS */}
        {answerFeedback.feedback && isReviewMode && (
          <div className="pb-2 border-b" style={{ borderColor: '#e5e7eb' }}>
            <p className="text-[10px] font-bold tracking-widest mb-2" style={{ color: '#1e3a8a' }}>💡 AI INSIGHTS</p>
            <p className="text-xs leading-relaxed" style={{ color: '#2d2d2d' }}>{answerFeedback.feedback}</p>
          </div>
        )}

        {/* MODEL ANSWER */}
        {answerFeedback.model_answer && isReviewMode && (
          <div>
            <p className="text-[10px] font-bold tracking-widest mb-2" style={{ color: '#9ca3af' }}>✓ MODEL ANSWER</p>
            <p className="text-xs leading-relaxed" style={{ color: '#2d2d2d' }}>
              {answerFeedback.model_answer}
            </p>
          </div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className="w-full min-h-screen flex flex-col" style={{ background: '#F8F9FB' }}>
      {/* Lockdown violation modal — blocks the UI until the user returns to fullscreen.
          z-110 keeps it above every other runner dialog (exit and early-submit
          confirmations are z-100), so no dialog can cover it. */}
      <AnimatePresence>
        {showTabWarning && phase === 'section_testing' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-110 flex items-center justify-center p-6"
            style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(4px)' }}
          >
            <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="focus-lost-title">
              <div className="mx-auto mb-4 w-14 h-14 rounded-full flex items-center justify-center" style={{ background: '#fee2e2' }}>
                <AlertTriangle size={28} style={{ color: '#dc2626' }} />
              </div>
              <h2 id="focus-lost-title" className="text-xl font-bold mb-2" style={{ color: '#000' }}>Focus lost</h2>
              <p className="text-sm mb-1" style={{ color: '#2d2d2d' }}>
                Switching tabs, leaving fullscreen, or switching applications during the exam is not allowed.
              </p>
              <p className="text-xs font-bold mb-6" style={{ color: '#dc2626' }}>
                Violation #{tabSwitchCount} — this has been recorded.
              </p>
              {/* autoFocus moves keyboard focus off whatever control sits behind the warning. */}
              <button
                autoFocus
                onClick={() => {
                  setShowTabWarning(false);
                  if (typeof document !== 'undefined' && !document.fullscreenElement) {
                    document.documentElement.requestFullscreen().catch(() => {});
                  }
                }}
                className="w-full py-3 rounded-xl text-white font-bold text-sm tracking-wide hover:opacity-90 transition"
                style={{ background: '#1e3a8a' }}
              >
                Resume in Fullscreen
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Exit confirmation modal. Held back (not closed) while the focus-loss
          warning is up, so its buttons cannot be reached by keyboard behind
          the warning; it returns once the warning is acknowledged. */}
      <AnimatePresence>
        {showExitConfirm && !(showTabWarning && phase === 'section_testing') && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-100 flex items-center justify-center p-6"
            style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
          >
            <div className="bg-white rounded-2xl p-7 max-w-md w-full shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="exit-confirm-title">
              <div className="flex items-start gap-3 mb-4">
                <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: '#fef3c7' }}>
                  <AlertTriangle size={20} style={{ color: '#d97706' }} />
                </div>
                <div className="flex-1">
                  <h2 id="exit-confirm-title" className="text-lg font-bold mb-1" style={{ color: '#000' }}>Exit the test?</h2>
                  <p className="text-sm" style={{ color: '#2d2d2d' }}>
                    Your progress in this section will be lost and the session will be closed.
                    You can start a new test from the dashboard anytime.
                  </p>
                </div>
              </div>
              <div className="flex gap-2 mt-5">
                <button
                  onClick={() => setShowExitConfirm(false)}
                  disabled={exitSubmitting}
                  className="flex-1 py-2.5 rounded-lg border text-sm font-bold hover:bg-slate-50 transition disabled:opacity-60"
                  style={{ borderColor: '#d1d5db', color: '#2d2d2d' }}
                >
                  STAY IN TEST
                </button>
                <button
                  onClick={handleExitTest}
                  disabled={exitSubmitting}
                  className="flex-1 py-2.5 rounded-lg text-white text-sm font-bold transition disabled:opacity-60 hover:opacity-90"
                  style={{ background: '#dc2626' }}
                >
                  {exitSubmitting ? 'EXITING...' : 'EXIT & GO TO DASHBOARD'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Early section-submit confirmation (Submit pressed before the last question) */}
      <AnimatePresence>
        {earlySubmitConfirmFor === currentSectionProgressionIndex && !isReviewMode && !showTabWarning && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-100 flex items-center justify-center p-6"
            style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
          >
            <div className="bg-white rounded-2xl p-7 max-w-md w-full shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="early-submit-title">
              <div className="flex items-start gap-3 mb-4">
                <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: '#dbeafe' }}>
                  <CheckCircle size={20} style={{ color: '#1e3a8a' }} />
                </div>
                <div className="flex-1">
                  <h2 id="early-submit-title" className="text-lg font-bold mb-1" style={{ color: '#000' }}>
                    Submit this {isLastSection ? 'test' : 'section'}?
                  </h2>
                  <p className="text-sm" style={{ color: '#2d2d2d' }}>
                    All {questions.length} questions are answered, and you are on question {currentQ + 1} of {questions.length}.
                    Once submitted you cannot return to this section, and its remaining time is forfeited.
                  </p>
                </div>
              </div>
              <div className="flex gap-2 mt-5">
                {/* Focus starts on the safe choice, so Enter/Space on the dialog
                    never submits by accident. */}
                <button
                  autoFocus
                  onClick={() => setEarlySubmitConfirmFor(null)}
                  className="flex-1 py-2.5 rounded-lg border text-sm font-bold hover:bg-slate-50 transition"
                  style={{ borderColor: '#d1d5db', color: '#2d2d2d' }}
                >
                  KEEP REVIEWING
                </button>
                <button
                  onClick={() => {
                    if (tabWarningRef.current) return; // the focus-loss warning must be acknowledged first
                    setEarlySubmitConfirmFor(null);
                    handleSectionSubmit();
                  }}
                  disabled={sectionSubmitting}
                  className="flex-1 py-2.5 rounded-lg text-white text-sm font-bold transition disabled:opacity-60 hover:opacity-90"
                  style={{ background: isLastSection ? '#059669' : '#1e3a8a' }}
                >
                  {isLastSection ? 'YES, SUBMIT TEST' : 'YES, SUBMIT SECTION'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* NXT Wave-style practice header */}
      <div className="bg-white shrink-0">
        {/* One row, one vertical centre line. The previous header mixed
            items-stretch / justify-center / items-end across three columns, so
            nothing shared a baseline — that was the "ragged" look. */}
        <div className="flex items-center justify-between gap-3 md:gap-6 px-4 md:px-8 py-3">
          {/* Left: section identity. No longer a button — a back-chevron that
              silently abandoned the test was a trap; ending is an explicit
              action on the right. */}
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-sm font-bold tracking-wide truncate" style={{ color: '#1f2937' }}>
              {isReviewMode ? (reviewSections[currentSectionProgressionIndex]?.name ?? 'Reviewing Your Attempt') : currentSection?.section_name}
            </span>
            <span className="text-[11px] font-bold tracking-wider uppercase" style={{ color: '#6b7280' }}>
              {isReviewMode
                ? `Section ${currentSectionProgressionIndex + 1} of ${reviewSections.length} • Review`
                : `Section ${currentSectionProgressionIndex + 1} of ${SECTION_PROGRESSION.length}`}
            </span>
          </div>

          {/* Right: timer, progress, actions. The attempted count lives here ONLY —
              it used to be repeated in a centre badge and again in the footer. */}
          <div className="flex items-center gap-2 md:gap-3 shrink-0">
            {/* Recording indicator — the user must be able to see, at any moment,
                that they are being recorded. */}
            {recorder.isRecording && (
              <span
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-md text-[10px] font-bold tracking-wider uppercase"
                style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca' }}
                title="This test is proctored — your camera is recording"
              >
                <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: '#dc2626' }} aria-hidden="true" />
                <span className="hidden sm:inline">Rec</span>
              </span>
            )}
            <div className="hidden sm:flex flex-col items-end leading-tight">
              <span className="text-sm font-bold tabular-nums" style={{ color: '#1e3a8a' }}>
                {answered}/{questions.length}
              </span>
              <span className="text-[10px] font-bold tracking-wider uppercase" style={{ color: '#6b7280' }}>
                Attempted
              </span>
            </div>

            {/* No countdown on a completed attempt. */}
            {!isReviewMode && (
              <div
                className={`flex items-center px-2.5 py-1.5 rounded-md text-xs font-bold tabular-nums ${isTimerCritical ? 'animate-pulse' : ''}`}
                style={{
                  background: isTimerCritical ? '#fee2e2' : isTimerWarning ? '#fef3c7' : '#eff6ff',
                  color: isTimerCritical ? '#991b1b' : isTimerWarning ? '#92400e' : '#1e3a8a',
                  border: `1px solid ${isTimerCritical ? '#fecaca' : isTimerWarning ? '#fde68a' : '#bfdbfe'}`,
                }}
              >
                <span className="font-mono">{formatTime(timeRemaining)}</span>
              </div>
            )}

            {/* Review mode: a single "Back to Results" replaces Exit + Submit —
                there is nothing here to abandon or submit. */}
            {isReviewMode ? (
              <button
                onClick={handleBackToResults}
                className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase px-3 py-2 rounded-md text-white transition hover:opacity-90 whitespace-nowrap"
                style={{ background: '#1e3a8a' }}
              >
                <ChevronLeft size={13} aria-hidden="true" />
                Back to Results
              </button>
            ) : (
              <>
                {/* Exit. Always visible at every breakpoint — this is the only way out
                    of a fullscreen, locked-down test, so it must be unmistakable.
                    A bare "End" label read as a minor secondary action and was reported
                    as the exit button being missing; it now carries an icon, the word
                    "Exit", and a danger tint so it is recognisable at a glance. */}
                <button
                  onClick={() => setShowExitConfirm(true)}
                  disabled={sectionSubmitting || exitSubmitting}
                  className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase px-3 py-2 rounded-md border transition hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
                  style={{ color: '#b91c1c', borderColor: '#fecaca', background: '#fff' }}
                  title="Exit the test and return to your dashboard"
                  aria-label="Exit test"
                >
                  <LogOut size={13} aria-hidden="true" />
                  Exit
                </button>
                {/* Hidden once the Next slot beside the question takes over the Submit
                    action (last question, or every question already answered).
                    Keeping both visible is what put two identical Submit buttons on
                    screen at once.
                    Disabled, and labelled with the unanswered count, instead of looking
                    clickable and only saying so via a toast after the click — the two
                    disagreed on whether unanswered questions are allowed, and the
                    candidate had no way to tell which was true before clicking. */}
                <button
                  onClick={handleSectionSubmit}
                  disabled={sectionSubmitting || notAnswered > 0}
                  className={`text-[11px] font-bold tracking-wider uppercase px-3 py-2 rounded-md text-white transition disabled:opacity-60 hover:opacity-90 whitespace-nowrap ${
                    showSubmitAction ? 'hidden' : ''
                  }`}
                  style={{ background: isLastSection ? '#059669' : '#1e3a8a' }}
                  title={notAnswered > 0 ? `Answer all questions before submitting (${notAnswered} unanswered)` : 'Keyboard shortcut: press S'}
                  aria-keyshortcuts="s"
                >
                  {/* Same wording as the in-flow submit at the end of the question list —
                      one action should not have two names. Shortened on narrow screens
                      only, where the full label would push the header into a wrap. */}
                  {sectionSubmitting ? '…' : notAnswered > 0 ? `${notAnswered} unanswered` : (
                    <>
                      Submit
                      <span className="hidden sm:inline">{isLastSection ? ' Test' : ' Section'}</span>
                    </>
                  )}
                  <kbd className="hidden md:inline-block ml-1.5 px-1 rounded text-[9px] font-bold align-middle" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>S</kbd>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile question palette. Below md the side rail is hidden, which
            previously left phones with NO way to jump between questions. */}
        <div className="md:hidden flex gap-1.5 px-4 pb-3 overflow-x-auto" role="group" aria-label="Question navigation">
          {questions.map((q, i) => (
            <PaletteButton
              key={i}
              index={i}
              isCurrent={i === currentQ}
              isAnswered={q.selected !== null && q.selected !== undefined}
              isFlagged={!!q.markedForReview}
              onSelect={handleSelectPaletteQuestion}
              variant="mobile"
            />
          ))}
        </div>

        {/* Thin purple progress bar */}
        <div className="h-1" style={{ background: '#f1f5f9' }}>
          <motion.div
            className="h-full"
            initial={{ width: 0 }}
            animate={{ width: `${((currentQ + 1) / Math.max(questions.length, 1)) * 100}%` }}
            transition={{ duration: 0.3 }}
            style={{ background: '#1e3a8a' }}
          />
        </div>
      </div>

      {/* Fullscreen didn't engage automatically (typically after a retry fired
          from a timer, not a click) — a plain, non-blocking prompt, not a
          violation: the candidate did nothing wrong, the browser just refused
          a fullscreen request with no click behind it. */}
      {showFullscreenPrompt && !isReviewMode && (
        <div className="flex items-center justify-between gap-4 px-6 py-2.5" style={{ background: '#fffbeb', borderBottom: '1px solid #fde68a' }}>
          <p className="text-xs font-semibold" style={{ color: '#92400e' }}>
            This section isn&apos;t in fullscreen. For a proctored exam, please return to fullscreen.
          </p>
          <button
            onClick={() => {
              document.documentElement.requestFullscreen()
                .then(() => setShowFullscreenPrompt(false))
                .catch(() => { /* still denied or unsupported */ });
            }}
            className="px-3 py-1.5 rounded-md text-xs font-bold text-white transition hover:opacity-90 shrink-0"
            style={{ background: '#d97706' }}
          >
            Enter Fullscreen
          </button>
        </div>
      )}

      {/* Two-column body */}
      <div className="flex flex-1 overflow-hidden">

        {/* Center: question area — NXT Wave style (centered, minimal) */}
        <motion.div
          key={currentQ}
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex-1 overflow-y-auto"
          style={{ background: '#ffffff' }}
        >
          <div className="max-w-3xl mx-auto px-4 sm:px-6 md:px-8 pt-5 md:pt-8 pb-6 flex flex-col min-h-full">
            {/* Tiny meta row */}
            <div className="flex items-center gap-2 mb-6 text-[11px] font-bold tracking-widest" style={{ color: '#9ca3af' }}>
              <span>QUESTION {String(currentQ + 1).padStart(2, '0')}/{String(questions.length).padStart(2, '0')}</span>
              {/* Flags the end of the section the moment the candidate lands on it,
                  rather than leaving them to work it out from the counter. */}
              {isOnLastQuestion && (
                <span className="px-2 py-0.5 rounded uppercase" style={{ background: '#fef3c7', color: '#92400e' }}>
                  Last question
                </span>
              )}
              {hasNegMarking && !isReviewMode && (
                <span className="px-2 py-0.5 rounded uppercase" style={{ background: '#fee2e2', color: '#991b1b' }}>
                  Neg Mark
                </span>
              )}
              {currentQuestion?.markedForReview && (
                <span className="px-2 py-0.5 rounded uppercase" style={{ background: '#fef3c7', color: '#92400e' }}>
                  ⭐ Marked
                </span>
              )}
              {tabSwitchCount > 0 && (
                <span className="ml-auto flex items-center gap-1" style={{ color: '#ef4444' }}>
                  <EyeOff size={10} /> {tabSwitchCount} switch
                </span>
              )}
            </div>

            {/* Question text */}
            <div className="pb-5 mb-5 border-b" style={{ borderColor: '#e5e7eb', userSelect: 'none' }}>
              <p className="text-base font-semibold leading-relaxed" style={{ color: '#111827' }}>
                {currentQuestion?.text}
              </p>
            </div>

            {/* Options (radio circle + text) */}
            <div className="space-y-3 mb-10">
              {currentQuestion?.options.map((option, idx) => {
                const isSelected    = currentQuestion.selected === option;
                // Live test: submitted silently, no right/wrong reveal — only review mode does.
                const shouldShowCorrectAnswer = isReviewMode && !!answerFeedback;
                const correctLetter = shouldShowCorrectAnswer ? answerFeedback?.correct_answer?.trim().charAt(0).toUpperCase() : null;
                const correctIndex  = correctLetter ? correctLetter.charCodeAt(0) - 65 : -1;
                // For the option the candidate actually picked, trust is_correct —
                // the same source isWrong already trusts — rather than the separate
                // correct_answer-text-match below. Deriving both markers from
                // independent sources let them disagree for one math question's
                // oddly formatted correct_answer string: is_correct said right,
                // the text match said no match (or vice versa), and the selected
                // option showed a green check AND a red cross at once. Non-selected
                // options still use the text match, to highlight the right answer
                // when the candidate picked a different one — but only when the
                // selected option is not already checked. Otherwise the reverse
                // disagreement (is_correct right, text match on another option)
                // put a green check on two options.
                const selectedIsChecked = answerFeedback?.is_correct === true &&
                  currentQuestion.options.some(o => o === currentQuestion.selected);
                const isCorrect     = shouldShowCorrectAnswer && answerFeedback !== null &&
                  (isSelected ? answerFeedback.is_correct === true : (!selectedIsChecked && correctIndex === idx));
                const isWrong       = isReviewMode && answerFeedback !== null && isSelected && !answerFeedback.is_correct;

                return (
                  <AnswerOption
                    key={idx}
                    option={option}
                    index={idx}
                    isSelected={isSelected}
                    isCorrect={isCorrect}
                    isWrong={isWrong}
                    isLocked={!!currentQuestion.locked}
                    isSaving={answerSubmitting && isSelected}
                    onSelect={handleOptionSelect}
                  />
                );
              })}
            </div>

            {/* Solution — collapsed by default, opened on demand. Left-aligned under
                the question rather than always-on, so flipping through answered
                questions doesn't show the explanation before the candidate has
                looked at their own answer first. */}
            {isReviewMode && answerFeedback && (
              <div className="mb-6">
                <button
                  onClick={() => setShowSolution(s => !s)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-md text-[11px] font-bold tracking-wider uppercase transition hover:opacity-90"
                  style={{ background: '#1e3a8a', color: '#ffffff' }}
                  aria-expanded={showSolution}
                >
                  {showSolution ? 'Hide Solution' : 'Solution'}
                </button>
                {showSolution && (
                  <div className="mt-3 rounded-xl overflow-hidden" style={{ background: '#fafafa', border: '1px solid #f3f4f6' }}>
                    {feedbackBody}
                  </div>
                )}
              </div>
            )}

            {/* One control bar, one alignment axis. Previously a centre-aligned
                row sat above a space-between row, and BOTH "Submit" and "Skip"
                called handleNext while "Show Answer" actually flagged for review —
                three labels for two actions. Labels now match behaviour. */}
            <div className="flex items-center justify-between gap-3 flex-wrap mt-auto pt-6 border-t" style={{ borderColor: '#f3f4f6' }}>
              <div className="flex items-center gap-2">
                {currentQuestion?.selected && !currentQuestion?.locked && (
                  <button
                    onClick={handleClearAnswer}
                    className="px-3 py-2 rounded-md border text-[11px] font-bold tracking-wider uppercase transition hover:bg-slate-50"
                    style={{ borderColor: '#e5e7eb', color: '#6b7280' }}
                  >
                    Clear
                  </button>
                )}
                {/* Reporting requires a live session — there is nothing to attach
                    the report to once the attempt is over. */}
                {!isReviewMode && (
                  <button
                    onClick={() => setShowReportModal(true)}
                    className="px-3 py-2 rounded-md border text-[11px] font-bold tracking-wider uppercase transition hover:bg-orange-50"
                    style={{ borderColor: '#fed7aa', color: '#ea580c' }}
                  >
                    ⚠ Report
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {/* Flagging for review only matters ahead of a submission that
                    doesn't exist here. */}
                {!isReviewMode && (
                  <button
                    onClick={handleMarkForReview}
                    title="Keyboard shortcut: press F"
                    aria-keyshortcuts="f"
                    aria-pressed={!!currentQuestion?.markedForReview}
                    className="px-3 py-2 rounded-md border text-[11px] font-bold tracking-wider uppercase transition hover:bg-blue-50"
                    style={{
                      borderColor: currentQuestion?.markedForReview ? '#fde68a' : '#e5e7eb',
                      color:       currentQuestion?.markedForReview ? '#92400e' : '#6b7280',
                      background:  currentQuestion?.markedForReview ? '#fef3c7' : 'transparent',
                    }}
                  >
                    {currentQuestion?.markedForReview ? '★ Marked' : 'Mark for review'}
                  </button>
                )}
                <button
                  onClick={handlePrevious}
                  disabled={currentQ === 0}
                  className="flex items-center gap-1 px-3 py-2 rounded-md text-[11px] font-bold tracking-wider uppercase transition disabled:opacity-40 hover:bg-slate-50"
                  style={{ border: '1px solid #e5e7eb', color: '#6b7280' }}
                >
                  <ChevronLeft size={12} /> Prev
                </button>
                {/* Last question, or every question already answered: the Next slot
                    becomes the closing action, so the candidate acts from where they
                    are already looking rather than hunting for a control. The header
                    button is hidden while this is showing, so there is still only
                    ever ONE such button on screen. */}
                {showSubmitAction ? (
                  isReviewMode ? (
                    <button
                      onClick={handleReviewNextSection}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-md text-[11px] font-bold tracking-wider uppercase text-white transition hover:opacity-90"
                      style={{ background: currentSectionProgressionIndex >= reviewSections.length - 1 ? '#059669' : '#1e3a8a', boxShadow: '0 0 0 3px #bfdbfe' }}
                    >
                      {currentSectionProgressionIndex >= reviewSections.length - 1 ? 'Back to Results' : 'Next Section'} <ChevronRight size={12} />
                    </button>
                  ) : (
                    // Disabled, and labelled with the unanswered count, rather than
                    // looking clickable here (the literal last question, reachable
                    // with questions still skipped) and only saying so via a toast
                    // after the click — see handleSectionSubmit's own validation,
                    // which this now surfaces up front instead of after the fact.
                    // Before the last question this slot replaces Next, so a click
                    // meant as "Next" must not submit outright: requestSectionSubmit
                    // confirms first there, and submits directly on the last question.
                    <button
                      onClick={requestSectionSubmit}
                      disabled={sectionSubmitting || notAnswered > 0}
                      title={notAnswered > 0 ? `Answer all questions before submitting (${notAnswered} unanswered)` : 'Keyboard shortcut: press S'}
                      aria-keyshortcuts="s"
                      className="flex items-center gap-1.5 px-4 py-2 rounded-md text-[11px] font-bold tracking-wider uppercase text-white transition disabled:opacity-60 hover:opacity-90"
                      style={{
                        background: isLastSection ? '#059669' : '#1e3a8a',
                        boxShadow: `0 0 0 3px ${isLastSection ? '#a7f3d0' : '#bfdbfe'}`,
                      }}
                    >
                      <CheckCircle size={12} />
                      {sectionSubmitting ? 'Submitting…' : notAnswered > 0 ? `${notAnswered} unanswered` : isLastSection ? 'Submit Test' : 'Submit Section'}
                    </button>
                  )
                ) : (
                  <button
                    onClick={handleNext}
                    className="flex items-center gap-1 px-4 py-2 rounded-md text-[11px] font-bold tracking-wider uppercase text-white transition hover:opacity-90"
                    style={{ background: '#1e3a8a' }}
                  >
                    Next <ChevronRight size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Right: question grid panel - replaces feedback panel */}
        <nav
          className="hidden lg:flex lg:w-96 shrink-0 flex-col border-l overflow-y-auto p-6 ml-auto"
          style={{ background: '#ffffff', borderColor: '#f3f4f6' }}
          aria-label="Question grid navigation"
        >
          <p className="text-[10px] font-bold tracking-widest mb-2" style={{ color: '#9ca3af' }}>QUESTIONS</p>
          {/* Fixed box size shared by both modes — only the column count differs
              (5 per row live, 6 per row in review), not the box dimensions. */}
          <div style={{ display: 'grid', gridTemplateColumns: isReviewMode ? 'repeat(6, 52px)' : 'repeat(5, 52px)', gap: '6px' }}>
            {questions.map((q, i) => (
              <PaletteButton
                key={i}
                index={i}
                isCurrent={i === currentQ}
                isAnswered={q.selected !== null && q.selected !== undefined}
                isFlagged={!!q.markedForReview}
                onSelect={handleSelectPaletteQuestion}
                variant="desktop"
              />
            ))}
          </div>

          {/* Below question panel - Flagged stats */}
          <div className="mt-4 pt-3 border-t" style={{ borderColor: '#f3f4f6' }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold" style={{ color: '#9ca3af' }}>Flagged</span>
              <span className="text-sm font-bold px-2 py-1 rounded" style={{ background: '#fef3c7', color: '#78350f' }}>{flagged}</span>
            </div>
          </div>

          {/* Legend */}
          <div className="mt-3 pt-3 border-t space-y-2" style={{ borderColor: '#f3f4f6' }}>
            <p className="text-[10px] font-bold tracking-widest" style={{ color: '#9ca3af' }}>STATUS</p>
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded" style={{ background: '#22c55e' }}></div>
                <span style={{ color: '#6b7280' }}>Current</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded" style={{ background: '#1e3a8a' }}></div>
                <span style={{ color: '#6b7280' }}>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded" style={{ background: '#e0f2fe' }}></div>
                <span style={{ color: '#6b7280' }}>Unanswered</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded" style={{ background: '#fbbf24' }}></div>
                <span style={{ color: '#6b7280' }}>Flagged</span>
              </div>
            </div>
          </div>
        </nav>

        <div
          className="hidden"
          style={{ background: '#fafafa', borderColor: '#f3f4f6' }}
        >
          {/* Section stats */}
          <div className="p-4 border-t shrink-0" style={{ borderColor: '#f3f4f6' }}>
            <p className="text-[10px] font-bold tracking-widest mb-3" style={{ color: '#9ca3af' }}>THIS SECTION</p>
            <div className="grid grid-cols-3 gap-2">
              <div className="text-center p-2.5 rounded-xl" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                <div className="text-lg font-bold" style={{ color: '#15803d' }}>{answered}</div>
                <div className="text-[10px] font-bold tracking-wider uppercase" style={{ color: '#22c55e' }}>Done</div>
              </div>
              <div className="text-center p-2.5 rounded-xl" style={{ background: '#eff6ff', border: '1px solid #bfdbfe' }}>
                <div className="text-lg font-bold" style={{ color: '#1e3a8a' }}>{notAnswered}</div>
                <div className="text-[10px] font-bold tracking-wider uppercase" style={{ color: '#60a5fa' }}>Left</div>
              </div>
              <div className="text-center p-2.5 rounded-xl" style={{ background: '#fffbeb', border: '1px solid #fde68a' }}>
                <div className="text-lg font-bold" style={{ color: '#b45309' }}>{flagged}</div>
                <div className="text-[10px] font-bold tracking-wider uppercase" style={{ color: '#f59e0b' }}>Flag</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom status bar. Wraps instead of overflowing: this was a single
          non-wrapping row of eight items and pushed a horizontal scrollbar onto
          the whole page below ~640px. */}
      <div
        className="flex items-center justify-between gap-x-4 gap-y-1.5 flex-wrap px-4 md:px-6 py-2.5 border-t shrink-0 text-[11px]"
        style={{ background: '#ffffff', borderColor: '#f3f4f6' }}
      >
        <div className="flex items-center gap-x-3 gap-y-1 flex-wrap" style={{ color: '#9ca3af' }}>
          <span className="hidden sm:flex items-center gap-1.5">
            <CheckCircle size={10} style={{ color: '#22c55e' }} aria-hidden="true" />
            <span className="font-semibold tracking-wider uppercase">Network OK</span>
          </span>
          <span className="hidden sm:inline" style={{ color: '#d1d5db' }}>·</span>
          <span className="font-semibold tracking-wider uppercase">Autosave</span>
          <span style={{ color: '#d1d5db' }}>·</span>
          <span className="font-semibold tracking-wider uppercase">
            {String(currentQ + 1).padStart(2, '0')}/{String(questions.length).padStart(2, '0')}
          </span>
          <span style={{ color: '#d1d5db' }}>·</span>
          <span className="font-semibold tracking-wider uppercase" style={{ color: '#15803d' }}>{answered} Answered</span>
          <span style={{ color: '#d1d5db' }}>·</span>
          <span className="font-semibold tracking-wider uppercase">{notAnswered} Remaining</span>
          {flagged > 0 && (
            <>
              <span style={{ color: '#d1d5db' }}>·</span>
              <span className="font-semibold tracking-wider uppercase" style={{ color: '#b45309' }}>{flagged} Marked</span>
            </>
          )}
        </div>
        <div className="hidden md:block text-[10px] font-medium" style={{ color: '#60a5fa' }}>
          You can skip this question anytime — your selection is auto-saved.
        </div>
      </div>

      {/* Report issue modal */}
      {showReportModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-xl p-6 max-w-md w-full shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-issue-title"
          >
            <h2 id="report-issue-title" className="text-base font-bold mb-1" style={{ color: '#000' }}>Report an Issue</h2>
            <p className="text-xs mb-4" style={{ color: '#2d2d2d', opacity: 0.6 }}>Question {currentQ + 1} — describe the problem</p>
            <textarea
              value={reportReason}
              onChange={e => setReportReason(e.target.value)}
              placeholder="e.g. Wrong answer key, typo, missing option..."
              rows={4}
              className="w-full border rounded-lg px-3 py-2 text-sm outline-none resize-none mb-4"
              style={{ borderColor: '#e5e7eb' }}
            />
            <div className="flex gap-3">
              <button
                onClick={() => { setShowReportModal(false); setReportReason(''); }}
                className="flex-1 py-2 border rounded-lg text-sm font-semibold transition"
                style={{ borderColor: '#e5e7eb', color: '#2d2d2d' }}
              >
                Cancel
              </button>
              <button
                onClick={handleReportIssue}
                disabled={!reportReason.trim() || reportSubmitting}
                className="flex-1 py-2 rounded-lg text-sm font-bold text-white transition disabled:opacity-50"
                style={{ background: '#ef4444' }}
              >
                {reportSubmitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
