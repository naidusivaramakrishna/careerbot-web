/**
 * Coming back to ATS Scan / Resume from another feature must land on what the user was looking at
 * (the scan breakdown, the last resume page), the way Job Match restores its results; not on an
 * empty upload page. "Scan another" and sign-out are the ways back to the start.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const nav = vi.hoisted(() => ({ pathname: "/dashboard", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push }),
  usePathname: () => nav.pathname,
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ getAllResumesUnified: vi.fn(), getAllResumes: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ getEnhancementHistory: vi.fn() }));
vi.mock("@/modules/b2c/dashboard/DashboardContext", () => ({ useDashboard: () => ({ data: null }) }));
vi.mock("@/modules/college/institution/hooks/useCollegeMembership", () => ({ useHasCollegeMembership: () => false, useStudentCollege: () => null }));
// `server`: the account the cookies sign in now, as /api/auth/stream-token answers (null: 401).
const account = vi.hoisted(() => ({ server: "user-A" as string | null }));
// currentAccount refreshes the access token once when the account cannot be read. By default the refresh fails (the
// session is really gone); a test that lets it succeed sets `account.server` from it, as the rotated cookie would.
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/modules/foundation/auth/authApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/foundation/auth/authApi")>()),
  refreshAccessToken: refresh,
}));

import "@/components/layout/sidebarCollegeRegistrations";
import Sidebar from "@/modules/b2c/app-shell/components/Sidebar";
import { getAllResumesUnified } from "@/modules/candidate-features/resume-core/resumeApi";
import {
  LAST_ATS_PATH_KEY,
  LAST_RESUME_PATH_KEY,
  RESUME_NAV_MEMORY_KEYS,
  atsScanClaimOutcome,
  clearResumeNavMemory,
  currentAccount,
  fetchSignedInUserId,
  onAccountMayHaveChanged,
  recallResumePath,
  recordAtsVisit,
  recordResumeVisit,
  rememberAtsPath,
  rememberResumePath,
  resolveAtsEntryPath,
  atsScanClaimSettled,
  isAtsScanClaimPending,
  startAtsScanClaim,
} from "@/modules/candidate-features/ats/store/resumeNavMemory";
import { ATS_SCAN_OWNER_PREFIX, atsScanOwner, isAtsScanContested, recordAtsScanOwner } from "@/modules/candidate-features/ats/store/atsAnalysisStore";
import { announceAccountChanged } from "@/modules/foundation/session/accountChange";

const A = "user-A";
const B = "user-B";
/** What the module stores for `path` recorded by `owner`. */
const entry = (path: string, owner: string = A) => JSON.stringify({ account: owner, path });
/** The path stored under `key` (for assertions), or null. */
const storedPath = (key: string) => {
  const raw = sessionStorage.getItem(key);
  return raw === null ? null : (JSON.parse(raw) as { path: string }).path;
};

/**
 * A stored scan of `resumeId`, as storeAtsAnalysis writes it, made for `owner` (null: an older scan, or one stored while
 * the account was unknown, so no account is recorded for it).
 */
