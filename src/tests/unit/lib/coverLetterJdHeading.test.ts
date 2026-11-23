import { describe, expect, it } from "vitest";
import { inferCompanyFromJdHeading, inferJdHeadingDetails, inferLocationFromJdText, inferRoleTitleFromJdText } from "@/modules/b2c/cover-letter/doors/jdHeading";

describe("inferCompanyFromJdHeading", () => {
  it("reads the company after a dash in the heading (Solar Secure JD)", () => {
    const jd = [
      "Junior Full Stack Web Developer — Solar Secure Solutions",
      "",
      "We're hiring a Junior Full Stack Web Developer (0-1 years experience) to join",
      "our engineering team building web applications for the renewable energy sector.",
    ].join("\n");
    expect(inferCompanyFromJdHeading(jd)).toBe("Solar Secure Solutions");
  });

  it.each([
    ["Backend Engineer - Acme Corp", "Acme Corp"],
    ["Data Analyst | Northstar Analytics", "Northstar Analytics"],
    ["Senior QA Engineer at Globex Technologies", "Globex Technologies"],
    ["Product Designer @ Pixel Labs", "Pixel Labs"],
    ["Python Developer, Initech Systems", "Initech Systems"],
    ["Intelicore AI — Software Engineer", "Intelicore AI"],
    ["Java Developer – Acme Corp (Hybrid)", "Acme Corp"],
  ])("handles %s", (heading, expected) => {
    expect(inferCompanyFromJdHeading(`${heading}\n\nAbout the role`)).toBe(expected);
  });

  it.each([
    ["no separator", "Junior Full Stack Web Developer\n\nRequirements:\n- HTML"],
    ["location after the title", "Java Developer - Remote\n\nAbout us"],
    ["employment type after the title", "Java Developer, Full-time\n\nAbout us"],
    ["experience after the title", "Java Developer - 3-5 years\n\nAbout us"],
    ["a section heading", "Requirements - Skills\n\n- Java"],
    ["two role phrases", "Backend Engineer - Frontend Engineer\n\nabout"],
    ["a sentence", "We are hiring a developer, and you should apply today if you like Java very much"],
    ["labelled formats are handled elsewhere", "Job Title: Java Developer - Acme\nCompany name: Acme"],
    ["empty text", ""],
    ["lowercase fragment", "Backend Engineer - the best team in town"],
  ])("returns nothing for %s", (_name, jd) => {
    expect(inferCompanyFromJdHeading(jd)).toBeUndefined();
  });
});

describe("company and location together", () => {
  it("splits the city off the company (Solar Secure JD with Hyderabad)", () => {
    const jd = "Junior Full Stack Web Developer \u2014 Solar Secure Solutions, Hyderabad.\n\nWe're hiring a developer";
    expect(inferJdHeadingDetails(jd)).toMatchObject({ company: "Solar Secure Solutions", location: "Hyderabad" });
    expect(inferCompanyFromJdHeading(jd)).toBe("Solar Secure Solutions");
    expect(inferLocationFromJdText(jd)).toBe("Hyderabad");
  });

  it.each([
    ["Java Developer \u2013 Acme Corp, Pune, India", { company: "Acme Corp", location: "Pune, India" }],
    ["Backend Engineer | Globex Technologies, Bengaluru", { company: "Globex Technologies", location: "Bengaluru" }],
    ["Data Analyst at Northstar Analytics, Hyderabad, Telangana, India", { company: "Northstar Analytics", location: "Hyderabad, Telangana, India" }],
    ["Backend Engineer, Initech Systems, Chennai", { company: "Initech Systems", location: "Chennai" }],
    ["Java Developer - Acme Corp (Hybrid)", { company: "Acme Corp" }],
  ])("reads company and location from %s", (heading, expected) => {
    expect(inferJdHeadingDetails(`${heading}\n\nAbout the role`)).toMatchObject(expected);
  });

  it.each([
    ["Java Developer, Hyderabad", { location: "Hyderabad" }],
    ["Java Developer - Pune, India", { location: "Pune, India" }],
  ])("treats a lone place after the title as a location, not a company: %s", (heading, expected) => {
    const details = inferJdHeadingDetails(`${heading}

About us`);
    expect(details).toMatchObject(expected);
    expect(details.company).toBeUndefined();
  });

  it("reads 'based in <place>' from the text when the heading has no location", () => {
    expect(inferLocationFromJdText("Backend Engineer\n\nOur team is based in Pune, India and builds payments.")).toBe("Pune, India");
    expect(inferLocationFromJdText("Backend Engineer\n\nThe office in Hyderabad is hybrid.")).toBe("Hyderabad");
  });

  it("returns no location when none is stated", () => {
    expect(inferLocationFromJdText("Junior Developer\n\nRequirements:\n- HTML\n- Python")).toBeUndefined();
  });
});

