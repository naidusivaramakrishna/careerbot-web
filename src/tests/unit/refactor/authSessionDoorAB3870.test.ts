/**
 * Stage 3 web last folders, part C (AB#3870; the owner lifted the hold on 2026-11-27): the signIn / signOut composition root.
 * - src/lib/sessionCleanupRegistrations.ts (the composition root: it imports b2c jobs and the college session) stays where it is
 *   (owner standing rule 2026-11-04: a file that imports feature code stays and moves later with its feature). A new module
 *   foundation/session-root is its module-side anchor: index.ts is only `import '@/lib/sessionCleanupRegistrations'`. It is NOT finished on
 *   purpose (no module zone may import both b2c and college code), so that one legacy import is pinned below (shrink only).
 * - New door src/modules/foundation/auth/doors/sessionAuth.ts: imports foundation/session-root FIRST (side effect), then re-exports
 *   signIn / signOut and the four other auth calls the session-ui importers take, from the auth leaf. session-ui's OTPVerificationInput,
 *   SignUpModal and useAuth import it instead of @/api/authApi, so foundation/session-ui reaches 0 findings.
 * - src/api/recruiterAuthApiMain.ts and src/types/recruiterAuthTypes.ts moved to src/modules/b2c/recruiter-legacy/api/ (bridges at the old
 *   paths; only the API file's two import lines changed), so b2c/recruiter-legacy reaches 0 findings.
 * Proves: (1) the door and the bridge hand out the very same functions; (2) a cold import of the door alone wires every cleanup slot, and
 * its signOut / signIn really clear the college session, the shared job lists and the resume nav memory (the bare leaf fails closed); (3)
 * the registrations run exactly once whichever paths load; (4) only the bridge and the door hand out signIn / signOut, each with the
 * registrations import first; (5) byte identity of the moved files (and the unchanged registrations) and the exact bridge texts; (6) the
 * finished / pinned legacy imports; (7) no test that reaches a rewired session-ui file relies on an @/api/authApi mock alone (with a revert
 * proof), and no test that reaches the door mocks the auth leaf (the door's named re-exports would need all six names on such a mock).
 * Delete together with the bridges in Stage 5.
 */
// vitest-affected-by: scripts/boundaries/finished-modules.json
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SRC, factsOf, resolveSpec, walkTest } from "./mockWalkAB3690";

import * as oAuthApi from "@/modules/foundation/auth/authApi"; // the @/api/authApi bridge was deleted in Stage 5 K-auth-2 (AB#4003): the leaf it re-exported stands in
import * as dSessionAuth from "@/modules/foundation/auth/doors/sessionAuth";
import * as dAuthApi from "@/modules/foundation/auth/doors/authApi";
import * as dIsAuthenticated from "@/modules/foundation/auth/doors/isAuthenticated";
import * as fAuth from "@/modules/foundation/auth";
import * as nRecruiter from "@/modules/b2c/recruiter-legacy/api/recruiterAuthApiMain";
import * as fRecruiter from "@/modules/b2c/recruiter-legacy";
import * as oHttp from "@/modules/foundation/http/http"; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as dHttp from "@/modules/foundation/http/doors/http";
import type * as NewRecruiterTypes from "@/modules/b2c/recruiter-legacy/api/recruiterAuthTypes";
import type * as FrontRecruiterTypes from "@/modules/b2c/recruiter-legacy";
import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";
// web Stage 5 K-auth (AB#4003): the registrations file's two import specifiers changed; its pin reads it with the Stage 5 rows put back
import { readFileSync as readUndone } from "./stage5Undo";

type Mod = Record<string, unknown>;
const abs = (p: string) => join(SRC, p);
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const read = (p: string) => readFileSync(abs(p), "utf8");
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((e) => {
    const f = join(dir, e);
    return statSync(f).isDirectory() ? walk(f) : [f];
  });

