/**
 * Invariant: the http.ts 401 interceptor refreshes through the Next proxy
 * routes, never by calling /api/v1/auth/refresh directly.
 *
 * In production nginx sends /api/v1/ straight to the backend. Refreshing there
 * skipped the proxy, so the refresh token came back in a JS-readable body and
 * the rotated cookie was set on a second path next to the sanitised '/api'
 * one, after which the browser could send the stale token (PR #258 review).
 *
 * These drive the real interceptor through a fake axios adapter.
 */
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { httpClient } from "@/modules/foundation/http/http";
import { refreshAccessToken } from "@/modules/foundation/auth/doors/authApi";

type Call = { method?: string; url?: string; baseURL?: string };

const realAdapter = httpClient.defaults.adapter;
let calls: Call[];

/** 401 for the first call to `failing`, `refreshStatus` for refreshes, else 200. */
function useFakeBackend(failing: string, refreshStatus = 200) {
  let failed = false;
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    // GETs carry a ?_t= cache-buster from the request interceptor.
    const path = config.url?.split("?")[0];
    calls.push({ method: config.method, url: path, baseURL: config.baseURL });
    let status = 200;
    if (path === failing && !failed) {
      failed = true;
      status = 401;
    } else if (config.url?.includes("/auth/refresh")) {
      status = refreshStatus;
    }
    const response = { data: { ok: status === 200 }, status, statusText: "", headers: {}, config };
    if (status >= 400) {
      throw Object.assign(new Error(`HTTP ${status}`), { config, response, isAxiosError: true });
    }
    return response;
  };
  httpClient.defaults.adapter = adapter;
}

beforeEach(() => {
  calls = [];
});

afterEach(() => {
  httpClient.defaults.adapter = realAdapter;
});

describe("401 interceptor refresh endpoint", () => {
  it("refreshes a user session through /api/backend/auth/refresh and retries", async () => {
    useFakeBackend("/users/me");

    const res = await httpClient.get("/users/me");

    expect(res.status).toBe(200);
    expect(calls.map((c) => c.url)).toEqual([
      "/users/me",
      "/api/backend/auth/refresh",
      "/users/me",
    ]);
    expect(calls[1]).toMatchObject({ method: "post", baseURL: "" });
  });

  it("refreshes an admin session through /api/backend/admin/auth/refresh", async () => {
    useFakeBackend("/admin/users");

    await httpClient.get("/admin/users");

    expect(calls.map((c) => c.url)).toEqual([
      "/admin/users",
      "/api/backend/admin/auth/refresh",
      "/admin/users",
    ]);
  });

  it("does not refresh again when the refresh call itself returns 401", async () => {
    useFakeBackend("/users/me", 401);

    await expect(httpClient.get("/users/me")).rejects.toBeTruthy();

    expect(calls.filter((c) => c.url?.includes("/auth/refresh"))).toHaveLength(1);
  });
});

describe("refreshAccessToken({ skipLoginRedirect })", () => {
  // resumeNavMemory.ts currentAccount refreshes only to read who is signed in: a rejected refresh must not clear the
  // tokens and redirect to the login page (the http.ts refresh-401 branch honours X-Skip-Login-Redirect).
  it("marks the refresh request so a rejection is not turned into a logout", async () => {
    const seen: Array<string | undefined> = [];
    httpClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      seen.push(config.headers?.get?.("X-Skip-Login-Redirect") as string | undefined);
      throw Object.assign(new Error("HTTP 401"), { config, response: { status: 401, data: {}, config }, isAxiosError: true });
    };
    const before = window.location.href;
    await expect(refreshAccessToken({ skipLoginRedirect: true })).rejects.toBeTruthy();
    expect(seen).toEqual(["true"]);
    expect(window.location.href).toBe(before);
  });

  it("is not marked by default (control)", async () => {
    const seen: Array<string | undefined> = [];
    httpClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      seen.push(config.headers?.get?.("X-Skip-Login-Redirect") as string | undefined);
      return { data: {}, status: 200, statusText: "", headers: {}, config };
    };
    await refreshAccessToken();
    expect(seen).toEqual([undefined]);
  });
});