describe("job title", () => {
  it("reads title, company and location together (Solar Secure JD with Hyderabad)", () => {
    const jd = "Junior Full Stack Web Developer \u2014 Solar Secure Solutions, Hyderabad.\n\nWe're hiring a developer";
    expect(inferJdHeadingDetails(jd)).toEqual({
      title: "Junior Full Stack Web Developer",
      company: "Solar Secure Solutions",
      location: "Hyderabad",
    });
    expect(inferRoleTitleFromJdText(jd)).toBe("Junior Full Stack Web Developer");
  });

  it.each([
    ["Java Developer \u2013 Acme Corp, Pune, India", "Java Developer"],
    ["Intelicore AI \u2014 Software Engineer", "Software Engineer"],
    ["Senior QA Engineer at Globex Technologies", "Senior QA Engineer"],
    ["Java Developer, Hyderabad", "Java Developer"],
    ["Junior Full Stack Web Developer", "Junior Full Stack Web Developer"],
  ])("reads the title from %s", (heading, expected) => {
    expect(inferRoleTitleFromJdText(`${heading}\n\nAbout the role`)).toBe(expected);
  });

  it("falls back to a 'We're hiring a <title>' sentence when the heading is not a title", () => {
    const jd = "About us\n\nWe're hiring a Junior Full Stack Web Developer (0-1 years experience) to join our team.";
    expect(inferRoleTitleFromJdText(jd)).toBe("Junior Full Stack Web Developer");
  });

  it.each([
    ["a section heading", "Requirements:\n- HTML"],
    ["a sentence", "We are looking for someone who loves building things with code every day"],
    ["a company-only heading", "Acme Corp\n\nAbout us"],
    ["empty text", ""],
  ])("returns no title for %s", (_name, jd) => {
    expect(inferRoleTitleFromJdText(jd)).toBeUndefined();
  });
});

const NL = String.fromCharCode(10);

describe("inferCompanyFromJdHeading: words that are not a company", () => {
  it.each([
    "Software Engineer - Payments Team",
    "Marketing Manager - Growth Team",
    "Software Engineer - Machine Learning",
    "Software Engineer - Python",
    "Senior Engineer - Level 3",
    "Software Engineer - L5",
    "Software Engineer - San Jose",
    "Software Engineer - Frankfurt",
    "Associate Director - Operations",
    "Software Engineer, Payments",
    "Engineering - Software Engineer",
    "Open Roles - Software Engineer",
    "We are hiring - Software Engineer",
  ])("does not take a team, a technology or a place from %s as the company", (heading) => {
    expect(inferCompanyFromJdHeading([heading, "", "About the role"].join(NL))).toBeUndefined();
  });

  it("still takes a company that carries a company word, or follows at / @", () => {
    expect(inferCompanyFromJdHeading("Software Engineer - Payments Technologies" + NL)).toBe("Payments Technologies");
    expect(inferCompanyFromJdHeading("Software Engineer at Stripe" + NL)).toBe("Stripe");
    expect(inferCompanyFromJdHeading("Software Engineer @ Zeta" + NL)).toBe("Zeta");
  });

  it("keeps a legal suffix with the company: Inc. and Pvt. Ltd are not locations", () => {
    expect(inferJdHeadingDetails("Software Engineer - Acme Corp, Inc." + NL)).toEqual({ title: "Software Engineer", company: "Acme Corp, Inc" });
    expect(inferJdHeadingDetails("Software Engineer - Acme, Pvt. Ltd" + NL).location).toBeUndefined();
  });
});

