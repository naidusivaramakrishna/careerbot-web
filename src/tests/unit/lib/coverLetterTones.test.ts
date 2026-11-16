/**
 * The tones the cover-letter builder offers must be exactly the tones the AI layer accepts (careerbot-ai
 * src/services/cover_letter/schemas.py ToneLiteral). The AI layer answers 422 for any other value, and the backend
 * enum is kept in step with it, so a missing or extra tone here is a broken or dead choice for the user.
 */
import { describe, it, expect } from "vitest";
import { COVER_LETTER_TONES } from "@/lib/coverLetterTones";
import type { CoverLetterTone } from "@/types/coverLetter";

const AI_LAYER_TONES: CoverLetterTone[] = ["professional", "warm", "concise", "confident", "analytical"];

describe("COVER_LETTER_TONES", () => {
  it("offers exactly the five tones the AI layer accepts", () => {
    expect([...COVER_LETTER_TONES.map((tone) => tone.id)].sort()).toEqual([...AI_LAYER_TONES].sort());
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
