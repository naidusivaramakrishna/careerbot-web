/**
 * A hidden section keeps its row in the editor list, greyed out, and "Unhide Section" shows it again in the same place,
 * so the list, the saved order and the preview (which prints the listed order) agree.
 * Real ResumeProvider, side panel and editor list; only the network is replaced.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  applyTemplateSectionOrder, applyTemplateSectionOrderKeepingExtras, layoutWithHidden, peekHiddenLayout, peekHiddenOffTemplate, peekHiddenSections,
  peekSectionOrder, restoredPosition, saveHiddenLayout, saveSectionOrder, setSectionRemoved,
} from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const ORDER = vi.hoisted(() => ["Personal Info", "Professional Summary", "Education", "Skills", "Work Experience", "Projects"]);
const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } } }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/resume-core/resumeApi")>()),
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
  deleteResumeSection: vi.fn(async () => ({})),
  getAllResumes: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({ getSectionOrder: vi.fn(() => ORDER) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

import { ResumeProvider, useResume } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import ResumeSide from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";
import { getResumeById } from "@/modules/candidate-features/resume-core/resumeApi";

const EMAIL = "ada@example.com";
const resume = {
  id: "R1",
  personalInfo: { fullname: "Ada", email: EMAIL, phone: "+911234567890", location: "Pune" },
  professionalSummary: { summary: "Engineer", targetRole: "Dev" },
  education: [{ id: "e1", institution: "Pune University", degree: "BSc" }], workExperience: [], projects: [], skills: [],
  certifications: [], achievements: [], volunteering: [], references: [], internships: [], awards: [], hobbies: [],
  interests: [], languages: [], publications: [], customSections: [],
};

/** The sections the preview prints: what the editor publishes. */
let published: string[] | null = null;
const Probe = () => { published = useResume().editorMainSections; return null; };

const pause = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });
/** Every row of the editor list, hidden ones included. */
const rows = () => screen.queryAllByRole("button", { name: /^Options for / }).map((b) => b.getAttribute("aria-label")!.replace("Options for ", ""));
const isHidden = (name: string) => screen.queryByText(`${name} (hidden)`) !== null;
/** The sections shown on the resume. */
const listed = () => rows().filter((name) => !isHidden(name));
const open = async () => {
  render(
    <ResumeProvider resumeId="R1">
      <ResumeSide resumeId="R1" builderLayout />
      <Probe />
    </ResumeProvider>,
  );
  await waitFor(() => expect(listed().length).toBeGreaterThan(3), { timeout: 15000 });
  await pause(700); // the provider's 500 ms poll has run
};
const menu = async (section: string, item: string) => {
  fireEvent.click(screen.getByRole("button", { name: `Options for ${section}` }));
  fireEvent.click(screen.getByRole("menuitem", { name: item }));
  await pause(50);
};
const addBack = async (section: string) => {
  const area = screen.getByRole("region", { name: "Additional resume sections" });
  const toggle = within(area).getByRole("button", { name: /Add New Sections/ });
  if (toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
  const button = within(area).getAllByRole("button").find((b) => {
    const text = (b.textContent ?? "").trim();
    return text === `${section}Add` || text === `${section}Has contentAdd`;
  });
  expect(button, `"${section}" is offered under Add New Sections`).toBeTruthy();
  fireEvent.click(button as HTMLElement);
  await pause(700);
};
const unhide = async (section: string) => {
  await menu(section, "Unhide Section");
  await pause(700);
};
const addArea = () => screen.getByRole("region", { name: "Additional resume sections" });
/** The editor list, the saved order and the preview's list are the same. */
const expectEverywhere = (order: string[]) => {
  expect(listed()).toEqual(order);
  expect(published).toEqual(order);
  expect(peekSectionOrder(EMAIL, "R1")).toEqual(order);
};

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  published = null;
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
  vi.mocked(getResumeById).mockImplementation(async () => structuredClone(resume) as never);
  mockHttp.get.mockResolvedValue({ data: { email: EMAIL } });
});