describe("inferJdHeadingDetails: names made only of team, industry or technology words", () => {
  it.each([
    "Software Developer - Technology",
    "Backend Engineer - Payments Systems",
    "Java Developer - Financial Services",
    "Data Analyst - Software",
    "Data Analyst | Cloud Solutions",
    "Backend Engineer, Data Platform",
  ])("takes no company after a dash, bar or comma from %s", (heading) => {
    expect(inferCompanyFromJdHeading([heading, "", "About the role"].join(NL))).toBeUndefined();
  });

  it.each([
    ["Python — Software Engineer", "Software Engineer"],
    ["Technology — Software Engineer", "Software Engineer"],
    ["Financial Services - Java Developer", "Java Developer"],
  ])("takes no company before the title from %s and keeps only the title", (heading, title) => {
    expect(inferJdHeadingDetails([heading, "", "About the role"].join(NL))).toEqual({ title });
  });

  it.each([
    ["Software Engineer - Payments Technologies", "Payments Technologies"],
    ["Data Analyst | Northstar Analytics", "Northstar Analytics"],
    ["Backend Engineer - Software Inc", "Software Inc"],
    ["Intelicore AI — Software Engineer", "Intelicore AI"],
  ])("still takes a name with a word of its own or a strong company word: %s (control)", (heading, company) => {
    expect(inferCompanyFromJdHeading([heading, "", "About the role"].join(NL))).toBe(company);
  });
});

describe("inferJdHeadingDetails: a known place after a name that is not a company", () => {
  it.each([
    ["Backend Engineer - Financial Services, London", { title: "Backend Engineer", location: "London" }],
    ["Software Engineer - Payments Team, Pune, India", { title: "Software Engineer", location: "Pune, India" }],
    ["Software Engineer - Python, Django", { title: "Software Engineer" }],
  ])("keeps the location, not the company, from %s", (heading, expected) => {
    expect(inferJdHeadingDetails([heading, "", "About the role"].join(NL))).toEqual(expected);
  });
});

describe("inferJdHeadingDetails: the title when the other side is not a company", () => {
  it.each([
    ["Software Engineer - Python", "Software Engineer"],
    ["Software Engineer - Payments Team", "Software Engineer"],
    ["Java Developer - Remote", "Java Developer"],
    ["Software Engineer - San Jose", "Software Engineer"],
    ["Engineering - Software Engineer", "Software Engineer"],
  ])("reads only the role from %s", (heading, title) => {
    expect(inferJdHeadingDetails([heading, "", "About the role"].join(NL))).toEqual({ title });
    expect(inferRoleTitleFromJdText([heading, "", "About the role"].join(NL))).toBe(title);
  });

  it("still reads no title from a hiring sentence heading (control)", () => {
    expect(inferJdHeadingDetails("We are hiring - Software Engineer" + NL)).toEqual({});
  });
});

