/**
 * Reads the company and location from a pasted job description that has no
 * "Company:" / "Location:" labels, e.g. the heading
 * "Junior Full Stack Web Developer — Solar Secure Solutions, Hyderabad."
 *
 * It is a fallback for when the JD parser returns nothing, so it only answers
 * when the heading clearly has a job title next to a name, or a sentence says
 * "based in <place>". Anything uncertain returns undefined and the user types it.
 */

const MAX_HEADING_LENGTH = 160;
const MAX_COMPANY_LENGTH = 80;
const MAX_LOCATION_LENGTH = 80;

const ROLE_WORDS =
  /\b(?:developer|engineer|programmer|architect|analyst|scientist|designer|administrator|consultant|specialist|manager|lead|intern|trainee|associate|executive|officer|tester|qa|sdet|devops|sre|full[\s-]?stack|front[\s-]?end|back[\s-]?end)\b/i;

// Text that follows a title but is not a company.
const NOT_A_COMPANY =
  /^(?:remote|hybrid|on[-\s]?site|full[-\s]?time|part[-\s]?time|contract|internship|freelance|urgent|hiring|apply|job description|job opening|opening|vacancy|\d+\s*[-–]\s*\d+\s*(?:years?|yrs?)|\d+\+?\s*(?:years?|yrs?)|\(.*\))/i;

// A lone place name after the title is a location, not a company.
const KNOWN_PLACES = new Set(
  [
    "india", "hyderabad", "bangalore", "bengaluru", "chennai", "mumbai", "pune", "delhi", "new delhi",
    "noida", "gurgaon", "gurugram", "kolkata", "ahmedabad", "kochi", "coimbatore", "jaipur", "indore",
    "chandigarh", "vizag", "visakhapatnam", "vijayawada", "trivandrum", "thiruvananthapuram",
    "london", "new york", "san francisco", "singapore", "dubai", "toronto", "berlin", "sydney",
    "usa", "uk", "uae", "canada", "germany", "australia",
  ],
);

const SEPARATORS = [/\s+[—–]\s+/, /\s+-\s+/, /\s+\|\s+/, /\s+@\s+/, /\s+at\s+/i, /,\s+/];

export type JdHeadingDetails = { title?: string; company?: string; location?: string };

const MAX_TITLE_LENGTH = 120;

/** A job title: reads like a role and is not a sentence or a section heading. */
function cleanTitle(value: string): string | undefined {
  const cleaned = tidy(value);
  if (!cleaned || cleaned.length > MAX_TITLE_LENGTH || !ROLE_WORDS.test(cleaned)) return undefined;
  if (/:/.test(cleaned) || !/^[A-Z0-9]/.test(cleaned)) return undefined;
  return cleaned;
}

function tidy(value: string): string {
  return value.replace(/\s*\([^)]*\)\s*$/, "").replace(/[\s.,;:|-]+$/, "").trim();
}

function isPlace(value: string): boolean {
  return KNOWN_PLACES.has(value.toLowerCase());
}

function cleanLocation(value: string): string | undefined {
  const cleaned = tidy(value);
  if (!cleaned || cleaned.length > MAX_LOCATION_LENGTH) return undefined;
  if (NOT_A_COMPANY.test(cleaned) || ROLE_WORDS.test(cleaned)) return undefined;
  if (/[:\d]/.test(cleaned) || !/^[A-Z]/.test(cleaned)) return undefined;
  // "Hyderabad, Telangana, India": every part is a short capitalised name.
  const parts = cleaned.split(/,\s*/);
  if (parts.length > 3 || parts.some((part) => part.split(/\s+/).length > 3 || !/^[A-Z]/.test(part))) {
    return undefined;
  }
  return cleaned;
}

/**
 * A hiring or work-mode banner over the title ("Now Hiring", "Urgent Openings", "Immediate Joiners", "100% Remote",
 * "Work From Home"): every word is banner vocabulary. NOT_A_COMPANY only matches at the start, so "Now Hiring" got past
 * it. A name with any word of its own ("Hire Quotient", "ABC Recruitment Ltd") is not a banner, and neither is one made
 * only of plain words ("Home Office"): at least one word must be a hiring or work-mode word.
 */
