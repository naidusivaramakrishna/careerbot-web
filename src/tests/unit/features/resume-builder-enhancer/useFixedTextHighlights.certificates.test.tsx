/**
 * Adding a year to ONE certificate must paint only that year green, never every certificate.
 *
 * Reported: "i have just added year but all certifications highlighting". A server re-sync can hand the preview a
 * render where the certificate list is momentarily empty. The hook took that render as the new "before", so once the
 * data came back every certificate name looked newly written and all of them turned green.
 */
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { resetFixedTextBaselines, useFixedTextHighlights } from "@/modules/candidate-features/resume-builder/creation/_hooks/useFixedTextHighlights";

const NAMES = [
  "Joy of computing Using Python - NPTEL",
  "Java (Basic) - Hacker Rank",
  "Java Programming - Great Learning",
  "Azure Fundamentals (AZ-900) - Microsoft",
];

const certs = (years: Record<number, string> = {}) =>
  NAMES.map((name, i) => ({ id: `c${i}`, name, issuer: "", issueDate: years[i] ?? "", expiryDate: "" }));
const resume = (years?: Record<number, string>) => ({ personalInfo: { fullname: "Avery" }, certifications: certs(years) });
const EMPTY_LIST = { personalInfo: { fullname: "Avery" }, certifications: [] };

const card = (status: "pending" | "fixed", id = "cert_0_year") => ({
  id, section: "Certifications", message: `"${NAMES[0]}" has no year.`, fix_type: "manual" as const, status,
});

function session(resumeKey: string) {
  let props: { d: unknown; s: ReturnType<typeof card>[] } = { d: resume(), s: [card("pending")] };
  const view = renderHook((p: typeof props) => useFixedTextHighlights(resumeKey, p.d, p.s as never, () => false, true), { initialProps: props });
  return {
    step(data: unknown, status: "pending" | "fixed") {
      props = { d: data, s: [card(status)] };
      view.rerender(props);
      return view.result.current.map((unit) => unit.text);
    },
    now: () => view.result.current.map((unit) => unit.text),
  };
}

beforeEach(() => resetFixedTextBaselines());
afterEach(() => resetFixedTextBaselines());

describe("a year added to one certificate", () => {
  it("paints only that year", () => {
    const s = session("cert-1");
    expect(s.now()).toEqual([]);

    s.step(resume({ 0: "2024" }), "pending");
    expect(s.step(resume({ 0: "2024" }), "fixed")).toEqual(["2024"]);
  });

  it("still paints only the year after a render that dropped the whole certificate list", () => {
    const s = session("cert-2");
    s.step(resume({ 0: "2024" }), "pending");
    expect(s.step(resume({ 0: "2024" }), "fixed")).toEqual(["2024"]);

    s.step(EMPTY_LIST, "pending");                                    // a re-sync: nothing in the list for one render
    const after = s.step(resume({ 0: "2024" }), "fixed");

    expect(after).toEqual(["2024"]);
    for (const name of NAMES) expect(after).not.toContain(name);
  });

  it("does not paint every certificate when the list drops out just before the card turns fixed", () => {
    const s = session("cert-3");
    s.step(resume(), "pending");
    s.step(EMPTY_LIST, "pending");                                    // dropped while the card is still pending

    const after = s.step(resume({ 0: "2024" }), "fixed");

    expect(after).toEqual(["2024"]);
  });
});

describe("an automatic fix that lands after a render that dropped the list", () => {
  it("paints only what the fix wrote, not every certificate", () => {
    resetFixedTextBaselines();
    const auto = (status: "pending" | "fixed") => [{ ...card(status), fix_type: "auto" as const }];
    let props: { d: unknown; s: ReturnType<typeof auto> } = { d: resume(), s: auto("pending") };
    const view = renderHook((p: typeof props) => useFixedTextHighlights("cert-auto", p.d, p.s as never, () => false, true), { initialProps: props });
    const step = (data: unknown, status: "pending" | "fixed") => {
      props = { d: data, s: auto(status) };
      view.rerender(props);
      return view.result.current.map((unit) => unit.text);
    };

    step(EMPTY_LIST, "pending");                                      // the last pending render before the fix is the thin one

    expect(step(resume({ 0: "2024" }), "fixed")).toEqual(["2024"]);
  });
});

describe("a year finished after the card was confirmed", () => {
  it("moves the highlight to the finished year", () => {
    const s = session("cert-4");
    s.step(resume({ 0: "202" }), "pending");
    expect(s.step(resume({ 0: "202" }), "fixed")).toEqual(["202"]);

    expect(s.step(resume({ 0: "2024" }), "fixed")).toEqual(["2024"]);
  });

  it("does not claim a certificate the user adds later", () => {
    const s = session("cert-5");
    s.step(resume({ 0: "2024" }), "pending");
    s.step(resume({ 0: "2024" }), "fixed");

    const withNew = { personalInfo: { fullname: "Avery" }, certifications: [...certs({ 0: "2024" }), { id: "c9", name: "Brand new certificate name", issuer: "", issueDate: "", expiryDate: "" }] };

    expect(s.step(withNew, "fixed")).toEqual(["2024"]);
  });
});

describe("Undo of the year", () => {
  it("highlights nothing once the year is cleared, and only the new year when it is fixed again", () => {
    const s = session("cert-6");
    s.step(resume({ 0: "2024" }), "pending");
    expect(s.step(resume({ 0: "2024" }), "fixed")).toEqual(["2024"]);

    expect(s.step(resume(), "pending")).toEqual([]);                  // Undo: the year is gone from the resume
    s.step(resume({ 0: "2025" }), "pending");
    expect(s.step(resume({ 0: "2025" }), "fixed")).toEqual(["2025"]);
  });
});
