/**
 * PR #682 review: the region presentation rules that had no test. Covers the personal_details section
 * skip, the region sent with an imported resume, and the India-only PERSONAL DETAILS block in Template3.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";

const { mockPost, mockPatch } = vi.hoisted(() => ({ mockPost: vi.fn(), mockPatch: vi.fn() }));
vi.mock("@/modules/foundation/http/doors/http", () => ({
  httpClient: { post: (...a: unknown[]) => mockPost(...a), patch: (...a: unknown[]) => mockPatch(...a) },
}));

import { createResumeFromParsed } from "@/modules/candidate-features/resume-core/resumeApi";
import { getSectionOrderFromTemplate } from "@/modules/candidate-features/resume-builder/templates/_utils/domainSectionOrder";
import Template3 from "@/modules/candidate-features/resume-builder/templates/Template3";

beforeEach(() => {
  mockPost.mockReset().mockResolvedValue({ data: { id: "r9" } });
  mockPatch.mockReset().mockResolvedValue({ data: {} });
  window.localStorage.clear();
});

describe("getSectionOrderFromTemplate", () => {
  it("lists Personal Info once, because personal_details is not a separate section", () => {
    const order = getSectionOrderFromTemplate({
      personalInfo: { enabled: true, order: 1 },
      professional_experience: { enabled: true, order: 2 },
      personal_details: { enabled: true, order: 8 },
    });
    expect(order.filter((s) => s === "Personal Info")).toHaveLength(1);
    expect(order).not.toContain("PERSONAL DETAILS");
  });
});

describe("createResumeFromParsed", () => {
  it("sends the picked region in the PATCH step", async () => {
    window.localStorage.setItem("resume_region", "uk");
    await createResumeFromParsed({ personalInfo: { fullname: "A" } });
    expect(mockPatch).toHaveBeenCalledWith("/resumes/r9", expect.objectContaining({ region: "uk" }));
  });

  it("falls back to the phone's country code when no region was picked", async () => {
    await createResumeFromParsed({ personalInfo: { phone: "+15551234567" } });
    expect(mockPatch).toHaveBeenCalledWith("/resumes/r9", expect.objectContaining({ region: "us" }));
  });
});

describe("Template3 PERSONAL DETAILS block", () => {
  // Template3 reads many optional lists; missing ones are empty, and the personal block has a date of birth.
  const data = new Proxy<Record<string, unknown>>(
    { personalInfo: { fullname: "Test User", email: "t@example.com", dateOfBirth: "01/01/1990", fathersName: "Father" } },
    { get: (target, key: string) => (key in target ? target[key] : []) },
  );
  const style = new Proxy<Record<string, unknown>>({}, { get: (_t, key: string) => (key.endsWith("Size") || key.endsWith("Spacing") ? 11 : "#000000") });

  it("shows the block for India", () => {
    render(<Template3 data={data as never} style={style as never} region="india" sectionOrder={["Personal Info", "Declaration"]} />);
    expect(screen.queryByText("PERSONAL DETAILS")).not.toBeNull();
  });

  it("hides the block for US and UK", () => {
    const { unmount } = render(<Template3 data={data as never} style={style as never} region="us" sectionOrder={["Personal Info"]} />);
    expect(screen.queryByText("PERSONAL DETAILS")).toBeNull();
    unmount();
    render(<Template3 data={data as never} style={style as never} region="uk" sectionOrder={["Personal Info"]} />);
    expect(screen.queryByText("PERSONAL DETAILS")).toBeNull();
  });
});
