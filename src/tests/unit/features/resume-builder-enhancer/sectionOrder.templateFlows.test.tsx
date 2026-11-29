/**
 * AB#3248: a template choice sets the section order of the resume it is chosen for, and nothing else.
 *
 * - Gallery (DomainTemplatesModal) and the sign-up redirect (useTemplateRedirect) with no source resume used to store
 *   the order only as a "seed" and then open resumes[0], which already had its own order, so the new template order
 *   was never applied and the seed lingered for an unrelated resume.
 * - TemplatesTab's first-run auto-populate used to overwrite the open resume's own order, so a deleted section came back.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import React from "react";

const mockPush = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({
  getProfile: vi.fn(),
  getAllResumes: vi.fn(),
  createResumeWithAuth: vi.fn(),
  applyTemplateToResume: vi.fn(),
  applyCatalogueToResume: vi.fn(),
  getTemplatesByCategory: vi.fn(),
  getTemplateCategories: vi.fn(),
  getTemplateById: vi.fn(),
}));
const ctx = vi.hoisted(() => ({ setSectionOrder: vi.fn(), setSelectedTemplate: vi.fn(async () => undefined) }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "",
  useParams: () => ({}),
}));
vi.mock("@/modules/candidate-features/profile/userApi", () => ({ getProfile: () => api.getProfile() }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getAllResumes: () => api.getAllResumes(),
  createResumeWithAuth: () => api.createResumeWithAuth(),
  applyTemplateToResume: (...args: unknown[]) => api.applyTemplateToResume(...args),
  applyCatalogueToResume: (...args: unknown[]) => api.applyCatalogueToResume(...args),
  getTemplatesByCategory: (...args: unknown[]) => api.getTemplatesByCategory(...args),
  getTemplateCategories: () => api.getTemplateCategories(),
  getTemplateById: (...args: unknown[]) => api.getTemplateById(...args),
}));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({
    selectedTemplate: null,
    setSelectedTemplate: ctx.setSelectedTemplate,
    setResumeStyle: vi.fn(),
    setSectionOrder: ctx.setSectionOrder,
    sectionOrder: ["Personal Info", "Professional Summary", "Skills"],
    previewCatalogueKey: null,
    resumeId: "resume-1",
    resumeSource: "normal",
  }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_components/templates/CatalogueTab", () => ({
  default: () => React.createElement("div", { "data-testid": "catalogue-tab" }),
}));
vi.mock("@/modules/candidate-features/resume-core/hooks/useCatalogues", () => ({ useCatalogues: () => ({ catalogues: [], getCataloguesMap: () => ({}) }) }));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/cataloguePersister", () => ({ createCataloguePersister: () => vi.fn() }));

import DomainTemplatesModal from "@/modules/candidate-features/resume-builder/templates/_components/DomainTemplatesModal";
import TemplatesTab from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplatesTab";
import { useTemplateRedirect } from "@/hooks/useTemplateRedirect";
import {
  addCareerLevelSections,
  getSectionOrderByDomainAndCareer,
} from "@/modules/candidate-features/resume-builder/templates/_utils/domainSectionOrder";
import {
  peekSectionOrder,
  peekSectionOrderSeed,
  saveAddedSections,
  saveSectionOrder,
  sectionOrderKey,
} from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";

const EMAIL = "user@example.com";
const FROZEN = ["Personal Info", "Skills", "Achievements"];          // an older order, Achievements added by the user
const FRESHER = { id: "t-fresher", _id: "t-fresher", name: "Healthcare Fresher Template", preview_url: "/f.png", description: "d", ats_friendly: true };

const setItemCalls = (key: string) =>
  (window.localStorage.setItem as ReturnType<typeof vi.fn>).mock.calls.filter(([k]) => k === key);

const freshersOrder = () => addCareerLevelSections(getSectionOrderByDomainAndCareer("healthcare", "fresher"), "fresher");

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.localStorage.setItem("userEmail", EMAIL);
  api.getProfile.mockResolvedValue({ email: EMAIL });
  api.getAllResumes.mockResolvedValue([{ id: "first" }, { id: "second" }]);
  api.createResumeWithAuth.mockResolvedValue({ id: "created" });
  api.applyTemplateToResume.mockResolvedValue({});
  api.applyCatalogueToResume.mockResolvedValue({});
  api.getTemplateCategories.mockResolvedValue(["All"]);
});

const applyInModal = async (props: { sourceResumeId?: string } = {}) => {
  render(
    <DomainTemplatesModal domainName="Healthcare" domainFamily="healthcare" region="india" templates={[FRESHER] as never} onClose={vi.fn()} {...props} />,
  );
  fireEvent.click(screen.getByText("Apply This Template"));
  await waitFor(() => expect(mockPush).toHaveBeenCalled());
};

describe("gallery with no source resume: the template applies to the resume it opens (finding 2)", () => {
  it("the first resume already has its own order: the new template order replaces it, extras the user added are kept", async () => {
    saveSectionOrder(EMAIL, "first", FROZEN);

    await applyInModal();

    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("/builder/creation/first"));
    const expected = [...freshersOrder(), ...(freshersOrder().includes("Achievements") ? [] : ["Achievements"])];
    expect(peekSectionOrder(EMAIL, "first")).toEqual(expected);
  });

  it("leaves no seed behind for an unrelated resume, and does not touch another resume's order", async () => {
    saveSectionOrder(EMAIL, "first", FROZEN);
    saveSectionOrder(EMAIL, "second", ["Personal Info"]);

    await applyInModal();

    expect(peekSectionOrderSeed(EMAIL)).toBeNull();
    expect(peekSectionOrder(EMAIL, "second")).toEqual(["Personal Info"]);
  });

  it("a resume created for the choice gets the order", async () => {
    api.getAllResumes.mockResolvedValue([]);

    await applyInModal();

    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("/builder/creation/created"));
    expect(peekSectionOrder(EMAIL, "created")).toEqual(freshersOrder());
    expect(peekSectionOrderSeed(EMAIL)).toBeNull();
  });
});

describe("gallery opened from a resume: the template applies to that resume only", () => {
  it("keeps that resume's own extras, and changes no other resume", async () => {
    saveSectionOrder(EMAIL, "second", FROZEN);
    saveSectionOrder(EMAIL, "first", ["Personal Info"]);

    await applyInModal({ sourceResumeId: "second" });

    const expected = [...freshersOrder(), ...(freshersOrder().includes("Achievements") ? [] : ["Achievements"])];
    expect(peekSectionOrder(EMAIL, "second")).toEqual(expected);
    expect(peekSectionOrder(EMAIL, "first")).toEqual(["Personal Info"]);
    expect(peekSectionOrderSeed(EMAIL)).toBeNull();
  });
});

describe("sign-up redirect with a pending template family (useTemplateRedirect)", () => {
  const SE = (name: string, id: string) => ({ id, _id: id, name, domain_family: "software_engineering", preview_url: "/x.png", description: "d", ats_friendly: true });

  it("applies the template order to the resume it opens, replacing a frozen order, keeps the user's extras, and leaves no seed", async () => {
    window.localStorage.setItem("pendingTemplateFamily", "software_engineering");
    api.getTemplatesByCategory.mockResolvedValue([SE("Software Engineering - Fresher", "se-fr")]);
    saveSectionOrder(EMAIL, "first", FROZEN);

    renderHook(() => useTemplateRedirect());

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/builder/creation/first"));
    // Same rule as the gallery modal: the template order, then the sections the user added (Achievements) after it.
    const template = getSectionOrderByDomainAndCareer("software_engineering", "fresher");
    expect(peekSectionOrder(EMAIL, "first")).toEqual([...template, ...(template.includes("Achievements") ? [] : ["Achievements"])]);
    expect(peekSectionOrder(EMAIL, "first")).toContain("Achievements");
    expect(peekSectionOrder(EMAIL, "second")).toBeNull();
    expect(peekSectionOrderSeed(EMAIL)).toBeNull();
  });

  it("keeps a section the user added by hand that the template does not list (not only the optional ones)", async () => {
    window.localStorage.setItem("pendingTemplateFamily", "software_engineering");
    api.getTemplatesByCategory.mockResolvedValue([SE("Software Engineering - Fresher", "se-fr")]);
    const template = getSectionOrderByDomainAndCareer("software_engineering", "fresher");
    const handAdded = "Custom Research Notes";
    expect(template).not.toContain(handAdded);
    saveSectionOrder(EMAIL, "first", ["Personal Info", handAdded]);
    saveAddedSections(EMAIL, "first", [handAdded]);

    renderHook(() => useTemplateRedirect());

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/builder/creation/first"));
    expect(peekSectionOrder(EMAIL, "first")).toEqual([...template, handAdded]);
  });

  it("a resume created for the redirect gets the order", async () => {
    window.localStorage.setItem("pendingTemplateFamily", "software_engineering");
    api.getTemplatesByCategory.mockResolvedValue([SE("Software Engineering - Fresher", "se-fr")]);
    api.getAllResumes.mockResolvedValue([]);

    renderHook(() => useTemplateRedirect());

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/builder/creation/created"));
    expect(peekSectionOrder(EMAIL, "created")).toEqual(getSectionOrderByDomainAndCareer("software_engineering", "fresher"));
    expect(peekSectionOrderSeed(EMAIL)).toBeNull();
  });
});

describe("TemplatesTab first-run auto-populate (finding 3)", () => {
  const SE_TEMPLATES = [
    { id: "se-ec", _id: "se-ec", name: "Software Engineering - Early Career", domain_family: "software_engineering", preview_url: "/a.jpg", description: "d", ats_friendly: true },
    { id: "se-fr", _id: "se-fr", name: "Software Engineering - Fresher", domain_family: "software_engineering", preview_url: "/b.jpg", description: "d", ats_friendly: true },
  ];

  beforeEach(() => {
    api.getTemplatesByCategory.mockResolvedValue(SE_TEMPLATES);
    api.getTemplateById.mockImplementation(async (id: string) => ({ ...SE_TEMPLATES.find((t) => t.id === id) }));
  });

  it("does not overwrite the open resume's own order (a deleted section stays deleted)", async () => {
    const own = ["Personal Info", "Skills"];
    saveSectionOrder(EMAIL, "resume-1", own);
    // The setup above is itself one write to this key; the claim is that the TAB writes none.
    (window.localStorage.setItem as ReturnType<typeof vi.fn>).mockClear();

    render(<TemplatesTab resumeId="resume-1" />);
    await waitFor(() => expect(setItemCalls(`careerLevelTemplates_${EMAIL}`).length).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(peekSectionOrder(EMAIL, "resume-1")).toEqual(own);
    expect(setItemCalls(sectionOrderKey(EMAIL, "resume-1"))).toHaveLength(0);
    expect(ctx.setSectionOrder).not.toHaveBeenCalled();
  });

  it("control: a resume with no order of its own gets the software-engineering early-career order", async () => {
    render(<TemplatesTab resumeId="resume-1" />);

    await waitFor(() =>
      expect(peekSectionOrder(EMAIL, "resume-1")).toEqual(getSectionOrderByDomainAndCareer("software_engineering", "early career")),
    );
    expect(ctx.setSectionOrder).toHaveBeenCalled();
    expect(peekSectionOrderSeed(EMAIL)).toBeNull();
  });
});