const DOOR = "modules/foundation/auth/doors/sessionAuth.ts";
const DOOR_SPEC = "@/modules/foundation/auth/doors/sessionAuth";
const LEAF = "modules/foundation/auth/authApi.ts";
const ROOT_INDEX = "modules/foundation/session-root/index.ts";
const REGISTRATIONS = "lib/sessionCleanupRegistrations.ts";
const DOOR_NAMES = ["isAuthenticated", "resendVerificationEmail", "signIn", "signOut", "signUp", "verifyEmail"];
const SUI = "modules/foundation/session-ui/";
const REWIRED = [`${SUI}OTPVerificationInput.tsx`, `${SUI}SignUpModal.tsx`, `${SUI}useAuth.ts`];
// old path built from parts, so text scans of other guards never read this file's probe strings as a real mock
const OLD_AUTH = ["@", "api", "authApi"].join("/");
// web Stage 5 B-final: the registrations file's header said it is imported by the (deleted) old auth bridge; that sentence now names
// foundation/session-root. Comment text only: the pin puts the base sentence back first. [text now, text at base]
const REGISTRATIONS_COMMENT: [string, string] = [
  " * WEB_SESSION_ADAPTER_DESIGN.md 2.6). Imported for its side effect by\n * foundation/session-root, which the sessionAuth door and useTokenRefresh load\n * first, so these registrations exist before signIn/signOut can\n",
  ` * WEB_SESSION_ADAPTER_DESIGN.md 2.6). Imported for its side effect by the\n * ${OLD_AUTH} bridge, so these registrations exist before signIn/signOut can\n`,
];

const sourceOf = (file: string) =>
  ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const specOf = (n: ts.Statement): string | null =>
  (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)
    ? n.moduleSpecifier.text : null;
const isSideEffectImport = (n: ts.Statement) => ts.isImportDeclaration(n) && !n.importClause;
// every module specifier a file names in an import / export-from declaration, import() or require(), type-only ones included
const allImportSpecs = (file: string): string[] => {
  const out: string[] = [];
  const visit = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) {
      out.push(n.moduleSpecifier.text);
    } else if (ts.isCallExpression(n) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])
      && (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === "require"))) {
      out.push(n.arguments[0].text);
    } else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteralLike(n.argument.literal)) {
      out.push(n.argument.literal.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sourceOf(file));
  return out;
};
const productFiles = () =>
  walk(SRC).filter((f) => /\.[cm]?[jt]sx?$/.test(f) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(f) && !rel(f).startsWith("tests/"));
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f) && !rel(f).startsWith("tests/e2e/"));

// legacy imports (an "@/" path outside src/modules, or a relative path that leaves src/modules) of every file in a module
const legacyIn = (mod: string): string[] =>
  walk(abs(`modules/${mod}`)).filter((f) => /\.(ts|tsx)$/.test(f))
    .flatMap((f) => [...new Set(allImportSpecs(f).filter((s) => {
      if (s.startsWith("@/")) return !s.startsWith("@/modules/");
      if (s.startsWith(".")) return !(resolveSpec(f, s) ?? abs("modules/")).startsWith(abs("modules") + sep);
      return false;
    }))].map((s) => `${rel(f).slice(`modules/${mod}/`.length)}|${s}`))
    .sort();

const originalLocation = window.location;
const stubBrowser = () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true } as Response);
  Object.defineProperty(window, "location", { configurable: true, writable: true, value: { href: "" } });
  sessionStorage.clear();
  localStorage.clear();
};
const COLLEGE_SESSION = JSON.stringify({ access_token: "token-of-account-A", institution_id: "lbrce", membership_id: "m-a", role: "cpo",
  token_type: "bearer" });

describe("AB#3870 signIn / signOut door: one object per name", () => {
  it("the door hands out exactly its six names, each the very function of the auth leaf (what the deleted @/api/authApi bridge handed out)", () => {
    expect(names(dSessionAuth as Mod)).toEqual(DOOR_NAMES);
    for (const k of DOOR_NAMES) expect(Object.is((dSessionAuth as Mod)[k], (oAuthApi as Mod)[k]), k).toBe(true);
    expect(typeof dSessionAuth.signIn).toBe("function");
    expect(typeof dSessionAuth.signOut).toBe("function");
  });

  it("the recruiter API client is one object at the old path, the leaf and the module front door; one HTTP client", () => {
    // the old-path bridge was deleted in Stage 5 D6b (AB#3995): the leaf stands in
    expect(names(nRecruiter as Mod)).toEqual(["recruiterAuthApi"]);
    expect(Object.is(fRecruiter.recruiterAuthApi, nRecruiter.recruiterAuthApi)).toBe(true);
    expect(names(fRecruiter as Mod)).toEqual(["recruiterAuthApi"]);
    expect(Object.is(dHttp.httpClient, oHttp.httpClient)).toBe(true);
  });

  it("the recruiter auth types are the same types at the leaf and the front door (compile-time check, tsc)", () => {
    const a: FrontRecruiterTypes.RecruiterAuthResponse = {} as NewRecruiterTypes.RecruiterAuthResponse;
    const b: NewRecruiterTypes.RecruiterSignupData = {} as FrontRecruiterTypes.RecruiterSignupData;
    const c: FrontRecruiterTypes.RecruiterLoginData = {} as NewRecruiterTypes.RecruiterLoginData;
    const d: FrontRecruiterTypes.FormErrors = {} as NewRecruiterTypes.FormErrors;
    expect([a, b, c, d].length).toBe(4);
  });
});

