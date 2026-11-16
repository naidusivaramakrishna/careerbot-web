/**
 * The tones the cover-letter builder offers should be exactly the tones the AI layer accepts (careerbot-ai
 * src/services/cover_letter/schemas.py ToneLiteral). The AI layer answers 422 for any other value, so a missing or
 * extra tone here is a broken or dead choice for the user.
 *
 * This repo cannot read that enum. What these tests can hold is the list recorded here: the card list, the
 * CoverLetterTone type and the tones seen in responses captured from the live API (integration/coverLetter/
 * contract.spec.ts) must agree with each other. If the AI layer changes ToneLiteral, update RECORDED_AI_LAYER_TONES
 * with it; the careerbot-api test TestToneContractParity is the check that compares against the AI layer itself.
 */
import { afterEach, describe, it, expect, vi } from "vitest";
import {
  availableCoverLetterTones,
  COVER_LETTER_TONES,
  newTonesEnabled,
  refusedGatedTone,
} from "@/lib/coverLetterTones";
import type { CoverLetterTone } from "@/types/coverLetter";

// Typed as Record so that adding a tone to the CoverLetterTone type fails the type check here until it is listed.
const RECORDED_TONE_TYPE: Record<CoverLetterTone, true> = {
  professional: true,
  warm: true,
  concise: true,
  confident: true,
  analytical: true,
};
const RECORDED_AI_LAYER_TONES = Object.keys(RECORDED_TONE_TYPE) as CoverLetterTone[];

describe("COVER_LETTER_TONES", () => {
  it("lists the same five tones as the CoverLetterTone type and the tones recorded from the AI layer", () => {
    expect([...COVER_LETTER_TONES.map((tone) => tone.id)].sort()).toEqual([...RECORDED_AI_LAYER_TONES].sort());
  });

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
