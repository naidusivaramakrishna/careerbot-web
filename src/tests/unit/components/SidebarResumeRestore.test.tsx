/**
 * Coming back to ATS Scan / Resume from another feature must land on what the user was looking at
 * (the scan breakdown, the last resume page), the way Job Match restores its results; not on an
 * empty upload page. "Scan another" and sign-out are the ways back to the start.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const nav = vi.hoisted(() => ({ pathname: "/dashboard", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push }),
  usePathname: () => nav.pathname,
}));
vi.mock("@/api/resumeApi", () => ({ getAllResumesUnified: vi.fn(), getAllResumes: vi.fn() }));
vi.mock("@/api/enhancerApi", () => ({ getEnhancementHistory: vi.fn() }));
vi.mock("@/contexts/DashboardContext", () => ({ useDashboard: () => ({ data: null }) }));
vi.mock("@/hooks/useCollegeMembership", () => ({ useHasCollegeMembership: () => false, useStudentCollege: () => null }));
// `server`: the account the cookies sign in now, as /api/auth/stream-token answers (null: 401).
const account = vi.hoisted(() => ({ server: "user-A" as string | null }));

import Sidebar from "@/components/layout/Sidebar";
import { getAllResumesUnified } from "@/api/resumeApi";
import {
  LAST_ATS_PATH_KEY,
  LAST_RESUME_PATH_KEY,
  RESUME_NAV_MEMORY_KEYS,
  fetchSignedInUserId,
  recallResumePath,
  rememberAtsPath,
  rememberResumePath,
  resolveAtsEntryPath,
} from "@/lib/resumeNavMemory";

const A = "user-A";
const B = "user-B";
/** What the module stores for `path` recorded by `owner`. */
const entry = (path: string, owner: string = A) => JSON.stringify({ account: owner, path });
/** The path stored under `key` (for assertions), or null. */
const storedPath = (key: string) => {
  const raw = sessionStorage.getItem(key);
  return raw === null ? null : (JSON.parse(raw) as { path: string }).path;
};

const scan = (resumeId: string) => JSON.stringify({ resume_id: resumeId, finalWeightedScore: 72 });

const renderSidebarAt = (pathname: string, search = "") => {
  nav.pathname = pathname;
  window.history.replaceState({}, "", pathname + search);
  render(<Sidebar />);
};

const click = (label: string) => {
  // The collapsed sidebar shows only icons: open it to reach the labels.
  if (!screen.queryByText(label)) fireEvent(window, new Event("toggle-sidebar"));
  fireEvent.click(screen.getByText(label).closest("button") as HTMLButtonElement);
};

beforeEach(() => {
  account.server = A;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url !== "/api/auth/stream-token") throw new Error(`unexpected fetch ${url}`);
    return account.server === null
      ? { ok: false, json: async () => ({ error: "Not authenticated" }) }
      : { ok: true, json: async () => ({ user_id: account.server }) };
  }));
  nav.push.mockClear();
  vi.mocked(getAllResumesUnified).mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

describe("ATS Scan returns to the breakdown the user was on", () => {
  it("records the report page while the user is on it", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    renderSidebarAt("/atslogin/report", "?resume_id=r1");
    await waitFor(() => expect(storedPath(LAST_ATS_PATH_KEY)).toBe("/atslogin/report?resume_id=r1"));
  });

  it("opens the stored breakdown instead of the upload page", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1"));
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin/report?resume_id=r1"));
  });

  it("opens the upload page when the user chose to scan another resume", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    const report = render(<Sidebar />);
    nav.pathname = "/atslogin/report";
    window.history.replaceState({}, "", "/atslogin/report?resume_id=r1");
    report.rerender(<Sidebar />);
    await waitFor(() => expect(storedPath(LAST_ATS_PATH_KEY)).toBe("/atslogin/report?resume_id=r1"));
    // "Scan another" -> the upload page; the sidebar records it over the report
    nav.pathname = "/atslogin";
    window.history.replaceState({}, "", "/atslogin");
    report.rerender(<Sidebar />);
    await waitFor(() => expect(storedPath(LAST_ATS_PATH_KEY)).toBe("/atslogin"));
    report.unmount();
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin"));
  });

  it("opens the upload page when the user never scanned", async () => {
    renderSidebarAt("/dashboard");
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin"));
  });
});

