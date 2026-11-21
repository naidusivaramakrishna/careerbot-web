"use client";

// Staff/testers only: choose the classic (Simli) interviewer or the new own 2D avatar (beta).
// Renders nothing for everyone else, so students see the room-check page exactly as before.
import { useEffect, useState } from "react";
import { AvatarChoice, clearAvatarChoices, fetchOwnAvatarEligibilityState, getAvatarChoice, setAvatarChoice, setSessionAvatarChoice } from "../_lib/ownAvatar";

const OPTIONS: ReadonlyArray<readonly [AvatarChoice, string, string]> = [
  ["classic", "Classic avatar", "Current interviewer video"],
  ["own2d", "New avatar (beta)", "Our own avatar, testers only"],
];

export function OwnAvatarChoice() {
  const [eligible, setEligible] = useState(false);
  const [choice, setChoice] = useState<AvatarChoice>("classic");

  useEffect(() => {
    let alive = true;
    // Until the server confirms a tester, the next interview is classic.
    setSessionAvatarChoice(null);
    fetchOwnAvatarEligibilityState().then((state) => {
      if (!alive) return;
      // Forget saved choices only on a clear "not a tester"; a failed check just hides the choice.
      if (state === "not-eligible") { clearAvatarChoices(); return; }
      if (state !== "eligible") return;
      const saved = getAvatarChoice();
      setChoice(saved);
      setSessionAvatarChoice(saved);
      setEligible(true);
    });
    return () => { alive = false; };
  }, []);

  if (!eligible) return null;
  const pick = (value: AvatarChoice) => { setChoice(value); setAvatarChoice(value); setSessionAvatarChoice(value); };
  return (
    <fieldset className="mi-avatar-choice" aria-label="Interviewer avatar (testers only)" style={{ border: 0, margin: "12px 0", padding: 0 }}>
      <legend className="mi-caption" style={{ marginBottom: 6 }}>Interviewer avatar (testers only)</legend>
      <div className="mi-type-grid">
        {OPTIONS.map(([value, label, hint]) => (
          <button type="button" key={value} aria-pressed={choice === value} onClick={() => pick(value)} className={choice === value ? "is-active" : ""}>
            <span>{label}</span>
            <small>{hint}</small>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
