/**
 * "After sign-in the bot resumes" (wireframe S11). When a guest is asked to sign in, the question and
 * the conversation so far are kept in this tab only, for a few minutes, and handed to the chat the
 * first time it opens signed in. Only a guest's conversation is ever stored, and it is read once.
 */
export const RESUME_KEY = 'careerbot_assistant_resume';
export const RESUME_TTL_MS = 10 * 60 * 1000;
const MAX_LINES = 20;

export interface ResumeLine {
  role: 'user' | 'bot';
  text: string;
}

/** A ticket a guest was writing when they chose to sign in: reopened, filled in, afterwards. */
export interface TicketDraft {
  category: 'login_access' | 'general';
  description: string;
  /** What the bot had answered, passed on to support. */
  answer: string;
}

export interface Resume {
  /** What to ask again once signed in. */
  question: string;
  transcript: ResumeLine[];
  ticketDraft?: TicketDraft;
}

export function saveResume(resume: Resume, now = Date.now()): void {
  if (!resume.question.trim()) return;
  try {
    sessionStorage.setItem(
      RESUME_KEY,
      JSON.stringify({
        question: resume.question,
        transcript: resume.transcript.slice(-MAX_LINES),
        ticketDraft: resume.ticketDraft,
        savedAt: now,
      }),
    );
  } catch {
    // storage unavailable: the person asks again after signing in
  }
}

const read = (now: number): Resume | null => {
  try {
    const stored = JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null');
    if (!stored || typeof stored.question !== 'string' || now - stored.savedAt > RESUME_TTL_MS) return null;
    const transcript = Array.isArray(stored.transcript)
      ? stored.transcript.filter((l: ResumeLine) => (l?.role === 'user' || l?.role === 'bot') && typeof l.text === 'string')
      : [];
    const draft = stored.ticketDraft;
    const validDraft = (draft?.category === 'login_access' || draft?.category === 'general')
      && typeof draft.description === 'string' && typeof draft.answer === 'string';
    return { question: stored.question, transcript, ...(validDraft ? { ticketDraft: draft } : {}) };
  } catch {
    return null;
  }
};

export const hasResume = (now = Date.now()): boolean => read(now) !== null;

export function takeResume(now = Date.now()): Resume | null {
  const resume = read(now);
  try {
    sessionStorage.removeItem(RESUME_KEY);
  } catch {
    // nothing stored
  }
  return resume;
}
