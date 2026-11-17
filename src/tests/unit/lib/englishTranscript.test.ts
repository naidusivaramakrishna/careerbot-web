import { describe, it, expect } from "vitest";
import {
  EMPTY_TRANSCRIPT_MESSAGE,
  NON_ENGLISH_TRANSCRIPT_MESSAGE,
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