describe("a transient refresh failure is retried once", () => {
  /** `/users/me` 401s once; the first refresh fails with `firstRefreshFailure`, later ones succeed. */
  function useTransientRefreshFailure(firstRefreshFailure: { status?: number }) {
    let refreshes = 0;
    let failed = false;
    const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      const path = config.url?.split("?")[0];
      calls.push({ method: config.method, url: path, baseURL: config.baseURL });
      if (path === "/users/me" && !failed) {
        failed = true;
        throw Object.assign(new Error("HTTP 401"), { config, response: { status: 401, data: {}, config }, isAxiosError: true });
      }
      if (config.url?.includes("/auth/refresh")) {
        refreshes += 1;
        if (refreshes === 1 && firstRefreshFailure.status !== undefined) {
          throw Object.assign(new Error(`HTTP ${firstRefreshFailure.status}`), {
            config,
            response: { status: firstRefreshFailure.status, data: {}, config },
            isAxiosError: true,
          });
        }
        if (refreshes === 1) {
          throw Object.assign(new Error("Network Error"), { config, isAxiosError: true });
        }
      }
      return { data: { ok: true }, status: 200, statusText: "", headers: {}, config };
    };
    httpClient.defaults.adapter = adapter;
  }

  it("retries after a 503 from the refresh call and then replays the request", async () => {
    useTransientRefreshFailure({ status: 503 });

    const res = await httpClient.get("/users/me");

    expect(res.status).toBe(200);
    expect(calls.filter((c) => c.url?.includes("/auth/refresh"))).toHaveLength(2);
    expect(calls.filter((c) => c.url === "/users/me")).toHaveLength(2);
  }, 100000);

  it("retries after a network error on the refresh call and then replays the request", async () => {
    useTransientRefreshFailure({});

    const res = await httpClient.get("/users/me");

    expect(res.status).toBe(200);
    expect(calls.filter((c) => c.url?.includes("/auth/refresh"))).toHaveLength(2);
    expect(calls.filter((c) => c.url === "/users/me")).toHaveLength(2);
  }, 100000);
});

describe("a refresh that keeps failing ends in a logout", () => {
  const realLocation = window.location;
  let hrefs: string[];

  beforeEach(() => {
    hrefs = [];
    Object.defineProperty(window, "location", {
      configurable: true,
      writable: true,
      value: {
        pathname: "/dashboard",
        search: "",
        hash: "",
        set href(value: string) {
          hrefs.push(value);
        },
      },
    });
    // Last refreshed an hour ago: the session is not fresh, so a failure clears it.
    localStorage.setItem("token_last_refreshed_at", String(Date.now() - 60 * 60 * 1000));
  });

  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, writable: true, value: realLocation });
    localStorage.clear();
    sessionStorage.clear();
  });

  /** `/users/me` 401s once; the first `failures` refreshes fail with `status` (undefined = network error). */
  function useRefreshFailures(status: number | undefined, failures: number) {
    let refreshes = 0;
    let failed = false;
    const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      const path = config.url?.split("?")[0];
      calls.push({ method: config.method, url: path, baseURL: config.baseURL });
      if (path === "/users/me" && !failed) {
        failed = true;
        throw Object.assign(new Error("HTTP 401"), { config, response: { status: 401, data: {}, config }, isAxiosError: true });
      }
      if (config.url?.includes("/auth/refresh")) {
        refreshes += 1;
        if (refreshes <= failures) {
          throw status === undefined
            ? Object.assign(new Error("Network Error"), { config, isAxiosError: true })
            : Object.assign(new Error(`HTTP ${status}`), { config, response: { status, data: {}, config }, isAxiosError: true });
        }
      }
      return { data: { ok: true }, status: 200, statusText: "", headers: {}, config };
    };
    httpClient.defaults.adapter = adapter;
  }

  it("gives up after two transient refresh failures, clears the session and redirects to login", async () => {
    useRefreshFailures(503, 2);

    await expect(httpClient.get("/users/me")).rejects.toBeTruthy();

    expect(calls.filter((c) => c.url?.includes("/auth/refresh"))).toHaveLength(2);
    expect(localStorage.getItem("token_last_refreshed_at")).toBeNull();
    expect(hrefs.some((href) => href.includes("showLogin=true"))).toBe(true);
  }, 100000);

  it("does not retry a 403 from the refresh call, and clears the session", async () => {
    useRefreshFailures(403, Infinity);

    await expect(httpClient.get("/users/me")).rejects.toBeTruthy();

    expect(calls.filter((c) => c.url?.includes("/auth/refresh"))).toHaveLength(1);
    expect(localStorage.getItem("token_last_refreshed_at")).toBeNull();
    expect(hrefs.some((href) => href.includes("showLogin=true"))).toBe(true);
  });
});