describe("resolveAtsEntryPath", () => {
  it("falls back to the upload page when the stored scan is gone", () => {
    rememberAtsPath(A, "/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin");
  });

  it("accepts the latest-scan key when it belongs to the same resume", () => {
    localStorage.setItem("atsAnalysisData", scan("r1"));
    rememberAtsPath(A, "/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin/report?resume_id=r1");
  });

  it("does not show another resume's latest scan", () => {
    localStorage.setItem("atsAnalysisData", scan("r2"));
    rememberAtsPath(A, "/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin");
  });

  it("reads the quota fallback in sessionStorage", () => {
    sessionStorage.setItem("atsAnalysis_r1", scan("r1"));
    rememberAtsPath(A, "/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin/report?resume_id=r1");
  });

  it("restores a report without a resume id when the latest scan is stored", () => {
    localStorage.setItem("atsAnalysisData", scan("r1"));
    rememberAtsPath(A, "/atslogin/report");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin/report");
  });

  it.each(["https://evil.example/atslogin/report", "//evil.example/atslogin/report", "/dashboard", "/atslogin/other", "not a url"])(
    "never restores a stored value that is not the report route: %s",
    (stored) => {
      localStorage.setItem("atsAnalysisData", scan("r1"));
      sessionStorage.setItem(LAST_ATS_PATH_KEY, entry(stored));
      expect(resolveAtsEntryPath(A)).toBe("/atslogin");
    },
  );

  // The report shows a cached scan only if it parses and names this resume (atslogin/report/page.tsx): a cache
  // entry it would refuse must not send the user to "No Report Found" instead of the upload page.
  it("falls back to the upload page when the resume's cached scan is corrupt", () => {
    localStorage.setItem("atsAnalysis_r1", "{not json");
    rememberAtsPath(A, "/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin");
  });

  it("falls back to the upload page when the resume's cache entry holds another resume's scan", () => {
    localStorage.setItem("atsAnalysis_r1", scan("r2"));
    rememberAtsPath(A, "/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin");
  });

  it("still restores the report when a corrupt resume entry is backed by the matching latest scan", () => {
    localStorage.setItem("atsAnalysis_r1", "{not json");
    localStorage.setItem("atsAnalysisData", scan("r1"));
    rememberAtsPath(A, "/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin/report?resume_id=r1");
  });

  it("falls back to the upload page when the latest scan is corrupt and the report has no resume id", () => {
    localStorage.setItem("atsAnalysisData", "{not json");
    rememberAtsPath(A, "/atslogin/report");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin");
  });

  it("the sidebar opens the upload page when the cached scan is corrupt", async () => {
    localStorage.setItem("atsAnalysis_r1", "{not json");
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1"));
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin"));
  });

  it("encodes the resume id it puts in the route", () => {
    localStorage.setItem("atsAnalysis_a b&c", scan("a b&c"));
    rememberAtsPath(A, "/atslogin/report", "?resume_id=a%20b%26c");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin/report?resume_id=a%20b%26c");
  });
});

