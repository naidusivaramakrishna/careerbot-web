/**
 * next.config's skipTrailingSlashRedirect (AB#2996) sends an /api url to the backend exactly as it was written. Before,
 * Next stripped the trailing slash first, so a call spelled "/x/" reached the backend as "/x". Now "/x/" arrives as
 * "/x/": if the FastAPI route were declared WITHOUT the slash, FastAPI (redirect_slashes on by default) would answer
 * 307 with the backend's internal Host, the very failure the change removed, or 404 for a non-GET client that does not
 * follow it.
 *
 * Every API path the web app spells with a trailing slash was checked against careerbot-api origin/develop2 and is
 * declared WITH the slash there (file:line below). This test fails when a new slash-ending API call appears, so
 * that call gets the same check before it ships.
 */
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

// Path relative to /api/v1 (query string removed) -> where careerbot-api declares it with the slash.
const VERIFIED_SLASH_ROUTES: Record<string, string> = {
  "/parser/parse_resume/": "app/api/v1/endpoints/resume_parser.py:1369 \"/parse_resume/\" (prefix /api/v1/parser)",
  "/parser/get_resume/": "app/api/v1/endpoints/resume_parser.py:2473 \"/get_resume/\" (prefix /api/v1/parser)",
  "/resumes/": "app/api/v1/endpoints/resume/crud.py:69-70 POST \"/\" (prefix /api/v1/resumes)",
  "/templates/": "app/api/v1/endpoints/templates.py:123-124 GET \"/\" (prefix /api/v1/templates)",
  "/jobs/": "app/api/v1/endpoints/jobs.py:171,365 POST \"/\" (router prefix /jobs, mounted at /api/v1)",
  "/profile/": "app/api/v1/endpoints/profile.py:66,662 GET \"/\" (router prefix /profile, mounted at /api/v1)",
};

const ROOT = join(__dirname, "../../../..");
const SRC = join(ROOT, "src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "tests" ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

// A quoted API path that ends with "/" (optionally followed by a query string): '/jobs/', `/templates/?${q}`,
// `${apiBase()}/api/v1/resumes/`. Page links ('/prep/') are told apart by the http client call or the /api/v1 prefix;
// a literal continued with "+" ("/cpo/" + "<id>/revoke") does not end the url.
const SLASH_PATH = /(httpClient\.\w+|safe(?:Get|Post|Put|Patch|Delete)|\.(?:get|post|put|patch|delete))\s*(?:<[^()]*>)?\(\s*[`'"]([^`'"]*?\/)(?:\?[^`'"]*)?[`'"](?!\s*\+)|[`'"](?:\$\{[^}]+\})?\/api\/v1(\/[^`'"?]*\/)(?:\?[^`'"]*)?[`'"](?!\s*\+)/g;

function slashEndingApiCalls(): Array<{ path: string; at: string }> {
  return sourceFiles(SRC).flatMap((file) => {
    const text = readFileSync(file, "utf8");
    return [...text.matchAll(SLASH_PATH)].map((match) => ({
      path: match[2] ?? match[3],
      at: `${relative(ROOT, file)}:${text.slice(0, match.index).split("\n").length}`,
    }));
  });
}

describe("API calls spelled with a trailing slash", () => {
  it("finds the calls this guard was written against (the scan is not vacuous)", () => {
    const paths = new Set(slashEndingApiCalls().map((call) => call.path));
    for (const path of ["/parser/parse_resume/", "/parser/get_resume/", "/resumes/", "/templates/", "/jobs/", "/profile/"]) {
      expect(paths).toContain(path);
    }
  });

  it("only reach backend routes declared with the slash", () => {
    const unverified = slashEndingApiCalls().filter((call) => !(call.path in VERIFIED_SLASH_ROUTES));
    expect(unverified).toEqual([]);
  });
});