describe("inferJdHeadingDetails: a technology or hiring banner before the title is not the company", () => {
  it.each([
    ["Spring Boot — Java Developer", "Java Developer"],
    ["Node.js — Backend Developer", "Backend Developer"],
    ["Now Hiring — Backend Developer", "Backend Developer"],
    ["Vue.js – Frontend Developer", "Frontend Developer"],
    ["ASP.NET - Software Engineer", "Software Engineer"],
    ["Ruby on Rails | Software Engineer", "Software Engineer"],
    ["Machine Learning, Software Engineer", "Software Engineer"],
    ["Urgent Openings — Java Developer", "Java Developer"],
    ["Immediate Joiners - QA Engineer", "QA Engineer"],
    ["100% Remote | Backend Developer", "Backend Developer"],
    ["MERN Stack — Full Stack Developer", "Full Stack Developer"],
    ["SAP ABAP - Consultant", "Consultant"],
    ["Docker Compose — DevOps Engineer", "DevOps Engineer"],
    ["Work From Home — Backend Developer", "Backend Developer"],
    ["Now Hiring Freshers — Java Developer", "Java Developer"],
    ["React Native — Mobile Developer", "Mobile Developer"],
  ])("takes no company from %s and keeps the title", (heading, title) => {
    expect(inferJdHeadingDetails([heading, "", "About the role"].join(NL))).toEqual({ title });
  });

  it.each([
    ["Java Developer - Spring Boot", { title: "Java Developer" }],
    ["Backend Developer | Node.js", { title: "Backend Developer" }],
    ["Backend Developer, Now Hiring", { title: "Backend Developer" }],
    ["Backend Developer - Now Hiring, Pune", { title: "Backend Developer", location: "Pune" }],
    ["Backend Developer - Hiring Solutions, Inc.", { title: "Backend Developer" }],
  ])("takes no company from the other direction either: %s", (heading, expected) => {
    expect(inferJdHeadingDetails([heading, "", "About the role"].join(NL))).toEqual(expected);
  });

  it.each([
    ["Intelicore AI — Software Engineer", "Intelicore AI"],
    ["Northstar Analytics | Data Analyst", "Northstar Analytics"],
    ["Payments Technologies - Software Engineer", "Payments Technologies"],
    ["Spring Health — Software Engineer", "Spring Health"],
    ["Acme.io — Backend Developer", "Acme.io"],
    ["Backend Developer at Stripe", "Stripe"],
    // A hiring word inside a name that carries a company word, or after an explicit "at"
    ["Software Engineer at ABC Recruitment Ltd", "ABC Recruitment Ltd"],
    ["ABC Recruitment Pvt Ltd — Java Developer", "ABC Recruitment Pvt Ltd"],
    ["Software Engineer at Career Launcher", "Career Launcher"],
    // A domain name that ends in .net is not ".NET"; a plain English word next to a company word is a name
    ["Rediff.net — Software Engineer", "Rediff.net"],
    ["Next Solutions — Software Engineer", "Next Solutions"],
    ["Software Engineer - Vision Technology", "Vision Technology"],
    // A tech word next to a company word, or a hiring word next to a word of its own, is a name
    ["Redis Labs — Backend Engineer", "Redis Labs"],
    ["Software Engineer - Spark Technologies, Pune", "Spark Technologies"],
    ["Hire Quotient — Software Engineer", "Hire Quotient"],
    ["Home Office — Policy Analyst", "Home Office"],
    ["MongoDB — Software Engineer", "MongoDB"],
  ])("still takes a real name: %s (control)", (heading, company) => {
    expect(inferCompanyFromJdHeading([heading, "", "About the role"].join(NL))).toBe(company);
  });
});

