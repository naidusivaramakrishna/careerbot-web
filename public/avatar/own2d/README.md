# Own 2D interviewer avatar (beta, staff/testers only)

Copied from the standalone player project `avatar-2d-player` (lipsync.js, player.js, assets).
The sharper big-screen set (assets_hd) comes in a follow-up PR; until then big screens use `assets` (the player
tries assets_hd/patches.json first and falls back on 404).
Loaded only by `src/app/(interview)/mock-interview/_lib/ownAvatar.ts` when the server says the user is a tester
(`/api/avatar/eligibility`: OWN_AVATAR_ENABLED=true and the user id is in OWN_AVATAR_TESTER_USER_IDS).
Face: ChatGPT-generated (rights pack: architecture/avatar/rights_pack). Tools: LivePortrait (MIT), rembg (MIT), Real-ESRGAN (BSD-3).

## Not a pure copy any more

The speech-sound mouth work was done directly in this copy, so `avatar-2d-player` does not have it yet:
`player.js` (speech model, calm face, blinks, chin trim), `assets/patches.json` (`jawScale`, `mouthClip`, `mouthHoles`,
soft lip shapes), `assets/mouth_{oo,oh,ee}_soft.webp` and the whole `visemes/` folder.
Until it is ported there, do NOT re-copy `avatar-2d-player` over this folder, or these changes are lost. After porting,
this note can go and the rule "change the player project, then copy again" applies again.

## Speech-sound model (`visemes/`)

| File | What it is |
| --- | --- |
| `viseme-model.bin` | Trained model weights (about 1 MB), from the `talking-avatar` project. |
| `worker.js` | Web Worker that runs the model on the interviewer audio. Generated, do not edit by hand. |
| `worker-entry.ts.txt` | Source of the worker wrapper. Kept as `.txt` because it imports `./src/...` files that only exist in `talking-avatar`. |
| `make_soft_shapes.py` | Makes the gentle `mouth_*_soft.webp` pictures from existing mouth pictures. |
| `LICENSE` | MIT (talking-avatar, InterviewFlowAI); covers the model and the worker. |

`player.js` loads `visemes/worker.js` and `visemes/viseme-model.bin` (relative to this folder) and feeds the worker the
audio the page schedules (`player.onSpeech` -> `feedSpeech`). If the model is missing or has no coverage it falls back to
the loudness-based mouth.

Rebuild `worker.js` (needs the `talking-avatar` project, the model sources are not in this repo):

```
cp worker-entry.ts.txt <talking-avatar>/worker-entry.ts
cd <talking-avatar>
npx esbuild worker-entry.ts --bundle --format=iife --target=es2020 --outfile=worker.js
```

then copy `worker.js` here, and delete the temporary `worker-entry.ts`. The current bundle was made from
talking-avatar commit `6733a80`.
