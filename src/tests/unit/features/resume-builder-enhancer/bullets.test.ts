/**
 * The bullet points of a description: split, named, hidden, put back together. The backend splits and names them the
 * same way (bullet_visibility.py); its tests use the same cases and the same names.
 * Also the other keys the editor's helpers share with the downloads (careerbot-api content_visibility.py,
 * field_visibility.py, personal_visibility.py), and the helpers of part 1 that have no caller yet.
 */
import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { bulletKey, bulletLabel, joinBullets, splitBullets, textBullet, withoutHiddenBullets } from "@/modules/candidate-features/resume-builder/creation/_utils/bullets";
import { withoutHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionContent";
import { withPreviewedBullet, withPreviewedField, withPreviewedSummary } from "@/modules/candidate-features/resume-builder/creation/_lib/summaryPreviewStore";
import { addBullet, duplicateEntry, listedEntries, moveBullet, moveEntry, removeBullet, removeEntry, rewrittenBullets, withEntryIds } from "@/modules/candidate-features/resume-builder/creation/_utils/workEntries";
import { ENTRY_SECTIONS, entrySectionOfKey } from "@/modules/candidate-features/resume-builder/creation/_utils/entrySections";
import { buildBulletPrompt, cleanSuggestion } from "@/modules/candidate-features/resume-builder/creation/_lib/bulletPrompt";
import { customKey, entryKey, sectionItems, skillKey } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionContent";
import { ENTRY_SHAPES, fieldKey } from "@/modules/candidate-features/resume-builder/creation/_utils/entryFields";
import { describes, pointKey, pointsOf, takesPoints } from "@/modules/candidate-features/resume-builder/creation/_utils/customSectionItems";
import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/resumeMappers";
import { withCustomFieldIds } from "@/modules/candidate-features/resume-builder/creation/_utils/customFieldIds";
import { personalDetails, withoutHiddenPersonal } from "@/modules/candidate-features/resume-builder/creation/_utils/personalFields";
import { inCategoryOrder, inSkillOrder, renamedInOrder, savedOrder } from "@/modules/candidate-features/resume-builder/creation/_utils/skillCategoryOrder";
import { createHiddenStore } from "@/modules/candidate-features/resume-builder/creation/_lib/hiddenStore";
import { useSaveLine } from "@/modules/candidate-features/resume-builder/creation/_hooks/useSaveLine";
import { appendHiddenContent, appendHiddenPersonalFields } from "@/modules/candidate-features/resume-core/layoutOptions";
import type { CategorizedSkills, CustomField } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

const SAME_AS_BACKEND: Array<[string, string, string[]]> = [
  ["Ran the deck watch for a crew of twelve.\nPlanned cargo loading across four ports.", "plain", ["f4966bfa", "b416ab26"]],
  ["<ul><li>Learned <b>navigation</b> basics.</li><li>Kept the bridge log.</li></ul>", "ul", ["2b517af9", "a6108145"]],
  ["• Cut costs by 5%\n- Cut costs by 5%\n-30% churn", "plain", ["cac7abd4", "cac7abd4-2", "befab0ec"]],
  ["<p>Led R&amp;D</p><div>Café crew<br>Second&nbsp;line</div>", "ul", ["5e0a4aca", "4b94a4ec", "2e4e686f"]],
  ["<ol><li>One</li><li>Two</li></ol>", "ol", ["1cb1b18f", "20af1fc9"]],
  ["First\\nSecond", "plain", ["ee3d49e1", "f486b7fd"]],
  ["Intro text<ul><li><i>Inside</i></li></ul>", "ul", ["9023d122", "3d5d558d"]],
];

describe("splitBullets", () => {
  it.each(SAME_AS_BACKEND)("names the points of %j as the backend does", (description, format, tokens) => {
    const result = splitBullets(description);
    expect(result.format).toBe(format);
    expect(result.items.map((item) => item.token)).toEqual(tokens);
  });

  it("has nothing for an empty or missing description", () => {
    for (const value of ["", "   \n ", "<ul><li><br></li></ul>", undefined, null, 4]) {
      expect(splitBullets(value).items).toEqual([]);
    }
  });

  it("keeps a point's name when it is moved, and spacing or a typed marker do not change it", () => {
    const [a] = splitBullets("Built it").items;
    expect(splitBullets("Other\n•  Built   it ").items[1].token).toBe(a.token);
  });

  it("keeps inline formatting and never runs markup", () => {
    const [item] = splitBullets('<ul><li><b>Bold</b> <img src="x" onerror="window.__ran=1"> move</li></ul>').items;
    expect(item.html).toContain("<b>Bold</b>");
    expect((window as unknown as { __ran?: number }).__ran).toBeUndefined();
  });

  it("shows a typed marker only where it is part of the words", () => {
    expect(bulletLabel("•  Led the team")).toBe("Led the team");
    expect(bulletLabel("- Led the team")).toBe("Led the team");
    expect(bulletLabel("-30% churn")).toBe("-30% churn");
  });
});

describe("joinBullets", () => {
  it("writes the form the description had", () => {
    for (const description of ["One\nTwo", "<ul><li>One</li><li><b>Two</b></li></ul>", "<ol><li>One</li></ol>"]) {
      const { items, format } = splitBullets(description);
      expect(joinBullets(items, format)).toBe(description);
    }
    expect(joinBullets([], "ul")).toBe("");
  });

  it("turns plain text into a list when a point could be read as markup, and escapes it", () => {
    const joined = joinBullets([textBullet("Latency <5ms"), textBullet("Kept <img src=x onerror=1> out")], "plain");
    expect(joined).toBe("<ul><li>Latency &lt;5ms</li><li>Kept &lt;img src=x onerror=1&gt; out</li></ul>");
    expect(splitBullets(joined).items.map((item) => item.text)).toEqual(["Latency <5ms", "Kept <img src=x onerror=1> out"]);
  });
});

const DATA = {
  workExperience: [
    { id: "w1", company: "Blue", description: "One\nTwo\nThree" },
    { id: "w2", company: "Red", description: "<ul><li>One</li></ul>" },
  ],
};
const tokenOf = (description: string, index: number) => splitBullets(description).items[index].token;

describe("unchecked bullets", () => {
  const two = bulletKey("workExperience", "w1", tokenOf("Two", 0));

  it("leave only that point of that entry out; the resume itself is not changed", () => {
    const printed = withoutHiddenContent(DATA, [two]);
    expect(printed.workExperience[0].description).toBe("One\nThree");
    expect(printed.workExperience[1]).toBe(DATA.workExperience[1]);
    expect(DATA.workExperience[0].description).toBe("One\nTwo\nThree");
  });

  it("leave an empty description when all of them are unchecked", () => {
    const one = bulletKey("workExperience", "w2", tokenOf("One", 0));
    expect(withoutHiddenContent(DATA, [one]).workExperience[1].description).toBe("");
  });

  it("do not rewrite a description that has none unchecked", () => {
    const description = "<p>As typed</p>";
    expect(withoutHiddenBullets(description, "workExperience", "w1", new Set(["bullet:workExperience:w1:nothing"]))).toBe(description);
  });
});

describe("the AI suggestion in the preview", () => {
  const preview = { resumeId: "R1", list: "workExperience", entryId: "w1", token: tokenOf("Two", 0), text: "Second, better <now>" };

  it("takes the place of that bullet only, as plain text", () => {
    const shown = withPreviewedBullet(DATA, preview);
    expect(splitBullets(shown.workExperience[0].description).items.map((item) => item.text)).toEqual(["One", "Second, better <now>", "Three"]);
    expect(shown.workExperience[1]).toBe(DATA.workExperience[1]);
  });

  it("is not shown for an unchecked bullet, a bullet that is gone, or without a suggestion", () => {
    expect(withPreviewedBullet(DATA, preview, [bulletKey("workExperience", "w1", preview.token)])).toBe(DATA);
    expect(withPreviewedBullet(DATA, { ...preview, token: "gone" })).toBe(DATA);
    expect(withPreviewedBullet(DATA, null)).toBe(DATA);
  });
});

describe("what the assistant asks the AI service", () => {
  const input = { role: "Officer", company: "Blue Line", bullet: "Ran the deck." };

  it("sends the role, the company and the bullet, and forbids invented numbers", () => {
    for (const mode of ["quick", "improve", "achievements"] as const) {
      const prompt = buildBulletPrompt({ mode, ...input });
      expect(prompt).toContain("Role: Officer");
      expect(prompt).toContain("Company: Blue Line");
      expect(prompt).toContain("Bullet point: Ran the deck.");
      expect(prompt).toContain("Do not add numbers");
    }
    expect(new Set((["quick", "improve", "achievements"] as const).map((mode) => buildBulletPrompt({ mode, ...input }))).size).toBe(3);
  });

  it("carries the user's instruction, and stays within the AI service's 4000 characters", () => {
    expect(buildBulletPrompt({ mode: "custom", ...input, instruction: " mention teamwork " })).toContain("instruction from the user: mention teamwork");
    expect(buildBulletPrompt({ mode: "custom", ...input, bullet: "x".repeat(9000), instruction: "y".repeat(900) }).length).toBeLessThan(4000);
  });

  it("lets a custom instruction add the user's own skills, while the other ways keep to the bullet", () => {
    const custom = buildBulletPrompt({ mode: "custom", ...input, instruction: "my skills are Python and FastAPI" });
    expect(custom).toContain("Use the skills, tools and facts the user gives in the instruction");
    expect(custom).toContain("in neither the instruction nor the bullet point");
    expect(custom).not.toContain("that are not in it");
    for (const mode of ["quick", "improve", "achievements"] as const) {
      const prompt = buildBulletPrompt({ mode, ...input, instruction: "my skills are Python and FastAPI" });
      expect(prompt).toContain("that are not in it");
      expect(prompt).not.toContain("Python");
    }
  });

  it("asks not to build on a bullet that is not meaningful text", () => {
    expect(buildBulletPrompt({ mode: "custom", ...input, instruction: "x" })).toContain("write from the instruction and the job title");
    expect(buildBulletPrompt({ mode: "quick", ...input })).toContain("leave it out and write from the job title");
  });

  it("cleans a list marker or markup off a suggestion, not a number that belongs to it", () => {
    expect(cleanSuggestion("- <b>Led</b> the team")).toBe("Led the team");
    expect(cleanSuggestion("2. Led the team")).toBe("Led the team");
    expect(cleanSuggestion("3.5x faster builds")).toBe("3.5x faster builds");
  });
});

// careerbot-api #964 (feat/hidden-personal-fields-export at 86b5c306): field_visibility.py ENTRY_FIELDS and the keys of
// personal_visibility.py _SPELLINGS, copied as they are. The download removes these properties for a field:... key, so
// the editor's table must name the same fields and properties; a change on either side has to change this copy too.
const API_ENTRY_FIELDS: Record<string, { heading: string[]; fields: Record<string, string[]> }> = {
  education: {"heading": ["school", "institution"], "fields": {"degree": ["degree", "qualification", "course", "program", "degree_name", "degreeName", "branch", "field"], "dates": ["startDate", "endDate", "currentlyWorking", "start_date", "end_date", "currently_working", "isCurrent", "is_current", "duration", "year", "passed_out", "graduation_year", "graduationYear", "from", "to"], "score": ["scoreValue", "scoreType", "score_value", "score_type", "gpa", "gpa_value", "cgpa", "grade", "grade_type", "gradePercentage", "grade_percentage"]}},
  workExperience: {"heading": ["company", "role"], "fields": {"role": ["role", "position", "jobTitle", "job_title", "designation", "title"], "projectTitle": ["projectTitle", "project_title", "project_name", "client"], "location": ["location", "city"], "dates": ["startDate", "endDate", "currentlyWorking", "start_date", "end_date", "currently_working", "isCurrent", "is_current", "duration", "from", "to"], "technologies": ["technologies", "tech_stack", "skills"]}},
  internships: {"heading": ["company", "role"], "fields": {"role": ["role", "position", "jobTitle", "job_title", "designation", "title"], "projectTitle": ["projectTitle", "project_title", "project_name", "client"], "location": ["location", "city"], "dates": ["startDate", "endDate", "currentlyWorking", "start_date", "end_date", "currently_working", "isCurrent", "is_current", "duration", "from", "to"], "technologies": ["technologies", "tech_stack", "skills"]}},
  projects: {"heading": ["title", "name", "project_name"], "fields": {"company": ["company", "client"], "technologies": ["technologies", "tech_stack", "skills"], "dates": ["startDate", "endDate", "currentlyWorking", "start_date", "end_date", "currently_working", "isCurrent", "is_current", "duration"], "link": ["link", "url", "github", "repo_url"]}},
  certifications: {"heading": ["name", "full_name", "title", "certification"], "fields": {"issuer": ["issuedBy", "issued_by", "issuer", "issuingOrganization", "issuing_organization", "organization"], "issueDate": ["issueDate", "year", "issue_date", "issuedDate", "issued_date", "date", "endDate", "end_date", "issueYear", "issue_year"], "expiryDate": ["expiryDate", "expiry_date", "expirationDate", "expiration_date"], "credentialId": ["credentialId", "credential_id", "code", "licenseNumber", "license_number", "licenseId", "license_id"]}},
  licenses: {"heading": ["name", "title", "licenseName", "license_name"], "fields": {"issuedBy": ["issuedBy", "issued_by", "issuer", "issuingOrganization", "issuing_organization", "organization"], "year": ["year", "issueYear", "issue_year", "issueDate", "issue_date", "issuedDate", "issued_date", "date"], "expiryDate": ["expiryDate", "expiry_date", "expirationDate", "expiration_date"], "credentialId": ["credentialId", "credential_id", "code", "licenseNumber", "license_number", "licenseId", "license_id"]}},
  certificatesAndClearances: {"heading": ["name", "title", "certificateName", "certificate_name"], "fields": {"issuedBy": ["issuedBy", "issued_by", "issuer", "issuingOrganization", "issuing_organization", "organization"], "year": ["year", "issueYear", "issue_year", "issueDate", "issue_date", "issuedDate", "issued_date", "date"], "expiryDate": ["expiryDate", "expiry_date", "expirationDate", "expiration_date"], "credentialId": ["credentialId", "credential_id", "code", "licenseNumber", "license_number", "licenseId", "license_id"]}},
  barAdmissionsAndLicenses: {"heading": ["name", "title"], "fields": {"issuedBy": ["issuedBy", "issued_by", "issuer", "issuingOrganization", "issuing_organization", "organization"], "year": ["year", "issueYear", "issue_year", "issueDate", "issue_date", "issuedDate", "issued_date", "date"], "expiryDate": ["expiryDate", "expiry_date", "expirationDate", "expiration_date"], "credentialId": ["credentialId", "credential_id", "code", "licenseNumber", "license_number", "licenseId", "license_id"]}},
  serviceRecord: {"heading": ["service", "serviceType", "service_type"], "fields": {"batch": ["batch", "batchYear", "batch_year", "year"], "serviceNumber": ["serviceNumber", "service_number", "employeeNumber", "employee_number"], "currentDesignation": ["currentDesignation", "current_designation", "designation", "rank"], "currentPosting": ["currentPosting", "current_posting", "posting", "station"], "totalServiceDuration": ["totalServiceDuration", "total_service_duration", "yearsOfService", "years_of_service"], "status": ["status"]}},
  vesselsOperated: {"heading": ["vesselType", "vessel_type", "type"], "fields": {"vesselSize": ["vesselSize", "vessel_size", "size"], "crewSize": ["crewSize", "crew_size"], "tenure": ["tenure", "duration"], "positionHeld": ["positionHeld", "position_held", "position"]}},
  portsExperience: {"heading": ["portName", "port_name", "name"], "fields": {"region": ["region", "area"], "countryCode": ["countryCode", "country_code"], "portCalls": ["portCalls", "port_calls"]}},
  seaServiceRecord: {"heading": ["currentRank", "current_rank", "rank"], "fields": {"rankProgression": ["rankProgression", "rank_progression"], "totalSeaService": ["totalSeaService", "total_sea_service"], "licenseType": ["licenseType", "license_type"], "currentStatus": ["currentStatus", "current_status", "status"], "verificationDate": ["verificationDate", "verification_date"]}},
  maritimeCertifications: {"heading": ["certificateType", "certificate_type", "name"], "fields": {"issuingAuthority": ["issuingAuthority", "issuing_authority", "issuedBy", "issued_by"], "issueDate": ["issueDate", "issue_date", "year"], "expiryDate": ["expiryDate", "expiry_date", "expirationDate", "expiration_date"], "rankLevel": ["rankLevel", "rank_level", "level"], "verificationNumber": ["verificationNumber", "verification_number", "certificateNumber", "certificate_number"]}},
  researchGrants: {"heading": ["grantTitle", "grant_title"], "fields": {"fundingAgency": ["fundingAgency", "funding_agency"], "amount": ["amount"], "years": ["startYear", "endYear", "start_year", "end_year"], "role": ["role"], "status": ["status"]}},
  editorialActivities: {"heading": ["activityType", "activity_type"], "fields": {"organizationJournal": ["organizationJournal", "organization_journal"], "years": ["startYear", "endYear", "start_year", "end_year"], "reviewCount": ["reviewCount", "review_count"]}},
  conferencePresentations: {"heading": ["title"], "fields": {"presentationType": ["presentationType", "presentation_type"], "conferenceName": ["conferenceName", "conference_name"], "location": ["location"], "year": ["year"]}},
  achievements: {"heading": ["title", "name"], "fields": {"date": ["date", "year"]}},
  volunteering: {"heading": ["organization"], "fields": {"role": ["role", "position"], "dates": ["startDate", "endDate", "currentlyWorking", "start_date", "end_date", "currently_working", "isCurrent", "is_current", "duration"]}},
  references: {"heading": ["name"], "fields": {"relation": ["relation", "relationship"], "contact": ["contact", "email", "phone"]}},
  awards: {"heading": ["title", "name"], "fields": {"issuedBy": ["issuedBy", "issued_by", "issuer", "issuingOrganization", "issuing_organization", "organization"], "year": ["year", "date"]}},
  hobbies: {"heading": ["name"], "fields": {"proficiencyLevel": ["proficiencyLevel", "proficiency_level", "proficiency"], "achievement": ["achievement"]}},
  interests: {"heading": ["name"], "fields": {"category": ["category"]}},
  languages: {"heading": ["name", "language"], "fields": {"proficiency": ["proficiency", "level"]}},
  publications: {"heading": ["title"], "fields": {"authors": ["authors"], "publicationName": ["publicationName", "publication_name", "publisher", "journal"], "date": ["date", "year"], "url": ["url", "link"], "doi": ["doi"]}},
  patents: {"heading": ["title"], "fields": {"patentNumber": ["patentNumber", "patent_number"], "status": ["status"], "date": ["date", "year"]}},
};
const API_PERSONAL_KEYS = ["barEnrollmentNo", "category", "cocNumber", "courtsOfPractise", "dateOfBirth", "email", "fathersName", "fullname", "gender", "githubUrl", "googleScholarUrl", "hIndex", "languages", "linkedinUrl", "location", "maritalStatus", "medicalRegNo", "nationality", "notice_period_days", "orcidId", "permanentAddress", "phone", "portfolioUrl", "qualifications", "rank", "specialisation", "stcwCertificates", "titlePrefix", "vesselTypes", "work_mode", "yearOfEnrollment"];

describe("the keys the downloads apply (careerbot-api content_visibility.py)", () => {
  // One key of each kind, with what the server's own tests expect it to leave out (test_content_visibility.py)
  const RESUME = {
    professionalSummary: { summary: "S", targetRole: "T" },
    declaration: "D", declarationDate: "1 May", declarationPlace: "Pune",
    education: [{ id: "keep", school: "Keep" }, { _id: "drop", school: "Drop" }],
    workExperience: [{ id: "w1", company: "Blue", role: "Officer", location: "Goa", description: "One\nTwo" }],
    skills: ["Python", "Go"],
    categorizedSkills: { programming_languages: ["PYTHON ", "Go"], custom_categories: [{ id: "c1", name: "Cloud", skills: [" python", "AWS"] }] },
    customSections: [
      { sectionName: "A: club", fields: [{ id: "f1", fieldName: "X", value: "x" }, { id: "f2", fieldName: "Y", value: "y" }] },
      { sectionName: "Strengths", fields: [{ id: "s1", fieldName: "Strengths", fieldType: "list", value: ["Calm", "Quick"] }] },
    ],
  };
  const quick = pointsOf(["Calm", "Quick"])[1].token;
  const two = splitBullets("One\nTwo").items[1].token;

  it.each<[string, (printed: typeof RESUME) => unknown, unknown]>([
    ["summary", (printed) => printed.professionalSummary, { summary: "", targetRole: "T" }],
    ["targetRole", (printed) => printed.professionalSummary, { summary: "S", targetRole: "" }],
    ["declaration", (printed) => [printed.declaration, printed.declarationDate], ["", "1 May"]],
    ["declarationDate", (printed) => printed.declarationDate, ""],
    ["declarationPlace", (printed) => printed.declarationPlace, ""],
    [entryKey("education", "drop"), (printed) => printed.education, [{ id: "keep", school: "Keep" }]],
    [fieldKey("workExperience", "w1", "location"), (printed) => printed.workExperience[0].location, ""],
    [bulletKey("workExperience", "w1", two), (printed) => printed.workExperience[0].description, "One"],
    [skillKey(" Python "), (printed) => [printed.skills, printed.categorizedSkills], [["Go"], { programming_languages: ["Go"], custom_categories: [{ id: "c1", name: "Cloud", skills: ["AWS"] }] }]],
    [customKey("A: club", "f2"), (printed) => printed.customSections[0].fields, [{ id: "f1", fieldName: "X", value: "x" }]],
    [pointKey("Strengths", "s1", quick), (printed) => printed.customSections[1].fields[0].value, ["Calm"]],
  ])("%s leaves out what the download leaves out", (key, read, expected) => {
    expect(read(withoutHiddenContent(RESUME, [key]))).toEqual(expected);
  });

  it("drops a custom section with nothing left, leaves the resume itself alone, and returns it when nothing is unchecked", () => {
    const before = JSON.stringify(RESUME);
    const printed = withoutHiddenContent(RESUME, [customKey("A: club", "f1"), customKey("A: club", "f2")]);
    expect(printed.customSections.map((section) => section.sectionName)).toEqual(["Strengths"]);
    expect(JSON.stringify(RESUME)).toBe(before);
    expect(withoutHiddenContent(RESUME, [])).toBe(RESUME);
    expect(withoutHiddenContent(RESUME, ["entry:education:other", "entry:nothing:keep"]).education).toEqual(RESUME.education);
  });

  it("lists each item under the key it is hidden by", () => {
    expect(sectionItems("Skills", RESUME).map((item) => item.key)).toEqual(["skill:python", "skill:go", "skill:aws"]);
    expect(sectionItems("Education", RESUME).map((item) => item.key)).toEqual(["entry:education:keep", "entry:education:drop"]);
    expect(sectionItems("A: club", RESUME).map((item) => item.key)).toEqual(["custom:A: club:f1", "custom:A: club:f2"]);
    expect(sectionItems("Declaration", RESUME).map((item) => item.key)).toEqual(["declaration", "declarationDate", "declarationPlace"]);
  });

  it("names every data field and property as field_visibility.py does", () => {
    const ours = Object.fromEntries(Object.entries(ENTRY_SHAPES).map(([list, shape]) => [list, {
      heading: shape.heading,
      fields: Object.fromEntries(shape.fields.map((definition) => [definition.id, definition.props])),
    }]));
    expect(ours).toEqual(API_ENTRY_FIELDS);
  });

  it("names every personal detail as personal_visibility.py does", () => {
    const filled = Object.fromEntries(API_PERSONAL_KEYS.map((key) => [key, "x"]));
    const domains = [undefined, "government_standard", "healthcare", "legal", "marine_merchant_navy", "research_scholar"];
    const keys = new Set(domains.flatMap((domain) => personalDetails(filled, domain).map((detail) => detail.key)));
    expect([...keys].sort()).toEqual(API_PERSONAL_KEYS);
  });

  it("gives a custom field without an id the id the server derives (content_visibility.py _field_ids)", () => {
    const [section] = withCustomFieldIds([{ sectionName: "S", fields: [
      { fieldName: "Strength", value: "a" }, { id: "own", fieldName: "Strength", value: "b" }, { fieldName: "Strength", value: "c" }, { value: "d" },
    ] }]);
    expect((section.fields as Array<{ id: string }>).map((field) => field.id)).toEqual(["name:Strength", "own", "name:Strength#3", "name:"]);
    const [snake] = withCustomFieldIds([{ sectionName: "S", fields: [{ field_name: "Strength", value: "a" }, { fieldName: "", field_name: "Strength", value: "b" }] }]);
    expect((snake.fields as unknown as Array<{ id: string }>).map((field) => field.id)).toEqual(["name:Strength", "name:Strength#2"]);
    const kept = [{ sectionName: "Old", fields: [{ id: "field_title_0", fieldName: "Title", value: "T" }] }];
    expect(withCustomFieldIds(kept)[0]).toBe(kept[0]);
    expect(withCustomFieldIds(undefined)).toEqual([]);
  });
});

describe("a field made on load from an older custom section (items only)", () => {
  // careerbot-api #964 content_visibility.py: such a section has no fields, so the download drops a whole field
  // (its id names the item's property, _LEGACY_FIELD) but cannot cut one point out of it
  const made: CustomField = { id: "field_description_0", fieldName: "Description", fieldType: "textarea", value: "One\nTwo", fromItems: true };
  const tags: CustomField = { id: "field_tags_0", fieldName: "Tags", fieldType: "list", value: ["a", "b"], fromItems: true };
  const one = (section: string) => pointKey(section, "field_description_0", splitBullets("One\nTwo").items[0].token);

  it("keeps one checkbox: an unchecked point of it is printed, as the download prints it; the whole field goes", () => {
    const data = { customSections: [{ sectionName: "Old", fields: [made, tags] }] };
    expect(takesPoints(made)).toBe(false);
    expect(takesPoints(tags)).toBe(false);
    // The AI Writer can still rewrite it: only its points have no checkboxes
    expect(describes(made)).toBe(true);
    expect(withoutHiddenContent(data, [one("Old")]).customSections[0].fields[0].value).toBe("One\nTwo");
    expect(withoutHiddenContent(data, [customKey("Old", made.id)]).customSections[0].fields).toEqual([tags]);
  });

  it("has no checkbox when the download cannot find it: made from an enhanced or parsed section's items", () => {
    const mapped = mapParserOutputToBuilderData({ customSections: [{ sectionName: "Old", items: [{ title: "A" }, { title: "B" }] }, { sectionName: "Own", fields: [{ id: "f1", fieldName: "X", value: "x" }] }] });
    const [old, own] = mapped.customSections ?? [];
    expect(old.fields.every((field) => field.fromItems === true && !takesPoints(field))).toBe(true);
    expect(sectionItems("Old", mapped)).toEqual([]);
    expect(own.fields[0].fromItems).toBeUndefined();
    expect(sectionItems("Own", mapped).map((item) => item.key)).toEqual(["custom:Own:f1"]);
    // The builder's own fields made from items are found by their id (control)
    expect(sectionItems("Old", { customSections: [{ sectionName: "Old", fields: [made] }] }).map((item) => item.key)).toEqual(["custom:Old:field_description_0"]);
  });

  it("takes points again once saved: the same id on a stored field (control)", () => {
    const saved: CustomField = { ...made };
    delete saved.fromItems;
    expect(takesPoints(saved)).toBe(true);
    const data = { customSections: [{ sectionName: "Saved", fields: [saved] }] };
    expect(withoutHiddenContent(data, [one("Saved")]).customSections[0].fields[0].value).toBe("Two");
  });
});

describe("unchecked personal details", () => {
  const data = { personalInfo: { fullname: "Avery", phone: "98765", countryCode: "+91", languages: "Hindi", email: "a@b.c" } };

  it("print nothing, the name as a space (the templates print a placeholder for a missing one)", () => {
    const printed = withoutHiddenPersonal(data, ["fullname", "phone", "languages"]);
    expect(printed.personalInfo).toEqual({ fullname: " ", phone: "", countryCode: "", languages: "", languagesKnownHidden: true, email: "a@b.c" });
    expect(data.personalInfo.fullname).toBe("Avery");
  });

  it("leave the resume as it is when none is unchecked or it has no personal details", () => {
    expect(withoutHiddenPersonal(data, [])).toBe(data);
    const none = {};
    expect(withoutHiddenPersonal(none, ["phone"])).toBe(none);
  });

  it("are listed as the form fills them", () => {
    expect(personalDetails({ phone: "98765", countryCode: "+91", notice_period_days: 30, work_mode: "remote" })).toEqual([
      { key: "phone", label: "Phone Number", value: "+91 98765" },
      { key: "notice_period_days", label: "Notice Period (Days)", value: "Notice: 30 days" },
      { key: "work_mode", label: "Work Type", value: "Remote" },
    ]);
  });
});

describe("the skill category order", () => {
  const skills = {
    programming_languages: ["Python"], frameworks: ["React"], soft_skills: [], project_management: [], marketing_sales: [],
    custom_categories: [{ id: "c1", name: "Cloud & DevOps", skills: ["AWS"] }],
  } as unknown as CategorizedSkills;

  it("prints the categories in the saved order, however a name is spelled; the others after, as they came", () => {
    const printed = inSkillOrder({ categorizedSkills: skills, skillCategoryOrder: ["cloud_devops", "Frameworks"] });
    expect(printed.categorizedSkills?.custom_categories?.map((category) => category.name)).toEqual(["Cloud & DevOps", "Frameworks", "Programming Languages"]);
    expect(printed.categorizedSkills?.programming_languages).toEqual([]);
  });

  it("leaves the data alone without an order", () => {
    const data = { categorizedSkills: skills };
    expect(inSkillOrder(data)).toBe(data);
    expect(inSkillOrder({ ...data, skillCategoryOrder: [] }).categorizedSkills).toBe(skills);
  });

  it("puts a renamed category where the old name stood, once", () => {
    expect(renamedInOrder(["A", "Cloud", "B"], "cloud", "Infra")).toEqual(["A", "Infra", "B"]);
    expect(renamedInOrder(["Infra", "Cloud"], "Cloud", "Infra")).toEqual(["Infra"]);
    expect(renamedInOrder(undefined, "a", "b")).toBeUndefined();
  });

  it("saves each name a category goes by once", () => {
    expect(savedOrder([["cloud_devops", "Cloud & DevOps"], ["frameworks", "Frameworks", undefined]])).toEqual(["cloud_devops", "frameworks"]);
    expect(inCategoryOrder(["x", "y", "z"], (name) => [name], ["z"])).toEqual(["z", "x", "y"]);
  });
});

describe("the unchecked keys kept in the browser", () => {
  it("are kept per account and resume, and a checked key is taken out", () => {
    const store = createHiddenStore("testHidden", "test-hidden-changed");
    store.set("a@b.c", "R1", "summary", true);
    store.set("a@b.c", "R1", "skill:go", true);
    store.set("a@b.c", "R1", "summary", false);
    expect(store.peek("a@b.c", "R1")).toEqual(["skill:go"]);
    expect(store.peek("other@b.c", "R1")).toEqual([]);
    expect(store.peek("a@b.c", null)).toEqual([]);
    store.set("a@b.c", "R1", "skill:go", false);
    expect(window.localStorage.getItem(store.keyFor("a@b.c", "R1"))).toBeNull();
  });

  it("stay in the page when the browser refuses to store them, and an unreadable record is none", () => {
    const store = createHiddenStore("testRefused", "test-refused-changed");
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    try {
      store.set(null, "R2", "summary", true);
      expect(store.peek(null, "R2")).toEqual(["summary"]);
    } finally {
      setItem.mockRestore();
    }
    window.localStorage.setItem(store.keyFor(null, "R3"), "{not json");
    expect(store.peek(null, "R3")).toEqual([]);
  });
});

describe("the unchecked content sent with a download", () => {
  it("adds nothing when everything is checked", () => {
    const params = new URLSearchParams();
    appendHiddenContent(params, []);
    appendHiddenContent(params, undefined);
    appendHiddenPersonalFields(params, []);
    expect(params.toString()).toBe("");
  });

  it("sends the keys as one JSON list each", () => {
    const params = new URLSearchParams();
    appendHiddenContent(params, ["summary", "skill:go"]);
    appendHiddenPersonalFields(params, ["phone"]);
    expect(JSON.parse(params.get("hidden_content") ?? "")).toEqual(["summary", "skill:go"]);
    expect(JSON.parse(params.get("hidden_personal_fields") ?? "")).toEqual(["phone"]);
  });
});

describe("the editor's save line", () => {
  it("runs saves one after another and tells a save when a later one waits", async () => {
    const { result } = renderHook(() => useSaveLine());
    const order: string[] = [];
    let finishFirst!: () => void;
    const seen: boolean[] = [];
    await act(async () => {
      const first = result.current.run(async (superseded) => {
        order.push("first starts");
        await new Promise<void>((resolve) => { finishFirst = resolve; });
        seen.push(superseded());
        order.push("first ends");
      });
      const second = result.current.run(async (superseded) => {
        order.push("second starts");
        seen.push(superseded());
      });
      await Promise.resolve();
      await Promise.resolve();
      finishFirst();
      await Promise.all([first, second]);
    });
    expect(order).toEqual(["first starts", "first ends", "second starts"]);
    expect(seen).toEqual([true, false]);
  });

  it("goes on after a save that failed; the save reports its own failure", async () => {
    const { result } = renderHook(() => useSaveLine());
    const ran: string[] = [];
    await act(async () => {
      await expect(result.current.run(async () => { throw new Error("offline"); })).resolves.toBeUndefined();
      await result.current.run(async (superseded) => { ran.push(superseded() ? "superseded" : "latest"); });
    });
    expect(ran).toEqual(["latest"]);
  });

  it("gives a save made outside the line (a form's Save) its turn: after the saves before it, before the ones after", async () => {
    const { result } = renderHook(() => useSaveLine());
    const order: string[] = [];
    const seen: boolean[] = [];
    let finishFirst!: () => void;
    await act(async () => {
      const first = result.current.run(async (superseded) => {
        await new Promise<void>((resolve) => { finishFirst = resolve; });
        seen.push(superseded()); // the turn below is not a later list save: this answer still counts
        order.push("list save");
      });
      const turn = result.current.hold();
      void turn.ready.then(() => order.push("form save may send"));
      await Promise.resolve();
      await Promise.resolve();
      expect(order).toEqual([]);
      finishFirst();
      await first;
      await Promise.resolve();
      expect(order).toEqual(["list save", "form save may send"]);
      const after = result.current.run(async () => { order.push("later list save"); });
      await Promise.resolve();
      await Promise.resolve();
      expect(order).toEqual(["list save", "form save may send"]);
      turn.release();
      await after;
    });
    expect(order).toEqual(["list save", "form save may send", "later list save"]);
    expect(seen).toEqual([false]);
  });
});

describe("the changes the editor list makes to a list section", () => {
  // A blank entry is not listed, so the list's places skip it; every change returns a new list
  const jobs = () => [{ id: "a", company: "A", description: "One\nTwo" }, {}, { _id: "b", company: "B" }, { company: "C" }];

  it("lists the entries with content, an unsaved one by its place and locked", () => {
    expect(listedEntries(jobs()).map(({ ref, index, locked }) => [ref, index, locked])).toEqual([["a", 0, false], ["b", 1, false], ["unsaved-2", 2, true]]);
  });

  it("gives an id to every entry with content before a save, and returns the same list when all have one", () => {
    expect(withEntryIds(jobs(), () => "new").map((entry) => (entry as { id?: string }).id)).toEqual(["a", undefined, undefined, "new"]);
    const saved = [{ id: "a", company: "A" }, {}];
    expect(withEntryIds(saved, () => "new")).toBe(saved);
  });

  it("moves, copies and removes the entry the list names, past a blank one", () => {
    expect(moveEntry(jobs(), 1, 0).map((entry) => (entry as { company?: string }).company)).toEqual(["B", "A", undefined, "C"]);
    const copied = duplicateEntry(jobs(), 1, "copy");
    expect(copied[3]).toEqual({ id: "copy", company: "B" });
    expect(removeEntry(jobs(), 2).map((entry) => (entry as { company?: string }).company)).toEqual(["A", undefined, "B"]);
    expect(moveEntry(jobs(), 0, 9)).toEqual(jobs());
  });

  it("changes one entry's bullet points, and keeps an unchecked bullet unchecked when its text is rewritten", () => {
    expect(moveBullet(jobs(), 0, 1, 0)[0].description).toBe("Two\nOne");
    expect(removeBullet(jobs(), 0, 0)[0].description).toBe("Two");
    expect(addBullet(jobs(), 0, "Three")[0].description).toBe("One\nTwo\nThree");
    const before = jobs();
    const after = [{ ...before[0], description: "One\nTwo, faster" }, ...before.slice(1)];
    const [two, faster] = [splitBullets("One\nTwo").items[1].token, splitBullets("One\nTwo, faster").items[1].token];
    expect(rewrittenBullets(before, after)).toEqual([{ entry: "a", from: two, to: faster }]);
    expect(rewrittenBullets(before, addBullet(before, 0, "Three"))).toEqual([]);
  });

  it("knows each list section's list and shape", () => {
    for (const config of Object.values(ENTRY_SECTIONS)) {
      expect(config.key).toBeTruthy();
      expect(config.shape).toBeTruthy();
      expect(entrySectionOfKey(config.key)).toBe(config);
    }
    expect(entrySectionOfKey("nothing")).toBeUndefined();
  });
});

describe("an AI suggestion shown in the preview", () => {
  it("is printed as plain text in the summary's place, and nothing changes without one", () => {
    const data = { professionalSummary: { summary: "Old", targetRole: "T" } };
    expect(withPreviewedSummary(data, "<b>New</b> & more").professionalSummary).toEqual({ summary: "&lt;b&gt;New&lt;/b&gt; &amp; more", targetRole: "T" });
    expect(withPreviewedSummary(data, null)).toBe(data);
  });

  it("takes the place of that custom field only", () => {
    const data = { customSections: [{ sectionName: "S", fields: [{ id: "f1", value: "a" }, { id: "f2", value: "b" }] }, { sectionName: "T", fields: [{ id: "f1", value: "c" }] }] };
    const shown = withPreviewedField(data, { resumeId: "R1", section: "S", fieldId: "f1", text: "new" });
    expect(shown.customSections.map((section) => section.fields.map((field) => field.value))).toEqual([["new", "b"], ["c"]]);
    expect(withPreviewedField(data, null)).toBe(data);
  });
});