describe("Resume returns to the last resume page the user was on", () => {
  it("opens the editor, with its query, when the editor was the last page", async () => {
    rememberResumePath(A, "/builder/creation/abc", "?source=enhanced");
    renderSidebarAt("/jobmatch/app");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/creation/abc?source=enhanced"));
  });

  it("opens the list when the list was the last page", async () => {
    rememberResumePath(A, "/builder/creation/abc");
    rememberResumePath(A, "/builder/start/list"); // the back arrow from the editor
    renderSidebarAt("/jobmatch/app");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start/list"));
  });

  it("does not look at the account when a last page is remembered", async () => {
    rememberResumePath(A, "/builder/creation/abc");
    renderSidebarAt("/jobmatch/app");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/creation/abc"));
    expect(getAllResumesUnified).not.toHaveBeenCalled();
  });

  it("keeps only the resume's own query, not the editor's one-time parameters", () => {
    // The ATS report's Fix URL (atsReportModel.ts) and the cover letter's hand-off (cover-letter/new)
    rememberResumePath(A, "/builder/creation/abc", "?source=enhanced&from_ats=true&open_section=skills");
    expect(storedPath(LAST_RESUME_PATH_KEY)).toBe("/builder/creation/abc?source=enhanced");
    rememberResumePath(A, "/builder/creation/abc", "?return_to=/cover-letter/new");
    expect(storedPath(LAST_RESUME_PATH_KEY)).toBe("/builder/creation/abc");
  });

  it("records the list page while the user is on it", async () => {
    renderSidebarAt("/builder/start/list");
    await waitFor(() => expect(storedPath(LAST_RESUME_PATH_KEY)).toBe("/builder/start/list"));
  });
});

