/**
 * Stage 3 finish b2c/support-chat (AB#3440): pure moves into src/modules/b2c/support-chat/ (owner 2026-11-19 "2 yes"):
 * - src/api/chatbotApi.ts -> support-chat/chatbotApi.ts (support chat + ticket API client; the session HTTP client
 *   @/lib/http and @/api/authApi it uses stay where they are; AB#3807 later pointed its chatbotAuth import at the
 *   foundation/session/doors/chatbotAuth door)
 * - src/app/(ai)/chatbot/_components/ChatApp.tsx + ChatApp.css -> support-chat/components/ (the chatbot UI)
 * Each old .ts/.tsx path is a bridge to its own moved leaf. This test proves that every old path exposes exactly the
 * runtime export names it had before the move, that every runtime export (incl. the chatbotApi default object) is the
 * very same object as the moved leaf's, that the bridges keep the directive / marker / named re-exports, that the
 * moved ChatApp still loads the same FeatureIcons module and its own CSS file, and that the module front door does not
 * publish them (leaf-helper importers such as ClientLayout must not eagerly load chatbotApi/http or ChatApp).
 * Delete together with the bridges in Stage 5.
 */
import { existsSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldChatbotApi from "@/api/chatbotApi";
import type { SupportTicket as OldSupportTicket, ChatSessionSummary as OldChatSessionSummary } from "@/api/chatbotApi";
import * as oldChatApp from "@/app/(ai)/chatbot/_components/ChatApp";
import type { Message as OldMessage, ChatSession as OldChatSession } from "@/app/(ai)/chatbot/_components/ChatApp";
import * as oldFeatureIcons from "@/app/(ai)/chatbot/_components/FeatureIcons";

import * as supportChat from "@/modules/b2c/support-chat";
import * as movedChatbotApi from "@/modules/b2c/support-chat/chatbotApi";
import type { SupportTicket, ChatSessionSummary } from "@/modules/b2c/support-chat/chatbotApi";
import * as movedChatApp from "@/modules/b2c/support-chat/components/ChatApp";
import type { Message, ChatSession } from "@/modules/b2c/support-chat/components/ChatApp";
import * as movedFeatureIcons from "@/modules/b2c/support-chat/components/FeatureIcons";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3440";
const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

// Runtime export names of the files before the move (base f0b95382).
const CHATBOT_API_NAMES = [
  "cancelTicket",
  "createChatSession",
  "default",
  "deleteChatSession",
  "escalateToSupport",
  "getBillingSummary",
  "getChatSession",
  "getChatSessionHistory",
  "getFeatureCosts",
  "getInvoiceDetails",
  "getInvoices",
  "getSupportTickets",
  "getTicketAttachmentUrl",
  "getTicketDetails",
  "openOrDownloadTicketAttachment",
  "sendChatMessage",
  "sendSessionMessage",
  "sendTicketOtp",
  "uploadTicketAttachment",
  "verifyTicketOtp",
];
const CHAT_APP_NAMES = ["CHAT_SESSIONS_STORAGE_KEY", "capSessionsPerOwner", "default", "getActionLink", "saveSessionToStorage"];

describe("b2c support-chat finish bridges (AB#3440)", () => {
  it("chatbotApi: old path exports exactly the names it had, each the same object as the moved leaf", () => {
    expect(names(oldChatbotApi as Mod)).toEqual(CHATBOT_API_NAMES);
    expect(names(movedChatbotApi as Mod)).toEqual(CHATBOT_API_NAMES);
    for (const n of CHATBOT_API_NAMES) expect((oldChatbotApi as Mod)[n]).toBe((movedChatbotApi as Mod)[n]);
    expect(typeof oldChatbotApi.default).toBe("object");
    expectTypeOf<OldSupportTicket>().toEqualTypeOf<SupportTicket>();
    expectTypeOf<OldChatSessionSummary>().toEqualTypeOf<ChatSessionSummary>();
  });

  it("ChatApp: old path exports exactly the names it had, each the same object as the moved leaf", () => {
    expect(names(oldChatApp as Mod)).toEqual(CHAT_APP_NAMES);
    expect(names(movedChatApp as Mod)).toEqual(CHAT_APP_NAMES);
    for (const n of CHAT_APP_NAMES) expect((oldChatApp as Mod)[n]).toBe((movedChatApp as Mod)[n]);
    expect(typeof oldChatApp.default).toBe("function");
    expect(oldChatApp.CHAT_SESSIONS_STORAGE_KEY).toBe("saved_chat_sessions");
    expectTypeOf<OldMessage>().toEqualTypeOf<Message>();
    expectTypeOf<OldChatSession>().toEqualTypeOf<ChatSession>();
  });

  it("chatbotApi bridge: marker, export * + default from its own leaf only", () => {
    const lines = read("src/api/chatbotApi.ts").trim().split("\n");
    expect(lines).toEqual([
      `// @refactor-bridge ${AB}: moved to src/modules/b2c/support-chat/chatbotApi.ts - delete in Stage 5`,
      "export * from '@/modules/b2c/support-chat/chatbotApi';",
      "export { default } from '@/modules/b2c/support-chat/chatbotApi';",
    ]);
  });

  it("ChatApp bridge: repeats 'use client', marker, named re-exports from its own leaf, no export *", () => {
    const leaf = "@/modules/b2c/support-chat/components/ChatApp";
    const bridge = read("src/app/(ai)/chatbot/_components/ChatApp.tsx");
    const lines = bridge.trim().split("\n");
    expect(read("src/modules/b2c/support-chat/components/ChatApp.tsx").split("\n")[0]).toBe("'use client';");
    expect(lines[0]).toBe("'use client';");
    expect(lines[1]).toBe(`// @refactor-bridge ${AB}: moved to src/modules/b2c/support-chat/components/ChatApp.tsx - delete in Stage 5`);
    expect(lines.slice(2).every((l) => l.startsWith("export ") && l.endsWith(`from '${leaf}';`))).toBe(true);
    expect(bridge).not.toMatch(/export \*/);
    expect(bridge).toContain(`export type { Message, ChatSession } from '${leaf}';`);
  });

  it("moved ChatApp keeps its relative imports: own CSS moved with it, FeatureIcons is the same module as before", () => {
    const src = read("src/modules/b2c/support-chat/components/ChatApp.tsx");
    expect(src).toContain("import './ChatApp.css';");
    expect(src).toContain("} from './FeatureIcons';");
    expect(existsSync(join(ROOT, "src/modules/b2c/support-chat/components/ChatApp.css"))).toBe(true);
    expect(existsSync(join(ROOT, "src/app/(ai)/chatbot/_components/ChatApp.css"))).toBe(false);
    const iconNames = names(movedFeatureIcons as Mod);
    expect(names(oldFeatureIcons as Mod)).toEqual(iconNames);
    for (const n of iconNames) expect((oldFeatureIcons as Mod)[n]).toBe((movedFeatureIcons as Mod)[n]);
  });

  it("the front door does not publish chatbotApi or ChatApp (leaf-helper importers stay light)", () => {
    for (const n of ["sendChatMessage", "escalateToSupport", "getActionLink", "saveSessionToStorage", "CHAT_SESSIONS_STORAGE_KEY"]) {
      expect(supportChat as Mod).not.toHaveProperty(n);
    }
    const front = read("src/modules/b2c/support-chat/index.ts");
    expect(front).not.toMatch(/from ['"]\.\/(chatbotApi|components\/ChatApp)['"]/);
  });

  it("importers keep the old paths, except the support-chat API client imports rewired by AB#3807 and ChatbotWidget (AB#3825)", () => {
    // AB#3825: ChatbotWidget sits beside the moved ChatApp and loads it relatively (no test mocks the old ChatApp path)
    expect(read("src/modules/b2c/support-chat/components/ChatbotWidget.tsx")).toContain(
      "const ChatApp = dynamic(() => import('./ChatApp'), {",
    );
    expect(read("src/app/(ai)/chatbot/page.tsx")).toContain("import ChatApp from './_components/ChatApp';");
    // AB#3807: the moved ChatApp imports the moved client relatively (its old-path test mocks were repointed to the leaf)
    expect(read("src/modules/b2c/support-chat/components/ChatApp.tsx")).toContain("} from '../chatbotApi';");
  });
});
