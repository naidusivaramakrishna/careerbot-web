/**
 * Stage 3 move P2a-7a (AB#3052): src/lib/chatbotVisibility.ts,
 * src/lib/resolveTopicTarget.ts and src/lib/ticketCategories.ts moved to
 * src/modules/b2c/support-chat/. Each old path is a bridge that re-exports the
 * moved file. This test proves that every old path exposes exactly the runtime
 * export names the file had before the move (printed on the base tree with
 * esbuild's metafile), with the very same values (same identity) as the module
 * front door. Delete together with the bridges in Stage 5.
 */
import { describe, expect, it } from "vitest";

import * as oldChatbotVisibility from "@/modules/b2c/support-chat/chatbotVisibility";
import * as oldResolveTopicTarget from "@/modules/b2c/support-chat/resolveTopicTarget";
import * as oldTicketCategories from "@/modules/b2c/support-chat/ticketCategories";

import * as supportChat from "@/modules/b2c/support-chat";

type Mod = Record<string, unknown>;

const OLD: Array<[string, Mod, string[]]> = [
  ["lib/chatbotVisibility", oldChatbotVisibility as Mod, ["isChatbotAllowedOnPage"]],
  ["lib/resolveTopicTarget", oldResolveTopicTarget as Mod, ["resolveTopicTarget"]],
  [
    "lib/ticketCategories",
    oldTicketCategories as Mod,
    [
      "CANCELLABLE_TICKET_STATUSES", "FEATURE_ISSUE_TYPES", "MAX_TICKET_ATTACHMENTS", "MAX_TICKET_ATTACHMENT_BYTES",
      "MAX_TICKET_QA_CHARS", "MAX_TICKET_SUBJECT_CHARS", "TICKET_CATEGORIES", "TICKET_CONTEXT_PARAM", "TICKET_STATUS_META",
      "clearTicketContext", "formatFeatureLabel", "readTicketContext", "stashTicketContext",
    ],
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c support-chat bridges (AB#3052)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBe((supportChat as Mod)[k]);
    }
  });

  it("the front door exposes exactly the moved files' exports", () => {
    // + the 13 FeatureIcons icon components: batch 5 (AB#3350); the old-path bridge was deleted in Stage 5 D1b (AB#3960)
    const featureIcons = [
      "AccountOrganizationIcon", "BrowserExtensionIcon", "ChatbotIcon", "CoverLetterIcon", "JobMatchIcon", "JobSearchIcon", "LoginIcon",
      "MockInterviewIcon", "MockTestIcon", "PaymentBillingIcon", "ResumeBuilderIcon", "ResumeEnhancerIcon", "ResumeParserIcon",
    ];
    expect(names(supportChat as Mod)).toEqual([...OLD.flatMap(([, , e]) => e), ...featureIcons].sort());
  });
});
