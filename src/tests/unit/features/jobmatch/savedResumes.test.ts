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
    window.localStorage.setItem(SAVED_RESUMES_KEY, JSON.stringify([{ id: 5 }, null, { id: "ok", name: "Ok.pdf" }]));
    expect((await loadSavedResumes()).map(r => r.id)).toEqual(["ok"]);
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
