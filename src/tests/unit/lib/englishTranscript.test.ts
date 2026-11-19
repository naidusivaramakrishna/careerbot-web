import { describe, it, expect } from "vitest";
import {
  EMPTY_TRANSCRIPT_MESSAGE,
  NON_ENGLISH_TRANSCRIPT_MESSAGE,
  PRACTICE_ANSWER_REJECTED_MESSAGE,
  getPracticeAnswerErrorRejection,
  getPracticeAnswerRejection,
  getTranscriptRejection,
  isEnglishTranscript,
} from "@/lib/englishTranscript";

describe("isEnglishTranscript", () => {
  it.each([
    ["en", true],
    ["en-US", true],
    ["english", true],
    ["hi", false],
    ["ta", false],
  ])("language metadata %s -> %s", (language, expected) => {
    expect(isEnglishTranscript("I led the release.", { language })).toBe(expected);
  });

  it("reads detected_language and lang when language is absent", () => {
    expect(isEnglishTranscript("I led the release.", { detected_language: "hi" })).toBe(false);
    expect(isEnglishTranscript("I led the release.", { lang: "EN" })).toBe(true);
  });

  it("rejects Devanagari, Cyrillic and CJK text without metadata, accepts plain English", () => {
    expect(isEnglishTranscript("मैंने टीम का नेतृत्व किया")).toBe(false);
    expect(isEnglishTranscript("Я руководил командой")).toBe(false);
    expect(isEnglishTranscript("我领导了团队")).toBe(false);
    expect(isEnglishTranscript("I led the team through a hard release.")).toBe(true);
  });

  it("treats a blank transcript as not English", () => {
    expect(isEnglishTranscript("   ")).toBe(false);
    expect(isEnglishTranscript(undefined)).toBe(false);
  });
});

describe("getTranscriptRejection", () => {
  it("reports a blank transcript as no speech, not as a language problem", () => {
    expect(getTranscriptRejection("")).toBe(EMPTY_TRANSCRIPT_MESSAGE);
    expect(getTranscriptRejection("  \n")).toBe(EMPTY_TRANSCRIPT_MESSAGE);
    expect(getTranscriptRejection(undefined, { language: "hi" })).toBe(EMPTY_TRANSCRIPT_MESSAGE);
  });

  it("reports non-English speech with the English-only message", () => {
    expect(getTranscriptRejection("मैंने टीम का नेतृत्व किया")).toBe(NON_ENGLISH_TRANSCRIPT_MESSAGE);
    expect(getTranscriptRejection("I led the team.", { language: "hi" })).toBe(NON_ENGLISH_TRANSCRIPT_MESSAGE);
  });

  it("keeps an English answer", () => {
    expect(getTranscriptRejection("I led the team.", { language: "en" })).toBeNull();
    expect(getTranscriptRejection("I led the team.")).toBeNull();
  });
});

describe("practice-answer structured rejections", () => {
  it("handles successful HTTP responses that explicitly reject the answer", () => {
    expect(getPracticeAnswerRejection({ status: "rejected", reason: "no_speech" }))
      .toBe(EMPTY_TRANSCRIPT_MESSAGE);
    expect(getPracticeAnswerRejection({ accepted: false, reason: "non_english" }))
      .toBe(NON_ENGLISH_TRANSCRIPT_MESSAGE);
  });

  it("handles nested backend error envelopes", () => {
    expect(getPracticeAnswerErrorRejection({
      response: { data: { error: { code: "NON_ENGLISH_SPEECH" } } },
    })).toBe(NON_ENGLISH_TRANSCRIPT_MESSAGE);
    expect(getPracticeAnswerErrorRejection({
      response: { data: { detail: { reason: "empty_transcript" } } },
    })).toBe(EMPTY_TRANSCRIPT_MESSAGE);
  });

  it("does not misclassify unrelated API failures as speech rejections", () => {
    expect(getPracticeAnswerRejection({ status: "error", reason: "service_unavailable" })).toBeNull();
    expect(getPracticeAnswerErrorRejection(new Error("network"))).toBeNull();
  });

  it("never treats an explicit rejection with an unknown reason as a scored answer", () => {
    expect(getPracticeAnswerRejection({
      status: "rejected",
      reason: "quality_gate",
      transcript: "This transcript happens to be English.",
    })).toBe(PRACTICE_ANSWER_REJECTED_MESSAGE);
  });
});
