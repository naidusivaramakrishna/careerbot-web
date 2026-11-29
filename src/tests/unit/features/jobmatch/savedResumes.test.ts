import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetSavedResume, loadSavedResumes, rememberParsedResume, SAVED_RESUMES_KEY, savedResumesClearMark } from "@/modules/b2c/jobmatch/wizard/savedResumes";
import { clearJobMatchSavedResumes } from "@/modules/foundation/session";

beforeEach(() => window.localStorage.clear());

describe("Job Match saved resumes (browser list)", () => {
  it("lists parsed resumes newest first with their size", async () => {
    rememberParsedResume({ id: "r1", name: "A.pdf", sizeBytes: 100 });
    rememberParsedResume({ id: "r2", name: "B.docx" });
    const list = await loadSavedResumes();
    expect(list.map(r => r.id)).toEqual(["r2", "r1"]);
    expect(list[1]).toMatchObject({ name: "A.pdf", sizeBytes: 100 });
    expect(list[0].sizeBytes).toBeNull();
  });

  it("keeps one row when the same resume or the same file name is parsed again", async () => {
    rememberParsedResume({ id: "r1", name: "A.pdf" });
    rememberParsedResume({ id: "r2", name: "B.pdf" });
    rememberParsedResume({ id: "r1", name: "A.pdf" });
    rememberParsedResume({ id: "r3", name: "B.pdf" });
    expect((await loadSavedResumes()).map(r => r.id)).toEqual(["r3", "r1"]);
  });

  it("keeps the ten most recent and can forget one", async () => {
    for (let i = 0; i < 12; i++) rememberParsedResume({ id: `r${i}`, name: `R${i}.pdf` });
    expect(await loadSavedResumes()).toHaveLength(10);
    forgetSavedResume("r11");
    expect((await loadSavedResumes())[0].id).toBe("r10");
  });

  it("ignores stored data that is not a valid list", async () => {
    window.localStorage.setItem(SAVED_RESUMES_KEY, "{broken");
    expect(await loadSavedResumes()).toEqual([]);
    window.localStorage.setItem(SAVED_RESUMES_KEY, JSON.stringify({ generation: "", items: [{ id: 5 }, null, { id: "ok", name: "Ok.pdf" }] }));
    expect((await loadSavedResumes()).map(r => r.id)).toEqual(["ok"]);
  });
});

// A clear in one tab and a write in another cannot be made one step. The list is stored with the generation it was
// written for, so the order of the two does not matter.
describe("Job Match saved resumes: a clear in another tab while a resume is being saved", () => {
  const otherTab = async () => {
    vi.resetModules();
    return import("@/modules/foundation/session");
  };
  /** Runs `step` once, on the first localStorage call of the given kind for the given key. */
  const during = (method: "getItem" | "setItem", key: string, step: () => void) => {
    const storage = window.localStorage;
    const real = storage[method].bind(storage) as (...a: unknown[]) => unknown;
    let done = false;
    const spy = vi.spyOn(storage, method).mockImplementation(((...args: unknown[]) => {
      if (!done && args[0] === key) { done = true; step(); }
      return real(...args);
    }) as never);
    return () => { spy.mockRestore(); return done; };
  };

  it("a clear that lands after the mark was checked, just before the write, still keeps the row out", async () => {
    const other = await otherTab();
    const since = savedResumesClearMark();
    // rememberParsedResume has compared the mark and read the list; the other tab signs out; then the write happens.
    const restore = during("setItem", SAVED_RESUMES_KEY, () => other.clearJobMatchSavedResumes());
    rememberParsedResume({ id: "r1", name: "Previous_Account.pdf" }, since);
    expect(restore()).toBe(true);
    expect(window.localStorage.getItem(SAVED_RESUMES_KEY)).not.toBeNull(); // the late write did land
    expect(await loadSavedResumes()).toEqual([]);
    expect(window.localStorage.getItem(SAVED_RESUMES_KEY)).toBeNull(); // and is not kept on the device
  });

  it("a write that lands between the clear's removal and its mark update is not listed either", async () => {
    const other = await otherTab();
    const since = savedResumesClearMark();
    // The other tab has removed the list and is about to set its mark; this tab's parse finishes right then.
    const restore = during("setItem", "jm_savedResumesCleared", () => rememberParsedResume({ id: "r1", name: "Previous_Account.pdf" }, since));
    other.clearJobMatchSavedResumes();
    expect(restore()).toBe(true);
    expect(await loadSavedResumes()).toEqual([]);
  });

  it("a clear before the parse finished: nothing is written", async () => {
    const since = savedResumesClearMark();
    (await otherTab()).clearJobMatchSavedResumes();
    rememberParsedResume({ id: "r1", name: "Previous_Account.pdf" }, since);
    expect(window.localStorage.getItem(SAVED_RESUMES_KEY)).toBeNull();
  });

  it("the next account's own resumes are listed after the clear (control)", async () => {
    rememberParsedResume({ id: "r1", name: "Previous_Account.pdf" });
    (await otherTab()).clearJobMatchSavedResumes();
    const since = savedResumesClearMark();
    rememberParsedResume({ id: "r2", name: "Next_Account.pdf" }, since);
    expect((await loadSavedResumes()).map(r => r.id)).toEqual(["r2"]);
  });

  it("with no clear, a resume saved with its mark is listed with the earlier ones (control)", async () => {
    rememberParsedResume({ id: "r1", name: "A.pdf" });
    const since = savedResumesClearMark();
    rememberParsedResume({ id: "r2", name: "B.pdf" }, since);
    expect((await loadSavedResumes()).map(r => r.id)).toEqual(["r2", "r1"]);
  });
});

// A parse that was running when the list was cleared (a sign-in or session end) compares this mark before writing.
describe("Job Match saved resumes: clear mark", () => {
  // Another tab: its own copy of the module (its own in-memory state) on the same localStorage.
  const otherTab = async () => {
    vi.resetModules();
    return import("@/modules/foundation/session");
  };

  it("changes when this tab clears the list", () => {
    const before = savedResumesClearMark();
    clearJobMatchSavedResumes();
    expect(savedResumesClearMark()).not.toBe(before);
  });

  it("changes when another tab clears it, even when the list was already empty", async () => {
    expect(window.localStorage.getItem(SAVED_RESUMES_KEY)).toBeNull();
    const before = savedResumesClearMark();
    (await otherTab()).clearJobMatchSavedResumes();
    expect(savedResumesClearMark()).not.toBe(before);
  });

  it("does not change when a resume is saved or another key changes (control)", () => {
    const before = savedResumesClearMark();
    rememberParsedResume({ id: "r1", name: "A.pdf" });
    window.localStorage.setItem("token_last_refreshed_at", "1");
    expect(savedResumesClearMark()).toBe(before);
  });
});
