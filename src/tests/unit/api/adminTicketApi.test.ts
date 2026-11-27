/**
 * adminTicketApi against the real http.ts interceptor (fake axios adapter).
 *
 * Attachments: the staff download route is /api/v1/tickets/{id}/attachments/{aid}
 * (no /admin/ in the path). With the admin cookie expired the backend answers
 * 403 "Please log in to view attachments", which the interceptor never refreshes,
 * and a 401 there would refresh the USER session. The admin session must be
 * refreshed once and the download retried, like getTicketDetails gets.
 *
 * Assign: careerbot-api's AssignTicketRequest has only assigned_to and reason.
 */
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { httpClient } from "@/modules/foundation/http/http";
import { assignTicket, downloadTicketAttachment, getTicketDetails } from "@/modules/b2c/admin/api/adminTicketApi";

type Call = { method?: string; url: string; data?: unknown };

const realAdapter = httpClient.defaults.adapter;
let calls: Call[];

/** `failures` statuses for successive calls to paths starting with `failing`; 200 otherwise. */
function useFakeBackend(failing: string, failures: number[]) {
  const queue = [...failures];
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const url = config.url?.split("?")[0] ?? "";
    calls.push({ method: config.method, url, data: config.data });
    const status = url.startsWith(failing) && queue.length ? queue.shift()! : 200;
    const data = status === 200 ? new Blob(["img"]) : { detail: "Please log in to view attachments" };
    const response = { data, status, statusText: "", headers: {}, config };
    if (status >= 400) throw Object.assign(new Error(`HTTP ${status}`), { config, response, isAxiosError: true });
    return response;
  };
  httpClient.defaults.adapter = adapter;
}

const ATT = "/tickets/CB-1/attachments/a1";
const urls = () => calls.map((c) => c.url);

beforeEach(() => {
  calls = [];
});
afterEach(() => {
  httpClient.defaults.adapter = realAdapter;
});

describe("downloadTicketAttachment: expired admin session", () => {
  it("on 403 refreshes the ADMIN session once and retries", async () => {
    useFakeBackend(ATT, [403]);
    await expect(downloadTicketAttachment("CB-1", "a1")).resolves.toBeInstanceOf(Blob);
    expect(urls()).toEqual([ATT, "/api/backend/admin/auth/refresh", ATT]);
  });

  it("on 401 refreshes the admin session, never the user one", async () => {
    useFakeBackend(ATT, [401]);
    await expect(downloadTicketAttachment("CB-1", "a1")).resolves.toBeInstanceOf(Blob);
    expect(urls()).toEqual([ATT, "/api/backend/admin/auth/refresh", ATT]);
  });

  it("retries only once: a second 403 is returned to the caller", async () => {
    useFakeBackend(ATT, [403, 403]);
    await expect(downloadTicketAttachment("CB-1", "a1")).rejects.toMatchObject({ response: { status: 403 } });
    expect(urls()).toEqual([ATT, "/api/backend/admin/auth/refresh", ATT]);
  });

  it("two thumbnails failing together share one refresh", async () => {
    useFakeBackend("/tickets/CB-1/attachments/", [403, 403]);
    await Promise.all([downloadTicketAttachment("CB-1", "a1"), downloadTicketAttachment("CB-1", "a2")]);
    expect(urls().filter((u) => u.includes("/auth/refresh"))).toEqual(["/api/backend/admin/auth/refresh"]);
  });

  it("control: a 404 is not an auth problem, so no refresh", async () => {
    useFakeBackend(ATT, [404]);
    await expect(downloadTicketAttachment("CB-1", "a1")).rejects.toMatchObject({ response: { status: 404 } });
    expect(urls()).toEqual([ATT]);
  });

  it("control: the admin detail route refreshes the admin session on 401", async () => {
    useFakeBackend("/admin/api/v1/tickets/CB-1", [401]);
    await getTicketDetails("CB-1");
    expect(urls()).toEqual(["/admin/api/v1/tickets/CB-1", "/api/backend/admin/auth/refresh", "/admin/api/v1/tickets/CB-1"]);
  });
});

describe("assignTicket wire payload", () => {
  it("sends only the fields the API accepts (assigned_to, reason)", async () => {
    useFakeBackend("/none", []);
    await assignTicket("CB-1", "alice@example.com", { reason: "please check" });
    const call = calls.find((c) => c.url === "/admin/api/v1/tickets/CB-1/assign")!;
    expect(call.method).toBe("patch");
    expect(JSON.parse(String(call.data))).toEqual({ assigned_to: "alice@example.com", reason: "please check" });
  });
});
