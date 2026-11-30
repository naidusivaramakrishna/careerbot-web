/**
 * After applying ONE fix (the project's company), every project appeared twice, all of it highlighted.
 *
 * The server's copy of a project comes back re-formatted (description markup, a company added, an id assigned), so it
 * never equals the editor's copy field for field. The merge recognised "the same entry" only by identical content, so
 * the editor's id-less copy was taken for a new, unsaved entry and appended next to the server's: [A, B] became
 * [A, B, A, B]. An entry is now recognised by who it is (exact name, or organisation + role + start date).
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({}));
import { mergeSectionPreservingLocalIdLess as merge } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

const project = (extra: Record<string, unknown> = {}) => ({
  title: "Tic Tac Toe Game", company: "IBM", technologies: ["Python", "Tkinter"],
  description: "<ul><li>Built a game</li></ul>", startDate: "", endDate: "", link: "", ...extra,
});
const quiz = (extra: Record<string, unknown> = {}) => ({
  title: "Quiz App", company: "", technologies: ["Python"],
  description: "<ul><li>Built a quiz</li></ul>", startDate: "", endDate: "", link: "", ...extra,
});
const titles = (items: unknown) => (items as Array<{ title?: string; id?: string }>).map((p) => p.title);

describe("a project whose server copy was re-formatted by a fix", () => {
  const local = [project(), quiz()];                                              // the editor's own entries: no id

  it.each([false, true])("is not duplicated when the server returns it with an id (fixResponse=%s)", (fix) => {
    const server = [project({ id: "n1", description: "Built a game" }), quiz({ id: "n2", description: "Built a quiz" })];
    const merged = merge(server, local, fix);
    expect(titles(merged)).toEqual(["Tic Tac Toe Game", "Quiz App"]);
    expect(merged).toEqual(server);
  });

  it("is not duplicated when the server returns it without an id on a fix response, even for a short title", () => {
    const server = [project({ description: "Built a game" }), quiz({ description: "Built a quiz" })];
    expect(titles(merge(server, local, true))).toEqual(["Tic Tac Toe Game", "Quiz App"]);
  });

  it("is unchanged when the content is identical", () => {
    const server = [project({ id: "n1" }), quiz({ id: "n2" })];
    expect(merge(server, local)).toEqual(server);
  });

  it("stays stable across repeated syncs", () => {
    const server = [project({ id: "n1", description: "x" }), quiz({ id: "n2", description: "y" })];
    let current: unknown = local;
    for (let i = 0; i < 4; i++) current = merge(server, current, i % 2 === 0);
    expect(current).toHaveLength(2);
  });
});

describe("what must still be kept", () => {
  const saved = [project({ id: "n1" }), quiz({ id: "n2" })];

  it("a genuinely new project the user has not saved yet", () => {
    const fresh = project({ title: "Chat Bot", company: "" });
    expect(merge(saved, [...saved, fresh], true)).toEqual([...saved, fresh]);
    expect(merge(saved, [...saved, fresh])).toEqual([...saved, fresh]);
  });

  it("a new project whose title only extends a saved title", () => {
    const fresh = project({ title: "Quiz App Mobile Edition", company: "" });
    expect(titles(merge(saved, [...saved, fresh], true))).toEqual(["Tic Tac Toe Game", "Quiz App", "Quiz App Mobile Edition"]);
  });

  it("the user's own unsaved edit of an id-less entry on an ordinary sync, when the server copy is id-less too", () => {
    const server = [project()];
    const edited = [project({ description: "<ul><li>Built a game, then a bot</li></ul>" })];
    expect(merge(server, edited)).toEqual([...server, ...edited]);
  });

  it("an entry with no name and no organisation/role: nothing is matched on a guess", () => {
    const server = [{ id: "n1", note: "a" }];
    const local = [{ note: "b" }];
    expect(merge(server, local)).toEqual([...server, ...local]);
  });
});

describe("job-like and education entries", () => {
  const job = (extra: Record<string, unknown> = {}) => ({
    company: "Acme", role: "Developer", startDate: "Jan 22", endDate: "Dec 22", description: "<p>Built</p>", ...extra,
  });

  it("drops the editor's copy of a job the server returned with an id", () => {
    const server = [job({ id: "j1", description: "Built" })];
    expect(merge(server, [job()])).toEqual(server);
  });

  it("keeps a second stint with the same company and role but another start date", () => {
    const server = [job({ id: "j1" })];
    const rehire = job({ startDate: "Mar 24", endDate: "" });
    expect(merge(server, [job(), rehire], true)).toEqual([...server, rehire]);
  });

  it("matches an education entry by school, degree and start date", () => {
    const edu = (extra: Record<string, unknown> = {}) => ({ school: "APSWRS", degree: "Intermediate", startDate: "Jun 17", endDate: "", ...extra });
    const server = [edu({ id: "e1", endDate: "2019" })];
    expect(merge(server, [edu()])).toEqual(server);
    const other = edu({ degree: "Secondary" });
    expect(merge(server, [edu(), other])).toEqual([...server, other]);
  });
});

describe("a new id-less entry that shares its name with a saved entry the editor already holds", () => {
  const cert = (extra: Record<string, unknown> = {}) => ({ name: "AWS Solutions Architect", issuedBy: "Amazon", year: "2021", ...extra });

  it.each([false, true])("a renewed certificate survives an unrelated sync (fixResponse=%s)", (fix) => {
    const server = [cert({ id: "c1" })];
    const renewed = cert({ year: "2025" });
    expect(merge(server, [cert({ id: "c1" }), renewed], fix)).toEqual([...server, renewed]);
  });

  it("a second project of the same title survives an unrelated sync", () => {
    const server = [project({ id: "n1" })];
    const second = project({ company: "", description: "<ul><li>Rewrote it in Rust</li></ul>" });
    expect(merge(server, [project({ id: "n1" }), second])).toEqual([...server, second]);
  });

  it("an id-less copy identical to the entry the editor holds under its id is dropped, not added twice", () => {
    const server = [cert({ id: "c1", year: "2021 " })];                     // the server's copy, re-formatted
    expect(merge(server, [cert({ id: "c1" }), cert()])).toEqual(server);
  });

  it("the stale id-less copy is still dropped when the editor does not hold the saved entry's id yet", () => {
    const server = [cert({ id: "c1", year: "2021 " })];
    expect(merge(server, [cert()])).toEqual(server);
  });
});