describe("AB#3870 signIn / signOut door: the registrations come with it (cold module graph)", () => {
  beforeEach(() => {
    vi.resetModules();
    stubBrowser();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
    vi.resetModules();
  });

  it("importing only the door wires all three cleanup slots, exactly as the bridge does", async () => {
    await import("@/modules/foundation/auth/doors/sessionAuth");
    const reg = await import("@/modules/foundation/session");
    expect(reg.registeredSessionCleanups(reg.SESSION_CLEANUP_SLOTS.signInBeforeAccountChanged)).toEqual(["college:institution-session"]);
    expect(reg.registeredSessionCleanups(reg.SESSION_CLEANUP_SLOTS.signOutAfterPendingVerification)).toEqual(["jobs:unscoped-job-tracking"]);
    expect(reg.registeredSessionCleanups(reg.SESSION_CLEANUP_SLOTS.signOutBeforeAccountChanged)).toEqual(["college:institution-session"]);
  });

  it("signOut from a cold door clears the college session, the shared job lists and the resume nav memory", async () => {
    const door = await import("@/modules/foundation/auth/doors/sessionAuth");
    sessionStorage.setItem("careerbot_institution_session", COLLEGE_SESSION);
    localStorage.setItem("savedJobs", JSON.stringify([{ id: "job-of-account-A" }]));
    localStorage.setItem("appliedJobs", JSON.stringify([{ id: "job-of-account-A" }]));
    sessionStorage.setItem("last_ats_path", "/atslogin/report?resume_id=account-A-resume");
    sessionStorage.setItem("last_resume_path", "/builder/creation/account-A-resume");
    await door.signOut();
    expect(sessionStorage.getItem("careerbot_institution_session")).toBeNull();
    expect(localStorage.getItem("savedJobs")).toBeNull();
    expect(localStorage.getItem("appliedJobs")).toBeNull();
    expect(sessionStorage.getItem("last_ats_path")).toBeNull();
    expect(sessionStorage.getItem("last_resume_path")).toBeNull();
    expect(window.location.href).toBe("/");
  });

  it("signIn from a cold door drops the previous account's college session", async () => {
    const door = await import("@/modules/foundation/auth/doors/sessionAuth");
    const http = await import("@/modules/foundation/http");
    vi.spyOn(http.httpClient, "post").mockResolvedValue({ data: { access_token: "a", refresh_token: "r", token_type: "bearer" } } as never);
    sessionStorage.setItem("careerbot_institution_session", COLLEGE_SESSION);
    await door.signIn({ email: "b@example.com", password: "pw" });
    expect(http.httpClient.post).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("careerbot_institution_session")).toBeNull();
  });

  it("control: the bare auth leaf without the door or the bridge fails closed on signOut (the door's side effect is what wires it)", async () => {
    const leaf = await import("@/modules/foundation/auth/authApi");
    sessionStorage.setItem("careerbot_institution_session", COLLEGE_SESSION);
    await expect(leaf.signOut()).rejects.toThrow(/no cleanup registered/);
    expect(window.location.href).toBe("");
  });

  // K-auth-2 (AB#4003): the deleted @/api/authApi bridge's place is taken by useTokenRefresh, the every-route path that now imports
  // foundation/session-root itself
  it("the registrations run exactly once whichever paths load them (door, useTokenRefresh, registrations file, session-root)", async () => {
    const calls: string[] = [];
    vi.doMock("@/modules/foundation/session", async (importOriginal) => {
      const actual = await importOriginal<typeof import("@/modules/foundation/session")>();
      return {
        ...actual,
        registerSessionCleanup: (...a: Parameters<typeof actual.registerSessionCleanup>) => {
          calls.push(`${a[0]}|${a[1]}`);
          actual.registerSessionCleanup(...a);
        },
      };
    });
    try {
      await import("@/modules/foundation/auth/doors/sessionAuth");
      await import("@/hooks/useTokenRefresh");
      await import("@/lib/sessionCleanupRegistrations");
      await import("@/modules/foundation/session-root");
      expect(calls).toEqual([
        "signIn:beforeAccountChanged|college:institution-session",
        "signOut:afterPendingVerification|jobs:unscoped-job-tracking",
        "signOut:beforeAccountChanged|college:institution-session",
      ]);
    } finally {
      vi.doUnmock("@/modules/foundation/session");
    }
  });
});