describe("inferJdHeadingDetails: a discipline, tool or team label is never the company", () => {
  const SEPARATORS = [" — ", " – ", " - ", " | ", ", "];

  it.each(
    [
      ["Microservices", "Java Developer"],
      ["Testing", "QA Engineer"],
      ["Automation", "QA Engineer"],
      ["Embedded", "Firmware Engineer"],
      ["Firmware", "Embedded Engineer"],
      ["Selenium", "Test Engineer"],
      ["Hibernate", "Java Developer"],
      ["Laravel", "PHP Developer"],
      ["Flask", "Python Developer"],
      ["Spring", "Java Developer"],
      ["Kubernetes", "Platform Engineer"],
      ["Android", "Mobile Developer"],
      ["Blockchain", "Software Engineer"],
      ["Quality", "Test Engineer"],
      ["Cloud", "Software Engineer"],
      ["Security", "Software Engineer"],
      ["Mobile", "Software Engineer"],
      ["Platform", "Software Engineer"],
      ["Data", "Software Engineer"],
    ].flatMap(([name, title]) => SEPARATORS.map((separator) => [`${name}${separator}${title}`, title])),
  )("takes no company from %s and keeps the title", (heading, title) => {
    expect(inferJdHeadingDetails([heading, "", "About the role"].join(NL))).toEqual({ title });
  });

  it.each([
    "DevOps — Cloud Engineer",
    "Frontend - React Developer",
    "Backend | Java Developer",
    "QA – Automation Engineer",
    "Java Developer - Microservices",
    "QA Engineer — Testing",
    "QA Engineer | Automation",
    "Firmware Engineer, Embedded",
  ])("takes no company from %s", (heading) => {
    expect(inferCompanyFromJdHeading([heading, "", "About the role"].join(NL))).toBeUndefined();
  });

  it.each([
    // A team label, before or after the title
    ["Risk Team — Software Engineer", "Software Engineer"],
    ["Payments Squad | Backend Engineer", "Backend Engineer"],
    ["Credit Division - Business Analyst", "Business Analyst"],
    ["Software Engineer - Risk Team", "Software Engineer"],
    ["Platform Pod | Backend Engineer", "Backend Engineer"],
    ["Payments Guild - Software Engineer", "Software Engineer"],
    ["Cloud Practice — Solutions Architect", "Solutions Architect"],
    // A department or function name with no word of its own
    ["Credit Risk — Business Analyst", "Business Analyst"],
    ["Fraud Ops | Data Analyst", "Data Analyst"],
    ["Treasury — Software Engineer", "Software Engineer"],
    ["Talent Acquisition - HR Executive", "HR Executive"],
    ["Risk Management — Software Engineer", "Software Engineer"],
    ["Compliance Management | Software Engineer", "Software Engineer"],
    ["Management - Software Engineer", "Software Engineer"],
    ["Wealth Management — Business Analyst", "Business Analyst"],
    ["Risk Office | Software Engineer", "Software Engineer"],
    ["Architecture — Software Engineer", "Software Engineer"],
    ["Project Management - Software Engineer", "Software Engineer"],
    // A dotted or slashed tech stack is not a domain
    ["C#/.NET — Software Engineer", "Software Engineer"],
    ["C#.NET - Software Developer", "Software Developer"],
    ["ML.NET — Software Engineer", "Software Engineer"],
    ["AI.NET - Software Developer", "Software Developer"],
    ["Core.NET | Software Developer", "Software Developer"],
    ["Spring.NET Microservices — Software Developer", "Software Developer"],
    ["Web3.js Blockchain - Software Developer", "Software Developer"],
    ["AI.ML — Software Engineer", "Software Engineer"],
    ["CI.CD | DevOps Engineer", "DevOps Engineer"],
  ])("takes no company from the team or practice name in %s", (heading, title) => {
    expect(inferJdHeadingDetails([heading, "", "About the role"].join(NL))).toEqual({ title });
  });

  it.each([
    // A lone vendor name is still a company (MongoDB, Redis, Docker are companies too)
    ["MongoDB — Software Engineer", "MongoDB"],
    ["Redis | Backend Engineer", "Redis"],
    ["Docker - Software Engineer", "Docker"],
    // A discipline word next to a word of its own, or a strong company word, is a name
    ["Automation Anywhere — RPA Developer", "Automation Anywhere"],
    ["Automation Technologies - QA Engineer", "Automation Technologies"],
    ["Spring Health | Software Engineer", "Spring Health"],
    ["Team Computers Pvt Ltd — Software Engineer", "Team Computers Pvt Ltd"],
    ["QA Engineer at Testbook", "Testbook"],
    ["Treasury Prime — Software Engineer", "Treasury Prime"],
    ["Kotak Mahindra Bank — Credit Analyst", "Kotak Mahindra Bank"],
    ["Software Engineer at Risk Team Inc", "Risk Team Inc"],
    // A team word that is not the last word is part of a name
    ["Practice Fusion — Software Engineer", "Practice Fusion"],
    ["Tribe Capital — Software Engineer", "Tribe Capital"],
    ["Pod Foods - Software Engineer", "Pod Foods"],
    ["Squad Wealth | Backend Engineer", "Squad Wealth"],
    ["Unit — Backend Engineer", "Unit"],
    // A tool name with a company word is a name of its own
    ["Spring Labs — Software Engineer", "Spring Labs"],
    ["Terraform Labs - Software Engineer", "Terraform Labs"],
    ["Selenium Software | Test Engineer", "Selenium Software"],
    // A domain of its own is a possible company
    ["Rediff.net | Software Engineer", "Rediff.net"],
    // A discipline with a company word is a name: the company-word check is unchanged
    ["SaaS Labs — Software Engineer", "SaaS Labs"],
    ["Software Engineer - SaaS Labs", "SaaS Labs"],
    ["Risk Management Solutions — Business Analyst", "Risk Management Solutions"],
    ["Quality Systems | Software Engineer", "Quality Systems"],
    ["Investment Technology Group - Software Engineer", "Investment Technology Group"],
    // A weak team word after a word of its own, or after only "The", is part of a name
    ["The Guild — Software Engineer", "The Guild"],
    ["Dream Unit | Software Engineer", "Dream Unit"],
    ["A-Team — Software Engineer", "A-Team"],
  ])("still takes a real name: %s (control)", (heading, company) => {
    expect(inferCompanyFromJdHeading([heading, "", "About the role"].join(NL))).toBe(company);
  });
});

