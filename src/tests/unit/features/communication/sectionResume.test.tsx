import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  shouldShowSectionStartModal,
  useSectionQuestionNumber,
} from "@/modules/candidate-features/practice/communication/components/sectionResume";

// Sections move on with client-side router.push, so the document's navigation
// entry stays 'reload' after a reload; only the reloaded route may skip its modal.
function setNavigation(type: string | null, url = "http://localhost/communication/see-and-repeat") {
  vi.spyOn(performance, "getEntriesByType").mockReturnValue(
    type ? ([{ type, name: url }] as unknown as PerformanceEntryList) : [],
  );
}

function setPath(pathname: string) {
  window.history.replaceState(null, "", pathname);
}

describe("shouldShowSectionStartModal", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("test_start_date", "2026-11-26");
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it("skips the modal on the section page that was reloaded", () => {
    setNavigation("reload");
    setPath("/communication/see-and-repeat");
    sessionStorage.setItem("comm_active_section", "/communication/see-and-repeat");
    expect(shouldShowSectionStartModal()).toBe(false);
  });

  it("shows the modal when the reloaded route is reached again after the section was left", () => {
    setNavigation("reload");
    setPath("/communication/see-and-repeat");
    const section = renderHook(() => useSectionQuestionNumber("see-and-repeat", false));
    expect(sessionStorage.getItem("comm_active_section")).toBe("/communication/see-and-repeat");
    section.unmount(); // client-side move on: results page, then a new attempt
    expect(sessionStorage.getItem("comm_active_section")).toBeNull();
    expect(shouldShowSectionStartModal()).toBe(true);
  });

  it("shows the modal on the next section reached after that reload", () => {
    setNavigation("reload");
    setPath("/communication/listen-and-repeat");
    sessionStorage.setItem("comm_active_section", "/communication/see-and-repeat");
    expect(shouldShowSectionStartModal()).toBe(true);
  });

  it("shows the modal on a normal navigation or outside a test", () => {
    setPath("/communication/see-and-repeat");
    setNavigation("navigate");
    expect(shouldShowSectionStartModal()).toBe(true);
    setNavigation("reload");
    localStorage.removeItem("test_start_date");
    expect(shouldShowSectionStartModal()).toBe(true);
  });
});

describe("useSectionQuestionNumber", () => {
  beforeEach(() => sessionStorage.clear());

  it("restores the section's question number after a reload", () => {
    const first = renderHook(() => useSectionQuestionNumber("see-and-repeat", false));
    expect(first.result.current[0]).toBe(1);
    act(() => first.result.current[1]((n) => n + 1));
    act(() => first.result.current[1]((n) => n + 1));
    expect(first.result.current[0]).toBe(3);
    first.unmount();

    const reloaded = renderHook(() => useSectionQuestionNumber("see-and-repeat", true));
    expect(reloaded.result.current[0]).toBe(3);
    act(() => reloaded.result.current[1]((n) => n + 1));
    expect(sessionStorage.getItem("comm_section_question_number:see-and-repeat")).toBe("4");
  });

  it("a fresh section start begins at 1 and replaces an old attempt's number", () => {
    sessionStorage.setItem("comm_section_question_number:see-and-repeat", "6");
    const fresh = renderHook(() => useSectionQuestionNumber("see-and-repeat", false));
    expect(fresh.result.current[0]).toBe(1);
    expect(sessionStorage.getItem("comm_section_question_number:see-and-repeat")).toBe("1");
  });

  it("keeps sections apart", () => {
    sessionStorage.setItem("comm_section_question_number:see-and-repeat", "5");
    const other = renderHook(() => useSectionQuestionNumber("listen-and-repeat", true));
    expect(other.result.current[0]).toBe(1);
  });
});
