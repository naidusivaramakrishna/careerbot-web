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
import { render, waitFor } from "@testing-library/react";

const nav = vi.hoisted(() => ({ resumeId: "abc", pathname: "/builder/creation/abc", search: "" }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ resumeId: nav.resumeId }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  ResumeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  ScoreProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/modules/b2c/dashboard/DashboardContext", () => ({
  DashboardProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/app/_wiring/CollegeHeader", () => ({ default: () => null }));
// The account /api/auth/stream-token answers with (null: 401).
const account = vi.hoisted(() => ({ id: "user-A" as string | null }));
// When the account cannot be read, the access token is refreshed once (currentAccount); here the refresh fails.
vi.mock("@/modules/foundation/auth/authApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/foundation/auth/authApi")>()),
  refreshAccessToken: vi.fn(async () => { throw new Error("refresh rejected"); }),
}));

import BuilderCreationLayout from "@/app/(resume)/builder/creation/layout";
import { LAST_RESUME_PATH_KEY, recallResumePath } from "@/modules/candidate-features/ats/store/resumeNavMemory";

const openEditor = (resumeId: string, search = "") => {
  nav.resumeId = resumeId;
  nav.pathname = `/builder/creation/${encodeURIComponent(resumeId)}`;
  nav.search = search;
  window.history.replaceState({}, "", nav.pathname + search);
  return render(<BuilderCreationLayout><div>editor</div></BuilderCreationLayout>);
};

beforeEach(() => {
  account.id = "user-A";
  vi.stubGlobal("fetch", vi.fn(async () => (account.id === null
    ? { ok: false, status: 401, json: async () => ({}) }
    : { ok: true, json: async () => ({ user_id: account.id }) })));
  sessionStorage.clear();
  localStorage.clear();
});

describe("creation layout records the editor as the last resume page", () => {
  it("records the editor with the resume's source", async () => {
    openEditor("abc", "?source=enhanced");
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem(LAST_RESUME_PATH_KEY) as string)).toEqual({ account: "user-A", path: "/builder/creation/abc?source=enhanced" }));
  });

  it("records an editor opened without a query", async () => {
    openEditor("abc");
    await waitFor(() => expect(recallResumePath("user-A")).toBe("/builder/creation/abc"));
  });

  it("does not keep the ATS Fix button's one-time parameters", async () => {
    // atsReportModel.ts builds the Fix URL with these parameters
    openEditor("abc", "?source=enhanced&from_ats=true&open_section=skills");
    await waitFor(() => expect(recallResumePath("user-A")).toBe("/builder/creation/abc?source=enhanced"));
  });

  it("does not keep the cover letter's return_to", async () => {
    openEditor("abc", "?return_to=%2Fcover-letter%2Fnew");
    await waitFor(() => expect(recallResumePath("user-A")).toBe("/builder/creation/abc"));
  });

  it("follows a switch to another resume in the same layout", async () => {
    const view = openEditor("abc", "?source=enhanced");
    nav.resumeId = "def";
    nav.pathname = "/builder/creation/def";
    nav.search = "";
    window.history.replaceState({}, "", nav.pathname);
    view.rerender(<BuilderCreationLayout><div>editor</div></BuilderCreationLayout>);
    await waitFor(() => expect(recallResumePath("user-A")).toBe("/builder/creation/def"));
  });

  it("records the editor for the account signed in now only", async () => {
    account.id = null; // the account check fails: nothing is recorded
    openEditor("abc");
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBeNull();
    account.id = "user-B";
    openEditor("def", "?source=enhanced");
    await waitFor(() => expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).not.toBeNull());
    expect(recallResumePath("user-A")).toBeNull(); // not A's: dropped
    expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBeNull();
  });

  it("records the new source when only the query changes", async () => {
    const view = openEditor("abc");
    await waitFor(() => expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).not.toBeNull());
    nav.search = "?source=enhanced";
    window.history.replaceState({}, "", nav.pathname + nav.search);
    view.rerender(<BuilderCreationLayout><div>editor</div></BuilderCreationLayout>);
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem(LAST_RESUME_PATH_KEY) as string).path).toBe("/builder/creation/abc?source=enhanced"));
  });

  it("keeps the visit when the user leaves the editor before the account check answers", async () => {
    let answer: () => void = () => {};
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>((resolve) => {
      answer = () => resolve({ ok: true, json: async () => ({ user_id: "user-A" }) } as Response);
    }));
    const view = openEditor("abc", "?source=enhanced");
    view.unmount(); // e.g. to Job Match, which has another layout
    answer();
    await waitFor(() => expect(recallResumePath("user-A")).toBe("/builder/creation/abc?source=enhanced"));
  });

  it("a slower answer for an earlier resume never replaces the newer one", async () => {
    let answerFirst: () => void = () => {};
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>((resolve) => {
      answerFirst = () => resolve({ ok: true, json: async () => ({ user_id: "user-A" }) } as Response);
    }));
    const view = openEditor("abc");
    nav.resumeId = "def";
    nav.pathname = "/builder/creation/def";
    window.history.replaceState({}, "", nav.pathname);
    view.rerender(<BuilderCreationLayout><div>editor</div></BuilderCreationLayout>);
    await waitFor(() => expect(recallResumePath("user-A")).toBe("/builder/creation/def"));
    answerFirst();
    await new Promise((r) => setTimeout(r, 0));
    expect(recallResumePath("user-A")).toBe("/builder/creation/def");
  });
});
