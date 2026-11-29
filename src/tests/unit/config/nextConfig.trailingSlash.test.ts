/**
 * AB#2996: the ATS resume upload died with "Failed to fetch" on a same-origin build (the staging / college hosts).
 *
 * The browser POSTs /api/v1/parser/parse_resume/ to the page's own origin. Next.js strips the trailing slash with a
 * 308 BEFORE it applies the /api rewrite; the backend route is declared WITH the slash, so FastAPI answers the
 * slash-less request with a 307 whose Location is built from the Host header the proxy sent: the backend's internal
 * name (http://careerbot-api-nightly:8000/...). The browser cannot reach it. Reproduced on a real Next dev server
 * against a FastAPI-style backend; with skipTrailingSlashRedirect the backend receives the exact URL in one hop.
 *
 * This guards the settings that make that true: if someone removes them, every trailing-slash API call (ATS upload,
 * resume list/create, job create, templates) fails again on a same-origin build.
 */
import { describe, it, expect } from "vitest";
import nextConfig from "../../../../next.config";

type Redirect = { source: string; destination: string; permanent?: boolean };

async function redirects(): Promise<Redirect[]> {
  return (await nextConfig.redirects!()) as Redirect[];
}

describe("next.config trailing slashes", () => {
  it("does not let Next strip the trailing slash from /api urls", () => {
    expect(nextConfig.skipTrailingSlashRedirect).toBe(true);
  });

  it("still redirects every page that is not /api to its slash-less address (last rule)", async () => {
    const rules = await redirects();
    const rule = rules[rules.length - 1];
    expect(rule).toMatchObject({ destination: "/:path", permanent: true });

    // `/:path(<group>)/` -> a plain RegExp over the same group, as path-to-regexp builds it
    const pattern = new RegExp("^" + rule.source.replace(":path(", "(") + "$");
    const matches = (url: string) => pattern.test(url);

    expect(matches("/pricing/")).toBe(true);
    expect(matches("/ats/report/")).toBe(true);
    expect(matches("/apiary/")).toBe(true);          // starts with "api" but is not /api
    expect(matches("/api/v1/parser/parse_resume/")).toBe(false);
    expect(matches("/api/v1/resumes/")).toBe(false);
    expect(matches("/api/")).toBe(false);
    expect(matches("/api")).toBe(false);
    expect(matches("/")).toBe(false);                // the home page has nothing to strip
    expect(matches("/pricing")).toBe(false);         // no slash: nothing to redirect
    // a page whose name only starts like "api", and a nested page path
    expect(matches("/api-docs/")).toBe(true);
    expect(matches("/apiary/v1/")).toBe(true);
    expect(matches("/a/b/")).toBe(true);
    expect(matches("/a/b/c/")).toBe(true);
    expect(matches("/api/v1/a/b/")).toBe(false);     // a nested /api path keeps its slash too
  });

  it("keeps the older redirects ahead of it", async () => {
    const rules = await redirects();
    expect(rules.slice(0, 3).map((r) => r.source)).toEqual(["/notes", "/notes/generate", "/notes/:path*"]);
  });

  it("still proxies /api to the backend (the rewrite is unchanged)", async () => {
    const rewrites = (await nextConfig.rewrites!()) as Array<{ source: string; destination: string }>;
    expect(rewrites).toHaveLength(2);
    expect(rewrites[0].source).toMatch(/^\/api\/:path\(/);
    expect(rewrites[0].destination).toMatch(/\/api\/:path$/);
  });

  // Staging sends /assets to the web app, but the template preview pictures are files in careerbot-api.
  it("proxies the template preview pictures to the backend, and no other /assets path", async () => {
    const rewrites = (await nextConfig.rewrites!()) as Array<{ source: string; destination: string }>;
    const assets = rewrites.filter((r) => r.source.startsWith("/assets"));
    expect(assets).toHaveLength(1);
    expect(assets[0].source).toBe("/assets/templates/previews/:path*");
    // the same backend as the /api rule
    const backend = rewrites[0].destination.replace(/\/api\/:path$/, "");
    expect(assets[0].destination).toBe(`${backend}/assets/templates/previews/:path*`);
  });

  it("keeps the long proxy timeout an ATS scan needs", () => {
    expect(nextConfig.experimental?.proxyTimeout).toBe(340000);
  });
});
