/**
 * AB#3248, provider level: the section order of the resume on screen.
 *
 * creation/layout.tsx keeps ONE ResumeProvider across /builder/creation/A -> /builder/creation/B, so everything the
 * provider does with the order has to follow the resume id it is given NOW, not the one it was first mounted with:
 *  - the 500 ms poller used to keep the first resume's id and re-applied A's order to B every second;
 *  - the resume loader used to save the in-memory order as the resume's own order on every load, freezing it.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

const DEFAULT_ORDER = vi.hoisted(() => ["Personal Info", "Professional Summary", "Skills", "Certifications"]);
const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));

vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } },
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({
  getSectionOrder: vi.fn(() => DEFAULT_ORDER),
}));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";
import {
  peekSectionOrder,
  peekSectionOrderSeed,
  saveSectionOrder,
  sectionOrderKey,
  peekRemovedSections,
  sectionDataFingerprint,
  seedSectionOrder,
  setSectionRemoved,
} from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const EMAIL = "user@example.com";

type Ctx = ReturnType<typeof useResume>;
let latest: Ctx;
let seen: string[] = [];

const Consumer = () => {
  latest = useResume();
  seen.push(latest.sectionOrder.join("|"));
  return (
    <div>
      <p>Loading: {String(latest.isLoadingResume)}</p>
      <p>Resume: {latest.resumeId ?? "none"}</p>
      <p>Order: {latest.sectionOrder.join("|")}</p>
    </div>
  );
};

const Harness = ({ resumeId }: { resumeId: string }) => (
  <ResumeProvider resumeId={resumeId}>
    <Consumer />
  </ResumeProvider>
);

const baseResume = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  personalInfo: { fullname: "Ada", email: "ada@example.com", phone: "+911234567890", location: "Pune" },
  professionalSummary: { summary: "Engineer", targetRole: "Dev" },
  education: [], workExperience: [], projects: [], skills: [],
  certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], customSections: [],
  ...extra,
});

const resumes: Record<string, ReturnType<typeof baseResume>> = {};
const mockGetResume = vi.mocked(getResumeById);

const orderText = () => screen.getByText(/^Order:/).textContent!.replace("Order: ", "");
const loaded = () => waitFor(() => expect(screen.getByText("Loading: false")).toBeInTheDocument());
const setItemCalls = (key: string) =>
  (window.localStorage.setItem as ReturnType<typeof vi.fn>).mock.calls.filter(([k]) => k === key);
const pause = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.localStorage.setItem("userEmail", EMAIL);
  seen = [];
  for (const k of Object.keys(resumes)) delete resumes[k];
  mockGetResume.mockImplementation(async (id: string) => resumes[id] as never);
});

describe("the section-order poller follows the resume id the provider has now (finding 1)", () => {
  it("B keeps its own order after the provider switches from A to B, and A's is never shown in B", async () => {
    const orderA = ["Personal Info", "Skills", "Achievements"];
    const orderB = ["Personal Info", "Skills", "Education"];
    resumes.A = baseResume("A", { achievements: [{ id: "a1", title: "Won" }] });
    resumes.B = baseResume("B");
    saveSectionOrder(EMAIL, "A", orderA);
    saveSectionOrder(EMAIL, "B", orderB);

    const { rerender } = render(<Harness resumeId="A" />);
    await loaded();
    expect(orderText()).toBe(orderA.join("|"));

    seen = [];
    rerender(<Harness resumeId="B" />);
    await waitFor(() => expect(orderText()).toBe(orderB.join("|")));
    await pause(2300);                                   // two or three poller ticks

    expect(orderText()).toBe(orderB.join("|"));
    expect(seen).not.toContain(orderA.join("|"));
  }, 60000);

  it("A, then B, then A again in one mounted provider: A's deleted section stays deleted", async () => {
    resumes.A = baseResume("A");
    resumes.B = baseResume("B");
    saveSectionOrder(EMAIL, "A", ["Personal Info", "Skills", "Achievements"]);
    saveSectionOrder(EMAIL, "B", ["Personal Info", "Skills"]);

    const { rerender } = render(<Harness resumeId="A" />);
    await loaded();
    // Achievements is deleted in A (what ResumeSide does: update memory and this resume's saved order).
    const withoutAchievements = ["Personal Info", "Skills"];
    act(() => { latest.setSectionOrder(withoutAchievements); });
    saveSectionOrder(EMAIL, "A", withoutAchievements);

    rerender(<Harness resumeId="B" />);
    await waitFor(() => expect(latest.resumeId).toBe("B"));
    await loaded();
    // B is edited: Achievements is added to B.
    const bWithAchievements = ["Personal Info", "Skills", "Achievements"];
    act(() => { latest.setSectionOrder(bWithAchievements); });
    saveSectionOrder(EMAIL, "B", bWithAchievements);
    await pause(1300);
    expect(orderText()).toBe(bWithAchievements.join("|"));

    rerender(<Harness resumeId="A" />);
    await waitFor(() => expect(latest.resumeId).toBe("A"));
    await loaded();
    await pause(2300);

    expect(orderText()).toBe(withoutAchievements.join("|"));
    expect(peekSectionOrder(EMAIL, "A")).toEqual(withoutAchievements);
    expect(peekSectionOrder(EMAIL, "B")).toEqual(bWithAchievements);
  }, 60000);

  it("a pending template seed goes to the resume that claims it first, never to another resume", async () => {
    const seed = ["Personal Info", "Professional Summary", "Languages"];
    resumes.A = baseResume("A");
    resumes.B = baseResume("B");
    seedSectionOrder(EMAIL, seed);

    const { rerender } = render(<Harness resumeId="A" />);
    await loaded();
    expect(peekSectionOrder(EMAIL, "A")).toEqual(seed);

    rerender(<Harness resumeId="B" />);
    await waitFor(() => expect(latest.resumeId).toBe("B"));
    await loaded();
    await pause(2300);

    expect(peekSectionOrder(EMAIL, "B")).toBeNull();
    expect(orderText()).toBe(DEFAULT_ORDER.join("|"));
    expect(peekSectionOrderSeed(EMAIL)).toBeNull();
  }, 60000);
});

describe("loading a resume does not freeze its order (finding 2)", () => {
  it("a resume with no own order and a populated section the default already lists keeps no own order", async () => {
    resumes.R = baseResume("R", { certifications: [{ id: "c1", name: "AWS" }] });   // Certifications is in the default

    render(<Harness resumeId="R" />);
    await loaded();
    await pause(100);

    expect(orderText()).toBe(DEFAULT_ORDER.join("|"));
    expect(peekSectionOrder(EMAIL, "R")).toBeNull();
    expect(setItemCalls(sectionOrderKey(EMAIL, "R"))).toHaveLength(0);
  });

  it("an own order is not rewritten when nothing was added to it", async () => {
    const own = ["Personal Info", "Certifications"];
    resumes.R = baseResume("R", { certifications: [{ id: "c1", name: "AWS" }] });
    saveSectionOrder(EMAIL, "R", own);
    (window.localStorage.setItem as ReturnType<typeof vi.fn>).mockClear();

    render(<Harness resumeId="R" />);
    await loaded();
    await pause(100);

    expect(orderText()).toBe(own.join("|"));
    expect(setItemCalls(sectionOrderKey(EMAIL, "R"))).toHaveLength(0);
  });

  it("a populated section the order does not list is added, and that is saved as the resume's own order", async () => {
    resumes.R = baseResume("R", { languages: [{ id: "l1", name: "English", proficiency: "Fluent" }] });

    render(<Harness resumeId="R" />);
    await loaded();

    const expected = [...DEFAULT_ORDER, "Languages"];
    await waitFor(() => expect(orderText()).toBe(expected.join("|")));
    expect(peekSectionOrder(EMAIL, "R")).toEqual(expected);
  });

  it("a section deleted from an own order does not come back on load when its data is gone", async () => {
    resumes.R = baseResume("R");                                                      // no achievements any more
    saveSectionOrder(EMAIL, "R", ["Personal Info", "Skills"]);

    render(<Harness resumeId="R" />);
    await loaded();
    await pause(100);

    expect(orderText()).toBe("Personal Info|Skills");
  });

  it("a populated section the user removed by hand does not come back on load (the data is still saved)", async () => {
    const languages = [{ id: "l1", name: "English", proficiency: "Fluent" }];
    resumes.R = baseResume("R", { languages });
    saveSectionOrder(EMAIL, "R", ["Personal Info", "Skills"]);
    setSectionRemoved(EMAIL, "R", "Languages", sectionDataFingerprint(languages));

    render(<Harness resumeId="R" />);
    await loaded();
    await pause(100);

    expect(orderText()).toBe("Personal Info|Skills");
    expect(peekSectionOrder(EMAIL, "R")).toEqual(["Personal Info", "Skills"]);
  });

  it("a removed section comes back on load when it holds other entries than when it was removed (e.g. a fix added one)", async () => {
    const before = [{ id: "l1", name: "English", proficiency: "Fluent" }];
    resumes.R = baseResume("R", { languages: [...before, { id: "l2", name: "Hindi", proficiency: "Native" }] });
    saveSectionOrder(EMAIL, "R", ["Personal Info", "Skills"]);
    setSectionRemoved(EMAIL, "R", "Languages", sectionDataFingerprint(before));

    render(<Harness resumeId="R" />);
    await loaded();

    await waitFor(() => expect(orderText()).toBe("Personal Info|Skills|Languages"));
    expect(peekRemovedSections(EMAIL, "R")).toEqual({});
  });

  it("a populated section a template order merely leaves out still comes back on load", async () => {
    resumes.R = baseResume("R", { languages: [{ id: "l1", name: "English", proficiency: "Fluent" }] });
    saveSectionOrder(EMAIL, "R", ["Personal Info", "Skills"]);
    setSectionRemoved(EMAIL, "OTHER", "Languages", sectionDataFingerprint([{ id: "l1", name: "English", proficiency: "Fluent" }]));                            // another resume's removal

    render(<Harness resumeId="R" />);
    await loaded();

    await waitFor(() => expect(orderText()).toBe("Personal Info|Skills|Languages"));
  });

  it("a resume with no own order claims the pending template seed on load, once", async () => {
    const seed = ["Personal Info", "Professional Summary", "Languages"];
    resumes.R = baseResume("R");
    seedSectionOrder(EMAIL, seed);

    render(<Harness resumeId="R" />);
    await loaded();

    await waitFor(() => expect(peekSectionOrder(EMAIL, "R")).toEqual(seed));
    expect(orderText()).toBe(seed.join("|"));
    expect(peekSectionOrderSeed(EMAIL)).toBeNull();
  });

  it("a slow load of A that finishes after the switch to B does not touch B's order", async () => {
    let releaseA: (value: unknown) => void = () => undefined;
    resumes.B = baseResume("B");
    saveSectionOrder(EMAIL, "B", ["Personal Info", "Education"]);
    mockGetResume.mockImplementation((id: string) =>
      id === "A" ? new Promise((resolve) => { releaseA = resolve; }) as never : Promise.resolve(resumes[id] as never));

    const { rerender } = render(<Harness resumeId="A" />);
    rerender(<Harness resumeId="B" />);
    await waitFor(() => expect(latest.resumeId).toBe("B"));
    await loaded();
    await act(async () => { releaseA(baseResume("A", { languages: [{ id: "l1", name: "English", proficiency: "Fluent" }] })); });
    await pause(100);

    expect(peekSectionOrder(EMAIL, "B")).toEqual(["Personal Info", "Education"]);
    expect(peekSectionOrder(EMAIL, "A")).toBeNull();
    expect(orderText()).toBe("Personal Info|Education");
  }, 60000);
});
