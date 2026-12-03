/**
 * The file a parser-resume download (Job Match) is saved as: the server's name when it sends one, else the caller's, else
 * a plain "resume.<format>". It never falls back to the resume id. The real axios instance runs; only the transport is
 * stubbed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AxiosAdapter } from "axios";
import httpClient from "@/modules/foundation/http/http";
import { downloadResumePdf } from "@/modules/candidate-features/resume-core/parserApi";

const RESUME_ID = "6ae9fdfad48f7ba8aab34d78";
const originalAdapter = httpClient.defaults.adapter;
const saved: string[] = [];
let headers: Record<string, string> = {};

beforeEach(() => {
  saved.length = 0;
  headers = {};
  const adapter: AxiosAdapter = async (config) => ({ data: new Blob(["%PDF"]), status: 200, statusText: "OK", headers, config });
  httpClient.defaults.adapter = adapter;
  Object.defineProperty(window.URL, "createObjectURL", { value: vi.fn(() => "blob:resume"), configurable: true, writable: true });
  Object.defineProperty(window.URL, "revokeObjectURL", { value: vi.fn(), configurable: true });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    saved.push(this.download);
  });
});
afterEach(() => {
  httpClient.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

describe("downloadResumePdf: the saved file's name", () => {
  it.each(["pdf", "docx"] as const)("is 'resume.%s', not the resume id, when neither the server nor the caller names it", async (format) => {
    await downloadResumePdf(RESUME_ID, undefined, undefined, { format });
    expect(saved).toEqual([`resume.${format}`]);
    expect(saved[0]).not.toContain(RESUME_ID);
  });

  it("is the server's name when it sends one", async () => {
    headers = { "content-disposition": 'attachment; filename="Ada_Lovelace_Resume.pdf"' };
    await downloadResumePdf(RESUME_ID, "fallback.pdf");
    expect(saved).toEqual(["Ada_Lovelace_Resume.pdf"]);
  });

  it("is the caller's name when the server sends none", async () => {
    await downloadResumePdf(RESUME_ID, "Ada.pdf");
    expect(saved).toEqual(["Ada.pdf"]);
  });
});
