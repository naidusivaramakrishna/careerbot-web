# Own 2D interviewer avatar (beta, staff/testers only)

Copied from the standalone player project `avatar-2d-player` (lipsync.js, player.js, assets).
The sharper big-screen set (assets_hd) comes in a follow-up PR; until then big screens use `assets` (the player
tries assets_hd/patches.json first and falls back on 404).
Do not edit here: change the player project, run its tests, then copy again.
Loaded only by `src/app/(interview)/mock-interview/_lib/ownAvatar.ts` when the server says the user is a tester
(`/api/avatar/eligibility`: OWN_AVATAR_ENABLED=true and the user id is in OWN_AVATAR_TESTER_USER_IDS).
Face: ChatGPT-generated (rights pack: architecture/avatar/rights_pack). Tools: LivePortrait (MIT), rembg (MIT), Real-ESRGAN (BSD-3).