describe("a hidden section keeps its row and is shown again in the same place", () => {
  it("stays in its row, greyed out and not printed; only its menu works", async () => {
    await open();
    await menu("Education", "Hide Section");
    expect(rows()).toEqual(ORDER);                                   // the row has not moved
    expect(screen.getByText("Education (hidden)")).toBeInTheDocument();
    expect(published).toEqual(ORDER.filter((n) => n !== "Education"));
    expect(peekSectionOrder(EMAIL, "R1")).toEqual(published);
    fireEvent.click(within(addArea()).getByRole("button", { name: /Add New Sections/ }));
    expect(within(addArea()).queryByRole("button", { name: /^Education/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Education (hidden)"));         // the row does not open
    await pause(100);
    expect(rows()).toEqual(ORDER);                                   // an open section would be shown alone
    fireEvent.click(screen.getByRole("button", { name: "Options for Education" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent))
      .toEqual(["Edit Section", "Unhide Section", "Rename", "Go to Templates", "Go to Style & Layouts"]);
    expect(screen.getAllByRole("menuitem").filter((item) => !(item as HTMLButtonElement).disabled).map((item) => item.textContent))
      .toEqual(["Unhide Section"]);
  }, 60000);

  it("Education hidden from third place comes back third, in the editor, the saved order and the preview", async () => {
    await open();
    expect(listed()).toEqual(ORDER);
    await menu("Education", "Hide Section");
    expect(listed()).toEqual(ORDER.filter((n) => n !== "Education"));
    await unhide("Education");
    expect(isHidden("Education")).toBe(false);
    expectEverywhere(ORDER);
  }, 60000);

  it.each([["Education", "Skills"], ["Skills", "Education"]])(
    "two neighbouring sections come back in place, %s shown again first", async (first, second) => {
      await open();
      await menu("Education", "Hide Section");
      await menu("Skills", "Hide Section");
      expect(rows()).toEqual(ORDER);
      await unhide(first);
      await unhide(second);
      expectEverywhere(ORDER);
    }, 60000);

  it("sections near the start and at the end come back to their places", async () => {
    await open();
    await menu("Projects", "Hide Section");
    await menu("Professional Summary", "Hide Section");
    expect(rows()).toEqual(ORDER);
    await unhide("Projects");
    await unhide("Professional Summary");
    expectEverywhere(ORDER);
  }, 60000);

  it("Personal Info is the resume's header: it has no Hide Section", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Options for Personal Info" }));
    expect(screen.getByRole("menuitem", { name: "Edit Section" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Hide Section" })).not.toBeInTheDocument();
  }, 60000);

  it("Declaration is printed by every government download: it has no Hide Section and no Delete Section", async () => {
    saveSectionOrder(EMAIL, "R1", [...ORDER, "Declaration"]);
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Options for Declaration" }));
    expect(screen.getByRole("menuitem", { name: "Edit Section" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Hide Section" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Delete Section" })).not.toBeInTheDocument();
  }, 60000);

  it("stays hidden when another template's order is applied, and comes back to its place when added", async () => {
    await open();
    await menu("Education", "Hide Section");
    // what every template-apply path does: the template lists Education again
    const applied = applyTemplateSectionOrder(EMAIL, "R1", ORDER);
    expect(applied).toEqual(ORDER.filter((n) => n !== "Education"));
    await pause(1200); // the provider picks the saved order up
    expect(isHidden("Education")).toBe(true);
    expect(published).not.toContain("Education");
    await unhide("Education");
    expectEverywhere(ORDER);
  }, 60000);

  it("is still hidden in its row after the resume is opened again", async () => {
    await open();
    await menu("Education", "Hide Section");
    cleanup();
    await open();
    expect(rows()).toEqual(ORDER);
    expect(isHidden("Education")).toBe(true);
    await unhide("Education");
    expectEverywhere(ORDER);
  }, 60000);

  it("stays hidden after its entries change elsewhere (an AI fix, another device): only Unhide shows it again", async () => {
    const withCerts = { ...resume, certifications: [{ id: "c1", name: "AWS Certified" }] };
    vi.mocked(getResumeById).mockImplementation(async () => structuredClone(withCerts) as never);
    await open();
    expect(listed()).toContain("Certifications");
    await menu("Certifications", "Hide Section");
    expect(isHidden("Certifications")).toBe(true);
    cleanup();
    const changed = { ...withCerts, certifications: [...withCerts.certifications, { id: "c2", name: "GCP Certified" }] };
    vi.mocked(getResumeById).mockImplementation(async () => structuredClone(changed) as never);
    await open();
    expect(isHidden("Certifications")).toBe(true);
    expect(published).not.toContain("Certifications");
    expect(peekSectionOrder(EMAIL, "R1")).not.toContain("Certifications");
    await unhide("Certifications");
    expect(listed()).toContain("Certifications");
    expect(published).toContain("Certifications");
  }, 90000);

  it("a removed (deleted) section still comes back once its entries change, as before (control)", async () => {
    const withCerts = { ...resume, certifications: [{ id: "c1", name: "AWS Certified" }] };
    vi.mocked(getResumeById).mockImplementation(async () => structuredClone(withCerts) as never);
    await open();
    await menu("Certifications", "Delete Section");
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(rows()).not.toContain("Certifications"), { timeout: 15000 });
    cleanup();
    const changed = { ...withCerts, certifications: [...withCerts.certifications, { id: "c2", name: "GCP Certified" }] };
    vi.mocked(getResumeById).mockImplementation(async () => structuredClone(changed) as never);
    await open();
    await waitFor(() => expect(published).toContain("Certifications"), { timeout: 15000 });
  }, 90000);

  it("a deleted section is added at the end, as before", async () => {
    await open();
    await menu("Work Experience", "Delete Section");
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(rows()).not.toContain("Work Experience"), { timeout: 15000 });   // deleted, not hidden
    await pause(100);
    await addBack("Work Experience");
    expect(listed().at(-1)).toBe("Work Experience");
    expect(published).toEqual(listed());
  }, 60000);
});

describe("restoredPosition and layoutWithHidden", () => {
  const LAYOUT = ["a", "b", "c", "d"];

  it("goes after the nearest section that preceded it and is listed", () => {
    expect(restoredPosition(["a", "b", "d"], "c", LAYOUT)).toBe(2);
    expect(restoredPosition(["a", "d"], "c", LAYOUT)).toBe(1);
  });

  it("goes before the nearest section that followed it when none before is listed", () => {
    expect(restoredPosition(["c", "d"], "a", LAYOUT)).toBe(0);
    expect(restoredPosition(["x", "d"], "b", LAYOUT)).toBe(1);
  });

  it("goes to the end without a remembered place", () => {
    expect(restoredPosition(["a", "b"], "z", LAYOUT)).toBe(2);
    expect(restoredPosition(["a", "b"], "c", [])).toBe(2);
    expect(restoredPosition(["x"], "b", LAYOUT)).toBe(1);
  });

  it("follows the user's own later reordering", () => {
    expect(restoredPosition(["d", "b", "a"], "c", LAYOUT)).toBe(2); // right after "b", wherever "b" is now
  });

  it("keeps earlier hidden sections in the remembered order", () => {
    expect(layoutWithHidden(["a", "c", "d"], LAYOUT)).toEqual(LAYOUT);
    expect(layoutWithHidden(["a", "d", "new"], LAYOUT)).toEqual(["a", "b", "c", "d", "new"]);
    expect(layoutWithHidden(["a", "b"], [])).toEqual(["a", "b"]);
  });

  it("is kept per resume and survives an unreadable record", () => {
    localStorage.setItem(`hiddenSectionLayout_${EMAIL}_R9`, "{not json");
    expect(peekHiddenLayout(EMAIL, "R9")).toEqual([]);
    expect(peekHiddenLayout(EMAIL, null)).toEqual([]);
  });
});

describe("a template change keeps hidden sections hidden", () => {
  /** Resume R with Projects hidden: out of the saved list, remembered with its place and as removed by the user. */
  const hideProjects = () => {
    saveSectionOrder(EMAIL, "R", ["Personal Info", "Skills"]);
    saveHiddenLayout(EMAIL, "R", ["Personal Info", "Projects", "Skills"]);
    setSectionRemoved(EMAIL, "R", "Projects", "id:p1");
  };

  it.each([["a template card", applyTemplateSectionOrder], ["the template gallery", applyTemplateSectionOrderKeepingExtras]])(
    "through %s", (_path, apply) => {
      hideProjects();
      const applied = apply(EMAIL, "R", ["Personal Info", "Projects", "Skills", "Education"]);
      expect(applied).toEqual(["Personal Info", "Skills", "Education"]);
      expect(peekSectionOrder(EMAIL, "R")).toEqual(applied);
    });

  it("is only about this resume, and a section added back is no longer hidden", () => {
    hideProjects();
    expect(peekHiddenSections(EMAIL, "R")).toEqual(["Projects"]);
    expect(applyTemplateSectionOrder(EMAIL, "OTHER", ["Projects"])).toEqual(["Projects"]);
    setSectionRemoved(EMAIL, "R", "Projects", null); // added back
    expect(peekHiddenSections(EMAIL, "R")).toEqual([]);
  });

  it("does not hold back a deleted section (it was not hidden)", () => {
    saveSectionOrder(EMAIL, "R", ["Personal Info"]);
    setSectionRemoved(EMAIL, "R", "Projects", "id:p1"); // deleted: no remembered place
    expect(applyTemplateSectionOrder(EMAIL, "R", ["Personal Info", "Projects"])).toEqual(["Personal Info", "Projects"]);
  });
});

describe("a hidden section only some templates have (Vessels Operated, ...)", () => {
  const hideVessels = () => {
    saveSectionOrder(EMAIL, "R", ["Personal Info", "Work Experience"]);
    saveHiddenLayout(EMAIL, "R", ["Personal Info", "Work Experience", "Vessels Operated"]);
    setSectionRemoved(EMAIL, "R", "Vessels Operated", "none");
  };

  const TEMPLATE_A = ["Personal Info", "Work Experience", "Vessels Operated"];
  const TEMPLATE_B = ["Personal Info", "Professional Summary", "Work Experience"];

  it("is no longer a hidden row under a template that does not list it, but stays hidden (the template decides those sections)", () => {
    hideVessels();
    applyTemplateSectionOrder(EMAIL, "R", TEMPLATE_B);
    expect(peekHiddenOffTemplate(EMAIL, "R")).toEqual(["Vessels Operated"]);
    expect(peekHiddenSections(EMAIL, "R")).toEqual(["Vessels Operated"]);
    expect(peekHiddenLayout(EMAIL, "R")).toContain("Vessels Operated");
  });

  it.each([["a template card", applyTemplateSectionOrder], ["the template gallery", applyTemplateSectionOrderKeepingExtras]])(
    "is not printed again after template A (lists it) -> B (does not) -> A, through %s", (_path, apply) => {
      hideVessels();
      apply(EMAIL, "R", TEMPLATE_B);
      const back = apply(EMAIL, "R", TEMPLATE_A);
      expect(back).toEqual(["Personal Info", "Work Experience"]);
      expect(peekSectionOrder(EMAIL, "R")).toEqual(back);
      expect(peekHiddenSections(EMAIL, "R")).toEqual(["Vessels Operated"]);
      expect(peekHiddenOffTemplate(EMAIL, "R")).toEqual([]);   // a hidden row of the list again, with Unhide
    });

  it("stays hidden under a template that lists it (control)", () => {
    hideVessels();
    const applied = applyTemplateSectionOrder(EMAIL, "R", ["Personal Info", "Work Experience", "Vessels Operated"]);
    expect(applied).not.toContain("Vessels Operated");
    expect(peekHiddenSections(EMAIL, "R")).toEqual(["Vessels Operated"]);
  });

  it("a hidden section every template has stays hidden under any template (control)", () => {
    saveSectionOrder(EMAIL, "R", ["Personal Info", "Skills"]);
    saveHiddenLayout(EMAIL, "R", ["Personal Info", "Projects", "Skills"]);
    setSectionRemoved(EMAIL, "R", "Projects", "id:p1");
    applyTemplateSectionOrder(EMAIL, "R", ["Personal Info", "Skills"]);
    expect(peekHiddenSections(EMAIL, "R")).toEqual(["Projects"]);
  });
});

describe("the editor list after a template change, with Vessels Operated hidden", () => {
  const hideVesselsOfR1 = () => {
    saveSectionOrder(EMAIL, "R1", ORDER);
    saveHiddenLayout(EMAIL, "R1", [...ORDER, "Vessels Operated"]);
    setSectionRemoved(EMAIL, "R1", "Vessels Operated", "");
  };

  it("has no Vessels Operated row under a template without it", async () => {
    hideVesselsOfR1();
    applyTemplateSectionOrder(EMAIL, "R1", ORDER);
    await open();
    expect(rows()).not.toContain("Vessels Operated");
  }, 60000);

  it("shows it as a hidden row again, not printed, after switching back to a template that lists it (control)", async () => {
    hideVesselsOfR1();
    applyTemplateSectionOrder(EMAIL, "R1", ORDER);
    applyTemplateSectionOrder(EMAIL, "R1", [...ORDER, "Vessels Operated"]);
    await open();
    expect(isHidden("Vessels Operated")).toBe(true);
    expect(published).not.toContain("Vessels Operated");
  }, 60000);
});

// Declaration is the government template's own section: like the ones above, only a template that lists it has its row
describe("a hidden Declaration, with the template changed", () => {
  const GOVERNMENT = [...ORDER, "Declaration"];
  const hideDeclarationOfR1 = () => {
    saveSectionOrder(EMAIL, "R1", ORDER);
    saveHiddenLayout(EMAIL, "R1", GOVERNMENT);
    setSectionRemoved(EMAIL, "R1", "Declaration", "");
  };

  it("has no row under a template without it, so it cannot be unhidden onto that template", async () => {
    hideDeclarationOfR1();
    applyTemplateSectionOrder(EMAIL, "R1", ORDER);
    await open();
    expect(rows()).not.toContain("Declaration");
  }, 60000);

  it("is a hidden row again, not printed, back on the government template (control)", async () => {
    hideDeclarationOfR1();
    applyTemplateSectionOrder(EMAIL, "R1", ORDER);
    expect(applyTemplateSectionOrder(EMAIL, "R1", GOVERNMENT)).toEqual(ORDER);
    await open();
    expect(isHidden("Declaration")).toBe(true);
    expect(published).not.toContain("Declaration");
  }, 60000);
});
