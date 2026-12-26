<!-- source-of-truth: scripts/showcase-match.ts, scripts/showcase-capture.mjs, src/dev/showcase.ts, trailer/ · last-verified: 2026-12-25 -->

# Trailers and showcase footage

Trailer footage is real gameplay, filmed from a seeded AI-vs-AI duel the dev server plays back full screen. Because the engine is deterministic, the same seed gives the same game every time, so any shot can be retaken. The footage is then cut into a video with [HyperFrames](https://github.com/heygen-com/hyperframes) (Apache 2.0), which renders HTML and GSAP animation to MP4.

Nothing here ships in the game. The showcase page is dev-server only, and the footage, renders and copied art are gitignored.

## 1. Find a good match

```
npx tsx scripts/showcase-match.ts --a darlings:darlings-hel --b avatar:the-marsh-mother --format darlings --seeds 40 --name hel-vs-marsh
```

This plays 40 seeded games of the pairing (Hard AI on both seats unless a side says otherwise) and scores each one. A good showcase is one seat 0 wins, in 12 to 24 turns, with high-rarity casts, Darling casts, creatures trading in combat, and a close finish. The best game is saved as a replay log at `showcase/<name>.json`, after the script replays it once the way the duel screen will.

- Sides use the same grammar as `scripts/action-log.ts`: `starter:`, `theme:`, `avatar:`, `darlings:`, `persona:` or `greedy:`, with an optional `@easy`, `@medium` or `@hard`.
- Seat 0 (`--a`) is the side the camera follows, so its hand is face up.
- `--seed N` saves that seed's game instead of searching.
- `--deck-name "..."` overrides the name shown under the hero's portrait. It defaults to the precon's, deck's or avatar's name.
- A log stops replaying once any card definition changes, because replays check a card-database stamp. Regenerate logs after card edits; they are never committed.

## 2. Watch or film it

With `npm run dev` running, open `http://localhost:5173/?showcase=hel-vs-marsh`. The duel plays itself with no replay bar or exit button.

- `&speed=2` halves the pause between actions.
- `&scale=1.5` (the default) renders at 1920x1080, and `&scale=2` renders at 2560x1440.

To record it, run:

```
node scripts/showcase-capture.mjs --name hel-vs-marsh
```

This opens the page in headless Chrome or Edge and waits until the board is built. It then stops the game's own loop and steps it one fixed frame at a time, taking a screenshot of each. Every timer and tween in the duel runs on Phaser's clock, so the result is a smooth 60 fps MP4 at `showcase/<name>.mp4` however slowly the machine draws.

- On a cloud box with no GPU a busy late-game frame takes about a second to draw at 1080p. A gaming PC is far faster.
- `--fps 30` halves the work.
- `--preview 2` films nothing: it takes one small still every 2 seconds of footage, fast-forwarding between them, and tiles them into contact sheets in `showcase/<name>-preview/` (each sheet names the seconds it covers). It takes under a minute, so it is the quick way to find the moments worth filming.
- `--ranges 23-27,41-48` then films only those spans, one MP4 each (`showcase/<name>-23-27.mp4`), fast-forwarding between them without drawing. Keep `--speed` the same as the preview's so the seconds line up.
- `--realtime` records the live screen instead, at whatever rate the machine paints.
- The game's audio is not recorded. Trailer music and sound are laid on in the edit.

OBS on a headed browser window (`--headed`, or the page opened by hand) also works.

## 3. Cut the trailer

Each trailer is a HyperFrames project under `trailer/`. The first one is `trailer/teaser`, a 30-second cut built from:

- three gameplay shots with captions;
- a title card with a fan of card art;
- a five-card flip reveal;
- an end card that names the site.

```
cd trailer/teaser
npm install                 # GSAP, used by the composition
node prepare.mjs --footage showcase/hel-vs-marsh-23-27.mp4,showcase/hel-vs-marsh-41-48.mp4,showcase/hel-vs-marsh-64-72.mp4
npm run check               # lint, runtime, layout and contrast checks
npx hyperframes@0.8.143 render --output renders/teaser.mp4
```

`prepare.mjs` copies the card art, scene art, fonts and footage that the composition uses into `assets/`. Given several clips (from `--ranges`), it joins them into one `assets/footage.mp4` and prints where each one starts. Each gameplay shot picks its moment with `data-media-start` (seconds into that footage), so a new recording usually needs those three numbers retuned and nothing else.

Rendering needs Chrome and FFmpeg (with ffprobe, which joining clips uses). `npx hyperframes doctor` checks both, and `npx hyperframes browser ensure` fetches the headless Chrome it prefers.

## 4. The Blender teaser

`trailer/pearls` is the 31-second teaser for Pearls and Plunder. It has no gameplay footage: the sea, ships, whale, chest and Dragon Court are modelled in Python and rendered in Blender 4.5 with Cycles, then inked and shaded to match the cel look of the card art. Card art is used for the captains' sails and a captured card face for Ao Guang. The jig is synthesized in `music.py` and mixed with the game's own sound effects.

```
npx vite --config vite.cardproof.config.ts --port 5198      # leave running for the next line
node trailer/pearls/faces.mjs                               # card faces, needs Playwright
python trailer/pearls/prepare.py --originals <folder of the set's original art>
python trailer/pearls/skies.py --originals <folder of the paintings, enlarged if you have them>
python trailer/pearls/drawn.py --follow passes renders/frames   # leave running, draws frames as Blender finishes them
blender -b --factory-startup --python-exit-code 1 -P trailer/pearls/blender/render.py -- --passes passes --out renders/frames --scale 200 --samples 8
touch passes/done                                           # tells drawn.py that was the last frame
python trailer/pearls/music.py
python trailer/pearls/assemble.py                           # writes renders/teaser.mp4
```

- With `--passes`, Blender writes flat colour, light, shadow, depth and outlines instead of a finished picture. `drawn.py` turns those into two-tone shading with ink lines at 1080p. The skies are cut from the set's own card paintings.
- Without `--passes`, `render.py` gives the earlier 3D look, which the owner turned down on 2026-12-25 as too cartoony.
- `render.py` skips frames that already exist, so a stopped render picks up where it left off. Use `--redo` after changing a shot.
- `--shots island --step 10 --scale 50 --samples 16` draws a quick look at one shot. `--gpu 4090` picks a card by name, which keeps the work off the one driving the screen.
- Shots are cut to the music: 24 fps, and one bar is 30 frames. If a shot's length changes in `shots.py`, change its start bar in `music.py` too.

## Copy and claims

- Every on-screen claim must be true of the shipped game: card and set counts from `README.md`, the Gauntlet's rung count, the URL.
- Check those numbers again before rendering a trailer for a new release.
- Steam's own advice is to show gameplay within the first few seconds and to assume a muted autoplay. That is why the teaser opens on the board and every caption reads without sound.
