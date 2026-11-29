/**
 * sectionTitleStorage: the names a user gave to a resume's sections, kept in this browser per account and resume.
 * Reading never writes; bad, blank or missing records read as "no names"; saving `{}` removes the record; the hook follows
 * a save in this tab and a change made in another tab, and returns the same object while nothing changes.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SECTION_TITLES_EVENT,
  peekSectionTitles,
  saveSectionTitles,
  sectionTitlesKey,
  useSectionTitles,
} from "@/modules/candidate-features/resume-builder/creation/_lib/sectionTitleStorage";

const EMAIL = "a@x.com";

// vitest.setup.ts replaces localStorage with an in-memory store whose methods are vi.fn()s.
const store = {
  getItem: vi.mocked(localStorage.getItem),
  setItem: vi.mocked(localStorage.setItem),
  removeItem: vi.mocked(localStorage.removeItem),
};

beforeEach(() => {
  localStorage.clear();
  store.setItem.mockClear();
  store.removeItem.mockClear();
});
afterEach(() => localStorage.clear());

describe("sectionTitlesKey", () => {
  it("is one record per account and resume, with a stand-in for no account", () => {
    expect(sectionTitlesKey(EMAIL, "r1")).toBe("sectionTitles_a@x.com_r1");
    expect(sectionTitlesKey(null, "r1")).toBe("sectionTitles_anon_r1");
    expect(sectionTitlesKey("", "r1")).toBe("sectionTitles_anon_r1");
  });
});

describe("peekSectionTitles", () => {
  it("reads what was saved, for that account and resume only", () => {
    saveSectionTitles(EMAIL, "r1", { "Work Experience": "Career History" });
    expect(peekSectionTitles(EMAIL, "r1")).toEqual({ "Work Experience": "Career History" });
    expect(peekSectionTitles(EMAIL, "r2")).toEqual({});
    expect(peekSectionTitles("b@x.com", "r1")).toEqual({});
  });

  it("is empty without a resume id or a record, and writes nothing", () => {
    expect(peekSectionTitles(EMAIL, null)).toEqual({});
    expect(peekSectionTitles(EMAIL, undefined)).toEqual({});
    expect(peekSectionTitles(EMAIL, "r1")).toEqual({});
    expect(store.setItem).not.toHaveBeenCalled();
    expect(store.removeItem).not.toHaveBeenCalled();
  });

  it.each([
    ["not JSON", "{oops"],
    ["null", "null"],
    ["an array", '["Skills","Tools"]'],
    ["a string", '"Tools"'],
    ["a number", "42"],
  ])("reads a record that is %s as no names, and leaves it in place", (_label, raw) => {
    localStorage.setItem(sectionTitlesKey(EMAIL, "r1"), raw);
    expect(peekSectionTitles(EMAIL, "r1")).toEqual({});
    expect(localStorage.getItem(sectionTitlesKey(EMAIL, "r1"))).toBe(raw);
  });

  it("drops blank and non-text names and keeps the others", () => {
    localStorage.setItem(
      sectionTitlesKey(EMAIL, "r1"),
      JSON.stringify({ Skills: "Tools", Education: "", Projects: "   ", Awards: 3, Hobbies: null, Patents: { a: 1 } }),
    );
    expect(peekSectionTitles(EMAIL, "r1")).toEqual({ Skills: "Tools" });
  });

  it("keeps a section literally named like an Object member as its own entry, and inherits nothing", () => {
    localStorage.setItem(sectionTitlesKey(EMAIL, "r1"), '{"__proto__":"Proto Club","constructor":"Builders"}');
    const titles = peekSectionTitles(EMAIL, "r1");
    expect(Object.keys(titles).sort()).toEqual(["__proto__", "constructor"]);
    expect(titles["__proto__"]).toBe("Proto Club");
    expect(titles["constructor"]).toBe("Builders");
    // no inherited members either: a section named "toString" has no name
    expect(peekSectionTitles(EMAIL, "r2")["toString"]).toBeUndefined();
  });

  it("reads as no names when the browser refuses storage", () => {
    store.getItem.mockImplementationOnce(() => {
      throw new Error("SecurityError");
    });
    expect(peekSectionTitles(EMAIL, "r1")).toEqual({});
  });
});

describe("saveSectionTitles", () => {
  it("removes the record when no section has a name any more", () => {
    saveSectionTitles(EMAIL, "r1", { Skills: "Tools" });
    expect(localStorage.getItem(sectionTitlesKey(EMAIL, "r1"))).not.toBeNull();
    saveSectionTitles(EMAIL, "r1", {});
    expect(localStorage.getItem(sectionTitlesKey(EMAIL, "r1"))).toBeNull();
  });

  it("does nothing without a resume id", () => {
    const listener = vi.fn();
    window.addEventListener(SECTION_TITLES_EVENT, listener);
    saveSectionTitles(EMAIL, null, { Skills: "Tools" });
    window.removeEventListener(SECTION_TITLES_EVENT, listener);
    expect(store.setItem).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  it("tells this tab, even when the browser refuses to store the record", () => {
    const listener = vi.fn();
    window.addEventListener(SECTION_TITLES_EVENT, listener);
    store.setItem.mockImplementationOnce(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => saveSectionTitles(EMAIL, "r1", { Skills: "Tools" })).not.toThrow();
    window.removeEventListener(SECTION_TITLES_EVENT, listener);
    expect(listener).toHaveBeenCalledTimes(1);
    saveSectionTitles(EMAIL, "r1", {}); // clean up the name kept for this page (see the next test)
  });

  it("keeps a name the browser refused to store for this page, until a save is stored", () => {
    saveSectionTitles(EMAIL, "r1", { Skills: "Tools" });
    const { result } = renderHook(() => useSectionTitles(EMAIL, "r1"));
    store.setItem.mockImplementationOnce(() => {
      throw new Error("QuotaExceededError");
    });
    act(() => saveSectionTitles(EMAIL, "r1", { Skills: "Tools", Education: "Studies" }));
    expect(result.current).toEqual({ Skills: "Tools", Education: "Studies" });
    expect(peekSectionTitles(EMAIL, "r1")).toEqual({ Skills: "Tools", Education: "Studies" });
    expect(localStorage.getItem(sectionTitlesKey(EMAIL, "r1"))).toBe(JSON.stringify({ Skills: "Tools" }));
    // a removal the browser refuses is kept too
    store.removeItem.mockImplementationOnce(() => {
      throw new Error("SecurityError");
    });
    act(() => saveSectionTitles(EMAIL, "r1", {}));
    expect(result.current).toEqual({});
    // the next save that is stored replaces what was kept
    act(() => saveSectionTitles(EMAIL, "r1", { Awards: "Honours" }));
    expect(result.current).toEqual({ Awards: "Honours" });
    expect(peekSectionTitles(EMAIL, "r1")).toEqual({ Awards: "Honours" });
    saveSectionTitles(EMAIL, "r1", {});
    expect(peekSectionTitles(EMAIL, "r1")).toEqual({});
  });

  it("keeps a name for this page when the browser blocks storage altogether", () => {
    const { result } = renderHook(() => useSectionTitles(EMAIL, "r1"));
    const original = Object.getOwnPropertyDescriptor(window, "localStorage")!;
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("SecurityError");
      },
    });
    try {
      act(() => saveSectionTitles(EMAIL, "r1", { Skills: "Tools" }));
      expect(result.current).toEqual({ Skills: "Tools" });
    } finally {
      Object.defineProperty(window, "localStorage", original);
    }
    act(() => saveSectionTitles(EMAIL, "r1", {}));
    expect(result.current).toEqual({});
  });

  it("lets another tab's stored change replace a name this tab could not store", () => {
    const { result } = renderHook(() => useSectionTitles(EMAIL, "r1"));
    store.setItem.mockImplementationOnce(() => {
      throw new Error("QuotaExceededError");
    });
    act(() => saveSectionTitles(EMAIL, "r1", { Skills: "Tools" }));
    expect(result.current).toEqual({ Skills: "Tools" });
    act(() => {
      localStorage.setItem(sectionTitlesKey(EMAIL, "r1"), JSON.stringify({ Education: "Studies" }));
      window.dispatchEvent(new StorageEvent("storage", { key: sectionTitlesKey(EMAIL, "r1") }));
    });
    expect(result.current).toEqual({ Education: "Studies" });
    expect(peekSectionTitles(EMAIL, "r1")).toEqual({ Education: "Studies" });
  });
});

describe("useSectionTitles", () => {
  it("follows a save in this tab, and a removal", () => {
    const { result } = renderHook(() => useSectionTitles(EMAIL, "r1"));
    expect(result.current).toEqual({});
    act(() => saveSectionTitles(EMAIL, "r1", { Education: "Studies" }));
    expect(result.current).toEqual({ Education: "Studies" });
    act(() => saveSectionTitles(EMAIL, "r1", {}));
    expect(result.current).toEqual({});
  });

  it("follows a change made in another tab (the storage event)", () => {
    const { result } = renderHook(() => useSectionTitles(EMAIL, "r1"));
    act(() => {
      localStorage.setItem(sectionTitlesKey(EMAIL, "r1"), JSON.stringify({ Skills: "Tools" }));
      window.dispatchEvent(new StorageEvent("storage", { key: sectionTitlesKey(EMAIL, "r1") }));
    });
    expect(result.current).toEqual({ Skills: "Tools" });
  });

  it("returns the same object while the record does not change", () => {
    saveSectionTitles(EMAIL, "r1", { Skills: "Tools" });
    const { result, rerender } = renderHook(() => useSectionTitles(EMAIL, "r1"));
    const first = result.current;
    rerender();
    act(() => saveSectionTitles(EMAIL, "r2", { Skills: "Other resume" })); // another resume's record
    expect(result.current).toBe(first);
  });

  it("is empty without a resume id", () => {
    saveSectionTitles(EMAIL, "r1", { Skills: "Tools" });
    const { result } = renderHook(() => useSectionTitles(EMAIL, null));
    expect(result.current).toEqual({});
  });
});
