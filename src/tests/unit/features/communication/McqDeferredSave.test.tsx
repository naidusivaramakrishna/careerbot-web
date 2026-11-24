/**
 * The MCQ sections save the chosen answer when the user clicks "Next Question"
 * (PR #487): the user may change the selection first, and only the final choice
 * is saved.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  getCurrentQuestion: vi.fn(),
  getNextQuestion: vi.fn(),
  saveTextAnswer: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("next/dynamic", () => ({
  default: () => (props: { onStart?: () => void }) =>
    props.onStart ? <button type="button" onClick={props.onStart}>Start Section</button> : null,
}));
vi.mock("@/modules/candidate-features/practice/communicationApi", () => ({
  getCurrentQuestion: mocks.getCurrentQuestion,
  getNextQuestion: mocks.getNextQuestion,
}));
vi.mock("@/modules/assessment-runner/kit/audioUtils", () => ({ saveTextAnswer: mocks.saveTextAnswer }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

const pages = [
  {
    name: "jumbled-sentences",
    load: () => import("@/app/(interview)/communication/jumbled-sentences/page"),
    question: { question_id: "jq1", question_number: 1, section_name: "jumbled_sentence", question_text: JSON.stringify(["b", "a"]), options: ["Option one", "Option two"] },
  },
  {
    name: "sentence-completion",
    load: () => import("@/app/(interview)/communication/sentence-completion/page"),
    question: { question_id: "sq1", question_number: 9, section_name: "sentence_completion", question_text: "Pick one ___", options: ["Option one", "Option two"] },
  },
  {
    // No story_text: the page shows the question directly (no story audio step).
    name: "story-listen-facts",
    load: () => import("@/app/(interview)/communication/story-listen-facts/page"),
    question: { question_id: "lq1", question_number: 17, section_name: "story_listen_facts", question_text: "What happened first?", options: ["Option one", "Option two"] },
  },
];

beforeEach(() => {
  localStorage.setItem("session_id", "session_test");
  mocks.getNextQuestion.mockResolvedValue({ completed: true });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe.each(pages)("$name MCQ answer saving", ({ load, question }) => {
  it("saves nothing on selection and only the final choice on Next", async () => {
    mocks.getCurrentQuestion.mockResolvedValue(question);
    const { default: Page } = await load();
    render(<Page />);

    fireEvent.click(screen.getByRole("button", { name: /start section/i }));
    fireEvent.click(await screen.findByRole("button", { name: /option one/i }));
    fireEvent.click(screen.getByRole("button", { name: /option two/i }));
    expect(mocks.saveTextAnswer).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /next question/i }));
    await waitFor(() => expect(mocks.getNextQuestion).toHaveBeenCalled());
    expect(mocks.saveTextAnswer).toHaveBeenCalledTimes(1);
    expect(mocks.saveTextAnswer).toHaveBeenCalledWith(question.question_id, "Option two");
    // The save happens before the next-question call, so a final-question redirect keeps it.
    expect(mocks.saveTextAnswer.mock.invocationCallOrder[0]).toBeLessThan(mocks.getNextQuestion.mock.invocationCallOrder[0]);
    expect(mocks.push).toHaveBeenCalledWith("/communication/feedback");
  }, 60_000);
});