describe("inferJdHeadingDetails: a team label with a company word is still a team", () => {
  it.each([
    ["Risk Technology Team — Software Engineer", { title: "Software Engineer" }],
    ["Software Engineer - Global Technology Team", { title: "Software Engineer" }],
    ["Payments Technology Squad | Backend Engineer", { title: "Backend Engineer" }],
    ["Backend Engineer | Payments Technology Squad", { title: "Backend Engineer" }],
    ["Technology Practice — Consultant", { title: "Consultant" }],
    ["Enterprise Data Division | Data Engineer", { title: "Data Engineer" }],
    ["Software Engineer - Retail Bank Team", { title: "Software Engineer" }],
    ["Private Banking Team — Relationship Manager", { title: "Relationship Manager" }],
    ["Software Engineer - Global Technology Team, Pune", { title: "Software Engineer", location: "Pune" }],
  ])("takes no company from %s", (heading, expected) => {
    expect(inferJdHeadingDetails([heading, "", "About the role"].join(NL))).toEqual(expected);
  });

  it.each([
    ["Software Engineer at Risk Team Inc", "Risk Team Inc"],
    ["Team Computers Pvt Ltd — Software Engineer", "Team Computers Pvt Ltd"],
    ["Investment Technology Group - Software Engineer", "Investment Technology Group"],
    ["SaaS Labs — Software Engineer", "SaaS Labs"],
    ["Risk Management Solutions — Business Analyst", "Risk Management Solutions"],
    ["Software Engineer - Team Technologies", "Team Technologies"],
    // A name of its own before the team word keeps it a company when a company word is there
    ["Software Engineer at Acme Technologies Team", "Acme Technologies Team"],
    ["Zeta Labs Division — Backend Engineer", "Zeta Labs Division"],
    ["The Software Guild — Software Engineer", "The Software Guild"],
    // "Big Data" and "Power BI" are read as phrases, so a plain word next to "Power" or "Big" is still a name
    ["Power Finance — Analyst", "Power Finance"],
    ["Big Cloud — Engineer", "Big Cloud"],
    ["Big Data Analytics — Data Engineer", "Big Data Analytics"],
  ])("still takes a name that ends in a company word: %s (control)", (heading, company) => {
    expect(inferCompanyFromJdHeading([heading, "", "About the role"].join(NL))).toBe(company);
  });
});

