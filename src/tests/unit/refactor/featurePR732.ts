/**
 * develop2 PR #732 (resume editor 2/3: section forms and editor building blocks) edits these leaves on purpose: the section editors
 * (points edited in the editor list, hasEntryContent, useOpenEntry, the skill actions moved to useSkillActions, the career
 * progression card sanitized) and CustomSectionEditor (data-field-id). The older move / rewire / sync guards pin each leaf to the blob
 * it had before; undoPR732 hands them the leaf as it was before PR #732 (develop2's file), so they keep proving what they proved.
 * Each entry is [text in the leaf now, text before PR #732], generated from `git diff origin/develop2...HEAD` (each hunk with the
 * fewest context lines that make its "now" text occur once). Every "now" text must occur exactly once (any other change to the leaf
 * still fails the calling guard); a text that already is the pre-PR text (none of them occur) comes back unchanged, so the undo can sit
 * at more than one point of a guard's undo chain. Not a test file (no .test suffix). Delete with the bridges in Stage 5.
 */
import { undoSyncAB4027 } from "./syncAB4027";

type Edit = readonly [string, string];

/** [leaf under src/modules, its PR #732 edits in file order] */
export const PR732_EDITS: Readonly<Record<string, readonly Edit[]>> = {
  "candidate-features/resume-builder/creation/_components/editor/CustomSectionEditor.tsx": [
    ["            <div key={field.id} data-field-id={field.id} className=\"flex flex-col gap-1\">\n",
      "            <div key={field.id} className=\"flex flex-col gap-1\">\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Achievements.tsx": [
    ["import { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\nimport React, { useContext, useRef, useEffect, useState } from \"react\";\nimport { InlineEditorContext } from \"../InlineEditorContext\";\nimport { useResume } from \"../../../_context/ResumeContext\";\n",
      "import { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\nimport React, { useRef, useEffect, useState } from \"react\";\nimport { useResume } from \"../../../_context/ResumeContext\";\n"],
    ["import GeneratingLabel from \"../GeneratingLabel\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n\n",
      "import GeneratingLabel from \"../GeneratingLabel\";\n\n"],
    ["  const { resumeData, setResumeData, resumeSource } = useResume();\n  // In the builder the description is edited bullet by bullet in the editor list\n  const bulletsInList = useContext(InlineEditorContext)?.bulletsInList === true;\n  const searchParams = useSearchParams();\n",
      "  const { resumeData, setResumeData, resumeSource } = useResume();\n  const searchParams = useSearchParams();\n"],
    ["\n  const hasValidData = (entry: AchievementEntry): boolean => hasEntryContent(entry);\n\n",
      "\n  const hasValidData = (entry: AchievementEntry): boolean => {\n    return !!(entry.title || entry.date || entry.description);\n  };\n\n"],
    ["      const idx = e.detail.entryIndex;\n      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n        editEntry(idx);\n",
      "      const idx = e.detail.entryIndex;\n      if (idx >= 0 && idx < savedEntries.length) {\n        editEntry(idx);\n"],
    ["    });\n  }, [editingEntries, bulletsInList]);\n\n",
      "    });\n  }, [editingEntries]);\n\n"],
    ["                    {/* Description */}\n                    {!bulletsInList && (\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n",
      "                    {/* Description */}\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n"],
    ["                    </div>\n                    )}\n                  </div>\n",
      "                    </div>\n                  </div>\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Awards.tsx": [
    ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: AwardEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: AwardEntry): boolean => {\n    return !!(entry.title || entry.issuedBy || entry.year);\n  };\n"],
    ["      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n",
      "      if (idx >= 0 && idx < savedEntries.length) {\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/BarAdmissionsAndLicenses.tsx": [
    ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: BarAdmissionEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: BarAdmissionEntry): boolean => {\n    return !!(entry.name || entry.issuedBy || entry.year || entry.expiryDate || entry.credentialId);\n  };\n"],
    ["      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n",
      "      if (idx >= 0 && idx < savedEntries.length) {\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/CertificatesAndClearances.tsx": [
    ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: CertificateAndClearanceEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: CertificateAndClearanceEntry): boolean => {\n    return !!(entry.name || entry.issuedBy || entry.year || entry.expiryDate || entry.credentialId);\n  };\n"],
    ["      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n",
      "      if (idx >= 0 && idx < savedEntries.length) {\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Certifications.tsx": [
    ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: CertificationEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: CertificationEntry): boolean => {\n    return !!(entry.name || entry.issuedBy || entry.year || entry.expiryDate || entry.credentialId);\n  };\n"],
    ["      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n",
      "      if (idx >= 0 && idx < savedEntries.length) {\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/ConferencePresentations.tsx": [
    ["import { useOpenEntry } from \"../../../_hooks/useOpenEntry\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: PresentationEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: PresentationEntry): boolean => {\n    return !!(entry.title || entry.conferenceName);\n  };\n"],
    ["  // A pencil in the editor list opens that entry, as in the other entry editors\n  useOpenEntry(\"Conference Presentations\", savedEntries.length, editEntry, addNewEntry);\n\n",
      ""],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/EditorialActivities.tsx": [
    ["import { useOpenEntry } from \"../../../_hooks/useOpenEntry\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: EditorialEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: EditorialEntry): boolean => {\n    return !!(entry.activityType || entry.organizationJournal);\n  };\n"],
    ["  // A pencil in the editor list opens that entry, as in the other entry editors\n  useOpenEntry(\"Editorial Activities\", savedEntries.length, editEntry, addNewEntry);\n\n",
      ""],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Education.tsx": [
    ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: EducationEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: EducationEntry): boolean => {\n    return !!(entry.school || entry.degree || entry.startDate || entry.endDate);\n  };\n"],
    ["      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n",
      "      if (idx >= 0 && idx < savedEntries.length) {\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Hobbies.tsx": [
    ["import { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\nimport React, { useContext, useRef, useEffect, useState } from \"react\";\nimport { InlineEditorContext } from \"../InlineEditorContext\";\nimport { useResume } from \"../../../_context/ResumeContext\";\n",
      "import { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\nimport React, { useRef, useEffect, useState } from \"react\";\nimport { useResume } from \"../../../_context/ResumeContext\";\n"],
    ["import GeneratingLabel from \"../GeneratingLabel\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n\n",
      "import GeneratingLabel from \"../GeneratingLabel\";\n\n"],
    ["  const { resumeData, setResumeData, resumeSource } = useResume();\n  // In the builder the description is edited bullet by bullet in the editor list\n  const bulletsInList = useContext(InlineEditorContext)?.bulletsInList === true;\n  const searchParams = useSearchParams();\n",
      "  const { resumeData, setResumeData, resumeSource } = useResume();\n  const searchParams = useSearchParams();\n"],
    ["\n  const hasValidData = (entry: HobbyEntry): boolean => hasEntryContent(entry);\n\n",
      "\n  const hasValidData = (entry: HobbyEntry): boolean => {\n    return !!(entry.name || entry.description);\n  };\n\n"],
    ["      const idx = e.detail.entryIndex;\n      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) editEntry(idx);\n    };\n",
      "      const idx = e.detail.entryIndex;\n      if (idx >= 0 && idx < savedEntries.length) editEntry(idx);\n    };\n"],
    ["    });\n  }, [editingEntries, bulletsInList]);\n\n",
      "    });\n  }, [editingEntries]);\n\n"],
    ["                    {/* Description */}\n                    {!bulletsInList && (\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n",
      "                    {/* Description */}\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n"],
    ["                    </div>\n                    )}\n                  </div>\n",
      "                    </div>\n                  </div>\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Interests.tsx": [
    ["import { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\nimport React, { useContext, useRef, useEffect, useState } from \"react\";\nimport { InlineEditorContext } from \"../InlineEditorContext\";\nimport { useResume } from \"../../../_context/ResumeContext\";\n",
      "import { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\nimport React, { useRef, useEffect, useState } from \"react\";\nimport { useResume } from \"../../../_context/ResumeContext\";\n"],
    ["import GeneratingLabel from \"../GeneratingLabel\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n\n",
      "import GeneratingLabel from \"../GeneratingLabel\";\n\n"],
    ["  const { resumeData, setResumeData } = useResume();\n  // In the builder the description is edited bullet by bullet in the editor list\n  const bulletsInList = useContext(InlineEditorContext)?.bulletsInList === true;\n  const searchParams = useSearchParams();\n",
      "  const { resumeData, setResumeData } = useResume();\n  const searchParams = useSearchParams();\n"],
    ["\n  const hasValidData = (entry: InterestEntry): boolean => hasEntryContent(entry);\n\n",
      "\n  const hasValidData = (entry: InterestEntry): boolean => {\n    return !!(entry.name || entry.description);\n  };\n\n"],
    ["          name: interest.name,\n          // Typed in the editor list, where there is no box here to fill it in\n          ...(bulletsInList ? {} : { description: visibleText(interest.description) }),\n        });\n",
      "          name: interest.name,\n          description: visibleText(interest.description),\n        });\n"],
    ["      const idx = e.detail.entryIndex;\n      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) editEntry(idx);\n    };\n",
      "      const idx = e.detail.entryIndex;\n      if (idx >= 0 && idx < savedEntries.length) editEntry(idx);\n    };\n"],
    ["    });\n  }, [editingEntries, bulletsInList]);\n\n",
      "    });\n  }, [editingEntries]);\n\n"],
    ["                    {/* Description */}\n                    {!bulletsInList && (\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n",
      "                    {/* Description */}\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n"],
    ["                    </div>\n                    )}\n                  </div>\n",
      "                    </div>\n                  </div>\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Internships.tsx": [
    ["import { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\nimport React, { useContext, useRef, useEffect, useState } from \"react\";\nimport { InlineEditorContext } from \"../InlineEditorContext\";\nimport { useResume } from \"../../../_context/ResumeContext\";\n",
      "import { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\nimport React, { useRef, useEffect, useState } from \"react\";\nimport { useResume } from \"../../../_context/ResumeContext\";\n"],
    ["import GeneratingLabel from \"../GeneratingLabel\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n\n",
      "import GeneratingLabel from \"../GeneratingLabel\";\n\n"],
    ["  const isEnhancedResume = resumeSource === \"enhanced\" || searchParams.get(\"source\") === \"enhanced\";\n  // In the builder the description is edited bullet by bullet in the list under the form\n  const bulletsInList = useContext(InlineEditorContext)?.bulletsInList === true;\n  const {\n",
      "  const isEnhancedResume = resumeSource === \"enhanced\" || searchParams.get(\"source\") === \"enhanced\";\n  const {\n"],
    ["\n  const hasValidData = (entry: InternshipEntry): boolean => hasEntryContent(entry);\n\n",
      "\n  const hasValidData = (entry: InternshipEntry): boolean => {\n    return !!(entry.company || entry.role || entry.startDate || entry.endDate || entry.description || entry.location);\n  };\n\n"],
    ["      const idx = e.detail.entryIndex;\n      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n        editEntry(idx);\n",
      "      const idx = e.detail.entryIndex;\n      if (idx >= 0 && idx < savedEntries.length) {\n        editEntry(idx);\n"],
    ["    });\n  }, [editingEntries, bulletsInList]);\n\n",
      "    });\n  }, [editingEntries]);\n\n"],
    ["                    {/* Description */}\n                    {!bulletsInList && (\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n",
      "                    {/* Description */}\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n"],
    ["                    </div>\n                    )}\n                  </div>\n",
      "                    </div>\n                  </div>\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Languages.tsx": [
    ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: LanguageEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: LanguageEntry): boolean => {\n    return !!entry.name;\n  };\n"],
    ["      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n",
      "      if (idx >= 0 && idx < savedEntries.length) {\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Licenses.tsx": [
    ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: LicenseEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: LicenseEntry): boolean => {\n    return !!(entry.name || entry.issuedBy || entry.year || entry.expiryDate || entry.credentialId);\n  };\n"],
    ["      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n",
      "      if (idx >= 0 && idx < savedEntries.length) {\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/MaritimeCertifications.tsx": [
    ["import { useOpenEntry } from \"../../../_hooks/useOpenEntry\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: MaritimeCertEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: MaritimeCertEntry): boolean => {\n    return !!(entry.certificateType || entry.issuingAuthority);\n  };\n"],
    ["  // A pencil in the editor list opens that entry, as in the other entry editors\n  useOpenEntry(\"Maritime Certifications\", savedEntries.length, editEntry, addNewEntry);\n\n",
      ""],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Patents.tsx": [
    ["import { sanitizeHtml } from \"@/modules/foundation/utils/doors/sanitizeHtml\";\nimport React, { useContext, useRef, useState, useEffect } from \"react\";\nimport { InlineEditorContext } from \"../InlineEditorContext\";\nimport { useResume } from \"../../../_context/ResumeContext\";\n",
      "import { sanitizeHtml } from \"@/modules/foundation/utils/doors/sanitizeHtml\";\nimport React, { useRef, useState, useEffect } from \"react\";\nimport { useResume } from \"../../../_context/ResumeContext\";\n"],
    ["import { toast } from \"sonner\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\nimport {\n",
      "import { toast } from \"sonner\";\nimport {\n"],
    ["  const { resumeData, setResumeData } = useResume();\n  // In the builder the description is edited bullet by bullet in the editor list\n  const bulletsInList = useContext(InlineEditorContext)?.bulletsInList === true;\n  const searchParams = useSearchParams();\n",
      "  const { resumeData, setResumeData } = useResume();\n  const searchParams = useSearchParams();\n"],
    ["\n  const hasValidData = (entry: PatentEntry): boolean => hasEntryContent(entry);\n\n",
      "\n  const hasValidData = (entry: PatentEntry): boolean => !!(entry.title);\n\n"],
    ["      const idx = e.detail.entryIndex;\n      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n        // Access via ref to latest savedEntries and handlers\n",
      "      const idx = e.detail.entryIndex;\n      if (idx >= 0 && idx < savedEntries.length) {\n        // Access via ref to latest savedEntries and handlers\n"],
    ["    }\n  }, [editingEntries, bulletsInList]);\n\n",
      "    }\n  }, [editingEntries]);\n\n"],
    ["                {/* Description */}\n                {!bulletsInList && (\n                <div ref={(el) => { descriptionRefs.current[0] = el; }} className=\"flex flex-col gap-1\">\n",
      "                {/* Description */}\n                <div ref={(el) => { descriptionRefs.current[0] = el; }} className=\"flex flex-col gap-1\">\n"],
    ["                </div>\n                )}\n              </div>\n",
      "                </div>\n              </div>\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/PortsExperience.tsx": [
    ["import { useOpenEntry } from \"../../../_hooks/useOpenEntry\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: PortEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: PortEntry): boolean => {\n    return !!(entry.portName || entry.region);\n  };\n"],
    ["  // A pencil in the editor list opens that entry, as in the other entry editors\n  useOpenEntry(\"Ports Experience\", savedEntries.length, editEntry, addNewEntry);\n\n",
      ""],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Projects.tsx": [
    ["import React, { useContext, useRef, useEffect, useState } from \"react\";\nimport { InlineEditorContext } from \"../InlineEditorContext\";\nimport { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\n",
      "import React, { useRef, useEffect, useState } from \"react\";\nimport { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\n"],
    ["import GeneratingLabel from \"../GeneratingLabel\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n\n",
      "import GeneratingLabel from \"../GeneratingLabel\";\n\n"],
    ["  const isEnhancedResume = searchParams.get(\"source\") === \"enhanced\";\n  // In the builder the description is edited bullet by bullet in the list under the form\n  const bulletsInList = useContext(InlineEditorContext)?.bulletsInList === true;\n  const {\n",
      "  const isEnhancedResume = searchParams.get(\"source\") === \"enhanced\";\n  const {\n"],
    ["\n  const hasValidData = (entry: ProjectEntry): boolean => hasEntryContent(entry);\n\n",
      "\n  const hasValidData = (entry: ProjectEntry): boolean => {\n    return !!(\n      entry.title ||\n      entry.description ||\n      entry.technologies.length > 0 ||\n      entry.startDate ||\n      entry.endDate\n    );\n  };\n\n"],
    ["      const idx = e.detail.entryIndex;\n      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n        editEntry(idx);\n",
      "      const idx = e.detail.entryIndex;\n      if (idx >= 0 && idx < savedEntries.length) {\n        editEntry(idx);\n"],
    ["    });\n  }, [editingEntries, bulletsInList]);\n\n",
      "    });\n  }, [editingEntries]);\n\n"],
    ["                    {/* Description */}\n                    {!bulletsInList && (\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n",
      "                    {/* Description */}\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n"],
    ["                    </div>\n                    )}\n                  </div>\n",
      "                    </div>\n                  </div>\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Publications.tsx": [
    ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: PublicationEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: PublicationEntry): boolean => {\n    return !!(entry.title && entry.publicationName);\n  };\n"],
    ["      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n",
      "      if (idx >= 0 && idx < savedEntries.length) {\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/References.tsx": [
    ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: ReferenceEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: ReferenceEntry): boolean => {\n    return !!(entry.name || entry.relation || entry.contact);\n  };\n"],
    ["      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) editEntry(idx);\n",
      "      if (idx >= 0 && idx < savedEntries.length) editEntry(idx);\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/ResearchGrants.tsx": [
    ["import { useOpenEntry } from \"../../../_hooks/useOpenEntry\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: GrantEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: GrantEntry): boolean => {\n    return !!(entry.grantTitle || entry.fundingAgency);\n  };\n"],
    ["  // A pencil in the editor list opens that entry, as in the other entry editors\n  useOpenEntry(\"Research Grants\", savedEntries.length, editEntry, addNewEntry);\n\n",
      ""],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/SeaServiceRecord.tsx": [
    ["import { useOpenEntry } from \"../../../_hooks/useOpenEntry\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: SeaServiceRecordEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: SeaServiceRecordEntry): boolean => {\n    return !!(entry.currentRank || entry.rankProgression || entry.totalSeaService || entry.licenseType);\n  };\n"],
    ["  // A pencil in the editor list opens that entry, as in the other entry editors\n  useOpenEntry(\"Sea Service Record\", savedEntries.length, editEntry, addNewEntry);\n\n",
      ""],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/ServiceRecord.tsx": [
    ["import GeneratingLabel from \"../GeneratingLabel\";\nimport { useOpenEntry } from \"../../../_hooks/useOpenEntry\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\nimport { sanitizeHtml } from \"@/modules/foundation/utils/doors/sanitizeHtml\";\n\n",
      "import GeneratingLabel from \"../GeneratingLabel\";\n\n"],
    ["  const { resumeData, setResumeData } = useResume();\n  // In the builder the description is edited bullet by bullet in the editor list\n  const bulletsInList = useContext(InlineEditorContext)?.bulletsInList === true;\n  const searchParams = useSearchParams();\n",
      "  const { resumeData, setResumeData } = useResume();\n  const searchParams = useSearchParams();\n"],
    ["\n  const hasValidData = (entry: ServiceRecordEntry): boolean => hasEntryContent(entry);\n\n",
      "\n  const hasValidData = (entry: ServiceRecordEntry): boolean => {\n    return !!(\n      entry.service ||\n      entry.batch ||\n      entry.serviceNumber ||\n      entry.currentDesignation ||\n      entry.currentPosting ||\n      entry.totalServiceDuration\n    );\n  };\n\n"],
    ["\n  // A pencil in the editor list opens that entry, as in the other entry editors\n  useOpenEntry(\"Service Record\", savedEntries.length, editEntry, addNewEntry);\n\n  return (\n",
      "\n  return (\n"],
    ["                      className=\"text-sm text-[#404040] mt-1 line-clamp-2\"\n                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(record.careerProgression) }}\n                    />\n",
      "                      className=\"text-sm text-[#404040] mt-1 line-clamp-2\"\n                      dangerouslySetInnerHTML={{ __html: record.careerProgression }}\n                    />\n"],
    ["                    {/* Career Progression */}\n                    {!bulletsInList && (\n                    <div className=\"flex flex-col gap-1\">\n",
      "                    {/* Career Progression */}\n                    <div className=\"flex flex-col gap-1\">\n"],
    ["                    </div>\n                    )}\n                  </div>\n",
      "                    </div>\n                  </div>\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Skills.tsx": [
    ["import TechnologyChipsInput, { type TechnologyChipsInputHandle } from \"../TechnologyChipsInput\";\nimport { deleteSkillCategory, renameSkillCategory } from \"@/modules/candidate-features/resume-core/doors/resumeApi\";\nimport { deleteSkillCategoryFromEnhancedResume, renameSkillCategoryInEnhancedResume } from \"@/modules/candidate-features/enhancer/doors/enhancerApi\";\nimport { toast } from \"sonner\";\n",
      "import TechnologyChipsInput, { type TechnologyChipsInputHandle } from \"../TechnologyChipsInput\";\nimport { addSkillToCategory, deleteSkillCategory, deleteSkillById, renameSkillCategory } from \"@/modules/candidate-features/resume-core/doors/resumeApi\";\nimport { addSkillToEnhancedResume, deleteSkillFromEnhancedResume, deleteSkillCategoryFromEnhancedResume, renameSkillCategoryInEnhancedResume } from \"@/modules/candidate-features/enhancer/doors/enhancerApi\";\nimport { toast } from \"sonner\";\n"],
    ["  getSkillsForDomain,\n  type SkillCategory,\n",
      "  getSkillsForDomain,\n  skillBucketIdKey,\n  skillCategoryApiName,\n  skillCategoryApiNames as skillBucketApiNames,\n  skillIdForBucket,\n  type SkillCategory,\n"],
    ["  removeFromEveryBucket,\n  renameCategoryErrorMessage,\n",
      "  removeFromEveryBucket,\n  removeSkillFromBuckets,\n  renameCategoryErrorMessage,\n"],
    ["} from \"../../../_utils/skillCategoryName\";\nimport { useSkillActions } from \"../../../_hooks/useSkillActions\";\nimport { renamedInOrder } from \"../../../_utils/skillCategoryOrder\";\nimport {\n",
      "} from \"../../../_utils/skillCategoryName\";\nimport { announceSkillAdded } from \"../../../_utils/skillAddedEvent\";\nimport {\n"],
    ["  countSkills,\n  skillRemovalBlockedReason,\n",
      "  countSkills,\n  deleteFailureMessage,\n  skillRemovalBlockedReason,\n"],
    ["const Skills: React.FC = () => {\n  const { resumeData, setResumeData, bumpResumeSavedVersion } = useResume();\n  const { errors } = useValidation();\n",
      "const Skills: React.FC = () => {\n  const { resumeData, setResumeData, resolveSkillRemovedSuggestions, bumpResumeSavedVersion } = useResume();\n  const { errors } = useValidation();\n"],
    ["\n  const skills = useSkillActions(isEnhancedResume);\n  const containerRef = useRef<HTMLDivElement>(null);\n",
      "\n  const containerRef = useRef<HTMLDivElement>(null);\n"],
    ["      applyCustomCategoryName(id, trimmed, savedName);\n      // The renamed category keeps its place in the order the user gave the categories (the server does the same)\n      setResumeData((data) => ({ ...data, skillCategoryOrder: renamedInOrder(data.skillCategoryOrder, savedName, trimmed) }));\n      bumpResumeSavedVersion();\n",
      "      applyCustomCategoryName(id, trimmed, savedName);\n      bumpResumeSavedVersion();\n"],
    ["              return (\n                <div key={cat.key} data-skill-category={cat.key} className=\"flex flex-col gap-1 relative group\">\n                  <div className=\"flex items-start gap-2\">\n",
      "              return (\n                <div key={cat.key} className=\"flex flex-col gap-1 relative group\">\n                  <div className=\"flex items-start gap-2\">\n"],
    ["                        error={errors[`Skills-0-${cat.key}`]}\n                        onAddSkill={resumeData.resume_id ? (skill) => skills.add({ key: cat.key }, skill) : undefined}\n                        onRemoveSkill={resumeData.resume_id ? (skill) => skills.remove({ key: cat.key }, skill) : undefined}\n                      />\n",
      "                        error={errors[`Skills-0-${cat.key}`]}\n                        onAddSkill={resumeData.resume_id ? async (skill) => {\n                          try {\n                            const apiCategory = skillCategoryApiName(cat.key);\n                            const { id } = isEnhancedResume\n                              ? await addSkillToEnhancedResume(resumeData.resume_id!, apiCategory, skill)\n                              : await addSkillToCategory(resumeData.resume_id!, apiCategory, skill);\n                            if (id) {\n                              setResumeData(prev => ({\n                                ...prev,\n                                categorizedSkills: {\n                                  programming_languages: prev.categorizedSkills?.programming_languages ?? [],\n                                  frameworks: prev.categorizedSkills?.frameworks ?? [],\n                                  soft_skills: prev.categorizedSkills?.soft_skills ?? [],\n                                  project_management: prev.categorizedSkills?.project_management ?? [],\n                                  marketing_sales: prev.categorizedSkills?.marketing_sales ?? [],\n                                  ...prev.categorizedSkills,\n                                  skill_id_map: { ...(prev.categorizedSkills?.skill_id_map ?? {}), [`${cat.key}:${skill}`]: id },\n                                },\n                              }));\n                            }\n                            // Bump now, not just on the Skills modal's \"Save\" click: the\n                            // add already landed on the backend above, and the preview\n                            // panel's server-rendered image only refetches on this signal\n                            // (see PreviewPanel.tsx's resumeSavedVersion comment) -- without\n                            // it, a newly added skill stayed invisible in the preview until\n                            // an unrelated save or a full page refresh.\n                            bumpResumeSavedVersion();\n                            toast.success(\"Skill added successfully.\");\n                            announceSkillAdded(skill, skillCategoryApiName(cat.key));\n                          } catch (err) {\n                            const errorMsg = err instanceof Error ? err.message : \"Failed to add skill. Please try again.\";\n                            toast.error(errorMsg);\n                            throw new Error(\"api_failed\");\n                          }\n                        } : undefined}\n                        onRemoveSkill={resumeData.resume_id ? async (skill) => {\n                          if (lastSkillReason) {\n                            toast.info(lastSkillReason);\n                            throw new Error(\"api_failed\");\n                          }\n                          const storedSkillId = categorizedSkills.skill_id_map?.[`${cat.key}:${skill}`];\n                          // The enhanced delete endpoint (delete_skill_from_enhanced_category)\n                          // matches the skill's real backend id only and rejects a plain\n                          // name with \"Skill with ID '<name>' not found in <category>\"\n                          // (resumeMappers.ts backfills ids for parser-extracted skills;\n                          // this is the safety net for whatever it still misses). The\n                          // builder endpoint (delete_skill_from_resume) falls back to a\n                          // case-insensitive name match, so a builder skill with no stored\n                          // id is still deleted by its name. With no usable identifier,\n                          // REJECT, do not return: TechnologyChipsInput.handleRemove drops\n                          // the chip only when this promise resolves, so resolving would\n                          // hide a skill that is still on the server.\n                          const skillIdentifier = storedSkillId ?? (isEnhancedResume ? undefined : skill);\n                          if (!skillIdentifier) {\n                            toast.error(\"Could not remove this skill. Please refresh the page and try again.\");\n                            throw new Error(\"api_failed\");\n                          }\n                          try {\n                            const apiCategory = skillCategoryApiName(cat.key);\n                            // Skills of an older or imported save sit under the label's name, not apiCategory.\n                            // The loader shows both buckets as one category, so a second copy the loader recorded\n                            // (skillBucketIdKey) is deleted too, each copy by its own id (skillIdForBucket).\n                            const idMap = categorizedSkills.skill_id_map;\n                            const removeFrom = (remove: (name: string, id: string) => Promise<unknown>) =>\n                              removeSkillFromBuckets(\n                                skillCategoryApiNames(cat.key),\n                                (name) => idMap?.[skillBucketIdKey(cat.key, name, skill)] !== undefined,\n                                (name) => remove(name, skillIdForBucket(idMap, cat.key, name, skill, skillIdentifier)),\n                              );\n                            if (isEnhancedResume) {\n                              await removeFrom((name, id) => deleteSkillFromEnhancedResume(resumeData.resume_id!, name, id));\n                              // The delete endpoint only returns the technical_skills\n                              // array, not a rescored ats_display -- resolve any \"not\n                              // demonstrated\" suggestion for this exact skill locally\n                              // instead of waiting on a rescore that never happens.\n                              resolveSkillRemovedSuggestions(skill, apiCategory);\n                            } else {\n                              await removeFrom((name, id) => deleteSkillById(resumeData.resume_id!, name, id));\n                            }\n                            setResumeData(prev => {\n                              const newMap = { ...(prev.categorizedSkills?.skill_id_map ?? {}) };\n                              delete newMap[`${cat.key}:${skill}`];\n                              for (const name of skillBucketApiNames(cat.key)) delete newMap[skillBucketIdKey(cat.key, name, skill)];\n                              return {\n                                ...prev,\n                                categorizedSkills: {\n                                  programming_languages: prev.categorizedSkills?.programming_languages ?? [],\n                                  frameworks: prev.categorizedSkills?.frameworks ?? [],\n                                  soft_skills: prev.categorizedSkills?.soft_skills ?? [],\n                                  project_management: prev.categorizedSkills?.project_management ?? [],\n                                  marketing_sales: prev.categorizedSkills?.marketing_sales ?? [],\n                                  ...prev.categorizedSkills,\n                                  skill_id_map: newMap,\n                                },\n                              };\n                            });\n                            bumpResumeSavedVersion();\n                            toast.success(\"Skill removed successfully.\");\n                          } catch (err) {\n                            // Removing the last skill is refused by a business rule (400 / 422): say so, not \"Request failed with status code 4xx\".\n                          const errorMsg = deleteFailureMessage(\n                            err,\n                            err instanceof Error ? err.message : \"Failed to remove skill. Please try again.\",\n                            \"skills\",\n                          );\n                            toast.error(errorMsg);\n                            throw new Error(\"api_failed\");\n                          }\n                        } : undefined}\n                      />\n"],
    ["            })().map((custom) => (\n              <div key={custom.id} data-skill-category={custom.id} className=\"flex flex-col gap-1 relative group\">\n                <div className=\"flex items-start gap-2\">\n",
      "            })().map((custom) => (\n              <div key={custom.id} className=\"flex flex-col gap-1 relative group\">\n                <div className=\"flex items-start gap-2\">\n"],
    ["                      placeholder={custom.name ? `Add ${custom.name} skills...` : \"Add skills...\"}\n                      onAddSkill={resumeData.resume_id && custom.name ? (skill) => skills.add({ name: custom.name }, skill) : undefined}\n                      onRemoveSkill={resumeData.resume_id && custom.name ? (skill) => skills.remove({ name: custom.name }, skill) : undefined}\n                    />\n",
      "                      placeholder={custom.name ? `Add ${custom.name} skills...` : \"Add skills...\"}\n                      onAddSkill={resumeData.resume_id && custom.name ? async (skill) => {\n                        try {\n                          const apiCategory = customCategoryApiName(custom.name);\n                          const { id } = isEnhancedResume\n                            ? await addSkillToEnhancedResume(resumeData.resume_id!, apiCategory, skill)\n                            : await addSkillToCategory(resumeData.resume_id!, apiCategory, skill);\n                          if (id) {\n                            setResumeData(prev => ({\n                              ...prev,\n                              categorizedSkills: {\n                                programming_languages: prev.categorizedSkills?.programming_languages ?? [],\n                                frameworks: prev.categorizedSkills?.frameworks ?? [],\n                                soft_skills: prev.categorizedSkills?.soft_skills ?? [],\n                                project_management: prev.categorizedSkills?.project_management ?? [],\n                                marketing_sales: prev.categorizedSkills?.marketing_sales ?? [],\n                                ...prev.categorizedSkills,\n                                skill_id_map: { ...(prev.categorizedSkills?.skill_id_map ?? {}), [`${custom.name}:${skill}`]: id },\n                              },\n                            }));\n                          }\n                          // See the predefined-category handler above: the add already\n                          // landed on the backend, so bump now instead of waiting on an\n                          // unrelated save or a page refresh for the preview to catch up.\n                          bumpResumeSavedVersion();\n                          toast.success(\"Skill added successfully.\");\n                          announceSkillAdded(skill, apiCategory);\n                        } catch (err) {\n                          const errorMsg = err instanceof Error ? err.message : \"Failed to add skill. Please try again.\";\n                          toast.error(errorMsg);\n                          throw new Error(\"api_failed\");\n                        }\n                      } : undefined}\n                      onRemoveSkill={resumeData.resume_id && custom.name ? async (skill) => {\n                        if (lastSkillReason) {\n                          toast.info(lastSkillReason);\n                          throw new Error(\"api_failed\");\n                        }\n                        const storedSkillId = categorizedSkills.skill_id_map?.[`${custom.name}:${skill}`];\n                        // See the predefined-category handler above: builder resumes can\n                        // delete by name, enhanced resumes need the real backend id, and\n                        // with neither we reject so the chip stays put.\n                        const skillIdentifier = storedSkillId ?? (isEnhancedResume ? undefined : skill);\n                        if (!skillIdentifier) {\n                          toast.error(\"Could not remove this skill. Please refresh the page and try again.\");\n                          throw new Error(\"api_failed\");\n                        }\n                        try {\n                          const apiCategory = customCategoryApiName(custom.name);\n                          if (isEnhancedResume) {\n                            await deleteSkillFromEnhancedResume(resumeData.resume_id!, apiCategory, skillIdentifier);\n                            resolveSkillRemovedSuggestions(skill, apiCategory);\n                          } else {\n                            await deleteSkillById(resumeData.resume_id!, apiCategory, skillIdentifier);\n                          }\n                          setResumeData(prev => {\n                            const newMap = { ...(prev.categorizedSkills?.skill_id_map ?? {}) };\n                            delete newMap[`${custom.name}:${skill}`];\n                            return {\n                              ...prev,\n                              categorizedSkills: {\n                                programming_languages: prev.categorizedSkills?.programming_languages ?? [],\n                                frameworks: prev.categorizedSkills?.frameworks ?? [],\n                                soft_skills: prev.categorizedSkills?.soft_skills ?? [],\n                                project_management: prev.categorizedSkills?.project_management ?? [],\n                                marketing_sales: prev.categorizedSkills?.marketing_sales ?? [],\n                                ...prev.categorizedSkills,\n                                skill_id_map: newMap,\n                              },\n                            };\n                          });\n                          bumpResumeSavedVersion();\n                          toast.success(\"Skill removed successfully.\");\n                        } catch (err) {\n                          // Removing the last skill is refused by a business rule (400 / 422): say so, not \"Request failed with status code 4xx\".\n                          const errorMsg = deleteFailureMessage(\n                            err,\n                            err instanceof Error ? err.message : \"Failed to remove skill. Please try again.\",\n                            \"skills\",\n                          );\n                          toast.error(errorMsg);\n                          throw new Error(\"api_failed\");\n                        }\n                      } : undefined}\n                    />\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/VesselsOperated.tsx": [
    ["import { useOpenEntry } from \"../../../_hooks/useOpenEntry\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: VesselEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: VesselEntry): boolean => {\n    return !!(entry.vesselType || entry.vesselSize || entry.crewSize || entry.tenure);\n  };\n"],
    ["  // A pencil in the editor list opens that entry, as in the other entry editors\n  useOpenEntry(\"Vessels Operated\", savedEntries.length, editEntry, addNewEntry);\n\n",
      ""],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/Volunteering.tsx": [
    ["import { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n",
      ""],
    ["  const hasValidData = (entry: VolunteeringEntry): boolean => hasEntryContent(entry);\n",
      "  const hasValidData = (entry: VolunteeringEntry): boolean => {\n    return !!(entry.organization || entry.role || entry.startDate || entry.endDate);\n  };\n"],
    ["      // -1: \"Add\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n",
      "      if (idx >= 0 && idx < savedEntries.length) {\n"],
  ],
  "candidate-features/resume-builder/creation/_components/editor/sections/WorkExperience.tsx": [
    ["import React, { useContext, useRef, useEffect, useState } from \"react\";\nimport { InlineEditorContext } from \"../InlineEditorContext\";\nimport { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\n",
      "import React, { useRef, useEffect, useState } from \"react\";\nimport { entriesWithEditingInPlace } from \"../../../_utils/entryOrder\";\n"],
    ["import GeneratingLabel from \"../GeneratingLabel\";\nimport { hasEntryContent } from \"@/modules/candidate-features/resume-core/doors/blankEntries\";\n\n",
      "import GeneratingLabel from \"../GeneratingLabel\";\n\n"],
    ["  const isEnhancedResume = searchParams.get(\"source\") === \"enhanced\";\n  // In the builder the description is edited bullet by bullet in the list under the form\n  const bulletsInList = useContext(InlineEditorContext)?.bulletsInList === true;\n  const {\n",
      "  const isEnhancedResume = searchParams.get(\"source\") === \"enhanced\";\n  const {\n"],
    ["\n  const hasValidData = (entry: WorkEntry): boolean => hasEntryContent(entry);\n\n",
      "\n  const hasValidData = (entry: WorkEntry): boolean => {\n    return !!(entry.company || entry.role || entry.startDate || entry.endDate || entry.description || entry.location);\n  };\n\n"],
    ["      const idx = e.detail.entryIndex;\n      // -1: \"Add Work Experience\" in the editor list, a blank form\n      if (idx === -1) addNewEntry();\n      else if (idx >= 0 && idx < savedEntries.length) {\n        editEntry(idx);\n",
      "      const idx = e.detail.entryIndex;\n      if (idx >= 0 && idx < savedEntries.length) {\n        editEntry(idx);\n"],
    ["    });\n  }, [editingEntries, bulletsInList]);\n\n",
      "    });\n  }, [editingEntries]);\n\n"],
    ["                    {/* Description */}\n                    {!bulletsInList && (\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n",
      "                    {/* Description */}\n                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className=\"flex flex-col gap-1 relative\">\n"],
    ["                    </div>\n                    )}\n                  </div>\n",
      "                    </div>\n                  </div>\n"],
  ],
};

/**
 * Files PR #732 added (paths from the repo root). They did not exist before PR #732, so a closure guard that asks "which file loaded the
 * real leaf before this rewire" leaves them out (useSkillActions.ts imports the resume-core resumeApi door, for example).
 */
export const PR732_NEW_FILES: readonly string[] = [
  "src/modules/candidate-features/resume-builder/creation/_components/editor/BulletAIAssistant.tsx",
  "src/modules/candidate-features/resume-builder/creation/_components/editor/BulletInput.tsx",
  "src/modules/candidate-features/resume-builder/creation/_components/editor/BulletList.tsx",
  "src/modules/candidate-features/resume-builder/creation/_components/editor/Collapse.tsx",
  "src/modules/candidate-features/resume-builder/creation/_components/editor/ConfirmDialog.tsx",
  "src/modules/candidate-features/resume-builder/creation/_components/editor/EmptySection.tsx",
  "src/modules/candidate-features/resume-builder/creation/_components/editor/EntryList.tsx",
  "src/modules/candidate-features/resume-builder/creation/_components/editor/ItemActions.tsx",
  "src/modules/candidate-features/resume-builder/creation/_components/editor/PersonalDetailsList.tsx",
  "src/modules/candidate-features/resume-builder/creation/_hooks/useCustomSectionList.tsx",
  "src/modules/candidate-features/resume-builder/creation/_hooks/useEntryList.ts",
  "src/modules/candidate-features/resume-builder/creation/_hooks/useEntrySections.tsx",
  "src/modules/candidate-features/resume-builder/creation/_hooks/useSkillActions.ts",
];
/** True for a PR732_NEW_FILES path, given from the repo root or absolute. */
export const isPR732NewFile = (path: string): boolean => PR732_NEW_FILES.some((f) => path === f || path.endsWith(`/${f}`));
/** The PR #732 files that import the builder context by a relative path (resumeBuilderPart6Bridges counts those importers). */
export const PR732_CONTEXT_IMPORTERS: readonly string[] = [
  "src/modules/candidate-features/resume-builder/creation/_hooks/useCustomSectionList.tsx",
  "src/modules/candidate-features/resume-builder/creation/_hooks/useEntryList.ts",
  "src/modules/candidate-features/resume-builder/creation/_hooks/useSkillActions.ts",
];

/** `disk` (a leaf under src/modules, as read from disk) with only its PR #732 edits put back; other leaves come back unchanged. */
export const revertPR732 = (leaf: string, disk: string): string => {
  const edits = PR732_EDITS[leaf.replace(/^modules\//, "")];
  if (!edits) return disk;
  const counts = edits.map(([now]) => disk.split(now).length - 1);
  if (counts.every((n) => n === 0)) return disk;
  let text = disk;
  edits.forEach(([now, before], i) => {
    if (counts[i] !== 1) throw new Error(`PR #732: ${leaf} must contain this edit exactly once (found ${counts[i]}): ${now.slice(0, 120)}`);
    text = text.replace(now, () => before);
  });
  return text;
};

/**
 * `disk` as it was before PR #732 (revertPR732), then before the develop2 sync AB#4027 (PR #710, syncAB4027.ts). undoPR682
 * (featurePR682.ts, the end of the resume-builder undo chains) calls this first, so every chain sees the leaf from before both.
 */
export const undoPR732 = (leaf: string, disk: string): string => undoSyncAB4027(leaf, revertPR732(leaf, disk));