describe("sign-in link after a failed refresh", () => {
  const realLocation = window.location;

  function stubLocation(pathname: string, search = "") {
    Object.defineProperty(window, "location", {
      configurable: true,
      writable: true,
      value: { pathname, search, hash: "", href: `${pathname}${search}` },
    });
  }

  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, writable: true, value: realLocation });
    localStorage.clear();
    sessionStorage.clear();
  });

  it("never puts an /auth page in next (it made the success page loop)", async () => {
    stubLocation("/auth/google/success", "?code=x");
    useFakeBackend("/users/me", 401);

    await expect(httpClient.get("/users/me")).rejects.toBeTruthy();

    expect(window.location.href).toBe("/?showLogin=true");
  });

  it("keeps an ordinary page in next", async () => {
    stubLocation("/jobs", "?q=python");
    useFakeBackend("/users/me", 401);

    await expect(httpClient.get("/users/me")).rejects.toBeTruthy();

    expect(window.location.href).toBe("/?showLogin=true&next=%2Fjobs%3Fq%3Dpython");
  });
});

describe("refresh is shared across the 401 interceptor and direct callers", () => {
  // authApi.refreshAccessToken() is what useTokenRefresh.ts's proactive
  // refresh and chatbotApi.ts's attachment-download 403 handler both call,
  // independently of this interceptor. The backend's refresh_token is
  // single-use/rotating, so if this interceptor's own reactive refresh
  // (triggered by an ordinary 401 on some unrelated request) and a direct
  // refreshAccessToken() call happen at the same moment, they must share
  // ONE POST /api/backend/auth/refresh, not fire two competing ones.
  it("a direct refreshAccessToken() call made while the interceptor is mid-refresh joins the same request", async () => {
    let resolveRefresh!: (value: unknown) => void;
    let refreshCalls = 0;
    let usersMeCalls = 0;
    const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      const path = config.url?.split("?")[0];
      if (path === "/users/me") {
        usersMeCalls += 1;
        // Fails exactly once, putting the interceptor into its own
        // refresh; the retry (after refresh) succeeds.
        if (usersMeCalls === 1) {
          throw Object.assign(new Error("HTTP 401"), {
            config,
            isAxiosError: true,
            response: { data: {}, status: 401, statusText: "", headers: {}, config },
          });
        }
        return { data: { ok: true }, status: 200, statusText: "", headers: {}, config };
      }
      if (config.url?.includes("/auth/refresh")) {
        refreshCalls += 1;
        // Held open so the direct refreshAccessToken() call below is
        // genuinely racing this one, not just running after it settles.
        return new Promise((resolve) => {
          resolveRefresh = () => resolve({
            data: { token_type: "bearer", expires_in: 1800 },
            status: 200, statusText: "", headers: {}, config,
          });
        });
      }
      throw Object.assign(new Error("unexpected call"), { config });
    };
    httpClient.defaults.adapter = adapter;

    const interceptorTriggeredRefresh = httpClient.get("/users/me");
    // Let the interceptor's own 401 handling reach its refresh POST before
    // the direct call races in.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const directRefresh = refreshAccessToken();

    expect(refreshCalls).toBe(1);

    resolveRefresh(undefined);
    const [, directResult] = await Promise.all([interceptorTriggeredRefresh, directRefresh]);

    expect(directResult).toEqual({ token_type: "bearer", expires_in: 1800 });
    expect(refreshCalls).toBe(1);
  });
});
