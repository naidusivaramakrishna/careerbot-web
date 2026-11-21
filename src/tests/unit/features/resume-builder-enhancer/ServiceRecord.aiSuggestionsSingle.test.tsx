/**
 * Service Record's Career Progression is a paragraph field, not a bullet list: each AI Writer pick is appended as raw
 * text. AISuggestions' "append" mode (the default) keeps the inline popup open for several picks and says
 * "N bullets added", which is right for the bullet sections and wrong here (the picks run together into one
 * paragraph). Service Record asks for the "single" mode, as it behaved before: one pick, then the popup closes.
 */
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import React from "react";

const seen = vi.hoisted(() => ({ props: [] as Array<Record<string, unknown>> }));

vi.mock("@/app/(resume)/builder/creation/_components/editor/AISuggestions", () => ({
  default: (props: Record<string, unknown>) => {
    seen.props.push(props);
    return null;
  },
}));
vi.mock("@/app/(resume)/builder/creation/_hooks/useAISuggestions", () => ({
  useAISuggestions: () => ({
    loadingIndex: null,
    suggestions: { 0: ["Promoted to Deputy Secretary in 2019", "Led the district revenue office"] },
    activePopup: 0,
    setActivePopup: vi.fn(),
    generateSuggestions: vi.fn(),
  }),
}));
vi.mock("@/app/(resume)/builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({ resumeData: { resume_id: "r1", serviceRecord: [] }, setResumeData: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }) }));
vi.mock("@/app/(resume)/builder/creation/_components/editor/SectionTipsPanel", () => ({ default: () => null }));
vi.mock("@/app/(resume)/builder/creation/_components/editor/MonthYearPicker", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/logger", () => ({ default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() } }));

import ServiceRecord from "@/app/(resume)/builder/creation/_components/editor/sections/ServiceRecord";

describe("Service Record AI Writer", () => {
  it("opens the suggestions in single mode (Career Progression is a paragraph, not bullets)", () => {
    render(<ServiceRecord />);
    expect(seen.props.length).toBeGreaterThan(0);
    expect(seen.props[seen.props.length - 1].selectionMode).toBe("single");
    expect(seen.props[seen.props.length - 1].options).toEqual([
      "Promoted to Deputy Secretary in 2019",
      "Led the district revenue office",
    ]);
  });
});