const BANNER_WORDS = new Set([
  "now", "we", "we're", "are", "is", "urgent", "urgently", "immediate", "immediately", "hiring", "hire", "recruiting",
  "recruitment", "openings", "opening", "open", "vacancy", "vacancies", "opportunity", "opportunities", "exciting", "new",
  "multiple", "hot", "job", "jobs", "career", "careers", "position", "positions", "role", "roles", "joiner", "joiners",
  "walk", "in", "ins", "drive", "apply", "alert", "remote", "hybrid", "onsite", "on", "site", "wfh", "work", "from", "home",
  "office", "anywhere", "full", "part", "time", "freelance", "internship", "summer", "requirement", "requirements",
  "fresher", "freshers", "experienced", "candidates",
]);

const STRONG_BANNER =
  /\b(?:hiring|hire|recruiting|recruitment|openings?|vacanc(?:y|ies)|joiners?|walk[-\s]?ins?|remote|hybrid|on[-\s]?site|wfh|work\s+from\s+(?:home|office|anywhere)|freelance|internship|opportunit(?:y|ies)|careers?|jobs?)\b/i;

function isBannerHeading(name: string): boolean {
  const words = name.toLowerCase().replace(/[’']/g, "'").split(/[^a-z0-9%']+/).filter(Boolean);
  return words.length > 0 && STRONG_BANNER.test(name)
    && words.every((word) => BANNER_WORDS.has(word) || /^\d+%?$/.test(word));
}

function cleanCompany(value: string): string | undefined {
  const cleaned = tidy(value);
  if (!cleaned || cleaned.length > MAX_COMPANY_LENGTH) return undefined;
  if (NOT_A_COMPANY.test(cleaned) || ROLE_WORDS.test(cleaned) || isPlace(cleaned)) return undefined;
  // A bare "Inc." / "Ltd" (the tail of "Hiring Solutions, Inc." once the name before it was refused) names nobody.
  if (LEGAL_SUFFIX.test(cleaned)) return undefined;
  if (/:/.test(cleaned) || /\b(?:experience|years?|requirements?|responsibilities)\b/i.test(cleaned)) return undefined;
  if (!/^[A-Z0-9]/.test(cleaned)) return undefined;
  return cleaned;
}

/**
 * Does this read like the name of an organisation? A heading such as "Software Engineer - Payments Team" or
 * "Software Engineer - Python" has a word after the dash that is a team or a technology, not a company, and filling it
 * in as the company would put a wrong name into the letter without the user noticing. Only a name that carries a
 * company word (Inc, Ltd, Technologies, Solutions ...) is taken, unless the heading says "at" or "@".
 */
const COMPANY_WORD =
  /\b(?:inc|ltd|llc|llp|pvt|private|limited|corp|corporation|co|company|technologies|technology|solutions|systems|labs|software|services|consulting|consultancy|group|industries|enterprises|studios|infotech|analytics|networks|ventures|partners|holdings|bank|university|institute|hospital|foundation)\b/i;

/** A department or page heading that can stand before a job title but is not a company. */
const GENERIC_HEADING =
  /^(?:open\s+roles?|open\s+positions?|careers?|jobs?|job\s+openings?|hiring|we(?:'|’)?re\s+hiring|we\s+are\s+hiring|urgent|engineering|product|design|marketing|sales|operations|finance|hr|human\s+resources|technology|tech|data|platform|team|teams|department|openings?|vacanc(?:y|ies)|positions?|roles?)\b/i;

/**
 * Words that also name a team, an industry or a technology. A name made only of these ("Technology", "Payments
 * Systems", "Financial Services", "Python") is not taken as the company; one word of its own ("Northstar Analytics")
 * or a stronger company word ("Payments Technologies", "Software Inc") makes it a name.
 */
const GENERIC_NAME_WORDS = new Set([
  "technology", "software", "system", "systems", "service", "services", "solution", "solutions", "analytics", "lab", "labs",
  "group", "network", "networks", "consulting", "partners", "studio", "studios",
  "team", "teams", "department", "engineering", "product", "products", "design", "marketing", "sales", "operations",
  "finance", "financial", "hr", "human", "resources", "tech", "data", "platform", "platforms", "payment", "payments",
  "banking", "insurance", "cloud", "infrastructure", "security", "it", "digital", "mobile", "web", "research",
  "development", "ai", "ml", "retail", "healthcare", "business", "information", "core", "growth", "customer", "support",
  "python", "java", "javascript", "typescript", "react", "node", "nodejs", "angular", "vue", "go", "golang", "ruby", "rust",
  "php", "net", "dotnet", "sql", "aws", "azure", "gcp", "kotlin", "swift", "scala", "django", "flutter", "salesforce", "sap",
  "c", "c++", "c#",
  "and", "of", "the",
]);

/**
 * Frameworks, tools and disciplines that stand before a title ("Spring Boot — Java Developer", "MERN Stack — ...").
 * Used only for a name of two or more words with no company word, so "Redis Labs", "Spark Technologies" or a lone
 * "MongoDB" stays a company.
 */
const TECH_NAME_WORDS = new Set([
  ...GENERIC_NAME_WORDS,
  "spring", "boot", "mvc", "hibernate", "microservices", "nest", "nestjs", "nextjs", "nuxt",
  "laravel", "rails", "native", "flask", "fastapi", "asp", "js", "ts", "html", "css", "tailwind", "redux", "graphql",
  "api", "apis", "kubernetes", "k8s", "terraform", "ansible", "jenkins", "linux", "unix", "android", "ios",
  "embedded", "firmware", "selenium", "cypress", "playwright", "automation", "testing", "quality", "assurance",
  "mongodb", "mongo", "postgres", "postgresql", "mysql", "redis", "kafka", "spark", "hadoop", "etl", "database",
  "machine", "learning", "science", "artificial", "intelligence", "genai", "llm", "nlp",
  "bi", "ui", "ux", "devops", "mlops", "mern", "blockchain", "web3", "iot", "saas",
  "stack", "abap", "framework", "frameworks", "docker", "compose", "git", "ci", "cd", "cicd", "on",
]);

/**
 * "Node.js", "Vue.js", "ASP.NET", ".NET": a known library name with a .js/.ts/.net suffix is a technology. Any other
 * prefix ("Rediff.net", "SourceForge.net") is a domain name and stays a possible company.
 */
const DOTTED_TECH_WORD = /^([a-z0-9]*)\.(?:js|ts|net)$/i;
const DOTTED_TECH_PREFIXES = new Set([
  "", "node", "vue", "react", "angular", "next", "nuxt", "nest", "express", "three", "d3", "ember", "backbone", "svelte",
  "solid", "asp", "vb", "ado",
]);

function isDottedTechWord(token: string): boolean {
  const prefix = DOTTED_TECH_WORD.exec(token)?.[1];
  return prefix !== undefined && DOTTED_TECH_PREFIXES.has(prefix);
}

function isGenericName(name: string): boolean {
  // A company word ("Labs", "Technologies") makes a tech word a name of its own: "Redis Labs".
  if (COMPANY_WORD.test(name)) {
    const words = name.toLowerCase().split(/[^a-z0-9+#]+/).filter(Boolean);
    return words.length > 0 && words.every((word) => GENERIC_NAME_WORDS.has(word));
  }
  const tokens = name.toLowerCase().split(/\s+/).filter(Boolean);
  const words = tokens.length > 1 ? TECH_NAME_WORDS : GENERIC_NAME_WORDS;
  return tokens.length > 0 && tokens.every((token) =>
    isDottedTechWord(token) || token.split(/[^a-z0-9+#]+/).filter(Boolean).every((word) => words.has(word)));
}

/** "Acme Corp, Inc." keeps its legal suffix: "Inc" is not a place. */
const LEGAL_SUFFIX = /^(?:inc|ltd|llc|llp|pvt\.?\s*ltd|private limited|limited|corp|co)\.?$/i;

/** "Solar Secure Solutions, Hyderabad" -> company + location. */
function splitCompanyAndLocation(value: string, needsCompanyWord = false): JdHeadingDetails {
  const [first, ...rest] = value.split(/,\s+/);
  if (rest.length > 0 && LEGAL_SUFFIX.test(tidy(rest[0]))) {
    // "Acme Corp, Inc., Pune": the suffix belongs to the company, the location is what follows it
    const company = cleanCompany(`${first}, ${rest[0]}`.replace(/[\s.,]+$/, ""));
    if (!company) return {};
    const location = rest.length > 1 ? cleanLocation(rest.slice(1).join(", ")) : undefined;
    return location ? { company, location } : { company };
  }
  const company = cleanCompany(first);
  if (!company) return {};
  const location = rest.length > 0 ? cleanLocation(rest.join(", ")) : undefined;
  // "Backend Engineer - Financial Services, London": not a company, but London is still the location.
  if (needsCompanyWord && (!COMPANY_WORD.test(company) || isGenericName(company))) {
    return location && isPlace(tidy(rest[0])) ? { location } : {};
  }
  return location ? { company, location } : { company };
}

export function inferJdHeadingDetails(text: string): JdHeadingDetails {
  const heading = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!heading || heading.length > MAX_HEADING_LENGTH) return {};
  // "Role: ..." / "Company: ..." lines are the labelled formats, handled elsewhere.
  if (/^[A-Za-z ]{2,30}:\s/.test(heading)) return {};

  // The title side of the first split whose other side is not a company, so "Software Engineer - Python" gives
  // "Software Engineer", not the whole heading.
  let splitTitle: string | undefined;
  for (const separator of SEPARATORS) {
    // Split at the first separator only, so a later ", City" stays in `right`.
    const match = separator.exec(heading);
    if (!match) continue;
    const left = heading.slice(0, match.index);
    const right = heading.slice(match.index + match[0].length).trim();
    // "Title — Company[, City]": the title side must read like a job title.
    if (ROLE_WORDS.test(left) && !ROLE_WORDS.test(right)) {
      const title = cleanTitle(left);
      const place = cleanLocation(right);
      if (place && isPlace(tidy(right).split(/,\s*/)[0])) return { title, location: place };
      // After "at" or "@" the next words are the company; after a dash, a bar or a comma they might be a team or a
      // technology, so they have to look like an organisation.
      const explicit = /^\s*(?:at|@)\s*$/i.test(match[0]);
      const details = splitCompanyAndLocation(right, !explicit);
      if (details.company || details.location) return { title, ...details };
      splitTitle ??= title;
    }
    // "Company — Title": the other way round.
    if (ROLE_WORDS.test(right) && !ROLE_WORDS.test(left)) {
      const company = cleanCompany(left);
      // "Intelicore AI — Software Engineer" is a company first; "Engineering — Software Engineer" or "Open Roles — ..." is a
      // department or a page heading, which is not a company.
      if (
        company && !isGenericName(company)
        && (COMPANY_WORD.test(company) || (!GENERIC_HEADING.test(company) && !isBannerHeading(company)))
      ) {
        return { title: cleanTitle(right), company };
      }
      splitTitle ??= cleanTitle(right);
    }
  }
  // A heading that is just a job title: "Junior Full Stack Web Developer".
  const title = splitTitle ?? cleanTitle(heading);
  if (title && heading.split(/\s+/).length <= 10 && !/^(?:we|our|about|job description|the|you|join)\b/i.test(heading)) {
    return { title };
  }
  return {};
}

/** Heading title, else a sentence like "We're hiring a Junior Full Stack Web Developer to...". */
export function inferRoleTitleFromJdText(text: string): string | undefined {
  const fromHeading = inferJdHeadingDetails(text).title;
  if (fromHeading) return fromHeading;
  const word = "[A-Z][A-Za-z0-9+#./-]*";
  const sentence = new RegExp(
    `\\b(?:hiring|seeking|looking\\s+for)\\s+(?:an?\\s+)?((?:${word}\\s+){0,5}${word})(?=\\s*(?:\\(|,|\\.|\\s+to\\b|\\s+who\\b|\\s+with\\b|\\s+for\\b|\\s+at\\b|$))`,
  ).exec(text);
  return sentence ? cleanTitle(sentence[1]) : undefined;
}

export function inferCompanyFromJdHeading(text: string): string | undefined {
  return inferJdHeadingDetails(text).company;
}

/** Heading location, else a sentence like "based in Pune, India". */
export function inferLocationFromJdText(text: string): string | undefined {
  const fromHeading = inferJdHeadingDetails(text).location;
  if (fromHeading) return fromHeading;
  // Capitalised place names only, so "Pune, India and builds payments" stops at "India".
  const place = "[A-Z][a-z]+(?:\\s[A-Z][a-z]+){0,2}";
  const sentence = new RegExp(
    `\\b(?:based|located|office|headquartered)\\s+in\\s+(${place}(?:,\\s*${place}){0,2})`,
  ).exec(text);
  return sentence ? cleanLocation(sentence[1]) : undefined;
}
