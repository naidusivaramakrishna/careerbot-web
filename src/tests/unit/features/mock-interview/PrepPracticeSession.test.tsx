/**
 * PR #755 prep practice pages: the HR page waits for the signed-in user only
 * while the identity bootstrap runs, never restores another account's saved
 * session, and every page counts the last answer for the sidebar.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";

// Whole pages with two record/submit cycles: allow for a loaded CI runner
// (at least the 50 s CI hang guard, tests/unit/test_ci_no_time_limits.py).
vi.setConfig({ testTimeout: 50000 });

const ctx = vi.hoisted(() => ({
  userId: null as string | null,
  progressLoading: true,
  setPracticeAnswered: vi.fn(),
  setPracticeTotal: vi.fn(),
}));
const api = vi.hoisted(() => ({ submitPracticeAnswer: vi.fn(), getNotes: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/modules/candidate-features/practice/mock-interview/_context/MockInterviewContext", () => ({
  useMockInterview: () => ({ ...ctx }),
}));
vi.mock("@/modules/candidate-features/practice/interviewPrepApi", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  submitPracticeAnswer: api.submitPracticeAnswer,
  getNotes: api.getNotes,
}));
vi.mock("@/modules/candidate-features/practice/communication/components/AudioRecorder", () => ({
  default: ({ onRecordingComplete }: { onRecordingComplete: (b: Blob, d?: number) => void }) => (
    <button type="button" onClick={() => onRecordingComplete(new Blob(["a"]), 5000)}>fake-record</button>
  ),
}));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import HRPracticePage from "@/app/(interview)/prep/hr/practice/page";
import ManagerialPracticePage from "@/app/(interview)/prep/managerial/practice/page";
import TechnicalPracticePage from "@/app/(interview)/prep/technical/practice/page";

const HR_SESSION_KEY = "hr_practice_session_v1";
const questions = (n: number) => Array.from({ length: n }, (_, i) => ({
  id: `q${i + 1}`, text: `Question ${i + 1}?`, category: "c", key_points: ["k"], time_limit_s: 60,
}));
const scored = {
  status: "completed", accepted: true, transcript: "I led the release.", language: "en",
  rule_scores: { filler_count: 0, key_points_hit: [] },
  scores: { weighted_score: 7, content_score: 7, clarity_score: 7, structure_score: 7, length_score: 7 },
  feedback: { improvements: ["x"], improved_answer: "y", good_points: ["z"], encouragement: "w" },
};
const savedSession = (owner: string | undefined) => ({
  roundNumber: 1, sessionId: "s-owner", currentIndex: 0, answeredMap: {}, notesMap: {}, savedAt: Date.now(), userId: owner,
  questions: [{ question_id: "a1", question_text: "Owner's private question?", order: 1, difficulty: "x", why_asked: "x", expected_duration_s: 60, note_script: "", keywords: ["k"] }],
});

beforeEach(() => {
  ctx.userId = null;
  ctx.progressLoading = true;
  ctx.setPracticeAnswered.mockReset();
  ctx.setPracticeTotal.mockReset();
  api.submitPracticeAnswer.mockReset().mockResolvedValue(scored);
  api.getNotes.mockReset().mockRejectedValue(new Error("none"));
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => cleanup());

describe("HR practice: waiting for the signed-in user", () => {
  it("shows the missing-session message once the identity bootstrap ends without a user", async () => {
    ctx.progressLoading = false;
    render(<HRPracticePage />);
    expect(await screen.findByText(/No questions found/i)).toBeInTheDocument();
    expect(screen.queryByText(/Loading questions/i)).not.toBeInTheDocument();
  });

  it("waits while the bootstrap runs, then restores the user's own saved session (control)", async () => {
    localStorage.setItem(`${HR_SESSION_KEY}_userB`, JSON.stringify(savedSession("userB")));
    const view = render(<HRPracticePage />);
    expect(screen.getByText(/Loading questions/i)).toBeInTheDocument();
    ctx.userId = "userB";
    ctx.progressLoading = false;
    view.rerender(<HRPracticePage />);
    expect(await screen.findByText("Owner's private question?")).toBeInTheDocument();
  });

  it("keeps a fresh session on screen when the bootstrap then ends without a user", async () => {
    sessionStorage.setItem("hr_generated_questions", JSON.stringify({ session_id: "s1", round_number: 1, questions: questions(2) }));
    const view = render(<HRPracticePage />);
    expect(await screen.findByText("Question 1?")).toBeInTheDocument();
    ctx.progressLoading = false;
    view.rerender(<HRPracticePage />);
    expect(screen.getByText("Question 1?")).toBeInTheDocument();
    expect(screen.queryByText(/No questions found/i)).not.toBeInTheDocument();
  });
});

describe("HR practice: the user arriving after the info-page handoff", () => {
  it("keeps the answer feedback on screen and saves it under the user's key", async () => {
    sessionStorage.setItem("hr_generated_questions", JSON.stringify({ session_id: "s1", round_number: 1, questions: questions(2) }));
    const view = render(<HRPracticePage />);
    expect(await screen.findByText("Question 1?")).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByText("fake-record")); });
    expect(await screen.findByRole("button", { name: /Next Question/i })).toBeInTheDocument();
    ctx.userId = "userB";
    ctx.progressLoading = false;
    view.rerender(<HRPracticePage />);
    expect(screen.getByRole("button", { name: /Next Question/i })).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(`${HR_SESSION_KEY}_userB`) ?? "{}");
    expect(Object.keys(saved.answeredMap ?? {})).toEqual(["q1"]);
  });
});

describe("HR practice: saved sessions never cross accounts", () => {
  it("does not restore a shared-key session that belongs to another user", async () => {
    localStorage.setItem(HR_SESSION_KEY, JSON.stringify(savedSession("userA")));
    ctx.userId = "userB";
    ctx.progressLoading = false;
    render(<HRPracticePage />);
    expect(await screen.findByText(/No questions found/i)).toBeInTheDocument();
    expect(screen.queryByText("Owner's private question?")).not.toBeInTheDocument();
    expect(localStorage.getItem(`${HR_SESSION_KEY}_userB`)).toBeNull();
  });

  it("does not restore an ownerless legacy shared-key session (it may be another account's) and drops it", async () => {
    localStorage.setItem(HR_SESSION_KEY, JSON.stringify(savedSession(undefined)));
    ctx.userId = "userB";
    ctx.progressLoading = false;
    render(<HRPracticePage />);
    expect(await screen.findByText(/No questions found/i)).toBeInTheDocument();
    expect(screen.queryByText("Owner's private question?")).not.toBeInTheDocument();
    expect(localStorage.getItem(HR_SESSION_KEY)).toBeNull();
    expect(localStorage.getItem(`${HR_SESSION_KEY}_userB`)).toBeNull();
  });

  it("does not write the shared key before the user is known; saves under the user's key once known", async () => {
    sessionStorage.setItem("hr_generated_questions", JSON.stringify({ session_id: "s1", round_number: 1, questions: questions(2) }));
    const view = render(<HRPracticePage />);
    expect(await screen.findByText("Question 1?")).toBeInTheDocument();
    expect(localStorage.getItem(HR_SESSION_KEY)).toBeNull();
    ctx.userId = "userB";
    ctx.progressLoading = false;
    view.rerender(<HRPracticePage />);
    expect(screen.getByText("Question 1?")).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(`${HR_SESSION_KEY}_userB`) ?? "{}");
    expect(saved.sessionId).toBe("s1");
    expect(saved.userId).toBe("userB");
    expect(localStorage.getItem(HR_SESSION_KEY)).toBeNull();
  });
});

describe.each([
  ["HR", HRPracticePage, "hr_generated_questions"],
  ["Managerial", ManagerialPracticePage, "managerial_generated_questions"],
  ["Technical", TechnicalPracticePage, "tech_generated_questions"],
])("%s practice: the last answer is counted", (_name, Page, key) => {
  it("reports every answered question, including the last, to the sidebar", async () => {
    ctx.userId = "userB";
    ctx.progressLoading = false;
    sessionStorage.setItem(key, JSON.stringify({ session_id: "s1", round_number: 1, questions: questions(2) }));
    render(<Page />);
    expect(await screen.findByText("Question 1?")).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByText("fake-record")); });
    fireEvent.click(await screen.findByRole("button", { name: /Next Question/i }));
    expect(await screen.findByText("Question 2?")).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByText("fake-record")); });
    expect(await screen.findByText(/You can start the live interview now/i)).toBeInTheDocument();
    expect(api.submitPracticeAnswer).toHaveBeenCalledTimes(2);
    expect(ctx.setPracticeAnswered).toHaveBeenLastCalledWith(2);
    // Nothing is reported before the first answer (a resumed session keeps
    // the count the context derived from the server until then).
    expect(ctx.setPracticeAnswered).not.toHaveBeenCalledWith(0);
    expect(ctx.setPracticeAnswered.mock.calls[0]).toEqual([1]);
  });

  it("a failed evaluation saves no answer and asks to re-record (control)", async () => {
    ctx.userId = "userB";
    ctx.progressLoading = false;
    api.submitPracticeAnswer.mockRejectedValue(new Error("503"));
    sessionStorage.setItem(key, JSON.stringify({ session_id: "s1", round_number: 1, questions: questions(2) }));
    render(<Page />);
    expect(await screen.findByText("Question 1?")).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByText("fake-record")); });
    expect(await screen.findByText(/could not process this recording/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Next Question/i })).not.toBeInTheDocument();
    expect(ctx.setPracticeAnswered).not.toHaveBeenCalledWith(1);
  });
});