describe("inferJdHeadingDetails: a technology before the title, read from the heading and the JD body", () => {
  it.each([
    // The reviewer's examples, heading only
    ["Big Data — Hadoop Developer", "Hadoop Developer"],
    ["Power BI — Developer", "Developer"],
    ["Hadoop — Big Data Developer", "Big Data Developer"],
    ["PostgreSQL — Database Developer", "Database Developer"],
    ["Kafka | Backend Engineer", "Backend Engineer"],
    ["MySQL - Database Engineer", "Database Engineer"],
    ["Git — DevOps Engineer", "DevOps Engineer"],
  ])("takes no company from %s", (heading, title) => {
    expect(inferJdHeadingDetails([heading, "", "About the role"].join(NL))).toEqual({ title });
  });

  it.each([
    ["Snowflake — Data Engineer", "We need 3+ years of experience in Snowflake and SQL."],
    ["Informatica - ETL Engineer", "Requirements:\n- Informatica\n- Oracle"],
    ["Looker | BI Engineer", "Skills: SQL, Looker, Python"],
    ["Databricks — Data Engineer", "You will build pipelines using Databricks for our clients."],
    ["Snowflake — Data Engineer", "Experience in Snowflake (preferred)."],
    ["Snowflake — Data Engineer", "Zeta is a must-know for any fintech company.\nSnowflake is a must-know for any data company. Experience with Snowflake - must have"],
    ["Snowflake — Data Engineer", "Hands-on experience with Snowflake is a must."],
    ["MongoDB — Software Engineer", "Strong knowledge of MongoDB."],
    // "about" is an employer only at the start of a line, so "knowledge about X" is still a skill
    ["Snowflake — Data Engineer", "Good knowledge about Snowflake."],
    ["Snowflake — Data Engineer", "Deep understanding of Snowflake's architecture. Experience in Snowflake."],
    ["Databricks — Data Engineer", "Join the Databricks team at Acme. Experience with Databricks."],
    ["SNOWFLAKE — Data Engineer", "Experience in Snowflake and dbt."],
    // "at" after a skill word is not an employer
    ["Tableau — BI Developer", "Must be proficient at Tableau and SQL."],
    ["Tailwind — Frontend Developer", "Experience with Tailwind and React."],
  ])("takes no company from %s when the JD uses it as a skill", (heading, body) => {
    expect(inferCompanyFromJdHeading([heading, "", body].join(NL))).toBeUndefined();
    expect(inferRoleTitleFromJdText([heading, "", body].join(NL))).toBeDefined();
  });

  it.each([
    ["Snowflake — Data Engineer", "About Snowflake\nSnowflake is a cloud data company. Experience in Snowflake helps.", "Snowflake"],
    ["Intelicore AI — Software Engineer", "At Intelicore AI, you will work with React and experience in Python.", "Intelicore AI"],
    ["Acme — Developer", "Join Acme and build things.", "Acme"],
    ["Zeta — Backend Engineer", "Zeta's mission is simple.\nSkills: Java, Zeta, SQL", "Zeta"],
    ["MongoDB — Software Engineer", "At MongoDB we build the database. Experience with MongoDB is a plus.", "MongoDB"],
    ["Intelicore AI — Software Engineer", "We need experience in Python and React.", "Intelicore AI"],
    ["Spring Health — Software Engineer", "Experience with TypeScript.", "Spring Health"],
    ["Acme.io — Backend Developer", "Skills: Node.js, Go", "Acme.io"],
    ["Spring Health — Software Engineer", "We are Spring Health, a mental health company.\nExperience with Spring Health products.", "Spring Health"],
    ["Tailwind — Frontend Developer", "About Tailwind\nTailwind is hiring frontend developers.", "Tailwind"],
    // The name matches only as written, and plain employer prose is not a skill
    ["Notion — Product Engineer", "Strong knowledge of notion, abstraction and design.", "Notion"],
    ["Zeta — Backend Engineer", "Zeta technology powers 10M credit cards across India.", "Zeta"],
    ["Acme — Backend Engineer", "You will work closely with the Acme team on Acme products.", "Acme"],
    // A bare title alone is no evidence
    ["Infosys — Engineer", "Infosys is a global leader in next-generation digital services.", "Infosys"],
    ["Tableau — Developer", "About the role", "Tableau"],
    // Phrases that do not end at the name, and possessives without an employer noun, are no evidence
    ["Acme — Developer", "Experience with Acme products is a plus.", "Acme"],
    ["Zoho — Developer", "Experience with Zoho CRM. Acme experience preferred.", "Zoho"],
    ["Spring Health — Software Engineer", "About us\nSpring Health is transforming care.\nYou will build the Spring Health experience.", "Spring Health"],
    ["SNOWFLAKE — Data Engineer", "About Snowflake\nExperience in Snowflake.", "SNOWFLAKE"],
    // Employer phrasing on an indented or bulleted line, with a legal suffix, or "work for"
    ["Zeta — Backend Engineer", "  At Zeta, we build cards.\nExperience with Zeta.", "Zeta"],
    ["Acme — Developer", "\u2022 At Acme we build.\nExperience with Acme.", "Acme"],
    ["Acme — Developer", "About Acme Inc.\nExperience with Acme.", "Acme"],
    ["Notion — Product Engineer", "Why work for Notion?\nExperience with Notion is required.", "Notion"],
    ["Oracle — Database Developer", "Oracle certifications preferred.", "Oracle"],
    ["Snowflake — Data Engineer", "Snowflake is a Fortune 500 company.\nExperience in Snowflake.", "Snowflake"],
  ])("still takes %s when the JD names it as the employer or not as a skill (control)", (heading, body, company) => {
    expect(inferCompanyFromJdHeading([heading, "", body].join(NL))).toBe(company);
  });

  it("keeps a company word name even when the JD uses it as a skill (control)", () => {
    expect(inferCompanyFromJdHeading(["Redis Labs — Backend Engineer", "", "Experience with Redis Labs tools."].join(NL))).toBe("Redis Labs");
  });

});