const scan = (resumeId: string, owner: string | null = A) => {
  const stored = { resume_id: resumeId, finalWeightedScore: 72, scanned_at: `2026-11-23T10:00:00.000Z/${resumeId}` };
  if (owner) recordAtsScanOwner(stored, owner);
  return JSON.stringify(stored);
};
/** The next account check waits until the returned function answers it (with `id`; null: 401). */
const holdNextAccountCheck = () => {
  let answer: (id: string | null) => void = () => {};
  vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>((resolve) => {
    answer = (id) => resolve((id === null
      ? { ok: false, status: 401, json: async () => ({}) }
      : { ok: true, json: async () => ({ user_id: id }) }) as Response);
  }));
  return (id: string | null) => answer(id);
};
const flush = () => new Promise((r) => setTimeout(r, 0));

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
      ? { ok: false, status: 401, json: async () => ({ error: "Not authenticated" }) }
      : { ok: true, json: async () => ({ user_id: account.server }) };
  }));
  nav.push.mockClear();
  refresh.mockReset().mockRejectedValue(new Error("refresh rejected"));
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

  // The editor has no sidebar: its only way to another feature is Back to the list. That must not make the list the page
  // Resume returns to, or the user would have to pick the resume from the list every time.
  it("opens the editor again after the user went Back to the list and on to another feature", async () => {
    rememberResumePath(A, "/builder/creation/abc", "?source=enhanced");
    vi.mocked(getAllResumesUnified).mockResolvedValue({ builder_resumes: [], enhanced_resumes: [{ id: "abc" }] } as never);
    const onList = render(<Sidebar />); // the list page, reached by the editor's back arrow
    nav.pathname = "/builder/start/list";
    window.history.replaceState({}, "", "/builder/start/list");
    onList.rerender(<Sidebar />);
    await flush();
    expect(storedPath(LAST_RESUME_PATH_KEY)).toBe("/builder/creation/abc?source=enhanced"); // the list is not recorded
    onList.unmount();
    renderSidebarAt("/jobmatch/app?view=results&match=m1"); // Job Match
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/creation/abc?source=enhanced"));
  });

  it("stays on the list when Resume is clicked from the resume area, so another resume can be picked", async () => {
    rememberResumePath(A, "/builder/creation/abc");
    vi.mocked(getAllResumesUnified).mockResolvedValue({ builder_resumes: [{ id: "abc" }], enhanced_resumes: [] } as never);
    renderSidebarAt("/builder/start/list");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start/list"));
    expect(nav.push).not.toHaveBeenCalledWith(expect.stringContaining("/builder/creation/"));
  });

  it("does not read the resumes when the list was the last page", async () => {
    rememberResumePath(A, "/builder/start/list");
    renderSidebarAt("/jobmatch/app");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start/list"));
    expect(getAllResumesUnified).not.toHaveBeenCalled();
  });

  // The remembered editor is only restored while its resume still exists; a deleted one starts from the list / start page.
  describe("when the remembered resume may be gone", () => {
    const resumesOf = (builder: string[], enhanced: string[] = []) => ({
      builder_resumes: builder.map((id) => ({ id })),
      enhanced_resumes: enhanced.map((id) => ({ id })),
      total: builder.length + enhanced.length,
    }) as never;

    it("opens the editor of a resume that still exists (a builder resume)", async () => {
      rememberResumePath(A, "/builder/creation/abc");
      vi.mocked(getAllResumesUnified).mockResolvedValue(resumesOf(["abc", "other"]));
      renderSidebarAt("/jobmatch/app");
      click("Resume");
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/creation/abc"));
    });

    it("opens the editor of a resume that still exists (an enhanced resume)", async () => {
      rememberResumePath(A, "/builder/creation/enh-1", "?source=enhanced");
      vi.mocked(getAllResumesUnified).mockResolvedValue(resumesOf(["abc"], ["enh-1"]));
      renderSidebarAt("/jobmatch/app");
      click("Resume");
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/creation/enh-1?source=enhanced"));
    });

    it("opens the list, and forgets the editor, when the remembered resume was deleted and others remain", async () => {
      rememberResumePath(A, "/builder/creation/gone");
      vi.mocked(getAllResumesUnified).mockResolvedValue(resumesOf(["abc"]));
      renderSidebarAt("/jobmatch/app");
      click("Resume");
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start/list"));
      expect(nav.push).not.toHaveBeenCalledWith(expect.stringContaining("/builder/creation/"));
      expect(storedPath(LAST_RESUME_PATH_KEY)).toBeNull();
      expect(getAllResumesUnified).toHaveBeenCalledTimes(1); // one read serves the check and the list / start choice
    });

    it("opens the start page when the remembered resume was deleted and none remain", async () => {
      rememberResumePath(A, "/builder/creation/gone");
      vi.mocked(getAllResumesUnified).mockResolvedValue(resumesOf([]));
      renderSidebarAt("/jobmatch/app");
      click("Resume");
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start"));
    });

    // Another tab can sign a different account in while the resumes are being read: the answer may be that account's.
    it("does not open the editor when the account changed while the resumes were read", async () => {
      rememberResumePath(A, "/builder/creation/abc");
      let answer: (v: unknown) => void = () => {};
      vi.mocked(getAllResumesUnified).mockImplementationOnce(() => new Promise((r) => { answer = r; }) as never);
      vi.mocked(getAllResumesUnified).mockResolvedValue(resumesOf(["abc"]));
      renderSidebarAt("/jobmatch/app");
      click("Resume");
      await waitFor(() => expect(getAllResumesUnified).toHaveBeenCalled());
      account.server = B; // B signs in in another tab
      answer(resumesOf(["abc"]));
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start/list"));
      expect(nav.push).not.toHaveBeenCalledWith(expect.stringContaining("/builder/creation/"));
    });

    it("keeps the remembered editor when it looks missing only because the account changed meanwhile", async () => {
      rememberResumePath(A, "/builder/creation/abc");
      let answer: (v: unknown) => void = () => {};
      vi.mocked(getAllResumesUnified).mockImplementationOnce(() => new Promise((r) => { answer = r; }) as never);
      vi.mocked(getAllResumesUnified).mockResolvedValue(resumesOf(["other"]));
      renderSidebarAt("/jobmatch/app");
      click("Resume");
      await waitFor(() => expect(getAllResumesUnified).toHaveBeenCalled());
      account.server = B;
      answer(resumesOf(["other"])); // B's resumes: A's resume is not among them
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start/list"));
      expect(storedPath(LAST_RESUME_PATH_KEY)).toBe("/builder/creation/abc"); // A's memory is not deleted for B's list
    });

    it("does not open the editor when the account changed while the resume lookup failed", async () => {
      rememberResumePath(A, "/builder/creation/abc");
      let fail: (e: unknown) => void = () => {};
      vi.mocked(getAllResumesUnified).mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }) as never);
      vi.mocked(getAllResumesUnified).mockResolvedValue(resumesOf(["abc"]));
      renderSidebarAt("/jobmatch/app");
      click("Resume");
      await waitFor(() => expect(getAllResumesUnified).toHaveBeenCalled());
      account.server = B; // B signs in in another tab while the lookup is pending
      fail(new Error("offline"));
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start/list"));
      expect(nav.push).not.toHaveBeenCalledWith(expect.stringContaining("/builder/creation/"));
    });

    it("opens the editor as remembered when the resumes cannot be read (it is not known to be gone)", async () => {
      rememberResumePath(A, "/builder/creation/abc");
      vi.mocked(getAllResumesUnified).mockRejectedValue(new Error("offline"));
      renderSidebarAt("/jobmatch/app");
      click("Resume");
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/creation/abc"));
    });
  });

  it("keeps only the resume's own query, not the editor's one-time parameters", () => {
    // The ATS report's Fix URL (atsReportModel.ts) and the cover letter's hand-off (cover-letter/new)
    rememberResumePath(A, "/builder/creation/abc", "?source=enhanced&from_ats=true&open_section=skills");
    expect(storedPath(LAST_RESUME_PATH_KEY)).toBe("/builder/creation/abc?source=enhanced");
    rememberResumePath(A, "/builder/creation/abc", "?return_to=/cover-letter/new");
    expect(storedPath(LAST_RESUME_PATH_KEY)).toBe("/builder/creation/abc");
  });

  it("records the editor while the user is on it, and never the list or start page", async () => {
    renderSidebarAt("/builder/start/list");
    renderSidebarAt("/builder/start");
    await flush();
    expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBeNull();
    cleanup();
    renderSidebarAt("/builder/creation/abc", "?source=enhanced");
    await waitFor(() => expect(storedPath(LAST_RESUME_PATH_KEY)).toBe("/builder/creation/abc?source=enhanced"));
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
    localStorage.setItem("atsAnalysis_r1", scan("r1", B));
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
    renderSidebarAt("/builder/creation/abc");
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem(LAST_RESUME_PATH_KEY) as string)).toEqual({ account: B, path: "/builder/creation/abc" }));
  });

  it("B's page in a tab A loaded is recorded for B, so A never gets it back", async () => {
    localStorage.setItem("atsAnalysis_rB", scan("rB", B));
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
    expect(fetch).toHaveBeenCalledWith("/api/auth/stream-token", expect.objectContaining({ cache: "no-store" }));
  });

  it("is null when the session check does not answer in time", async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(fetch).mockImplementationOnce((_url, init) => new Promise<Response>((_resolve, reject) => {
        (init as RequestInit).signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }));
      const answer = fetchSignedInUserId();
      await vi.advanceTimersByTimeAsync(5000);
      expect(await answer).toBeNull();
    } finally {
      vi.useRealTimers();
    }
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

