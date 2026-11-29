/**
 * Interview notes live under /prep/* (moved from /notes/*). The app sidebar
 * must link there, open expanded on those pages and mark "Interview Notes"
 * active, as it did for /notes/*.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const nav = vi.hoisted(() => ({ pathname: "/prep/hr", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push }),
  usePathname: () => nav.pathname,
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ getAllResumesUnified: vi.fn(), getAllResumes: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ getEnhancementHistory: vi.fn() }));
vi.mock("@/modules/b2c/dashboard/DashboardContext", () => ({ useDashboard: () => ({ data: null }) }));
vi.mock("@/modules/college/institution/hooks/useCollegeMembership", () => ({ useHasCollegeMembership: () => false, useStudentCollege: () => null }));

import "@/components/layout/sidebarCollegeRegistrations";
import Sidebar from "@/modules/b2c/app-shell/components/Sidebar";

const notesButton = () => screen.getByText("Interview Notes").closest("button") as HTMLButtonElement;
const isActive = (button: HTMLButtonElement) => button.getAttribute("style")?.includes("rgb(234, 241, 251)") ?? false;

describe("Sidebar and the /prep notes routes", { timeout: 200_000 }, () => {
  beforeEach(() => nav.push.mockClear());

  it.each(["/prep", "/prep/notes", "/prep/hr", "/prep/technical/practice"])(
    "opens expanded with Interview Notes active on %s",
    (pathname) => {
      nav.pathname = pathname;
      render(<Sidebar />);
      expect(isActive(notesButton())).toBe(true);
    },
  );

  it.each(["/dashboard", "/preparation"])("does not mark Interview Notes active on %s", (pathname) => {
    nav.pathname = pathname;
    render(<Sidebar />);
    // "/preparation" is not an expanded path: open the sidebar to see the labels.
    if (!screen.queryByText("Interview Notes")) fireEvent(window, new Event("toggle-sidebar"));
    expect(isActive(notesButton())).toBe(false);
  });

  it("sends Interview Notes to /prep/notes", () => {
    nav.pathname = "/dashboard";
    render(<Sidebar />);
    fireEvent.click(notesButton());
    expect(nav.push).toHaveBeenCalledWith("/prep/notes");
  });
});
