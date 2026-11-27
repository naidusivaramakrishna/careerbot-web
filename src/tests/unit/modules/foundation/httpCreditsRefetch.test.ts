/**
 * PR #657 narrowed the "credits-fetch-required" follow-up to POST responses.
 * Every credit-spending call in src/api is a POST; the PUT/PATCH/DELETE calls
 * are profile/admin/cover-letter CRUD that never spend credits, so they no
 * longer trigger a balance re-fetch. This pins that contract.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AxiosInstance, AxiosResponse } from "axios";

const created = vi.hoisted(() => [] as AxiosInstance[]);

vi.mock("axios", async (importOriginal) => {
  const actual = await importOriginal<typeof import("axios")>();
  const create = (...args: Parameters<typeof actual.default.create>) => {
    const instance = actual.default.create(...args);
    created.push(instance);
    return instance;
  };
  return { ...actual, default: { ...actual.default, create } };
});

type Handler = { fulfilled?: (r: AxiosResponse) => AxiosResponse };

async function responseHandler() {
  await import("@/modules/foundation/http/http");
  const handlers = (created[0].interceptors.response as unknown as { handlers: Handler[] }).handlers;
  const fulfilled = handlers.find((h) => h?.fulfilled)?.fulfilled;
  if (!fulfilled) throw new Error("response interceptor not registered");
  return fulfilled;
}

const respond = (method: string, data: unknown) =>
  ({ data, status: 200, statusText: "OK", headers: {}, config: { method } }) as unknown as AxiosResponse;

describe("http credits re-fetch signal", () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("asks for a credits re-fetch after a POST without a balance", async () => {
    const fulfilled = await responseHandler();
    const dispatch = vi.spyOn(window, "dispatchEvent");
    fulfilled(respond("post", { ok: true }));
    expect(dispatch.mock.calls.map(([e]) => e.type)).toContain("credits-fetch-required");
  });

  it("does not ask when the POST response already carries the balance", async () => {
    const fulfilled = await responseHandler();
    const dispatch = vi.spyOn(window, "dispatchEvent");
    fulfilled(respond("post", { credits_remaining: 4 }));
    expect(dispatch.mock.calls.map(([e]) => e.type)).not.toContain("credits-fetch-required");
  });

  it.each(["get", "put", "patch", "delete"])("does not ask after a %s response", async (method) => {
    const fulfilled = await responseHandler();
    const dispatch = vi.spyOn(window, "dispatchEvent");
    fulfilled(respond(method, { ok: true }));
    expect(dispatch.mock.calls.map(([e]) => e.type)).not.toContain("credits-fetch-required");
  });
});