describe("AB#3870 signIn / signOut door: structure", () => {
  it("the door imports foundation/session-root FIRST (side effect), then re-exports the six names from the auth leaf only", () => {
    const st = sourceOf(abs(DOOR)).statements;
    expect(st.length).toBe(2);
    expect(isSideEffectImport(st[0]) && specOf(st[0])).toBe("@/modules/foundation/session-root");
    const ex = st[1];
    expect(ts.isExportDeclaration(ex) && specOf(ex)).toBe("../authApi");
    const clause = (ex as ts.ExportDeclaration).exportClause;
    expect(clause && ts.isNamedExports(clause) && clause.elements.map((e) => e.name.text).sort()).toEqual(DOOR_NAMES);
  });

  it("the session-root front door is only the side-effect import of the unchanged registrations file; the deleted bridge imported it first", () => {
    const st = sourceOf(abs(ROOT_INDEX)).statements;
    expect(st.length).toBe(1);
    expect(isSideEffectImport(st[0]) && specOf(st[0])).toBe("@/lib/sessionCleanupRegistrations");
    const bridge = stage5DeletedText(pathOf("src", "api", "authApi.ts")); // deleted in Stage 5 K-auth-2 (AB#4003): its text from git history
    expect(bridge.indexOf("import '@/lib/sessionCleanupRegistrations';")).toBeGreaterThan(-1);
    expect(bridge.indexOf("import '@/lib/sessionCleanupRegistrations';")).toBeLessThan(bridge.indexOf("export * from"));
  });

  // K-auth-2 (AB#4003) deleted the @/api/authApi bridge, the other file that handed them out and imported the registrations file
  it("only the sessionAuth door hands out signIn / signOut, with the registrations import first", () => {
    const leaf = abs(LEAF);
    const handsOut = (f: string) => sourceOf(f).statements.some((n) => ts.isExportDeclaration(n) && !n.isTypeOnly && specOf(n) !== null
      && resolveSpec(f, specOf(n) as string) === leaf
      && (!n.exportClause || (ts.isNamedExports(n.exportClause) && n.exportClause.elements.some((e) => ["signIn", "signOut"].includes(e.name.text)))));
    const outs = productFiles().filter((f) => f !== leaf && handsOut(f)).map(rel).sort();
    expect(outs).toEqual([DOOR]);
    const registrationPaths = [abs("lib/sessionCleanupRegistrations.ts"), abs(ROOT_INDEX)];
    for (const f of outs) {
      const first = sourceOf(abs(f)).statements[0];
      expect(isSideEffectImport(first) && registrationPaths.includes(resolveSpec(abs(f), specOf(first) as string) as string), f).toBe(true);
    }
    // nothing imports the registrations file except the session-root front door
    const regLeaf = abs(REGISTRATIONS);
    const importers = productFiles().filter((f) => f !== regLeaf && factsOf(f, readFileSync(f, "utf8")).loads
      .some((s) => resolveSpec(f, s) === regLeaf)).map(rel).sort();
    expect(importers).toEqual([ROOT_INDEX]);
  });

  it("at runtime, of the foundation/auth entry points only the sessionAuth door exposes signIn / signOut (and the leaf that defines them)", () => {
    for (const m of [fAuth, dAuthApi, dIsAuthenticated] as Mod[]) {
      expect("signIn" in m).toBe(false);
      expect("signOut" in m).toBe(false);
    }
    expect(typeof (dSessionAuth as Mod).signOut).toBe("function");
    expect(typeof (oAuthApi as Mod).signOut).toBe("function");
  });
});

