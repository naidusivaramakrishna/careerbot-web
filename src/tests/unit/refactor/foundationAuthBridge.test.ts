/**
 * Stage 3 P2a-4 S4b (AB#3186): src/api/authApi.ts moved to
 * src/modules/foundation/auth/authApi.ts; its jobs/college cleanup calls became
 * session cleanup slots (WEB_SESSION_ADAPTER_DESIGN.md 2.6). This test proves:
 *  - @/api/authApi exposes exactly the runtime names authApi had on the base
 *    (BASE_NAMES: printed once from the base tree caae2e26 with esbuild's
 *    metafile, then fixed here as the parity reference);
 *  - the foundation/auth front door has the same values but NOT signIn/signOut;
 *  - importing @/api/authApi wires all 3 cleanup slots (composition root);
 *  - an empty slot throws (fail closed);
 *  - the bridge keeps its side-effect import first, and no production file
 *    other than the bridge imports the moved authApi leaf.
 * Web Stage 5 K-auth-2 (AB#4003) deleted the @/api/authApi bridge: the auth leaf stands in for it (the bridge was `export *` of the
 * leaf), the composition root is loaded through foundation/session-root (what the sessionAuth door and useTokenRefresh import first),
 * and the bridge's exact text is read from git history (stage5Deleted.ts).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import "@/modules/foundation/session-root";
import * as oldAuthApi from "@/modules/foundation/auth/authApi";
import * as authFrontDoor from "@/modules/foundation/auth";
import { SESSION_CLEANUP_SLOTS, registeredSessionCleanups } from "@/modules/foundation/session";
import { pathOf, stage5DeletedText } from "./stage5Deleted";

type Mod = Record<string, unknown>;

const BASE_NAMES = [
  "confirmPasswordReset", "getGoogleLoginUrl", "getLinkedInLoginUrl", "isAuthenticated", "refreshAccessToken",
  "requestPasswordReset", "resendVerificationEmail", "signIn", "signOut", "signUp", "verifyEmail",
];
const names = (m: Mod) => Object.keys(m).sort();

describe("foundation/auth bridge + session cleanup wiring (AB#3186)", () => {
  it("the auth leaf (what the deleted @/api/authApi bridge re-exported) exports exactly the names authApi had before the move", () => {
    expect(names(oldAuthApi as Mod)).toEqual(BASE_NAMES);
  });

  it("the front door has every other name with the same value, but not signIn/signOut", () => {
    const fd = authFrontDoor as Mod;
    expect(names(fd)).toEqual(BASE_NAMES.filter((n) => n !== "signIn" && n !== "signOut"));
    for (const k of names(fd)) expect(fd[k]).toBe((oldAuthApi as Mod)[k]);
  });

  it("importing foundation/session-root (the composition root since K-auth) wires the 3 cleanup slots exactly as authApi called them before", () => {
    expect(registeredSessionCleanups(SESSION_CLEANUP_SLOTS.signInBeforeAccountChanged)).toEqual(["college:institution-session"]);
    expect(registeredSessionCleanups(SESSION_CLEANUP_SLOTS.signOutAfterPendingVerification)).toEqual(["jobs:unscoped-job-tracking"]);
    expect(registeredSessionCleanups(SESSION_CLEANUP_SLOTS.signOutBeforeAccountChanged)).toEqual(["college:institution-session"]);
  });

  it("an empty slot throws (fail closed) and a re-registration with the same key replaces", async () => {
    vi.resetModules();
    const reg = await import("@/modules/foundation/session"); // fresh registry after resetModules
    expect(() => reg.runSessionCleanup(reg.SESSION_CLEANUP_SLOTS.signOutBeforeAccountChanged)).toThrow(/no cleanup registered/);
    const calls: string[] = [];
    reg.registerSessionCleanup(reg.SESSION_CLEANUP_SLOTS.signOutBeforeAccountChanged, "k", () => calls.push("first"));
    reg.registerSessionCleanup(reg.SESSION_CLEANUP_SLOTS.signOutBeforeAccountChanged, "k", () => calls.push("second"));
    reg.runSessionCleanup(reg.SESSION_CLEANUP_SLOTS.signOutBeforeAccountChanged);
    expect(calls).toEqual(["second"]);
  });

  it("the bridge imported the registrations FIRST, then re-exported the moved leaf (its text before K-auth-2 deleted it)", () => {
    const src = stage5DeletedText(pathOf("src", "api", "authApi.ts"));
    const i = src.indexOf("import '@/lib/sessionCleanupRegistrations';");
    const j = src.indexOf("export * from '@/modules/foundation/auth/authApi';");
    expect(i).toBeGreaterThan(-1);
    expect(j).toBeGreaterThan(i);
  });

  it("no production file except the bridge imports the moved authApi leaf", () => {
    const root = path.resolve(process.cwd(), "src");
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir)) {
        const f = path.join(dir, e);
        if (statSync(f).isDirectory()) {
          if (!f.includes(`${path.sep}tests`)) walk(f);
        } else if (/\.(ts|tsx)$/.test(e) && !/\.test\.(ts|tsx)$/.test(e)) {
          const rel = path.relative(root, f);
          if (rel === path.join("api", "authApi.ts") || rel === path.join("modules", "foundation", "auth", "index.ts")) continue;
          if (/foundation\/auth\/authApi['"]/.test(readFileSync(f, "utf8"))) offenders.push(rel);
        }
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});
