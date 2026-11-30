/**
 * Stage 3 move b2c/notifications (AB#3298): src/api/notificationsApi.ts,
 * src/hooks/useNotificationStream.ts, src/hooks/useNotificationsList.ts,
 * src/hooks/useUnreadNotificationsCount.ts and src/lib/notificationRoute.ts moved
 * to src/modules/b2c/notifications/. Each old path is a bridge that re-exports the
 * moved leaf. This test proves every old path exposes exactly the runtime names the
 * file had before the move (types are erased), with the very same values as the
 * front door; that each bridge targets its leaf, never the module index; and that
 * cold imports in both orders give one module instance.
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as oldNotificationsApi from "@/modules/b2c/notifications/notificationsApi"; // the api/notificationsApi bridge was deleted in Stage 5 D6b (AB#3995): the leaf stands in
import * as oldUseNotificationStream from "@/modules/b2c/notifications/useNotificationStream";
import * as oldUseNotificationsList from "@/modules/b2c/notifications/useNotificationsList";
import * as oldNotificationRoute from "@/modules/b2c/notifications/notificationRoute";

import * as notifications from "@/modules/b2c/notifications";

type Mod = Record<string, unknown>;

// [old file, old module, base runtime names, moved leaf]
const OLD: Array<[string, Mod, string[], string]> = [
  [
    `${pathOf("api")}/notificationsApi.ts`,
    oldNotificationsApi as Mod,
    [
      "deleteAllNotifications", "deleteNotification", "getNotifications", "getUnreadNotificationCount",
      "markAllNotificationsAsRead", "markNotificationAsRead", "subscribeToNotifications",
    ],
    "notificationsApi",
  ],
  [`${pathOf("hooks")}/useNotificationStream.ts`, oldUseNotificationStream as Mod, ["useNotificationStream"], "useNotificationStream"],
  [`${pathOf("hooks")}/useNotificationsList.ts`, oldUseNotificationsList as Mod, ["useNotificationsList"], "useNotificationsList"],
  [
    `${pathOf("lib")}/notificationRoute.ts`, // deleted in Stage 5 D5a (AB#3985): the leaf stands in, the bridge text is read from git history
    oldNotificationRoute as Mod,
    ["isNotificationClickable", "resolveNotificationRoute"],
    "notificationRoute",
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c notifications bridges (AB#3298)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_f, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_f, oldMod) => {
    for (const k of names(oldMod)) expect(oldMod[k]).toBe((notifications as Mod)[k]);
  });

  it("the front door exposes exactly the 5 moved files' exports", () => {
    // useUnreadNotificationsCount: its old-path bridge was deleted in Stage 5 D1c (AB#3964); the front door still publishes it
    expect(names(notifications as Mod)).toEqual([...OLD.flatMap(([, , e]) => e), "useUnreadNotificationsCount"].sort());
  });

  it.each(OLD.map(([f, , , leaf]) => [f, leaf]))("%s: the bridge targets its moved leaf %s, never the index", (file, leaf) => {
    const src = isStage5Deleted(`src/${file}`) ? stage5DeletedText(`src/${file}`) : readFileSync(path.resolve(process.cwd(), "src", file), "utf8");
    expect(src).toContain(`@/modules/b2c/notifications/${leaf}'`);
    expect(src).not.toMatch(/from ['"]@\/modules\/b2c\/notifications['"]/);
  });

  it("cold import, new path first: one module instance", async () => {
    vi.resetModules();
    const fresh = (await import("@/modules/b2c/notifications")) as Mod;
    const legacy = (await import("@/modules/b2c/notifications/notificationsApi")) as Mod;
    expect(legacy.subscribeToNotifications).toBe(fresh.subscribeToNotifications);
    expect(legacy.getNotifications).toBe(fresh.getNotifications);
  });

  it("cold import, legacy path first: one module instance", async () => {
    vi.resetModules();
    const legacy = (await import("@/modules/b2c/notifications/useNotificationStream")) as Mod;
    const fresh = (await import("@/modules/b2c/notifications")) as Mod;
    expect(legacy.useNotificationStream).toBe(fresh.useNotificationStream);
  });
});