// The scans are in localStorage, which every account in this browser shares, and a tab keeps showing A's report after
// another tab signs B in. So the sidebar records and reopens a report only when its scan was made for the same account.
describe("an ATS report is reopened only when its scan is the signed-in account's", () => {
  it("A's report remounting in this tab after B signs in elsewhere records nothing for B, and B gets the upload page", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1", A));
    account.server = B; // another tab: A signed out, B signed in; this tab still shows A's report
    renderSidebarAt("/atslogin/report", "?resume_id=r1");
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await flush();
    expect(sessionStorage.getItem(LAST_ATS_PATH_KEY)).toBeNull();
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin"));
    expect(nav.push).not.toHaveBeenCalledWith("/atslogin/report?resume_id=r1");
  });

  it("an entry B holds for A's scan is never followed", () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1", A));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1", B));
    expect(resolveAtsEntryPath(B)).toBe("/atslogin");
  });

  it("the latest-scan fallback is checked the same way", () => {
    localStorage.setItem("atsAnalysisData", scan("r1", A));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report", B));
    expect(resolveAtsEntryPath(B)).toBe("/atslogin");
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report", A));
    expect(resolveAtsEntryPath(A)).toBe("/atslogin/report"); // control: A's own
  });

  it("an older scan with no known account is not reopened, even for the account that recorded the page", () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1", null));
    rememberAtsPath(A, "/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath(A)).toBe("/atslogin");
  });

  it("the same account's report is recorded and reopened (control)", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1", A));
    const tab = render(<Sidebar />);
    nav.pathname = "/atslogin/report";
    window.history.replaceState({}, "", "/atslogin/report?resume_id=r1");
    tab.rerender(<Sidebar />);
    await waitFor(() => expect(storedPath(LAST_ATS_PATH_KEY)).toBe("/atslogin/report?resume_id=r1"));
    tab.unmount();
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin/report?resume_id=r1"));
  });

  const stored = { resume_id: "r9", scanned_at: "2026-11-23T11:00:00.000Z", finalWeightedScore: 60 };

  it("a scan is recorded for the account signed in when it started and after it, and keeps that owner", async () => {
    const claim = startAtsScanClaim(); // the scan starts
    claim(stored); // ...and is stored
    await waitFor(() => expect(atsScanOwner(stored)).toBe(A));
    account.server = B;
    startAtsScanClaim()(stored); // a later claim (another account) never takes it over
    await flush();
    expect(atsScanOwner(stored)).toBe(A);
    // the report page rewrites the entry without its images; the scan stamp, and so the owner, stays
    expect(atsScanOwner({ ...stored, resume_data: null })).toBe(A);
    expect(atsScanOwner({ ...stored, scanned_at: "2026-11-23T12:00:00.000Z" })).toBeNull(); // another scan
  });

  it("a scan during which another tab signed a different account in is contested: nobody's", async () => {
    const claim = startAtsScanClaim(); // A starts the scan
    await flush();
    account.server = B; // B signs in elsewhere while it runs
    claim(stored);
    expect(isAtsScanClaimPending(stored)).toBe(true);
    await atsScanClaimSettled(stored);
    expect(isAtsScanClaimPending(stored)).toBe(false);
    expect(atsScanOwner(stored)).toBeNull();
    expect(isAtsScanContested(stored)).toBe(true);
    recordAtsScanOwner(stored, B); // a contested scan never gets an owner later
    expect(atsScanOwner(stored)).toBeNull();
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r9", B));
    localStorage.setItem("atsAnalysis_r9", JSON.stringify(stored));
    expect(resolveAtsEntryPath(B)).toBe("/atslogin");
  });

  // P1 (round 5): a scan is never assigned to an account that was not verified for the whole scan. When the account could
  // be read at only one end (the other check timed out, or failed), it is not that account's: it is contested, so it is
  // shown to nobody, rather than to whichever account happened to be readable.
  it.each([[null, A], [A, null], [null, B], [B, null]])("a scan whose account could be read at only one end (%s, then %s) is not assigned to it", async (before, after) => {
    account.server = before;
    const claim = startAtsScanClaim();
    await flush();
    account.server = after;
    claim(stored);
    await atsScanClaimSettled(stored);
    expect(atsScanOwner(stored)).toBeNull();
    expect(isAtsScanContested(stored)).toBe(true);
    localStorage.setItem("atsAnalysis_r9", JSON.stringify(stored));
    for (const who of [A, B]) {
      sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r9", who));
      expect(resolveAtsEntryPath(who)).toBe("/atslogin");
    }
  });

  // P1 (round 5): the claim is "pending" in the tab that is recording it only. Another tab (same localStorage, its own module
  // state) saw a scan with no record yet as an older scan and showed it to whoever was signed in there.
  it("a scan another tab is still recording is pending in every tab, until its record is written", async () => {
    const claim = startAtsScanClaim(); // tab 1: A starts the scan
    await flush();
    const answer = holdNextAccountCheck(); // the end-of-scan account check is slow
    claim(stored);
    expect(isAtsScanClaimPending(stored)).toBe(true);

    vi.resetModules(); // tab 2: the same storage, its own module state
    const tab2 = await import("@/modules/candidate-features/ats/store/resumeNavMemory");
    expect(tab2.isAtsScanClaimPending(stored)).toBe(true);
    let settled = false;
    const waiting = tab2.atsScanClaimSettled(stored).then(() => { settled = true; });
    await flush();
    expect(settled).toBe(false); // it waits for tab 1's record, as tab 1 does

    answer(A);
    await atsScanClaimSettled(stored);
    await waiting;
    expect(settled).toBe(true);
    expect(tab2.isAtsScanClaimPending(stored)).toBe(false);
    expect(atsScanOwner(stored)).toBe(A);
  });

  it("a pending marker left by a tab that closed does not hold a scan back for ever", async () => {
    const claim = startAtsScanClaim();
    await flush();
    holdNextAccountCheck(); // never answered: the tab is gone
    claim(stored);
    vi.resetModules();
    const tab2 = await import("@/modules/candidate-features/ats/store/resumeNavMemory");
    expect(tab2.isAtsScanClaimPending(stored)).toBe(true);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 5 * 60_000);
      expect(tab2.isAtsScanClaimPending(stored)).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it("a scan started with an expired access token is the user's: the account is read again after one refresh", async () => {
    account.server = null; // the access token expired; the refresh token is still good
    refresh.mockImplementation(async () => { account.server = A; return {}; });
    const claim = startAtsScanClaim();
    claim(stored);
    await atsScanClaimSettled(stored);
    expect(refresh).toHaveBeenCalled();
    expect(atsScanOwner(stored)).toBe(A);
    expect(isAtsScanContested(stored)).toBe(false);
  });

  // State matrix of the claim rule: account at the start × account at the end (known A / unknown / signed out / other B).
  const known = (id: string) => ({ account: id, signedOut: false });
  const unknown = { account: null, signedOut: false };
  const out = { account: null, signedOut: true };
  it.each([
    ["A", "A", { owner: A }, known(A), known(A)],
    ["A", "unknown", "contested", known(A), unknown],
    ["unknown", "A", "contested", unknown, known(A)],
    ["A", "B", "contested", known(A), known(B)],
    ["B", "A", "contested", known(B), known(A)],
    ["A", "signed out", "contested", known(A), out],
    ["signed out", "signed out", null, out, out],
    // P1 (round 7): unreadable at both ends is not "signed out throughout".
    ["unknown", "unknown", "contested", unknown, unknown],
    ["signed out", "unknown", "contested", out, unknown],
    ["unknown", "signed out", "contested", unknown, out],
  ] as const)("claim outcome (%s, then %s) is %j", (_b, _a, expected, before, after) => {
    expect(atsScanClaimOutcome(before, after)).toEqual(expected);
  });

  it("a scan made while signed out has no owner", async () => {
    account.server = null;
    refresh.mockRejectedValue(Object.assign(new Error("refresh rejected"), { response: { status: 401 } })); // the session is gone
    startAtsScanClaim()(stored);
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/auth/stream-token", expect.objectContaining({ cache: "no-store" })));
    await atsScanClaimSettled(stored);
    expect(atsScanOwner(stored)).toBeNull();
    expect(isAtsScanContested(stored)).toBe(false);
  });

  // P1 (round 7): both account checks timing out or failing (5xx) is not a sign-out. Left without a record the scan read as an
  // older scan, shown to any account; it is contested (shown to nobody) instead.
  it.each([
    ["answers 5xx", () => Promise.resolve({ ok: false, status: 503, json: async () => ({}) } as Response)],
    ["fails (network, timeout)", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("a scan whose account check %s at both ends is contested, not an older scan", async (_name, answer) => {
    vi.mocked(fetch).mockImplementation(answer as never);
    const claim = startAtsScanClaim();
    claim(stored);
    await atsScanClaimSettled(stored);
    expect(refresh).not.toHaveBeenCalled(); // not a 401: nothing to refresh
    expect(isAtsScanContested(stored)).toBe(true);
    expect(isAtsScanClaimPending(stored)).toBe(false);
  });

  it("two scans recorded at once keep both owners", () => {
    recordAtsScanOwner({ resume_id: "x", scanned_at: "1" }, A);
    recordAtsScanOwner({ resume_id: "y", scanned_at: "1" }, B);
    expect(atsScanOwner({ resume_id: "x", scanned_at: "1" })).toBe(A);
    expect(atsScanOwner({ resume_id: "y", scanned_at: "1" })).toBe(B);
  });

  it("an owner falls back to sessionStorage when localStorage is full, as the scan does", () => {
    sessionStorage.setItem("atsAnalysis_r9", JSON.stringify(stored)); // the scan's own quota fallback
    const full = vi.spyOn(window.localStorage, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
    try {
      recordAtsScanOwner(stored, A);
    } finally {
      full.mockRestore();
    }
    expect(atsScanOwner(stored)).toBe(A);
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r9", A));
    expect(resolveAtsEntryPath(A)).toBe("/atslogin/report?resume_id=r9");
  });

  it("drops the records of scans no longer stored, never a stored scan's", () => {
    // The shared setup's localStorage cannot list its keys; pruning needs a Storage that can, as browsers have.
    const store = new Map<string, string>();
    const storage = {
      get length() { return store.size; },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, String(value)); },
      removeItem: (key: string) => { store.delete(key); },
      clear: () => store.clear(),
    };
    const shared = window.localStorage;
    Object.defineProperty(window, "localStorage", { value: storage, configurable: true });
    try {
      const first = { resume_id: "r1", scanned_at: "t1" };
      const rescan = { resume_id: "r1", scanned_at: "t2" };
      const other = { resume_id: "r2", scanned_at: "t1" };
      storage.setItem("atsAnalysis_r1", JSON.stringify(first));
      storage.setItem("atsAnalysis_r2", JSON.stringify(other));
      recordAtsScanOwner(first, A);
      recordAtsScanOwner(other, A);
      for (let i = 0; i < 60; i++) recordAtsScanOwner({ resume_id: `gone${i}`, scanned_at: "t" }, A); // never stored
      storage.setItem("atsAnalysis_r1", JSON.stringify(rescan)); // the rescan replaces r1's scan
      storage.setItem("atsAnalysisData", JSON.stringify(rescan));
      recordAtsScanOwner(rescan, A);
      expect([...store.keys()].filter((key) => key.startsWith(ATS_SCAN_OWNER_PREFIX)).sort())
        .toEqual([`${ATS_SCAN_OWNER_PREFIX}r1|t2`, `${ATS_SCAN_OWNER_PREFIX}r2|t1`]);
      expect(atsScanOwner(other)).toBe(A); // a stored scan keeps its owner, however many others came and went
    } finally {
      Object.defineProperty(window, "localStorage", { value: shared, configurable: true });
    }
  });
});

describe("currentAccount: every reader and writer reads the account the same way", () => {
  it("is the server's answer, without a refresh, when the account can be read", async () => {
    expect(await currentAccount()).toBe(A);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes the access token once and reads again when the account cannot be read", async () => {
    account.server = null;
    refresh.mockImplementation(async () => { account.server = A; return {}; });
    expect(await currentAccount()).toBe(A);
    expect(refresh).toHaveBeenCalledTimes(1);
    // Only a read: a refresh that fails must not clear the tokens and redirect to the login page (http.ts).
    expect(refresh).toHaveBeenCalledWith({ skipLoginRedirect: true });
  });

  it("a refresh that answers after the wait gave up asks the pages that read the account as unknown to read it again", async () => {
    vi.useFakeTimers();
    try {
      account.server = null;
      let finish: () => void = () => {};
      refresh.mockImplementation(() => new Promise((resolve) => { finish = () => { account.server = A; resolve({}); }; }));
      const handler = vi.fn();
      const stop = onAccountMayHaveChanged(handler);
      const read = currentAccount();
      await vi.advanceTimersByTimeAsync(10_000); // the refresh wait gives up
      expect(await read).toBeNull();
      expect(handler).not.toHaveBeenCalled();
      finish(); // ...and the refresh succeeds later
      await vi.advanceTimersByTimeAsync(0);
      expect(handler).toHaveBeenCalledWith(false);
      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["a 503", () => vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) } as Response)],
    ["a network error", () => vi.mocked(fetch).mockRejectedValueOnce(new TypeError("network"))],
  ])("does not refresh the token when the check fails with %s (only a 401 is an expired token)", async (_kind, failNext) => {
    failNext();
    expect(await currentAccount()).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("is null when the refresh fails (the session is gone)", async () => {
    account.server = null;
    expect(await currentAccount()).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("the sidebar click reads it too: an expired access token still reopens the user's report", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1", A));
    account.server = null;
    refresh.mockImplementation(async () => { account.server = A; return {}; });
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin/report?resume_id=r1"));
  });

  // State matrix (sidebar): signed-in account known / unknown / changed × the scan's account same / other / none.
  const signedIn = { known: A, unknown: null, changed: B } as const;
  const scanOwner = { same: A, other: B, none: null } as const;
  it.each(
    (Object.keys(signedIn) as Array<keyof typeof signedIn>).flatMap((who) =>
      (Object.keys(scanOwner) as Array<keyof typeof scanOwner>).map((owner) => [who, owner] as const)),
  )("ATS Scan with the account %s and a scan owner %s", async (who, owner) => {
    localStorage.setItem("atsAnalysis_r1", scan("r1", scanOwner[owner]));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1", A)); // recorded while A was on it
    account.server = signedIn[who];
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    // Only A, signed in now, gets A's own scan back; anything else is the upload page.
    const reopens = who === "known" && owner === "same";
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith(reopens ? "/atslogin/report?resume_id=r1" : "/atslogin"));
  });
});

describe("a visit is kept when the user leaves before the account check answers", () => {
  it("the ATS report is recorded even after the sidebar unmounted", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1", A));
    const answer = holdNextAccountCheck();
    nav.pathname = "/atslogin/report";
    window.history.replaceState({}, "", "/atslogin/report?resume_id=r1");
    const tab = render(<Sidebar />);
    tab.unmount(); // the user went on to a page with another layout
    answer(A);
    await waitFor(() => expect(storedPath(LAST_ATS_PATH_KEY)).toBe("/atslogin/report?resume_id=r1"));
  });

  it("an older visit answered late never overwrites a newer one", async () => {
    const answerFirst = holdNextAccountCheck();
    recordResumeVisit("/builder/creation/abc");
    recordResumeVisit("/builder/start/list"); // answered at once
    await waitFor(() => expect(storedPath(LAST_RESUME_PATH_KEY)).toBe("/builder/start/list"));
    answerFirst(A);
    await flush();
    expect(storedPath(LAST_RESUME_PATH_KEY)).toBe("/builder/start/list");
  });

  it("a visit still waiting when this page signs an account in or out is not written after it", async () => {
    const answer = holdNextAccountCheck();
    recordResumeVisit("/builder/start/list");
    announceAccountChanged(); // signIn() / signOut() in this page, without a reload
    answer(A);
    await flush();
    expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBeNull();
  });

  it("a visit still waiting at sign-out is not written after it", async () => {
    const answer = holdNextAccountCheck();
    recordAtsVisit("/atslogin");
    clearResumeNavMemory(); // signOut / session end
    answer(A);
    await flush();
    expect(sessionStorage.getItem(LAST_ATS_PATH_KEY)).toBeNull();
    recordAtsVisit("/atslogin"); // a visit after it is recorded again
    await waitFor(() => expect(storedPath(LAST_ATS_PATH_KEY)).toBe("/atslogin"));
  });
});

