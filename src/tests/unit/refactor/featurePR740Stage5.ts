/**
 * develop2 PR #740 (resume editor 3/3) rewrote two Summary test files to test the new AI Writer panel (SummaryAIWriter) instead of the
 * Summary form, and so removed lines that a Stage 5 rows file records (stage5-rows/677-3916.json: their ResumeContext, enhancerApi
 * and ProfessionalSummary imports). stage5Undo.ts puts these PR #740 edits back first (PR #740 is newer than Stage 5), so the rows
 * still apply and every guard that reads these files sees them as they were before PR #740, as it was written for.
 * Each entry is [text in the file now, text before PR #740], generated from `git diff origin/develop2...HEAD` like featurePR740.ts.
 * Every "now" text must occur exactly once (any other change to the file still fails); a text that already is the pre-PR text comes
 * back unchanged. No imports (stage5Undo.ts imports this; featurePR740.ts would close an import cycle through syncAB4027.ts). Not a test
 * file (no .test suffix). Delete with stage5Undo.ts.
 */
type Edit = readonly [string, string];

/** [test file (repo path, "src/..."), its PR #740 edits in file order] */
export const PR740_STAGE5_EDITS: Readonly<Record<string, readonly Edit[]>> = {
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.careerLevelRequired.test.tsx": [
    [" * and these are the original four checks against it. AI Writer is opened from the Summary row of the editor\n * (SummaryAIWriter); the summary form no longer has the button.\n",
      " * and these are the original four checks against it.\n"],
    ["import React from \"react\";\n",
      ""],
    ["import { configure, render, screen, fireEvent, within } from \"@testing-library/react\";\n",
      "import { act, configure, render, screen, fireEvent, within } from \"@testing-library/react\";\n"],
    ["import SummaryAIWriter from \"@/modules/candidate-features/resume-builder/creation/_components/editor/SummaryAIWriter\";\n",
      "import { ResumeProvider, useResume } from \"@/modules/candidate-features/resume-builder/creation/_context/ResumeContext\";\nimport { getEnhancedResume } from \"@/modules/candidate-features/enhancer/enhancerApi\";\nimport ProfessionalSummary from \"@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ProfessionalSummary\";\n"],
    ["const mockAddRole = vi.fn();\nconst mockUse = vi.fn();\nconst mockPreview = vi.fn();\n\n// The editor around the panel: its AI Writer button mounts the panel.\nconst Editor = ({ role }: { role: string }) => {\n  const [open, setOpen] = React.useState(false);\n",
      "type Ctx = ReturnType<typeof useResume>;\nlet latest: Ctx;\nconst Consumer = () => {\n  latest = useResume();\n"],
    ["      <button type=\"button\" onClick={() => setOpen(true)}>AI Writer</button>\n      {open && (\n        <SummaryAIWriter role={role} onUse={mockUse} onClose={() => setOpen(false)} onAddRole={mockAddRole} onPreview={mockPreview} />\n      )}\n",
      "      <p>Name: {latest.resumeData.personalInfo.fullname || \"empty\"}</p>\n      <ProfessionalSummary />\n"],
    ["const writer = () => screen.getByRole(\"button\", { name: \"AI Writer\" });\n",
      "const ROLE_PLACEHOLDER = \"e.g., Frontend Developer, Data Analyst\";\nconst writer = () => screen.getByRole(\"button\", { name: /AI Writer/ });\nconst dialog = () => screen.queryByRole(\"dialog\");\n"],
    ["function open(role = \"QA Automation Engineer\") {\n  render(<Editor role={role} />);\n  fireEvent.click(writer());\n",
      "async function open(role = \"QA Automation Engineer\") {\n  render(\n    <ResumeProvider resumeId=\"enhanced-1\" source=\"enhanced\">\n      <Consumer />\n    </ResumeProvider>,\n  );\n  await screen.findByText(\"Name: Bhavana\");\n  if (role) {\n    await act(async () => {\n      fireEvent.change(screen.getByPlaceholderText(ROLE_PLACEHOLDER), { target: { value: role } });\n    });\n  }\n"],
    ["describe(\"AI Writer - Career Level has no default and is required\", () => {\n",
      "describe(\"ProfessionalSummary - Career Level has no default and is required for AI Writer\", () => {\n"],
    ["    vi.clearAllMocks();\n  });\n",
      "    vi.clearAllMocks();\n    window.localStorage.clear();\n    vi.mocked(getEnhancedResume).mockResolvedValue({\n      id: \"enhanced-1\",\n      enhanced_data: {\n        personalInfo: { fullname: \"Bhavana\", email: \"bhavana@example.com\" },\n        professionalSummary: { summary: \"\", targetRole: \"\" },\n      },\n    } as never);\n    // jsdom doesn't implement Element.scrollTo -- AI Writer scrolls the Summary box into view on a successful click\n    Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;\n  });\n"],
    ["  it(\"renders no level as selected by default\", () => {\n    open(\"AI Engineer\");\n",
      "  it(\"renders no level as selected by default\", async () => {\n    await open(\"AI Engineer\");\n    fireEvent.click(writer());\n"],
    ["  it(\"blocks AI Writer when no Career Level is selected, even with a Target Role filled in\", () => {\n    open(\"AI Engineer\");\n",
      "  it(\"blocks AI Writer when no Career Level is selected, even with a Target Role filled in\", async () => {\n    await open(\"AI Engineer\");\n    fireEvent.click(writer());\n"],
    ["  it(\"allows AI Writer once both Target Role and Career Level are set (Experienced)\", () => {\n    open(\"AI Engineer\");\n",
      "  it(\"allows AI Writer once both Target Role and Career Level are set (Experienced)\", async () => {\n    await open(\"AI Engineer\");\n    fireEvent.click(writer());\n"],
    ["  it(\"reflects Fresher in the generated prompt when that level is selected\", () => {\n    open(\"AI Engineer\");\n",
      "  it(\"reflects Fresher in the generated prompt when that level is selected\", async () => {\n    await open(\"AI Engineer\");\n    fireEvent.click(writer());\n"],
  ],
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.tailorPopup.test.tsx": [
    [" *\n * AI Writer is opened from the Summary row of the editor (SummaryAIWriter); the summary form no longer has the button.\n",
      ""],
    ["import React from \"react\";\n",
      ""],
    ["import SummaryAIWriter from \"@/modules/candidate-features/resume-builder/creation/_components/editor/SummaryAIWriter\";\n",
      "import { ResumeProvider, useResume } from \"@/modules/candidate-features/resume-builder/creation/_context/ResumeContext\";\nimport { getEnhancedResume } from \"@/modules/candidate-features/enhancer/enhancerApi\";\nimport ProfessionalSummary from \"@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ProfessionalSummary\";\n"],
    ["const mockAddRole = vi.fn();\nconst mockUse = vi.fn();\nconst mockPreview = vi.fn();\n\n// The editor around the panel: its AI Writer button mounts the panel, and it re-renders on its own.\nlet rerenderEditor: () => void = () => undefined;\nconst Editor = ({ role }: { role: string }) => {\n  const [open, setOpen] = React.useState(false);\n  const [, setTick] = React.useState(0);\n  rerenderEditor = () => setTick((tick) => tick + 1);\n",
      "type Ctx = ReturnType<typeof useResume>;\nlet latest: Ctx;\nconst Consumer = () => {\n  latest = useResume();\n"],
    ["      <button type=\"button\" onClick={() => setOpen(true)}>AI Writer</button>\n      {open && (\n        <SummaryAIWriter role={role} onUse={mockUse} onClose={() => setOpen(false)} onAddRole={mockAddRole} onPreview={mockPreview} />\n      )}\n",
      "      <p>Name: {latest.resumeData.personalInfo.fullname || \"empty\"}</p>\n      <ProfessionalSummary />\n"],
    ["const writer = () => screen.getByRole(\"button\", { name: \"AI Writer\" });\n",
      "const ROLE_PLACEHOLDER = \"e.g., Frontend Developer, Data Analyst\";\nconst writer = () => screen.getByRole(\"button\", { name: /AI Writer/ });\n"],
    ["function open(role = \"QA Automation Engineer\") {\n  render(<Editor role={role} />);\n",
      "async function open(role = \"QA Automation Engineer\") {\n  render(\n    <ResumeProvider resumeId=\"enhanced-1\" source=\"enhanced\">\n      <Consumer />\n    </ResumeProvider>,\n  );\n  await screen.findByText(\"Name: Bhavana\");\n  if (role) {\n    await act(async () => {\n      fireEvent.change(screen.getByPlaceholderText(ROLE_PLACEHOLDER), { target: { value: role } });\n    });\n  }\n"],
    ["describe(\"AI Writer - the Tailor your summary popup\", () => {\n",
      "describe(\"ProfessionalSummary - the Tailor your summary popup\", () => {\n"],
    ["    vi.clearAllMocks();\n  });\n",
      "    vi.clearAllMocks();\n    window.localStorage.clear();\n    vi.mocked(getEnhancedResume).mockResolvedValue({\n      id: \"enhanced-1\",\n      enhanced_data: {\n        personalInfo: { fullname: \"Bhavana\", email: \"bhavana@example.com\" },\n        professionalSummary: { summary: \"\", targetRole: \"\" },\n      },\n    } as never);\n    Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;\n  });\n"],
    ["    it(\"is not shown, and AI Writer asks for a Target Role, while Target Role is empty\", () => {\n      open(\"\");\n",
      "    it(\"is not shown, and AI Writer shows the Target Role hint, while Target Role is empty\", async () => {\n      await open(\"\");\n"],
    ["      fireEvent.click(screen.getByRole(\"button\", { name: \"Add Target Role\" }));\n      expect(mockAddRole).toHaveBeenCalledTimes(1);\n",
      ""],
    ["    it(\"opens after AI Writer is clicked, naming the role\", () => {\n      open(\"QA Automation Engineer\");\n",
      "    it(\"opens after Target Role is filled and AI Writer is clicked, naming the role\", async () => {\n      await open(\"QA Automation Engineer\");\n"],
    ["    it(\"closes with the X, Escape or a click outside, without generating\", () => {\n      open();\n",
      "    it(\"the old inline Career Level toggle is gone (the popup asks it instead)\", async () => {\n      await open();\n      expect(screen.queryByText(\"Career Level\")).toBeNull();\n      expect(screen.queryByRole(\"button\", { name: \"Experienced\" })).toBeNull();\n    });\n\n    it(\"closes with the X, Escape or a click outside, without generating\", async () => {\n      await open();\n"],
    ["    it(\"selects no experience by default and keeps Generate summaries disabled until one is chosen\", () => {\n      open();\n",
      "    it(\"selects no experience by default and keeps Generate summaries disabled until one is chosen\", async () => {\n      await open();\n"],
    ["    it(\"asks for the years only when Experienced is chosen, and requires them\", () => {\n      open();\n",
      "    it(\"asks for the years only when Experienced is chosen, and requires them\", async () => {\n      await open();\n"],
    ["    it(\"offers 1 to 9 and 10+\", () => {\n      open();\n",
      "    it(\"offers 1 to 9 and 10+\", async () => {\n      await open();\n"],
    ["    it(\"does not make skills mandatory\", () => {\n      open();\n",
      "    it(\"does not make skills mandatory\", async () => {\n      await open();\n"],
    ["    it(\"Experienced: the role, the years picked and the skills added\", () => {\n      open(\"Data Analyst\");\n",
      "    it(\"Experienced: the role, the years picked and the skills added\", async () => {\n      await open(\"Data Analyst\");\n"],
    ["    it(\"10+ is worded as 10+ years\", () => {\n      open();\n",
      "    it(\"10+ is worded as 10+ years\", async () => {\n      await open();\n"],
    ["    it(\"Fresher and Intern get their own prompts, with no years\", () => {\n      open();\n",
      "    it(\"Fresher and Intern get their own prompts, with no years\", async () => {\n      await open();\n"],
    ["      fireEvent.click(screen.getByRole(\"button\", { name: \"Cancel\" }));\n",
      ""],
    ["    it(\"a skill typed but not yet added with Enter or + still counts\", () => {\n      open();\n",
      "    it(\"a skill typed but not yet added with Enter or + still counts\", async () => {\n      await open();\n"],
    ["    it(\"removing a chip takes the skill out of the prompt\", () => {\n      open();\n",
      "    it(\"removing a chip takes the skill out of the prompt\", async () => {\n      await open();\n"],
    ["    it(\"Regenerate keeps what was entered, so a second generation does not start blank\", () => {\n      open();\n",
      "    it(\"reopening keeps what was entered, so a second generation does not start blank\", async () => {\n      await open();\n"],
    ["      fireEvent.click(screen.getByRole(\"button\", { name: \"Regenerate\" }));\n      expect(mockGenerateSuggestions).toHaveBeenCalledTimes(2);\n      const [first, second] = mockGenerateSuggestions.mock.calls.map((call) => call[1] as string);\n      expect(second).toBe(first);\n      expect(second).toContain(\"Years of Experience: 5 years\");\n      expect(second).toContain(\"Skills to feature: Cypress\");\n",
      "      fireEvent.click(writer());\n      expect(level(\"Experienced\")).toHaveAttribute(\"aria-checked\", \"true\");\n      expect(year(\"5\")).toHaveAttribute(\"aria-checked\", \"true\");\n      expect(screen.getByText(\"Cypress\")).toBeInTheDocument();\n      expect(generate()).toBeEnabled();\n"],
    ["    it(\"keeps the focus in the skills box when the editor re-renders under the open popup\", () => {\n      open();\n",
      "    it(\"keeps the focus in the skills box when the resume data changes under the open popup\", async () => {\n      await open();\n"],
    ["      act(() => rerenderEditor());\n      act(() => rerenderEditor());\n",
      "      await act(async () => {\n        latest.setResumeData((previous) => ({ ...previous, personalInfo: { ...previous.personalInfo, location: \"Pune\" } }));\n      });\n      await act(async () => {\n        latest.setResumeData((previous) => ({ ...previous, personalInfo: { ...previous.personalInfo, location: \"Delhi\" } }));\n      });\n"],
    ["    it(\"keeps what was typed, and adds it, after such a re-render\", () => {\n      open();\n",
      "    it(\"keeps what was typed, and adds it, after such a re-render\", async () => {\n      await open();\n"],
    ["      fireEvent.change(skill, { target: { value: \"SQ\" } });\n      act(() => rerenderEditor());\n      expect(skill.value).toBe(\"SQ\");\n",
      "      fireEvent.change(skill, { target: { value: \"SQ\" } });\n      await act(async () => {\n        latest.setResumeData((previous) => ({ ...previous, personalInfo: { ...previous.personalInfo, location: \"Pune\" } }));\n      });\n      expect(skill.value).toBe(\"SQ\");\n"],
    ["    it(\"moves the focus into the popup when it opens (for the keyboard), and returns it to AI Writer on close\", () => {\n      open();\n",
      "    it(\"moves the focus into the popup when it opens (for the keyboard), and returns it to AI Writer on close\", async () => {\n      await open();\n"],
    ["  it(\"nothing typed in the popup is handed to the editor, so the resume, preview and export cannot show it\", () => {\n    open();\n",
      "  it(\"nothing from the popup reaches the resume data, so the preview and export cannot show it\", async () => {\n    await open();\n"],
    ["    expect(mockUse).not.toHaveBeenCalled();\n    expect(mockPreview.mock.calls.every(([text]) => text === null)).toBe(true);\n",
      "    const data = JSON.stringify(latest.resumeData);\n    expect(data).not.toMatch(/years of experience/i);\n    expect(data).not.toContain(\"Selenium\");\n    expect(latest.resumeData.professionalSummary.summary).toBe(\"\");\n"],
  ],
};

/** `disk` (file `file`, a repo path, as read from disk) with only its PR #740 edits put back; other files come back unchanged. */
export const revertPR740Stage5 = (file: string, disk: string): string => {
  const edits = PR740_STAGE5_EDITS[file];
  if (!edits) return disk;
  const counts = edits.map(([now]) => disk.split(now).length - 1);
  if (counts.every((n) => n === 0)) return disk;
  let text = disk;
  edits.forEach(([now, before], i) => {
    if (counts[i] !== 1) throw new Error(`PR #740: ${file} must contain this edit exactly once (found ${counts[i]}): ${now.slice(0, 120)}`);
    text = text.replace(now, () => before);
  });
  return text;
};
