/**
 * Dragging the skill categories: the editor lists one row per category with a handle, a drag saves the new order and
 * the preview data follows it. Real ResumeProvider, side panel and editor list; the network is replaced, and the drop is
 * handed to the editor's drag context (jsdom has no layout to drag in).
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";

const drop = vi.hoisted(() => ({ end: undefined as undefined | ((result: unknown) => void) }));
vi.mock("@hello-pangea/dnd", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@hello-pangea/dnd")>();
  const { createElement } = await import("react");
  return {
    ...actual,
    DragDropContext: (props: React.ComponentProps<typeof actual.DragDropContext>) => {
      drop.end = props.onDragEnd as (result: unknown) => void;
      return createElement(actual.DragDropContext, props);
    },
  };
});
const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } } }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/resume-core/resumeApi")>()),
  getResumeById: vi.fn(),
  autoSaveResume: vi.fn(async () => null),
  updateResume: vi.fn(async () => ({})),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  getAllResumes: vi.fn().mockResolvedValue([]),
}));
const ORDER = vi.hoisted(() => ["Personal Info", "Skills", "Education"]);
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => ORDER) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider, useResume, type ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { autoSaveResume, getResumeById, updateResume } from "@/modules/candidate-features/resume-core/resumeApi";
import { inCategoryOrder, inSkillOrder, renamedInOrder, savedOrder } from "@/modules/candidate-features/resume-builder/creation/_utils/skillCategoryOrder";
import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/resumeMappers";
import { toast } from "sonner";

const EMAIL = "ada@example.com";
const resume = (order?: string[]) => ({
  id: "R1",
  personalInfo: { fullname: "Ada Lovelace", email: EMAIL, phone: "+919876543210", location: "Pune" },
  professionalSummary: { summary: "Engineer.", targetRole: "Engineer" },
  education: [{ id: "e1", school: "Pune University", degree: "BSc", gpa: "8.0" }],
  skills: {
    programmingLanguages: [{ id: "s1", name: "Java" }, { id: "s2", name: "Python" }],
    custom_skills: { cloud_devops: [{ id: "s3", name: "Docker" }], design_tools: [{ id: "s4", name: "Figma" }] },
  },
  workExperience: [], projects: [], certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], customSections: [],
  ...(order ? { skillCategoryOrder: order } : {}),
});

let latest: ResumeData;
const Probe = () => {
  latest = useResume().resumeData;
  return null;
};
const open = async (data: ReturnType<typeof resume> = resume()) => {
  vi.mocked(getResumeById).mockImplementation(async () => structuredClone(data) as never);
  render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
      <Probe />
    </ResumeProvider>,
  );
  await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
  fireEvent.click(screen.getByText("Skills", { selector: "span" }));
  await waitFor(() => expect(screen.getByRole("list", { name: "Skills items" })).toBeInTheDocument());
};
const rows = () => Array.from(
  screen.getByRole("list", { name: "Skills items" }).querySelectorAll<HTMLElement>('[role="listitem"][aria-label]'),
  (row) => row.getAttribute("aria-label")!,
);
const skillsShown = () => within(screen.getByRole("list", { name: "Skills items" })).getAllByRole("checkbox").map((box) => box.getAttribute("aria-label")!.replace(/^Show | on the resume$/g, ""));
const move = async (from: number, to: number) => {
  await act(async () => {
    drop.end!({ type: "skill-category", draggableId: "x", source: { droppableId: "skill-category", index: from }, destination: { droppableId: "skill-category", index: to }, reason: "DROP", mode: "FLUID", combine: null });
  });
};

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  localStorage.setItem("current_resume_id", "R1");
  localStorage.setItem(`careerLevelTemplates_${EMAIL}`, JSON.stringify([{ id: "t1", name: "Software Mid-Level", domain_family: "software_engineering" }]));
  localStorage.setItem(`selectedTemplateId_${EMAIL}`, "t1");
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
});

describe("the category rows", () => {
  it("lists one row per category, each with a handle and its own skills", async () => {
    await open();
    expect(rows()).toHaveLength(3);
    for (const label of rows()) expect(screen.getByLabelText(`Move ${label}`)).toBeInTheDocument();
    expect(skillsShown()).toEqual(["Java", "Python", "Docker", "Figma"]);
  }, 90000);

  it("shows the rows in the saved order", async () => {
    await open(resume(["Design tools", "programming_languages"]));
    expect(rows()[0]).toMatch(/design tools/i);
    expect(skillsShown()).toEqual(["Figma", "Java", "Python", "Docker"]);
  }, 90000);

  const refusalsShown = () => vi.mocked(toast.error).mock.calls.filter(([message]) => message === "The new category order could not be saved.").length;
  const saves = () => vi.mocked(updateResume).mock.calls.filter(([, body]) => "skillCategoryOrder" in body);

  it("a drag moves the row with its skills and saves the whole order with an ordinary save, not an autosave", async () => {
    await open();
    await move(2, 0);
    expect(skillsShown()).toEqual(["Figma", "Java", "Python", "Docker"]);
    await waitFor(() => expect(saves()).toHaveLength(1));
    const [id, body] = saves()[0];
    expect(id).toBe("R1");
    expect(Object.keys(body)).toEqual(["skillCategoryOrder"]);
    expect(body.skillCategoryOrder![0]).toMatch(/design.?tools/i);
    expect(vi.mocked(autoSaveResume).mock.calls.filter(([, sent]) => "skillCategoryOrder" in sent)).toEqual([]);
    expect(latest.skillCategoryOrder).toEqual(body.skillCategoryOrder);
  }, 90000);

  it("a drop in the same place saves nothing", async () => {
    await open();
    await move(1, 1);
    expect(saves()).toEqual([]);
  }, 90000);

  it("moves the row that was dragged when another category has no row of its own", async () => {
    const data = resume();
    // A second category that holds only a skill already listed: it has no row
    data.skills.custom_skills = { cloud_devops: [{ id: "s9", name: "Java" }], design_tools: [{ id: "s4", name: "Figma" }], data_tools: [{ id: "s5", name: "Spark" }] } as never;
    await open(data);
    expect(skillsShown()).toEqual(["Java", "Python", "Figma", "Spark"]);
    await move(2, 1);
    await waitFor(() => expect(skillsShown()).toEqual(["Java", "Python", "Spark", "Figma"]));
  }, 90000);

  it("moves the row that was dragged when a category before it holds only blank names", async () => {
    // A resume kept in the older shape (categorizedSkills), as parser output can be
    await open({
      ...resume(),
      skills: undefined as never,
      categorizedSkills: {
        programming_languages: ["Java"], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [],
        custom_categories: [
          { id: "c1", name: "Cloud Tools", skills: ["Docker"] },
          { id: "c2", name: "Blank Tools", skills: ["", "  "] },
          { id: "c3", name: "Design Tools", skills: ["Figma"] },
        ],
      },
    } as never);
    expect(skillsShown()).toEqual(["Java", "Docker", "Figma"]);
    expect(rows()).toHaveLength(3);
    await move(2, 1); // Design Tools above Cloud Tools
    await waitFor(() => expect(skillsShown()).toEqual(["Java", "Figma", "Docker"]));
    await waitFor(() => expect(saves()).toHaveLength(1));
  }, 90000);

  it("puts the rows back and says so when the save fails", async () => {
    await open();
    vi.mocked(updateResume).mockRejectedValueOnce(new Error("offline"));
    await move(2, 0);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The new category order could not be saved."));
    await waitFor(() => expect(skillsShown()).toEqual(["Java", "Python", "Docker", "Figma"]));
  }, 90000);

  it("after two moves that both fail, shows the order the server still holds", async () => {
    await open();
    const refusals: Array<() => void> = [];
    vi.mocked(updateResume).mockImplementation(() => new Promise((_done, refuse) => { refusals.push(() => refuse(new Error("offline"))); }));
    await move(2, 0);
    await move(2, 0);
    await waitFor(() => expect(refusals).toHaveLength(1));
    await act(async () => { refusals[0](); });
    await waitFor(() => expect(refusals).toHaveLength(2));
    expect(refusalsShown()).toBe(0); // the second move is still on its way
    await act(async () => { refusals[1](); });
    await waitFor(() => expect(refusalsShown()).toBe(1));
    await waitFor(() => expect(skillsShown()).toEqual(["Java", "Python", "Docker", "Figma"]));
    vi.mocked(updateResume).mockImplementation(async () => ({}) as never);
  }, 90000);
});

describe("the order in what is printed", () => {
  const categorizedSkills = {
    programming_languages: ["Java"], frameworks: [], soft_skills: ["Teamwork"], project_management: [], marketing_sales: [],
    custom_categories: [{ id: "c1", name: "Design Tools", skills: ["Figma"] }],
  };

  it("matches a name however it is spelled and leaves unnamed categories after", () => {
    expect(inCategoryOrder(["Cloud & DevOps", "design_tools", "Other"], (name) => [name], ["Design Tools", "cloud_devops"]))
      .toEqual(["design_tools", "Cloud & DevOps", "Other"]);
  });

  it("hands the templates one list in the user's order, built-in and own categories mixed", () => {
    const printed = inSkillOrder({ categorizedSkills, skillCategoryOrder: ["design tools", "soft_skills"] }, "software_engineering");
    expect(printed.categorizedSkills!.custom_categories!.map((category) => [category.name, category.skills])).toEqual([
      ["Design Tools", ["Figma"]], ["Soft Skills", ["Teamwork"]], ["Programming Languages", ["Java"]],
    ]);
    expect(printed.categorizedSkills!.programming_languages).toEqual([]);
  });

  it("saves every name a category goes by, each once, in the order shown", () => {
    expect(savedOrder([["frameworks_libraries", "Software Frameworks Libraries", "Frameworks Libraries"], ["Design Tools", "design tools"]]))
      .toEqual(["frameworks_libraries", "Software Frameworks Libraries", "Design Tools"]);
  });

  it("keeps a renamed category in its place", () => {
    expect(renamedInOrder(["DevOps Tools", "soft_skills"], "devops tools", "Cloud Tools")).toEqual(["Cloud Tools", "soft_skills"]);
    expect(renamedInOrder(undefined, "a", "b")).toBeUndefined();
  });

  it("changes nothing without a saved order", () => {
    const data = { categorizedSkills };
    expect(inSkillOrder(data, "software_engineering")).toBe(data);
  });

  it("is read from an enhanced record, and is not shown as a section of its own", () => {
    const mapped = mapParserOutputToBuilderData({ skill_category_order: ["soft_skills", "design_tools"], personalInfo: { fullname: "Ada" } });
    expect(mapped.skillCategoryOrder).toEqual(["soft_skills", "design_tools"]);
    expect((mapped.customSections ?? []).map((section) => section.sectionName).join()).not.toMatch(/order/i);
    expect(mapParserOutputToBuilderData({ personalInfo: { fullname: "Ada" } })).not.toHaveProperty("skillCategoryOrder");
  });
});

describe("a refused category move answered after R1 was left and opened again", () => {
  // The builder page shows only its spinner while a resume loads, so the side panel and the editor unmount
  const Page = ({ id }: { id: string }) => (useResume().isLoadingResume ? <p>Loading resume data...</p> : <ResumeSide resumeId={id} builderLayout />);
  const tree = (id: string) => (
    <ResumeProvider resumeId={id}>
      <Page id={id} />
      <Probe />
    </ResumeProvider>
  );
  const orderSaves = () => vi.mocked(updateResume).mock.calls.filter(([, body]) => "skillCategoryOrder" in body);
  const openSkills = async () => {
    fireEvent.click(screen.getByText("Skills", { selector: "span" }));
    await waitFor(() => expect(screen.getByRole("list", { name: "Skills items" })).toBeInTheDocument());
  };
  const switchTo = async (view: ReturnType<typeof render>, id: string) => {
    view.rerender(tree(id));
    await waitFor(() => expect(screen.getByText("Loading resume data...")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
    expect(latest.resume_id).toBe(id);
  };
  const start = async () => {
    vi.mocked(getResumeById).mockImplementation(async (id) => structuredClone({ ...resume(), id }) as never);
    const view = render(tree("R1"));
    await waitFor(() => expect(screen.getByRole("list", { name: "Personal details" })).toBeInTheDocument(), { timeout: 30000 });
    await openSkills();
    return view;
  };

  it("does not put its older order over the order the reopened resume shows now", async () => {
    const view = await start();
    let refuse: (error: Error) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((_ok, fail) => { refuse = fail; }) as never);
    await move(2, 0);
    await waitFor(() => expect(orderSaves()).toHaveLength(1));
    await switchTo(view, "R2");
    await switchTo(view, "R1");
    await openSkills();
    // On the reopened R1 the user moves a row again, and that save is accepted
    await move(1, 0);
    await waitFor(() => expect(orderSaves()).toHaveLength(2));
    const newer = [...(latest.skillCategoryOrder ?? [])];
    expect(newer.length).toBeGreaterThan(0);
    // Only now is the first move refused
    await act(async () => { refuse(new Error("offline")); });
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(latest.skillCategoryOrder).toEqual(newer);
  }, 150000);

  it("control: without a switch the refusal still puts the order back and says so", async () => {
    await start();
    let refuse: (error: Error) => void = () => undefined;
    vi.mocked(updateResume).mockImplementationOnce(() => new Promise((_ok, fail) => { refuse = fail; }) as never);
    await move(2, 0);
    await waitFor(() => expect(latest.skillCategoryOrder?.length).toBeGreaterThan(0));
    await act(async () => { refuse(new Error("offline")); });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The new category order could not be saved."));
    expect(latest.skillCategoryOrder).toBeUndefined();
  }, 120000);
});
