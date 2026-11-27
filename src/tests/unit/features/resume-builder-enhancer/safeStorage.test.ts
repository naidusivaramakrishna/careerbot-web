/**
 * A full browser storage (QuotaExceededError) crashed the editor, because the enhancer's saved copy of its suggestions
 * was written without a guard. The write is a convenience: it must never throw, and when the storage is full it may
 * drop the cached copies of OTHER resumes (the server record rebuilds them) to make room.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { toast } from "sonner";
import { isQuotaError, resetStorageFullNotice, safeSetItem, STORAGE_FULL_MESSAGE } from "@/modules/candidate-features/resume-builder/creation/_utils/safeStorage";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const SUGGESTIONS = "careerbot:enhanced-fixed-suggestions:";
const HIGHLIGHTS = "ats-fixed-text:";

/** An in-memory Storage that refuses a write once its contents would exceed `limit` characters, as a browser does. */
class LimitedStorage implements Storage {
  private data = new Map<string, string>();
  constructor(private limit: number) {}
  get length() { return this.data.size; }
  key(index: number) { return Array.from(this.data.keys())[index] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  removeItem(key: string) { this.data.delete(key); }
  clear() { this.data.clear(); }
  used() { return Array.from(this.data.entries()).reduce((n, [k, v]) => n + k.length + v.length, 0); }
  setItem(key: string, value: string) {
    const without = this.used() - (this.data.has(key) ? key.length + (this.data.get(key) ?? "").length : 0);
    if (without + key.length + value.length > this.limit) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    this.data.set(key, String(value));
  }
  keys() { return Array.from(this.data.keys()).sort(); }
}

const original = Object.getOwnPropertyDescriptor(window, "localStorage");
const install = (storage: Storage | (() => never)) =>
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    ...(typeof storage === "function" ? { get: storage } : { value: storage }),
  });

afterEach(() => {
  if (original) Object.defineProperty(window, "localStorage", original);
  vi.mocked(toast.error).mockClear();
  resetStorageFullNotice();
});

describe("isQuotaError", () => {
  it.each([
    [new DOMException("full", "QuotaExceededError")],
    [Object.assign(new Error("full"), { name: "NS_ERROR_DOM_QUOTA_REACHED" })],
    [Object.assign(new Error("full"), { code: 22 })],
    [Object.assign(new Error("full"), { code: 1014 })],
  ])("knows a full storage in every browser's wording (%#)", (error) => {
    expect(isQuotaError(error)).toBe(true);
  });

  it("does not take other errors for a full storage", () => {
    expect(isQuotaError(new DOMException("blocked", "SecurityError"))).toBe(false);
    expect(isQuotaError(new Error("boom"))).toBe(false);
    expect(isQuotaError(null)).toBe(false);
  });
});