describe("a click reads the visit still being recorded", () => {
  it("after \"Scan another\", ATS Scan opens the upload page even if the click's account check answers first", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1", A));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1", A)); // the report the user left
    const answerVisit = holdNextAccountCheck();
    nav.pathname = "/atslogin";
    window.history.replaceState({}, "", "/atslogin");
    render(<Sidebar />); // "Scan another": the upload page's visit waits for its account check
    click("ATS Scan"); // the click's own check answers at once
    await flush();
    expect(nav.push).not.toHaveBeenCalled(); // it waits for the visit
    answerVisit(A);
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin"));
    expect(nav.push).not.toHaveBeenCalledWith("/atslogin/report?resume_id=r1");
  });

  it("right after a scan, ATS Scan waits for this tab's record of it and opens its report", async () => {
    const fresh = { resume_id: "r7", scanned_at: "2026-11-23T13:00:00.000Z", finalWeightedScore: 70 };
    localStorage.setItem("atsAnalysis_r7", JSON.stringify(fresh));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r7", A));
    const claim = startAtsScanClaim(); // the scan started (A) ...
    await flush();
    const answerAfter = holdNextAccountCheck();
    claim(fresh); // ... and was stored; its second account check is still out
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    await flush();
    expect(nav.push).not.toHaveBeenCalled();
    answerAfter(A);
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin/report?resume_id=r7"));
  });

  it("a first visit still being recorded counts as something to restore", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1", A));
    const answerVisit = holdNextAccountCheck();
    recordAtsVisit("/atslogin/report", "?resume_id=r1");
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    answerVisit(A);
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/atslogin/report?resume_id=r1"));
  });
});

