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

describe("practice-answer rejections: nested envelopes and careerbot-api's 4xx shape", () => {
  it("honours status/accepted inside `detail` and `error` (unknown reason: no fallback score)", () => {
    expect(getPracticeAnswerErrorRejection({
      response: { data: { detail: { status: "rejected", reason: "quality_gate" } } },
    })).toBe(PRACTICE_ANSWER_REJECTED_MESSAGE);
    expect(getPracticeAnswerErrorRejection({
      response: { data: { detail: { accepted: false } } },
    })).toBe(PRACTICE_ANSWER_REJECTED_MESSAGE);
    expect(getPracticeAnswerErrorRejection({
      response: { data: { error: { accepted: false, reason: "quality_gate" } } },
    })).toBe(PRACTICE_ANSWER_REJECTED_MESSAGE);
  });

  it("reads the transcript and language from the envelope that rejects", () => {
    expect(getPracticeAnswerErrorRejection({
      response: { data: { detail: { status: "rejected", transcript: "मैंने टीम का नेतृत्व किया" } } },
    })).toBe(NON_ENGLISH_TRANSCRIPT_MESSAGE);
  });

  it("maps careerbot-api's NO_SPEECH_DETECTED 422 envelope to the no-speech message", () => {
    // app/platform/errors/exception_handler.py moves a dict detail's extra keys under error.details.
    expect(getPracticeAnswerErrorRejection({
      response: {
        status: 422,
        data: {
          success: false,
          error: {
            message: "We couldn't hear an answer in that recording.",
            error_code: "HTTP_422",
            details: { error: "NO_SPEECH_DETECTED" },
          },
        },
      },
    })).toBe(EMPTY_TRANSCRIPT_MESSAGE);
    // Same code in a raw FastAPI `detail`.
    expect(getPracticeAnswerErrorRejection({
      response: { data: { detail: { error: "NO_SPEECH_DETECTED", message: "..." } } },
    })).toBe(EMPTY_TRANSCRIPT_MESSAGE);
  });

  it.each(["AUDIO_REJECTED", "AUDIO_CONVERSION_FAILED"])(
    "treats careerbot-api's %s (rejected before saving) as a re-record, not a fallback score",
    (code) => {
      expect(getPracticeAnswerErrorRejection({
        response: { data: { success: false, error: { error_code: "HTTP_422", details: { error: code } } } },
      })).toBe(PRACTICE_ANSWER_REJECTED_MESSAGE);
    },
  );

  it.each(["TRANSCRIPTION_UNAVAILABLE", "AUDIO_PROCESSING_UNAVAILABLE"])(
    "control: careerbot-api's %s outage stays a non-rejection (existing fallback)",
    (code) => {
      expect(getPracticeAnswerErrorRejection({
        response: { data: { success: false, error: { error_code: "HTTP_503", details: { error: code } } } },
      })).toBeNull();
    },
  );
});

describe("explicit rejection without a transcript", () => {
  it("shows the generic message for an unknown reason, not 'no speech'", () => {
    expect(getPracticeAnswerRejection({ status: "rejected", reason: "quality_gate" }))
      .toBe(PRACTICE_ANSWER_REJECTED_MESSAGE);
    expect(getPracticeAnswerRejection({ accepted: false })).toBe(PRACTICE_ANSWER_REJECTED_MESSAGE);
  });

  it("still says 'no speech' when the server sent an empty transcript", () => {
    expect(getPracticeAnswerRejection({ status: "rejected", reason: "quality_gate", transcript: "  " }))
      .toBe(EMPTY_TRANSCRIPT_MESSAGE);
  });

  it("uses the language the server reported", () => {
    expect(getPracticeAnswerRejection({ status: "rejected", transcript: "I led the team.", language: "hi" }))
      .toBe(NON_ENGLISH_TRANSCRIPT_MESSAGE);
  });
});

describe("explicit rejection: language without transcript, transcript on the body", () => {
  it("a reported non-English language without a transcript is a language rejection", () => {
    expect(getPracticeAnswerRejection({ status: "rejected", language: "hi" })).toBe(NON_ENGLISH_TRANSCRIPT_MESSAGE);
  });

  it("an English language without a transcript gives the generic message, not 'no speech'", () => {
    expect(getPracticeAnswerRejection({ status: "rejected", language: "en" })).toBe(PRACTICE_ANSWER_REJECTED_MESSAGE);
  });

  it("uses the body's transcript when the rejection is declared in a nested envelope", () => {
    expect(getPracticeAnswerRejection({ transcript: "", error: { status: "rejected" } })).toBe(EMPTY_TRANSCRIPT_MESSAGE);
  });
});
