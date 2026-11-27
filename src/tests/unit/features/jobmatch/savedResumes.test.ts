import { beforeEach, describe, expect, it } from "vitest";
import { forgetSavedResume, loadSavedResumes, rememberParsedResume, SAVED_RESUMES_KEY, savedResumesClearCount } from "@/modules/b2c/jobmatch/wizard/savedResumes";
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

// A parse that was running when the list was cleared (a sign-in or session end) compares this count before writing.
describe("Job Match saved resumes: clear count", () => {
  const otherTab = (key: string | null, newValue: string | null) =>
    window.dispatchEvent(new StorageEvent("storage", { key, newValue }));

  it("changes when this tab clears the list", () => {
    const before = savedResumesClearCount();
    clearJobMatchSavedResumes();
    expect(savedResumesClearCount()).toBe(before + 1);
  });

  it("changes when another tab removes the list or clears all storage", () => {
    const before = savedResumesClearCount();
    otherTab(SAVED_RESUMES_KEY, null);
    otherTab(null, null);
    expect(savedResumesClearCount()).toBe(before + 2);
  });

  it("does not change when another tab writes the list or touches another key (control)", () => {
    const before = savedResumesClearCount();
    otherTab(SAVED_RESUMES_KEY, "[]");
    otherTab("token_last_refreshed_at", null);
    rememberParsedResume({ id: "r1", name: "A.pdf" });
    expect(savedResumesClearCount()).toBe(before);
  });
});