describe("a pending restore never navigates after the user left", () => {
  it("is dropped when the sidebar unmounts", async () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1", A));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, entry("/atslogin/report?resume_id=r1", A));
    renderSidebarAt("/jobmatch/app");
    const answer = holdNextAccountCheck();
    click("ATS Scan");
    cleanup(); // a page link or Back took the user to a route without this sidebar
    answer(A);
    await flush();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("is dropped when the page changes under it", async () => {
    sessionStorage.setItem(LAST_RESUME_PATH_KEY, entry("/builder/creation/abc", A));
    nav.pathname = "/jobmatch/app";
    const view = render(<Sidebar />);
    const answer = holdNextAccountCheck();
    click("Resume");
    nav.pathname = "/tracker"; // a link in the page moved the user on
    view.rerender(<Sidebar />);
    answer(A);
    await flush();
    expect(nav.push).not.toHaveBeenCalledWith("/builder/creation/abc");
  });
});

describe("a click with nothing remembered does not wait on the account check", () => {
  it("ATS Scan opens the upload page at once", () => {
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    expect(nav.push).toHaveBeenCalledWith("/atslogin");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("Resume goes straight to the list/start choice", async () => {
    vi.mocked(getAllResumesUnified).mockResolvedValue({ builder_resumes: [{}], enhanced_resumes: [] } as never);
    renderSidebarAt("/jobmatch/app");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start/list"));
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("the remembered resume page is checked before the sidebar follows it", () => {
  it.each([
    "https://evil.example/builder/creation/abc",
    "//evil.example/builder/creation/abc",
    "/\\evil.example/builder/creation/abc",
    "/dashboard",
    "/builder/creation/",
    "/builder/creation/../../dashboard",
    "javascript:alert(1)",
  ])("never opens %s, and forgets it", async (stored) => {
    vi.mocked(getAllResumesUnified).mockResolvedValue({ builder_resumes: [], enhanced_resumes: [] } as never);
    sessionStorage.setItem(LAST_RESUME_PATH_KEY, entry(stored, A));
    expect(recallResumePath(A)).toBeNull();
    expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBeNull();
    sessionStorage.setItem(LAST_RESUME_PATH_KEY, entry(stored, A));
    renderSidebarAt("/jobmatch/app");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start"));
    expect(nav.push).toHaveBeenCalledTimes(1);
  });

  it.each(["/builder/start", "/builder/start/list", "/builder/creation/abc?source=enhanced"])("opens %s (control)", (stored) => {
    sessionStorage.setItem(LAST_RESUME_PATH_KEY, entry(stored, A));
    expect(recallResumePath(A)).toBe(stored);
  });
});
