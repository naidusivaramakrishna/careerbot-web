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

import Sidebar from "@/components/layout/Sidebar";
import { getAllResumesUnified } from "@/api/resumeApi";
import {
  LAST_ATS_PATH_KEY,
  LAST_RESUME_PATH_KEY,
  rememberAtsPath,
  rememberResumePath,
  resolveAtsEntryPath,
} from "@/lib/resumeNavMemory";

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
  nav.push.mockClear();
  vi.mocked(getAllResumesUnified).mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

describe("ATS Scan returns to the breakdown the user was on", () => {
  it("records the report page while the user is on it", () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    renderSidebarAt("/atslogin/report", "?resume_id=r1");
    expect(sessionStorage.getItem(LAST_ATS_PATH_KEY)).toBe("/atslogin/report?resume_id=r1");
  });

  it("opens the stored breakdown instead of the upload page", () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    sessionStorage.setItem(LAST_ATS_PATH_KEY, "/atslogin/report?resume_id=r1");
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    expect(nav.push).toHaveBeenCalledWith("/atslogin/report?resume_id=r1");
  });

  it("opens the upload page when the user chose to scan another resume", () => {
    localStorage.setItem("atsAnalysis_r1", scan("r1"));
    const report = render(<Sidebar />);
    nav.pathname = "/atslogin/report";
    window.history.replaceState({}, "", "/atslogin/report?resume_id=r1");
    report.rerender(<Sidebar />);
    expect(sessionStorage.getItem(LAST_ATS_PATH_KEY)).toBe("/atslogin/report?resume_id=r1");
    // "Scan another" -> the upload page; the sidebar records it over the report
    nav.pathname = "/atslogin";
    window.history.replaceState({}, "", "/atslogin");
    report.rerender(<Sidebar />);
    expect(sessionStorage.getItem(LAST_ATS_PATH_KEY)).toBe("/atslogin");
    report.unmount();
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    expect(nav.push).toHaveBeenCalledWith("/atslogin");
  });

  it("opens the upload page when the user never scanned", () => {
    renderSidebarAt("/dashboard");
    click("ATS Scan");
    expect(nav.push).toHaveBeenCalledWith("/atslogin");
  });
});

describe("resolveAtsEntryPath", () => {
  it("falls back to the upload page when the stored scan is gone", () => {
    rememberAtsPath("/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath()).toBe("/atslogin");
  });

  it("accepts the latest-scan key when it belongs to the same resume", () => {
    localStorage.setItem("atsAnalysisData", scan("r1"));
    rememberAtsPath("/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath()).toBe("/atslogin/report?resume_id=r1");
  });

  it("does not show another resume's latest scan", () => {
    localStorage.setItem("atsAnalysisData", scan("r2"));
    rememberAtsPath("/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath()).toBe("/atslogin");
  });

  it("reads the quota fallback in sessionStorage", () => {
    sessionStorage.setItem("atsAnalysis_r1", scan("r1"));
    rememberAtsPath("/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath()).toBe("/atslogin/report?resume_id=r1");
  });

  it("restores a report without a resume id when the latest scan is stored", () => {
    localStorage.setItem("atsAnalysisData", scan("r1"));
    rememberAtsPath("/atslogin/report");
    expect(resolveAtsEntryPath()).toBe("/atslogin/report");
  });

  it.each(["https://evil.example/atslogin/report", "//evil.example/atslogin/report", "/dashboard", "/atslogin/other", "not a url"])(
    "never restores a stored value that is not the report route: %s",
    (stored) => {
      localStorage.setItem("atsAnalysisData", scan("r1"));
      sessionStorage.setItem(LAST_ATS_PATH_KEY, stored);
      expect(resolveAtsEntryPath()).toBe("/atslogin");
    },
  );

  // The report shows a cached scan only if it parses and names this resume (atslogin/report/page.tsx): a cache
  // entry it would refuse must not send the user to "No Report Found" instead of the upload page.
  it("falls back to the upload page when the resume's cached scan is corrupt", () => {
    localStorage.setItem("atsAnalysis_r1", "{not json");
    rememberAtsPath("/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath()).toBe("/atslogin");
  });

  it("falls back to the upload page when the resume's cache entry holds another resume's scan", () => {
    localStorage.setItem("atsAnalysis_r1", scan("r2"));
    rememberAtsPath("/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath()).toBe("/atslogin");
  });

  it("still restores the report when a corrupt resume entry is backed by the matching latest scan", () => {
    localStorage.setItem("atsAnalysis_r1", "{not json");
    localStorage.setItem("atsAnalysisData", scan("r1"));
    rememberAtsPath("/atslogin/report", "?resume_id=r1");
    expect(resolveAtsEntryPath()).toBe("/atslogin/report?resume_id=r1");
  });

  it("falls back to the upload page when the latest scan is corrupt and the report has no resume id", () => {
    localStorage.setItem("atsAnalysisData", "{not json");
    rememberAtsPath("/atslogin/report");
    expect(resolveAtsEntryPath()).toBe("/atslogin");
  });

  it("the sidebar opens the upload page when the cached scan is corrupt", () => {
    localStorage.setItem("atsAnalysis_r1", "{not json");
    sessionStorage.setItem(LAST_ATS_PATH_KEY, "/atslogin/report?resume_id=r1");
    renderSidebarAt("/jobmatch/app");
    click("ATS Scan");
    expect(nav.push).toHaveBeenCalledWith("/atslogin");
  });

  it("encodes the resume id it puts in the route", () => {
    localStorage.setItem("atsAnalysis_a b&c", scan("a b&c"));
    rememberAtsPath("/atslogin/report", "?resume_id=a%20b%26c");
    expect(resolveAtsEntryPath()).toBe("/atslogin/report?resume_id=a%20b%26c");
  });
});

describe("Resume returns to the last resume page the user was on", () => {
  it("opens the editor, with its query, when the editor was the last page", async () => {
    rememberResumePath("/builder/creation/abc", "?source=enhanced");
    renderSidebarAt("/jobmatch/app");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/creation/abc?source=enhanced"));
  });

  it("opens the list when the list was the last page", async () => {
    rememberResumePath("/builder/creation/abc");
    rememberResumePath("/builder/start/list"); // the back arrow from the editor
    renderSidebarAt("/jobmatch/app");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/start/list"));
  });

  it("does not look at the account when a last page is remembered", async () => {
    rememberResumePath("/builder/creation/abc");
    renderSidebarAt("/jobmatch/app");
    click("Resume");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/builder/creation/abc"));
    expect(getAllResumesUnified).not.toHaveBeenCalled();
  });

  it("keeps only the resume's own query, not the editor's one-time parameters", () => {
    // The ATS report's Fix URL (atsReportModel.ts) and the cover letter's hand-off (cover-letter/new)
    rememberResumePath("/builder/creation/abc", "?source=enhanced&from_ats=true&open_section=skills");
    expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBe("/builder/creation/abc?source=enhanced");
    rememberResumePath("/builder/creation/abc", "?return_to=/cover-letter/new");
    expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBe("/builder/creation/abc");
  });

  it("records the list page while the user is on it", () => {
    renderSidebarAt("/builder/start/list");
    expect(sessionStorage.getItem(LAST_RESUME_PATH_KEY)).toBe("/builder/start/list");
  });
});