describe("safeSetItem", () => {
  let storage: LimitedStorage;
  beforeEach(() => {
    storage = new LimitedStorage(500);
    install(storage);
  });

  it("saves the value when there is room", () => {
    expect(safeSetItem("k", "value")).toBe(true);
    expect(storage.getItem("k")).toBe("value");
  });

  it("does not throw when the storage is full and there is nothing it may drop, and says it was not saved", () => {
    storage.setItem("cached_resume_data", "x".repeat(450));

    expect(() => safeSetItem(`${SUGGESTIONS}r1`, "y".repeat(100))).not.toThrow();
    expect(safeSetItem(`${SUGGESTIONS}r1`, "y".repeat(100))).toBe(false);
    expect(storage.getItem("cached_resume_data")).toBe("x".repeat(450));     // never dropped: it is not a rebuildable copy
  });

  it("drops other resumes' cached copies to make room, biggest first, and stops once it fits", () => {
    storage.setItem(`${SUGGESTIONS}old-big`, "a".repeat(150));
    storage.setItem(`${SUGGESTIONS}old-small`, "b".repeat(40));
    storage.setItem(`${HIGHLIGHTS}old-text`, "c".repeat(100));

    expect(safeSetItem(`${SUGGESTIONS}current`, "d".repeat(150))).toBe(true);

    expect(storage.getItem(`${SUGGESTIONS}current`)).toBe("d".repeat(150));
    expect(storage.getItem(`${SUGGESTIONS}old-big`)).toBeNull();                // the biggest went first
    expect(storage.getItem(`${SUGGESTIONS}old-small`)).not.toBeNull();         // and the rest stayed once there was room
  });

  it("keeps the resume in use: neither its suggestions nor its text highlights are dropped", () => {
    storage.setItem(`${SUGGESTIONS}mine`, "a".repeat(100));
    storage.setItem(`${HIGHLIGHTS}mine`, "b".repeat(100));
    storage.setItem(`${SUGGESTIONS}other`, "c".repeat(160));

    expect(safeSetItem("score:mine", "z".repeat(90), { keepFor: "mine" })).toBe(true);

    expect(storage.getItem(`${SUGGESTIONS}mine`)).not.toBeNull();
    expect(storage.getItem(`${HIGHLIGHTS}mine`)).not.toBeNull();
    expect(storage.getItem(`${SUGGESTIONS}other`)).toBeNull();
  });

  it("keeps only the resume in use, by its exact id: another resume whose id ends the same way can be dropped", () => {
    storage.setItem(`${SUGGESTIONS}12`, "a".repeat(100));
    storage.setItem(`${HIGHLIGHTS}12`, "b".repeat(100));
    storage.setItem(`${SUGGESTIONS}112`, "c".repeat(160));

    expect(safeSetItem("score:12", "z".repeat(90), { keepFor: "12" })).toBe(true);

    expect(storage.getItem(`${SUGGESTIONS}12`)).not.toBeNull();
    expect(storage.getItem(`${HIGHLIGHTS}12`)).not.toBeNull();
    expect(storage.getItem(`${SUGGESTIONS}112`)).toBeNull();
  });

  it("never drops anything that is not a rebuildable copy", () => {
    storage.setItem("cached_resume_data", "a".repeat(100));
    storage.setItem("userEmail", "me@example.com");
    storage.setItem(`${SUGGESTIONS}other`, "b".repeat(200));

    safeSetItem(`${SUGGESTIONS}current`, "c".repeat(120));

    expect(storage.getItem("cached_resume_data")).toBe("a".repeat(100));
    expect(storage.getItem("userEmail")).toBe("me@example.com");
  });

  it("replaces its own earlier value instead of counting it twice", () => {
    storage.setItem("cached_resume_data", "f".repeat(100));
    storage.setItem(`${SUGGESTIONS}current`, "a".repeat(200));

    // 330 only fits because the 200 it replaces no longer counts
    expect(safeSetItem(`${SUGGESTIONS}current`, "b".repeat(330))).toBe(true);
    expect(storage.getItem(`${SUGGESTIONS}current`)).toBe("b".repeat(330));

    // a value that cannot fit even so is refused, and the earlier one is left as it was
    expect(safeSetItem(`${SUGGESTIONS}current`, "c".repeat(450))).toBe(false);
    expect(storage.getItem(`${SUGGESTIONS}current`)).toBe("b".repeat(330));
  });

  it("does not drop anything for an error that is not a full storage", () => {
    const blocking = new LimitedStorage(1000);
    blocking.setItem(`${SUGGESTIONS}other`, "a".repeat(50));
    blocking.setItem = () => { throw new DOMException("blocked", "SecurityError"); };
    install(blocking);

    expect(safeSetItem("k", "v")).toBe(false);
    expect(blocking.getItem(`${SUGGESTIONS}other`)).not.toBeNull();
  });

  it("returns false instead of throwing when the browser denies access to storage at all", () => {
    install(() => { throw new DOMException("denied", "SecurityError"); });

    expect(() => safeSetItem("k", "v")).not.toThrow();
    expect(safeSetItem("k", "v")).toBe(false);
  });
});

