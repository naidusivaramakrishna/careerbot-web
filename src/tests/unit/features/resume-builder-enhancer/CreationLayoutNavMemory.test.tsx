/**
 * The editor has no app sidebar, so builder/creation/layout.tsx records the editor itself as the last resume page
 * (resumeNavMemory.ts); the sidebar's Resume item reopens it later. This mounts the real layout, so a broken
 * recording effect fails here instead of only in the sidebar tests, which write the value themselves.
 *
 * Only the query that describes the resume is kept (source). The Fix button's one-time parameters (from_ats,
 * open_section) and the cover-letter return_to are not replayed when the user comes back from another feature.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const nav = vi.hoisted(() => ({ resumeId: "abc", pathname: "/builder/creation/abc", search: "" }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ resumeId: nav.resumeId }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/app/(resume)/builder/creation/_context/ResumeContext", () => ({
  ResumeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/app/(resume)/builder/creation/_context/ScoreContext", () => ({
  ScoreProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/contexts/DashboardContext", () => ({
  DashboardProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/layout/Header", () => ({ default: () => null }));

import BuilderCreationLayout from "@/app/(resume)/builder/creation/layout";
import { LAST_RESUME_PATH_KEY, recallResumePath } from "@/lib/resumeNavMemory";

const openEditor = (resumeId: string, search = "") => {
  nav.resumeId = resumeId;
  nav.pathname = `/builder/creation/${encodeURIComponent(resumeId)}`;
  nav.search = search;
  window.history.replaceState({}, "", nav.pathname + search);
  return render(<BuilderCreationLayout><div>editor</div></BuilderCreationLayout>);
};

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe("creation layout records the editor as the last resume page", () => {
  it("records the editor with the resume's source", () => {
    openEditor("abc", "?source=enhanced");
    expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBe("/builder/creation/abc?source=enhanced");
  });

  it("records an editor opened without a query", () => {
    openEditor("abc");
    expect(recallResumePath()).toBe("/builder/creation/abc");
  });

  it("does not keep the ATS Fix button's one-time parameters", () => {
    // atsReportModel.ts builds the Fix URL with these parameters
    openEditor("abc", "?source=enhanced&from_ats=true&open_section=skills");
    expect(recallResumePath()).toBe("/builder/creation/abc?source=enhanced");
  });

  it("does not keep the cover letter's return_to", () => {
    openEditor("abc", "?return_to=%2Fcover-letter%2Fnew");
    expect(recallResumePath()).toBe("/builder/creation/abc");
  });

  it("follows a switch to another resume in the same layout", () => {
    const view = openEditor("abc", "?source=enhanced");
    nav.resumeId = "def";
    nav.pathname = "/builder/creation/def";
    nav.search = "";
    window.history.replaceState({}, "", nav.pathname);
    view.rerender(<BuilderCreationLayout><div>editor</div></BuilderCreationLayout>);
    expect(recallResumePath()).toBe("/builder/creation/def");
  });
});