describe("AB#3870: byte identity of the moved files and the exact bridges", () => {
  it("the registrations file is unchanged; the moved recruiter auth types are their base blob; the recruiter API changed only its two import lines", () => {
    const registrations = readUndone(abs(REGISTRATIONS), "utf8");
    expect(registrations.split(REGISTRATIONS_COMMENT[0]).length - 1).toBe(1);
    expect(sha(registrations.replace(REGISTRATIONS_COMMENT[0], REGISTRATIONS_COMMENT[1]))).toBe("b0b5e2471281883e14f60e82cde1f228b12bc2f5ee2ba9403ed911937afbaa1f"); // gitleaks:allow (sha256 file pin, not a secret)
    expect(sha(read("modules/b2c/recruiter-legacy/api/recruiterAuthTypes.ts"))).toBe("f397626bcf3c3979c268688db5f85f20a99de75416d6b33a08a20d21235ed951"); // gitleaks:allow (sha256 file pin, not a secret)
    let api = read("modules/b2c/recruiter-legacy/api/recruiterAuthApiMain.ts");
    for (const [now, then] of [
      ["import { httpClient } from '@/modules/foundation/http/doors/http';", ["import { httpClient } from '@", "lib", "http';"].join("/")],
      ["} from './recruiterAuthTypes';", "} from '../types/recruiterAuthTypes';"],
    ]) {
      expect(api.split(now).length - 1, now).toBe(1);
      api = api.replace(now, then);
    }
    expect(sha(api)).toBe("e79c5ff8b151e375655b393a5c6172a953511e553822692bd87cb713cab5a205"); // gitleaks:allow (sha256 file pin, not a secret)
  });

  it("the recruiter old paths are the exact export-* bridges; the module's own modal imports the leaf relatively", () => {
    expect(stage5DeletedText(pathOf("src", "api", "recruiterAuthApiMain.ts"))).toBe(
      "// @refactor-bridge AB#3870: moved to src/modules/b2c/recruiter-legacy/api/recruiterAuthApiMain.ts - delete in Stage 5\n" +
        "export * from '@/modules/b2c/recruiter-legacy/api/recruiterAuthApiMain';\n",
    );
    // the types bridge (src/types/recruiterAuthTypes.ts) was deleted in Stage 5 D1c (AB#3964; 0 importers)
    expect(isStage5Deleted(pathOf("src", "types", "recruiterAuthTypes.ts"))).toBe(true);
    expect(allImportSpecs(abs("modules/b2c/recruiter-legacy/candidates/_components/ScheduleInterviewModal.tsx")))
      .toContain("../../api/recruiterAuthApiMain");
  });

  it("useAuth is its base blob with only the auth import specifier changed (OTP and SignUpModal: finalPassABridges.test.ts LATER_PAIRS)", () => {
    const text = read(`${SUI}useAuth.ts`);
    expect(text.split(`'${DOOR_SPEC}'`).length - 1).toBe(1);
    expect(sha(text.replace(`'${DOOR_SPEC}'`, `'${OLD_AUTH}'`))).toBe("dcfba0b471e9926846d3a7f2a425ac76e4b8e95513ecba8ac271807c6e777ab8"); // gitleaks:allow (sha256 file pin, not a secret)
  });

  it("each rewired session-ui file names the door instead of the old path, and no other auth path for these calls", () => {
    for (const f of REWIRED) {
      const specs = allImportSpecs(abs(f));
      expect(specs, f).toContain(DOOR_SPEC);
      expect(specs, f).not.toContain(OLD_AUTH);
      expect(specs.filter((s) => s.includes("foundation/auth")), f).toEqual([DOOR_SPEC]);
    }
  });
});

