/**
 * Stage 3 support-chat components (AB#3354): 2 "use client" components moved into src/modules/b2c/support-chat/components/:
 * - src/components/common/TicketAttachmentLink.tsx -> support-chat/components/TicketAttachmentLink.tsx
 * - src/components/chatbot/ChatbotWidget.tsx -> support-chat/components/ChatbotWidget.tsx
 * Each old path is a bridge that re-exports its own moved leaf (default + the exported props type). This test proves
 * that every old path exposes exactly the runtime export names the file had before the move, that every runtime
 * export is the very same object as the moved leaf's, that the module front door does NOT publish them (so leaf-helper
 * importers of the front door never load chatbotApi/http or the lazily loaded widget), that the untouched
 * src/components/chatbot/index.ts still hands out the same ChatbotWidget, and that each bridge file repeats the
 * moved file's directive, carries the bridge marker and points at its own leaf (not the front door).
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldChatbotIndex from "@/components/chatbot";
import * as oldChatbotWidget from "@/modules/b2c/support-chat/components/ChatbotWidget"; // the 2 component bridges were deleted in Stage 5 D6a (AB#3994): the leaf stands in
import * as oldTicketAttachmentLink from "@/modules/b2c/support-chat/components/TicketAttachmentLink";
import type { TicketAttachmentLinkProps as OldTicketAttachmentLinkProps } from "@/modules/b2c/support-chat/components/TicketAttachmentLink";
import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as supportChat from "@/modules/b2c/support-chat";
import * as movedChatbotWidget from "@/modules/b2c/support-chat/components/ChatbotWidget";
import * as movedTicketAttachmentLink from "@/modules/b2c/support-chat/components/TicketAttachmentLink";
import type { TicketAttachmentLinkProps } from "@/modules/b2c/support-chat/components/TicketAttachmentLink";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3354";
const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
// the bridge text: a bridge deleted in Stage 5 is read from git history
const bridgeText = (rel: string) => (isStage5Deleted(rel) ? stage5DeletedText(rel) : read(rel));
const CMP = pathOf("src", "components");

const ITEMS: Array<{ name: string; oldPath: string; newPath: string; oldMod: Mod; movedMod: Mod }> = [
  {
    name: "TicketAttachmentLink",
    oldPath: `${CMP}/common/TicketAttachmentLink.tsx`,
    newPath: "src/modules/b2c/support-chat/components/TicketAttachmentLink.tsx",
    oldMod: oldTicketAttachmentLink as Mod,
    movedMod: movedTicketAttachmentLink as Mod,
  },
  {
    name: "ChatbotWidget",
    oldPath: `${CMP}/chatbot/ChatbotWidget.tsx`,
    newPath: "src/modules/b2c/support-chat/components/ChatbotWidget.tsx",
    oldMod: oldChatbotWidget as Mod,
    movedMod: movedChatbotWidget as Mod,
  },
];

describe("b2c support-chat component bridges (AB#3354)", () => {
  it.each(ITEMS)("$name: the old path exports exactly what it had before the move", ({ oldMod }) => {
    expect(names(oldMod)).toEqual(["default"]);
  });

  it.each(ITEMS)("$name: old default === moved leaf default", ({ oldMod, movedMod }) => {
    expect(typeof oldMod.default).toBe("function");
    expect(oldMod.default).toBe(movedMod.default);
  });

  it("the front door does not publish the client components (leaf-helper importers stay light)", () => {
    expect(supportChat as Mod).not.toHaveProperty("TicketAttachmentLink");
    expect(supportChat as Mod).not.toHaveProperty("ChatbotWidget");
    expect(read("src/modules/b2c/support-chat/index.ts")).not.toMatch(/components\/(TicketAttachmentLink|ChatbotWidget)/);
  });

  it("components/chatbot/index.ts (not moved) still exports the same ChatbotWidget", () => {
    expect(names(oldChatbotIndex as Mod)).toEqual(["ChatbotWidget"]);
    expect((oldChatbotIndex as Mod).ChatbotWidget).toBe(movedChatbotWidget.default);
  });

  it.each(ITEMS)("$name: bridge file repeats the directive, has the marker and re-exports only its own leaf", ({ oldPath, newPath }) => {
    const moved = read(newPath);
    const bridge = bridgeText(oldPath);
    const leaf = "@/modules/b2c/support-chat/components/" + newPath.split("/").pop()!.replace(/\.tsx$/, "");
    const lines = bridge.trim().split("\n");
    const directive = moved.split("\n")[0];
    expect(directive).toMatch(/^["']use client["'];$/);
    expect(lines[0]).toBe(directive);
    expect(lines[1]).toBe(`// @refactor-bridge ${AB}: moved to ${newPath} - delete in Stage 5`);
    expect(lines.slice(2).every((l) => l.startsWith("export ") && l.includes(`from '${leaf}';`))).toBe(true);
    expect(bridge).toContain(`export { default } from '${leaf}';`);
    expect(bridge).not.toMatch(/export \*/);
    expect(bridge).not.toMatch(/from ['"]@\/modules\/b2c\/support-chat['"]/);
  });

  it("TicketAttachmentLink bridge also re-exports the props type", () => {
    expect(bridgeText(`${CMP}/common/TicketAttachmentLink.tsx`)).toContain(
      "export type { TicketAttachmentLinkProps } from '@/modules/b2c/support-chat/components/TicketAttachmentLink';",
    );
    expectTypeOf<OldTicketAttachmentLinkProps>().toEqualTypeOf<TicketAttachmentLinkProps>();
  });

  it("moved ChatbotWidget loads ChatApp through next/dynamic (AB#3825: its moved sibling, relatively; same module as the old bridge)", () => {
    expect(read("src/modules/b2c/support-chat/components/ChatbotWidget.tsx")).toContain(
      "const ChatApp = dynamic(() => import('./ChatApp'), {",
    );
  });
});