// sessionStorage belongs to the tab, not the account: another tab can sign A out and B in on the same cookies, and
// this tab's sign-out sweep never runs. The remembered pages are A's and must not be restored for B.
describe("the remembered pages belong to the account that recorded them", () => {
  it("a report A was on in this tab is not reopened after B signs in from another tab", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    const tab = render(<Sidebar />);
    nav.pathname = "/atslogin/report";
    window.history.replaceState({}, "", "/atslogin/report?resume_id=r1");
    tab.rerender(<Sidebar />); // A looks at the report: the sidebar records it
    await waitFor(() => expect(storedPath(LAST_ATS_PATH_KEY)).toBe("/atslogin/report?resume_id=r1"));
    tab.unmount();
    account.server = B; // another tab: A signs out, B signs in (same cookies; this tab's module state still says A)
    renderSidebarAt("/dashboard");
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin"));
    expect(nav.push).not.toHaveBeenCalledWith("/atslogin/report?resume_id=r1");
  });

  it("does not reopen another account's ATS report, and forgets it", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1", A));
    account.server = B; // B signed in from another tab
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin"));
    expect(nav.push).not.toHaveBeenCalledWith("/atslogin/report?resume_id=r1");
    expect(sessionStorage.getItem(LAST_ATS_PATH_KEY)).toBeNull();
  });

  it("does not reopen another account's resume, and forgets it", async () => {
    vi.mocked(getAllResumesUnified).mockResolvedValue({ builder_resumes: [], enhanced_resumes: [] } as never);
    sessionStorage.setItem(LAST_RESUME_PATH_KEY, entry("/builder/creation/abc?source=enhanced", A));
    account.server = B;
    renderSidebarAt("/jobmatch/app");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start"));
    expect(nav.push).not.toHaveBeenCalledWith("/builder/creation/abc?source=enhanced");
    expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBeNull();
  });

  it("reopens the same account's report and resume (control)", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1", B));
    sessionStorage.setItem(LAST_RESUME_PATH_KEY, entry("/builder/creation/abc", B));
    account.server = B;
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin/report?resume_id=r1"));
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/creation/abc"));
  });

  it("records the page for the account signed in now, and nothing while the account is unknown", async () => {
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1", A));
    account.server = null;
    renderSidebarAt("/atslogin", "");
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    // unknown account: nothing written, A's entry is kept (it is still only restored for A)
    expect(JSON.parse(sessionStorage.getItem(LAST_ATS_PATH_KEY) as string)).toEqual({ account: A, path: "/atslogin/report?resume_id=r1" });
    account.server = B; // B signed in from another tab; this tab's page state never learned of it
    renderSidebarAt("/builder/start/list");
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem(LAST_RESUME_PATH_KEY) as string)).toEqual({ account: B, path: "/builder/start/list" }));
  });

  it("B's page in a tab A loaded is recorded for B, so A never gets it back", async () => {
    localStorage.setItem("atsAnalysis_rB", scan("rB"));
    account.server = B;
    renderSidebarAt("/atslogin/report", "?resume_id=rB");
    await waitFor(() => expect(storedPath(LAST_ATS_PATH_KEY)).toBe("/atslogin/report?resume_id=rB"));
    expect(resolveAtsEntryPath(A)).toBe("/atslogin");
  });

  it("a slow account check never navigates over a newer click", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1", A));
    renderSidebarAt("/jobmatch/app");
    let answer: (v: Response) => void = () => {};
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>((r) => { answer = r; }));
    click("ATS Scan"); // waits on the account check
    click("Dashboard"); // the user moves on meanwhile
    expect(nav.push).toHaveBeenCalledWith("/dashboard");
    answer({ ok: true, json: async () => ({ user_id: A }) } as Response);
    await new Promise((r) => setTimeout(r, 0));
    expect(nav.push).not.toHaveBeenCalledWith("/atslogin/report?resume_id=r1");
  });

  it("a slow resume-list check never navigates over a newer click", async () => {
    let answer: (v: unknown) => void = () => {};
    vi.mocked(getAllResumesUnified).mockImplementationOnce(() => new Promise((r) => { answer = r; }) as never);
    renderSidebarAt("/jobmatch/app");
    click("Resume"); // nothing remembered: asks the server whether the user has resumes
    await waitFor(() => expect(getAllResumesUnified).toHaveBeenCalled());
    click("Dashboard");
    expect(nav.push).toHaveBeenCalledWith("/dashboard");
    answer({ builder_resumes: [{}], enhanced_resumes: [] });
    await new Promise((r) => setTimeout(r, 0));
    expect(nav.push).not.toHaveBeenCalledWith("/builder/start/list");
  });

  it("opens the upload page when the signed-in account cannot be resolved, keeping the entry", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1", A));
    account.server = null; // the session check answers 401
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin"));
    expect(storedPath(LAST_ATS_PATH_KEY)).toBe("/atslogin/report?resume_id=r1");
  });

  it.each(["/builder/creation/abc", JSON.stringify({ path: "/builder/creation/abc" }), JSON.stringify({ account: A, path: 7 }), "null"])(
    "never restores an entry without its account: %s",
    (raw) => {
      sessionStorage.setItem(LAST_RESUME_PATH_KEY, raw);
      expect(recallResumePath(A)).toBeNull();
      expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBeNull();
    },
  );

  it("restores nothing for an unknown account", () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    rememberAtsPath(A, "/atslogin/report", "?resume_id=r1");
    rememberResumePath(A, "/builder/start/list");
    expect(resolveAtsEntryPath(null)).toBe("/atslogin");
    expect(recallResumePath(null)).toBeNull();
    expect(recallResumePath(B)).toBeNull();
    expect(resolveAtsEntryPath(B)).toBe("/atslogin");
  });

  it("the sign-out sweep list names both remembered pages", () => {
    expect([...RESUME_NAV_MEMORY_KEYS].sort()).toEqual([LAST_ATS_PATH_KEY, LAST_RESUME_PATH_KEY].sort());
  });
});

describe("fetchSignedInUserId", () => {
  it("reads the account from the server each time, without the browser cache", async () => {
    expect(await fetchSignedInUserId()).toBe(A);
    account.server = B;
    expect(await fetchSignedInUserId()).toBe(B);
    expect(fetch).toHaveBeenCalledWith("/api/auth/stream-token", { cache: "no-store" });
  });

  it("is null when the session check fails or answers without an id", async () => {
    account.server = null;
    expect(await fetchSignedInUserId()).toBeNull();
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("network"));
    expect(await fetchSignedInUserId()).toBeNull();
    vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json: async () => ({ user_id: "" }) } as Response);
    expect(await fetchSignedInUserId()).toBeNull();
  });
});
