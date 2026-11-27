/**
 * An editor Save confirms the manual fixes it satisfied. A failed confirmation used to be swallowed, so the
 * card stayed orange with no word why. Now each failure is reported, and one failure does not stop the others.
 */
import { describe, it, expect, vi } from "vitest";
import { confirmFailureNotice, confirmManualFixes } from "@/modules/candidate-features/resume-builder/creation/_utils/confirmManualFixes";

const item = (id: string, explicitlyTargeted = false) => ({ suggestion: { id }, value: `value of ${id}`, explicitlyTargeted });

describe("confirmManualFixes", () => {
  it("confirms every card in order and reports no failures", async () => {
    const apply = vi.fn().mockResolvedValue(undefined);

    const failures = await confirmManualFixes([item("a"), item("b")], { isStillPending: () => true, apply });

    expect(failures).toEqual([]);
    expect(apply.mock.calls.map(([call]) => call.suggestion.id)).toEqual(["a", "b"]);
  });

  it("reports a failure with the server's message and still confirms the next card", async () => {
    const apply = vi.fn()
      .mockRejectedValueOnce(new Error("This suggestion has more than one blank for a number."))
      .mockResolvedValueOnce(undefined);
    const onConfirmed = vi.fn();

    const failures = await confirmManualFixes([item("a"), item("b", true)], { isStillPending: () => true, apply, onConfirmed });

    expect(failures).toEqual(["This suggestion has more than one blank for a number."]);
    expect(apply).toHaveBeenCalledTimes(2);
    expect(onConfirmed).toHaveBeenCalledTimes(1);                       // only the card that was confirmed
    expect(onConfirmed.mock.calls[0][0].suggestion.id).toBe("b");
  });

  it("does not mark a failed card as confirmed", async () => {
    const onConfirmed = vi.fn();

    await confirmManualFixes([item("a", true)], {
      isStillPending: () => true, apply: () => Promise.reject(new Error("nope")), onConfirmed,
    });

    expect(onConfirmed).not.toHaveBeenCalled();
  });

  it("skips a card that is no longer the same pending card (its id was renumbered)", async () => {
    const apply = vi.fn().mockResolvedValue(undefined);

    await confirmManualFixes([item("a"), item("b")], { isStillPending: (s) => s.id !== "a", apply });

    expect(apply.mock.calls.map(([call]) => call.suggestion.id)).toEqual(["b"]);
  });

  it("falls back to a plain reason for an error without a message", async () => {
    const failures = await confirmManualFixes([item("a")], {
      isStillPending: () => true, apply: () => Promise.reject("boom"),
    });

    expect(failures).toEqual(["the server did not confirm it"]);
  });
});

describe("confirmManualFixes: one confirmation at a time per card and value", () => {
  const keyOf = ({ suggestion, value }: ReturnType<typeof item>) => `${suggestion.id}\u0000${value}`;

  it("does not send the same card with the same value again while the first is still on its way", async () => {
    // Saves made while the first answer is awaited (an expiry date typed next to the year) find the card still pending.
    const inFlight = new Set<string>();
    let finishFirst!: () => void;
    const apply = vi.fn()
      .mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve; }))
      .mockResolvedValue(undefined);
    const options = { isStillPending: () => true, apply, inFlight, keyOf };

    const first = confirmManualFixes([item("cert_0_year")], options);
    await confirmManualFixes([item("cert_0_year")], options);
    await confirmManualFixes([item("cert_0_year")], options);
    finishFirst();
    await first;

    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("does hold back a different value for the same card: the user changed the answer", async () => {
    const inFlight = new Set<string>();
    let finishFirst!: () => void;
    const apply = vi.fn()
      .mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve; }))
      .mockResolvedValue(undefined);
    const options = { isStillPending: () => true, apply, inFlight, keyOf };
    const changed = { ...item("cert_0_year"), value: "2025" };

    const first = confirmManualFixes([item("cert_0_year")], options);
    await confirmManualFixes([changed], options);
    finishFirst();
    await first;

    expect(apply).toHaveBeenCalledTimes(2);
  });

  it("allows the same confirmation again once the first one has finished, or failed", async () => {
    const inFlight = new Set<string>();
    const apply = vi.fn().mockRejectedValueOnce(new Error("busy")).mockResolvedValue(undefined);
    const options = { isStillPending: () => true, apply, inFlight, keyOf };

    await confirmManualFixes([item("cert_0_year")], options);
    await confirmManualFixes([item("cert_0_year")], options);

    expect(apply).toHaveBeenCalledTimes(2);
    expect(inFlight.size).toBe(0);
  });
});

describe("confirmFailureNotice", () => {
  it("is empty when nothing failed", () => {
    expect(confirmFailureNotice([])).toBe("");
  });

  it("says the data is saved and names the reason", () => {
    expect(confirmFailureNotice(["The year is not valid."]))
      .toBe("Your changes are saved, but a suggestion could not be updated: The year is not valid.");
  });

  it("counts several failures and shows the first reason", () => {
    expect(confirmFailureNotice(["first", "second"]))
      .toBe("Your changes are saved, but 2 suggestions could not be updated: first");
  });
});
