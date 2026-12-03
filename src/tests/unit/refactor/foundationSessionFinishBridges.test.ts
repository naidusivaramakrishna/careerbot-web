/**
 * Stage 3 foundation/session finish (AB#3443): chatbotAuth moved to src/modules/foundation/session;
 * SignUpModal, SocialLoginButtons, OTPVerificationInput, VerificationRecovery, EmailVerificationBanner,
 * and useAuth moved to src/modules/foundation/session-ui (useTokenRefresh stays in src/hooks: it imports
 * @/api/adminAuthApi -> admin feature code, R3; it moves once the admin refresh is injected). Each old path is a bridge to its
 * moved leaf. This test proves every old path exposes exactly the runtime names the file had on the base,
 * with the very same values as the moved leaf; that each bridge has the repo bridge shape; that the
 * relative sibling imports inside the moved files still point at the moved siblings; that no test mocks
 * an old path that the moved files no longer load; and that cold imports in both orders give one module
 * instance (chatbotAuth).
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import { pathOf } from "./stage5Deleted";

// the src/api/chatbotAuth bridge was deleted in Stage 5 D6b (AB#3995): the leaf stands in
import * as oldChatbotAuth from "@/modules/foundation/session/chatbotAuth";
import * as oldSignUpModal from "@/modules/foundation/session-ui/SignUpModal"; // the components/SignUpModal bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
// the OTPVerificationInput, VerificationRecovery and EmailVerificationBanner bridges were deleted in Stage 5 D6a (AB#3994): the leaves stand in
import * as oldOTPVerificationInput from "@/modules/foundation/session-ui/OTPVerificationInput";
import * as oldVerificationRecovery from "@/modules/foundation/session-ui/VerificationRecovery";
import * as oldEmailVerificationBanner from "@/modules/foundation/session-ui/EmailVerificationBanner";
import * as oldUseAuth from "@/modules/foundation/session-ui/useAuth"; // the hooks/useAuth bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in

import * as newChatbotAuth from "@/modules/foundation/session/chatbotAuth";
import * as newSignUpModal from "@/modules/foundation/session-ui/SignUpModal";
import * as newOTPVerificationInput from "@/modules/foundation/session-ui/OTPVerificationInput";
import * as newVerificationRecovery from "@/modules/foundation/session-ui/VerificationRecovery";
import * as newEmailVerificationBanner from "@/modules/foundation/session-ui/EmailVerificationBanner";
import * as newUseAuth from "@/modules/foundation/session-ui/useAuth";

type Mod = Record<string, unknown>;
const SRC = path.resolve(process.cwd(), "src");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");
const names = (m: Mod) => Object.keys(m).sort();

// [old file, old module, new module, base runtime names, moved leaf, client bridge?]
const OLD: Array<[string, Mod, Mod, string[], string, boolean]> = [
  [`${pathOf("api")}/chatbotAuth.ts`, oldChatbotAuth as Mod, newChatbotAuth as Mod,
    ["canGuestAnswer", "classifyQuery", "createLoginPrompt", "default", "getAuthRequiredMessage", "isEndpointAuthenticated", "isUserAuthenticated"],
    "session/chatbotAuth", false],
  [`${pathOf("components")}/SignUpModal.tsx`, oldSignUpModal as Mod, newSignUpModal as Mod, ["default"], "session-ui/SignUpModal", true],
  [`${pathOf("components")}/OTPVerificationInput.tsx`, oldOTPVerificationInput as Mod, newOTPVerificationInput as Mod,
    ["PENDING_VERIFICATION_KEY", "default"], "session-ui/OTPVerificationInput", true],
  [`${pathOf("components")}/VerificationRecovery.tsx`, oldVerificationRecovery as Mod, newVerificationRecovery as Mod,
    ["VerificationRecovery", "default"], "session-ui/VerificationRecovery", true],
  [`${pathOf("components")}/EmailVerificationBanner.tsx`, oldEmailVerificationBanner as Mod, newEmailVerificationBanner as Mod,
    ["EmailVerificationBanner", "default"], "session-ui/EmailVerificationBanner", true],
  [`${pathOf("hooks")}/useAuth.ts`, oldUseAuth as Mod, newUseAuth as Mod, ["useAuth"], "session-ui/useAuth", false],
];

describe("foundation/session finish bridges (AB#3443)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_f, oldMod, newMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
    expect(names(newMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the moved leaf", (_f, oldMod, newMod) => {
    for (const k of names(oldMod)) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(OLD)("%s: bridge shape (marker, own leaf, directive only where the original had one)", (file, _o, _n, _e, leaf, client) => {
    const src = read(file);
    const lines = src.trim().split("\n");
    expect(src).toContain(`// @refactor-bridge AB#3443: moved to src/modules/foundation/${leaf}.`);
    expect(src).not.toMatch(/from ['"]@\/modules\/foundation\/session(-ui)?['"]/);
    for (const l of lines.filter((x) => /\bfrom\b/.test(x))) expect(l).toContain(`'@/modules/foundation/${leaf}'`);
    if (client) {
      expect(lines[0]).toBe("'use client';");
      expect(src).not.toMatch(/export \*/);
    } else {
      expect(src).not.toMatch(/use client/);
      expect(src).toContain(`export * from '@/modules/foundation/${leaf}';`);
    }
  });

  it("the moved components still import their moved siblings relatively", () => {
    const signUp = read("modules/foundation/session-ui/SignUpModal.tsx");
    expect(signUp).toContain('import SocialLoginButtons from "./SocialLoginButtons"');
    expect(signUp).toContain('import OTPVerificationInput from "./OTPVerificationInput"');
    expect(read("modules/foundation/session-ui/VerificationRecovery.tsx")).toContain(
      'import OTPVerificationInput from "./OTPVerificationInput";',
    );
  });

  it("no test mocks the old SocialLoginButtons / OTPVerificationInput paths (the moved files load the new ones)", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir)) {
        const f = path.join(dir, e);
        if (statSync(f).isDirectory()) walk(f);
        else if (/\.(ts|tsx)$/.test(e)) {
          const s = readFileSync(f, "utf8");
          if (/vi\.(do)?[mM]ock\(\s*['"]@\/components\/(SocialLoginButtons|OTPVerificationInput)['"]/.test(s)) offenders.push(f);
        }
      }
    };
    walk(path.join(SRC, "tests"));
    expect(offenders).toEqual([]);
  });

  it("no production file imports the moved leaves directly (the old-path vi.mock calls keep applying)", () => {
    // ~30 tests vi.mock the OLD paths (@/components/SignUpModal, @/hooks/useAuth, ...).
    // Those mocks replace what product code loads only while product code imports the old paths.
    // A later rewire to the new paths must move those mocks in the same PR. AB#3807 did that for chatbotAuth: support-chat's ChatApp
    // and chatbotApi.ts import it through foundation/session/doors/chatbotAuth and their tests mock the leaf (finishApiClientsBridges
    // walks them); the next test pins that exact importer list, so a new door importer must move its tests' mocks too.
    const LEAF = /@\/modules\/foundation\/session(-ui)?\/(chatbotAuth|SignUpModal|SocialLoginButtons|OTPVerificationInput|VerificationRecovery|EmailVerificationBanner|useAuth|useTokenRefresh)['"]/;
    const bridges = new Set(OLD.map(([f]) => path.join(SRC, f)));
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir)) {
        const f = path.join(dir, e);
        if (statSync(f).isDirectory()) {
          if (f !== path.join(SRC, "tests")) walk(f);
        } else if (/\.(ts|tsx)$/.test(e) && !bridges.has(f) && LEAF.test(readFileSync(f, "utf8"))) {
          offenders.push(path.relative(SRC, f));
        }
      }
    };
    walk(SRC);
    expect(offenders).toEqual([]);
  });

  it("only the AB#3807-rewired files import chatbotAuth through its door or leaf (any new importer must repoint its tests' mocks)", () => {
    const DOOR = /['"]@\/modules\/foundation\/session\/(?:doors\/)?chatbotAuth['"]/;
    const importers: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir)) {
        const f = path.join(dir, e);
        if (statSync(f).isDirectory()) {
          if (f !== path.join(SRC, "tests")) walk(f);
        } else if (/\.(ts|tsx)$/.test(e) && !/\.test\.tsx?$/.test(e) && DOOR.test(readFileSync(f, "utf8"))) {
          importers.push(path.relative(SRC, f).split(path.sep).join("/"));
        }
      }
    };
    walk(SRC);
    // (the src/api/chatbotAuth bridge, which imported the leaf, was deleted in Stage 5 D6b, AB#3995)
    expect(importers.sort()).toEqual([
      // the shared chat UI of #656 (off by default); its tests mock the chatbotAuth leaf, which the door re-exports
      "modules/b2c/assistant/AssistantPage.tsx",
      "modules/b2c/assistant/AssistantWidget.tsx",
      "modules/b2c/assistant/ChatShell.tsx",
      "modules/b2c/assistant/TicketPanel.tsx",
      "modules/b2c/assistant/useAccountReset.ts",
      "modules/b2c/assistant/useNudge.ts",
      "modules/b2c/support-chat/chatbotApi.ts",
      "modules/b2c/support-chat/components/ChatApp.tsx",
    ]);
    // self-check: the pattern sees the door and the leaf, not other session doors
    expect(DOOR.test(`from '@/modules/foundation/session/doors/chatbotAuth';`)).toBe(true);
    expect(DOOR.test(`from "@/modules/foundation/session/chatbotAuth"`)).toBe(true);
    expect(DOOR.test(`from '@/modules/foundation/session/doors/authRedirect';`)).toBe(false);
  });

  it("the front doors do not publish the moved files", () => {
    for (const fd of ["modules/foundation/session/index.ts", "modules/foundation/session-ui/index.ts"]) {
      expect(read(fd)).not.toMatch(/chatbotAuth|SignUpModal|SocialLoginButtons|OTPVerificationInput|VerificationRecovery|EmailVerificationBanner|useAuth|useTokenRefresh/);
    }
  });

  // D6b (AB#3995): the old path is deleted; the split door (what the old bridge's importers moved to) stands in for it
  it("cold import, new path first: one chatbotAuth module instance", async () => {
    vi.resetModules();
    const fresh = (await import("@/modules/foundation/session/chatbotAuth")) as Mod;
    const legacy = (await import("@/modules/foundation/session/doors/chatbotAuth")) as Mod;
    expect(legacy.default).toBe(fresh.default);
    expect(legacy.classifyQuery).toBe(fresh.classifyQuery);
  });

  it("useTokenRefresh is NOT moved (R3: it imports @/api/adminAuthApi -> admin feature code)", () => {
    expect(existsSync(path.join(SRC, "modules/foundation/session-ui/useTokenRefresh.ts"))).toBe(false);
    const src = read("hooks/useTokenRefresh.ts");
    expect(src).not.toContain("@refactor-bridge");
    expect(src).toContain("import { refreshAdminToken } from '@/api/adminAuthApi';");
    for (const dir of ["modules/foundation/session", "modules/foundation/session-ui"]) {
      // recursive: session-ui has a doors/ folder of split front doors since AB#3494
      for (const f of readdirSync(path.join(SRC, dir), { recursive: true }) as string[]) {
        if (statSync(path.join(SRC, dir, f)).isDirectory()) continue;
        expect(read(path.join(dir, f)), f).not.toMatch(/adminAuthApi|@\/app\/admin/);
      }
    }
  });

  it("cold import, legacy path first: one chatbotAuth module instance", async () => {
    vi.resetModules();
    const legacy = (await import("@/modules/foundation/session/doors/chatbotAuth")) as Mod;
    const fresh = (await import("@/modules/foundation/session/chatbotAuth")) as Mod;
    expect(legacy.default).toBe(fresh.default);
    expect(legacy.classifyQuery).toBe(fresh.classifyQuery);
  });
});