describe("AB#3870: finished modules and the pinned composition-root imports", () => {
  it.each(["foundation/session-ui", "b2c/recruiter-legacy"])("src/modules/%s has no legacy import, is finished and has an index.ts", (mod) => {
    expect(legacyIn(mod)).toEqual([]);
    const finished = JSON.parse(readFileSync(join(SRC, "..", "scripts/boundaries/finished-modules.json"), "utf8")).finished as string[];
    expect(finished).toContain(`src/modules/${mod}`);
    expect(["index.ts", "index.tsx"].some((f) => existsSync(abs(`modules/${mod}/${f}`)))).toBe(true);
  });

  it("foundation/session-root keeps exactly its one legacy import, the composition root (shrink only), and is not on the finished list", () => {
    expect(legacyIn("foundation/session-root")).toEqual(["index.ts|@/lib/sessionCleanupRegistrations"]);
    const finished = JSON.parse(readFileSync(join(SRC, "..", "scripts/boundaries/finished-modules.json"), "utf8")).finished as string[];
    expect(finished).not.toContain("src/modules/foundation/session-root");
  });
});

// ---- test mocks: a test that reaches a rewired session-ui file must mock the door when it mocks the old path (the old-path mock alone
// would no longer replace what the file loads). Repointed: four tests swapped the old-path mock for the door; the OAuth success test keeps
// the old-path mock for OAuthSuccessPage and mocks the door too.
const DOOR_FILE = abs(DOOR);
const OLD_FILE = abs(pathOf("api", "authApi.ts")); // deleted in Stage 5 K-auth-2 (AB#4003): built from parts (old-path gate G2)
const offendersIn = (testFile: string, text: string): string[] => {
  const w = walkTest(testFile, text);
  const hit = REWIRED.filter((f) => w.reached.has(abs(f)));
  if (!hit.length) return [];
  return [
    ...(w.mocked.has(OLD_FILE) && !w.mocked.has(DOOR_FILE) ? hit.map((f) => `${rel(testFile)} mocks ${OLD_AUTH} only but reaches ${f}`) : []),
    ...(w.computed ? hit.map((f) => `${rel(testFile)} has a computed vi.mock id and reaches ${f}`) : []),
  ];
};
const T = "tests/unit/";
const DOOR_MOCKERS = [`${T}components/CollegeJoinRealModalFlow.test.tsx`, `${T}features/auth/AuthModal.test.tsx`,
  `${T}features/auth/AuthModalSignInOnly.test.tsx`, `${T}features/auth/OAuthSuccessPendingVerification.test.tsx`, `${T}hooks/useAuth.test.tsx`];

describe("AB#3870: test mocks follow the door", () => {
  it("no test that reaches a rewired session-ui file mocks the old path without the door", () => {
    const offenders = testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  }, 120_000);

  it("no test that reaches the door mocks the auth leaf (the door's named re-exports would throw on a mock missing one of its six names)", () => {
    const leaf = abs(LEAF);
    const hits = testFiles().filter((f) => {
      const w = walkTest(f, readFileSync(f, "utf8"));
      return w.reached.has(DOOR_FILE) && w.mocked.has(leaf);
    }).map(rel);
    expect(hits).toEqual([]);
  }, 120_000);

  it.each(DOOR_MOCKERS)("%s mocks the door (full mock, so the registrations are not loaded, as with the old full mock)", (file) => {
    const w = walkTest(abs(file), read(file));
    expect(w.mocked.has(DOOR_FILE)).toBe(true);
    expect(w.full.has(DOOR_FILE)).toBe(true);
  });

  it("revert proof: an old-path-only mock that reaches a rewired file is reported; the door mock clears it", () => {
    const fake = join(SRC, "tests/unit/synthetic.test.ts");
    const use = `import { useAuth } from "@/${SUI}useAuth";`;
    expect(offendersIn(fake, `vi.mock("${OLD_AUTH}", () => ({}));\n${use}`))
      .toEqual([`tests/unit/synthetic.test.ts mocks ${OLD_AUTH} only but reaches ${SUI}useAuth.ts`]);
    expect(offendersIn(fake, `vi.mock("${OLD_AUTH}", () => ({}));\nvi.mock("${DOOR_SPEC}", () => ({}));\n${use}`)).toEqual([]);
    expect(offendersIn(fake, `const id = "${OLD_AUTH}";\nvi.mock(id, () => ({}));\n${use}`))
      .toEqual([`tests/unit/synthetic.test.ts has a computed vi.mock id and reaches ${SUI}useAuth.ts`]);
  });
});