describe("safeSetItem: the changed-text baseline is never evicted", () => {
  it("drops cached fix copies of other resumes to make room, and leaves another resume's baseline alone", () => {
    const storage = new LimitedStorage(400);
    install(storage);
    storage.setItem("ats-changed-text-baseline:other", "b".repeat(100));
    storage.setItem(SUGGESTIONS + "other", "s".repeat(150));
    safeSetItem(HIGHLIGHTS + "mine", "m".repeat(200));
    expect(storage.keys()).toContain("ats-changed-text-baseline:other");
    expect(storage.keys()).not.toContain(SUGGESTIONS + "other");
    expect(storage.keys()).toContain(HIGHLIGHTS + "mine");
  });
});

describe("safeSetItem: another resume's text highlights are never dropped", () => {
  // Another resume's fixed-suggestions copy is rebuilt from the server; its highlights are not. A bigger highlights copy
  // must not be dropped while a suggestions copy could still make room.
  it("drops other resumes' suggestion copies before any highlights copy, even a bigger one", () => {
    const storage = new LimitedStorage(500);
    install(storage);
    storage.setItem(`${HIGHLIGHTS}other`, "h".repeat(200));
    storage.setItem(`${SUGGESTIONS}other`, "s".repeat(100));

    expect(safeSetItem(`${SUGGESTIONS}mine`, "m".repeat(150))).toBe(true);

    expect(storage.keys()).toContain(`${HIGHLIGHTS}other`);
    expect(storage.keys()).not.toContain(`${SUGGESTIONS}other`);
  });

  // ai-review at 31b30c80 (STILL-OPEN after the tiers): the highlights were still dropped as a last resort, and nothing
  // rebuilds them. The write now fails, visibly, and the highlights stay.
  it("keeps every highlights copy when dropping the suggestion copies is not enough: the write fails with a visible error", () => {
    const storage = new LimitedStorage(500);
    install(storage);
    storage.setItem(`${HIGHLIGHTS}other`, "h".repeat(200));
    storage.setItem(`${SUGGESTIONS}other`, "s".repeat(50));

    expect(safeSetItem(`${SUGGESTIONS}mine`, "m".repeat(300))).toBe(false);

    expect(storage.getItem(`${HIGHLIGHTS}other`)).toBe("h".repeat(200));
    expect(storage.getItem(`${SUGGESTIONS}mine`)).toBeNull();
    expect(toast.error).toHaveBeenCalledWith(STORAGE_FULL_MESSAGE, { id: "careerbot-storage-full" });

    // a later failed write (a background effect writing again) does not bring the notice back
    expect(safeSetItem(`${SUGGESTIONS}mine`, "m".repeat(301))).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("writing a highlights copy never drops another resume's highlights or baseline either", () => {
    const storage = new LimitedStorage(400);
    install(storage);
    storage.setItem(`${HIGHLIGHTS}other`, "h".repeat(150));
    storage.setItem("ats-changed-text-baseline:other", "b".repeat(100));

    expect(safeSetItem(`${HIGHLIGHTS}mine`, "m".repeat(200))).toBe(false);

    expect(storage.getItem(`${HIGHLIGHTS}other`)).toBe("h".repeat(150));
    expect(storage.getItem("ats-changed-text-baseline:other")).toBe("b".repeat(100));
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("shows no error when the write fits after dropping a suggestions copy, or fails for another reason", () => {
    const storage = new LimitedStorage(500);
    install(storage);
    storage.setItem(`${SUGGESTIONS}other`, "s".repeat(200));
    expect(safeSetItem(`${SUGGESTIONS}mine`, "m".repeat(300))).toBe(true);

    const blocking = new LimitedStorage(1000);
    blocking.setItem = () => { throw new DOMException("blocked", "SecurityError"); };
    install(blocking);
    expect(safeSetItem("k", "v")).toBe(false);

    expect(toast.error).not.toHaveBeenCalled();
  });
});
