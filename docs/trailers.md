<!-- source-of-truth: scripts/showcase-match.ts, scripts/showcase-capture.mjs, scripts/trailer-capture.mjs, src/dev/showcase.ts, trailer/ · last-verified: 2026-12-11 -->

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

Each trailer is a HyperFrames project under `trailer/`. The current one is `trailer/launch` (section 4). The first was `trailer/teaser`, a 30-second cut from 1.9 built from:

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

## 4. The whole-game trailer and the vertical shorts

`trailer/launch` holds the 2.0 trailer, a 64-second 16:9 cut that covers the whole game, and four 15-second 9:16 shorts cut from the same material (`cards`, `packs`, `story`, `bosses`). It uses three kinds of source:

- **Duel footage**, filmed as in sections 1 and 2. The cut was made from `tk-vs-caocao` (seed 6 of `--a theme:theme-core-set-2-tk --b avatar:caocao`), filmed whole at `--speed 1 --fps 30`.
- **Screens and card faces**, taken by `scripts/trailer-capture.mjs` from the running dev server. It opens the game on a throwaway save that owns every card and takes each main screen at 2560x1440, the phone layout of a few of them, and 40 card faces from the Card Showcase scene. Screens that need a set-up state (a Story map, a draft pick, a Gauntlet rung) open through the accessibility probe's fixtures. It needs Playwright where Node can find it; Playwright is not a dependency of the game.
- **Art and sound from `public/`**: pack covers, Story portraits and backdrops, and the New sound style's music and effects.

```
npx tsx scripts/gen-art-manifest.ts          # a fresh clone needs this before the dev server shows art
npm run dev
npx tsx scripts/showcase-match.ts --a theme:theme-core-set-2-tk --b avatar:caocao --seeds 30 --name tk-vs-caocao
node scripts/showcase-capture.mjs --name tk-vs-caocao --speed 1 --fps 30 --hold 4
node scripts/trailer-capture.mjs             # writes showcase/trailer/stills and showcase/trailer/cards

cd trailer/launch
npm install
node prepare.mjs                             # builds assets/, including one soundtrack per video
npm run check
npx hyperframes@0.8.143 render --output renders/darling-blades-trailer.mp4
npx hyperframes@0.8.143 render -c compositions/short-cards.html --output renders/darling-blades-short-cards.mp4
```

How the project is laid out:

- `index.html` is the 16:9 trailer, an announcement cut of about 83 seconds: the Fallen Mandate story told in six shots (the sky, the three heroines, three rivals, Sima Yi), six seconds of duel with no text, four headline shots (card count, familiar rules, free, no account), the last blow, the title, and a short scene after the title. The first cut of this file was a feature tour with a label per mode; the owner turned that shape down on 2026-12-11. Each short is a small file under `compositions/` that names itself (`window.SHORT`) and loads `compositions/shorts.js`, which builds all four. `kit.css` and `kit.js` hold the look and the motion helpers both share. Paths inside `compositions/` are written from the project root; the renderer rewrites them.
- **The cut follows the music.** The soundtrack is the game's `duel` track, 78.39 bpm, so one bar is 3.0616 seconds. Every shot starts on a bar or half-bar line and the card runs land on the half beat. `kit.js` exports `BEAT` and `BAR`; the `data-start` values in `index.html` are bar multiples written out. A different track means a new `BEAT` and new `data-start` values.
- **Sound is mixed by `prepare.mjs`** from `audio-cues.json`: the music, the game's own effects, and six synthesized sounds (boom, whoosh, riser, tick, drone, wind), one mix per video. A `musicEnv` list of `[seconds, level]` points shapes the music level, which is how the trailer opens quiet and drops out under Sima Yi. Move a shot and its cue moves with an edit to that file. The music and effects are the CC0 packs already listed in `docs/legal/README.md`; the trailer adds no new asset.
- Footage shots pick their moment with `data-media-start`, as in the teaser. In the trailer each one opens on the whole board, interface included, then eases in on the action (owner, 2026-12-11); a shot that opens already zoomed in hides the game's UI. A new recording of a different game needs those numbers retuned.
- Card faces carry their real frame and text because they are captures of the game's own renderer, not the raw art.

Cloud boxes render this at about 8 frames a second, so the trailer takes four minutes and a short one. For a 60 fps master, film the duel at `--fps 60` on a machine with a GPU and render with `--fps 60`.

## Copy and claims

- Every on-screen claim must be true of the shipped game: card and set counts from `README.md`, the Gauntlet's rung count, the URL.
- Check those numbers again before rendering a trailer for a new release.
- A shot carries a label and one headline, with no explanatory line under it (owner ruling, 2026-12-11). The title and end cards keep their lines.
- An announcement trailer does not explain rules or label modes (owner, 2026-12-11: a caption like "Five colors of mana" is useless for an announcement). It may state what sets the game apart, one headline per shot.
- Reading time: every subtitle stays up long enough to read at 15 characters a second or slower, inside the 17 to 20 characters a second that broadcast subtitle guides set as the ceiling. Count the characters of a new line and give it the seconds. A card face that lands on a cut holds for two beats (1.5 seconds).
- Spoken lines in the trailer are subtitles taken word for word from the approved Act 1 script (`src/data/story`). The one trim is the leading "And" on Guan Yu's line. New dialogue is not written for a trailer.
- "Free forever" and "No account. Nothing to buy." rest on `docs/legal/terms-of-service.md` (free, no purchases, subscriptions or ads). Check them against it before each render.
- Captions are plain statements of fact. They follow the README's writing rules (no dashes, no stacked fragments for drama, no stock trailer phrases), and every new line gets an adversarial read for AI tells before it is rendered. A flagged line is replaced with a plainer one.
- Steam's own advice is to show gameplay within the first few seconds and to assume a muted autoplay. That is why the teaser opens on the board and every caption reads without sound.
