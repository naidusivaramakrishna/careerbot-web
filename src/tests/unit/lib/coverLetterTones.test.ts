/**
 * The tones the cover-letter builder offers must be exactly the tones the AI layer accepts (careerbot-ai
 * src/services/cover_letter/schemas.py ToneLiteral), and the backend must list the same ones. The AI layer answers 422
 * for any other value, so a missing or extra tone here is a broken or dead choice for the user.
 *
 * The tests compare the tone cards and the CoverLetterTone type with tone_contract.json, a fixture that
 * scripts/capture_cover_letter_tone_contract.py writes from the two services' own ToneLiteral definitions. That is a
 * capture, like the other contract fixtures: it is as current as the day it was taken. When either service changes its
 * tones, run the script again; this suite then fails until the cards and the type follow. Nothing here can notice a
 * service changing on its own, and the careerbot-api test TestToneContractParity guards the backend against the AI layer.
 */
import { afterEach, describe, it, expect, vi } from "vitest";
import {
  availableCoverLetterTones,
  COVER_LETTER_TONES,
  newTonesEnabled,
  refusedGatedTone,
} from "@/modules/b2c/cover-letter/coverLetterTones";
import type { CoverLetterTone } from "@/modules/b2c/cover-letter/types/coverLetter";
import toneContract from "@/tests/mocks/coverLetter/fixtures/tone_contract.json";

// Typed as Record so that adding a tone to the CoverLetterTone type fails the type check here until it is listed.
const TONE_TYPE_MEMBERS: Record<CoverLetterTone, true> = {
  professional: true,
  warm: true,
  concise: true,
  confident: true,
  analytical: true,
};
const sorted = (values: readonly string[]) => [...values].sort();

describe("the tone cards against the captured service contract", () => {
  it("offers exactly the tones the AI layer's ToneLiteral lists", () => {
    expect(sorted(COVER_LETTER_TONES.map((tone) => tone.id))).toEqual(sorted(toneContract.ai_layer.tones));
  });

  it("is backed by a backend that lists the same tones as the AI layer", () => {
    expect(sorted(toneContract.backend.tones)).toEqual(sorted(toneContract.ai_layer.tones));
  });

  it("matches the CoverLetterTone type", () => {
    expect(sorted(Object.keys(TONE_TYPE_MEMBERS))).toEqual(sorted(toneContract.ai_layer.tones));
  });

  it("was captured from clean checkouts, so the fixture shows what the services really contain", () => {
    expect(toneContract.ai_layer.file_has_uncommitted_changes).toBe(false);
    expect(toneContract.backend.file_has_uncommitted_changes).toBe(false);
  });
});

describe("COVER_LETTER_TONES", () => {
  it("lists Professional first, so it stays the default choice", () => {
    expect(COVER_LETTER_TONES[0].id).toBe("professional");
  });

  it("keeps the three original tones as they were", () => {
    const byId = Object.fromEntries(COVER_LETTER_TONES.map((tone) => [tone.id, tone]));
    expect(byId.professional).toMatchObject({ label: "Professional", helper: "Balanced and recruiter-friendly" });
    expect(byId.concise).toMatchObject({ label: "Concise", helper: "Shorter, sharper paragraphs" });
    expect(byId.warm).toMatchObject({ label: "Warm", helper: "Human but still polished" });
  });

  it("gives the new tones a label and a helper line", () => {
    const byId = Object.fromEntries(COVER_LETTER_TONES.map((tone) => [tone.id, tone]));
    expect(byId.confident.label).toBe("Confident");
    expect(byId.analytical.label).toBe("Analytical");
    for (const id of ["confident", "analytical"]) {
      expect(byId[id].helper.trim().length).toBeGreaterThan(0);
    }
  });

  it("has no duplicate ids, and every entry has copy to show", () => {
    const ids = COVER_LETTER_TONES.map((tone) => tone.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const tone of COVER_LETTER_TONES) {
      expect(tone.label.trim()).not.toBe("");
      expect(tone.helper.trim()).not.toBe("");
    }
  });
});

describe("the release flag for the new tones", () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  const ids = () => availableCoverLetterTones().map((tone) => tone.id);

  it("marks exactly Confident and Analytical as needing the backend release", () => {
    expect(COVER_LETTER_TONES.filter((tone) => tone.gated).map((tone) => tone.id)).toEqual(["confident", "analytical"]);
  });

  it("offers only the three original tones while the flag is not set", () => {
    vi.stubEnv("NEXT_PUBLIC_COVER_LETTER_NEW_TONES", "");
    expect(newTonesEnabled()).toBe(false);
    expect(ids()).toEqual(["professional", "concise", "warm"]);
  });

  it.each(["false", "TRUE", "1", "yes", " true"])("keeps them hidden for the value %j", (value) => {
    vi.stubEnv("NEXT_PUBLIC_COVER_LETTER_NEW_TONES", value);
    expect(ids()).toEqual(["professional", "concise", "warm"]);
  });

  it("offers all five, in card order, when the flag is true", () => {
    vi.stubEnv("NEXT_PUBLIC_COVER_LETTER_NEW_TONES", "true");
    expect(ids()).toEqual(["professional", "concise", "warm", "confident", "analytical"]);
  });
});

describe("refusedGatedTone", () => {
  const about = (field: string) => [{ field }];

  it("names the gated tone when the 422 is about the tone field", () => {
    expect(refusedGatedTone("analytical", about("options.tone"))?.label).toBe("Analytical");
    expect(refusedGatedTone("confident", about("tone"))?.label).toBe("Confident");
    expect(refusedGatedTone("confident", [{ field: "options.word_count" }, { field: "options.tone" }])?.id).toBe("confident");
  });

  it("returns nothing when the refused field is another one", () => {
    expect(refusedGatedTone("analytical", about("options.candidate_note"))).toBeUndefined();
    expect(refusedGatedTone("analytical", about("options.tonezone"))).toBeUndefined();
    expect(refusedGatedTone("analytical", about("tone_of_voice"))).toBeUndefined();
  });

  it("returns nothing when there are no field errors", () => {
    expect(refusedGatedTone("analytical", undefined)).toBeUndefined();
    expect(refusedGatedTone("analytical", [])).toBeUndefined();
  });

  it("never blames a tone that every backend already accepted", () => {
    for (const id of ["professional", "concise", "warm"] as const) {
      expect(refusedGatedTone(id, about("options.tone"))).toBeUndefined();
    }
  });
});
