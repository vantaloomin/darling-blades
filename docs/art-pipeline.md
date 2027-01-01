<!-- source-of-truth: package.json, src/art/ArtResolver.ts, src/art/PlaceholderArtGenerator.ts, src/art/ArtAtlas.ts, src/art/SeededRandom.ts, src/art/TribeEmblems.ts, src/ui/CardView.ts, src/ui/BoardCardView.ts, src/ui/fx/HoloEffects.ts, src/ui/fx/IridescencePostFX.ts, src/ui/fx/FXSupport.ts, scripts/gen-art-manifest.ts, scripts/convert-art-webp.ts, scripts/gen-art-halfres.ts, scripts/gen-card-art.ts, scripts/gen-land-art.ts, scripts/gen-spell-art.ts, scripts/gen-scene-art.ts, scripts/smartcrop.py, scripts/audit-art-window.py, scripts/art-contact-sheet.py, scripts/recrop-art.ts, scripts/requirements.txt, src/data/art-manifest.json · last-verified: 2026-10-01
     If you change those files, update this doc or re-verify the date. -->

# Art pipeline

Every card shows *something* the moment the game boots, whether or not a real
illustration exists. That is the job of the resolver: real art when it's
available, a deterministic procedural placeholder otherwise, and the consumer
never knows which it got.

## Resolver flow

`src/art/ArtResolver.ts` (`ArtResolver.getArt(cardId)`) returns a
`{ textureKey, frameName? }` and hides the real-vs-placeholder decision:

- If the card's **art key** is in the build-time manifest, it returns
  `{ textureKey: 'artfile-<key>' }` — a real, loaded WebP texture.
- Otherwise it returns the placeholder's **atlas frame**
  (`{ textureKey: 'art-page-N', frameName: 'art-<key>' }`).

The art key is `d.artRef ?? cardId`, so a card can **share art** via `artRef`
(both placeholder and real-file paths key off the same value).

Only manifest-listed files are ever requested from the loader
(`queueRealArt`), so there are **zero runtime 404s** — the game never tries to
load a file that isn't there.

`Art.resolver` is a module singleton: `PreloadScene` sets it once, and `CardView`
reads it everywhere.

## Placeholder generator

`src/art/PlaceholderArtGenerator.ts` (`drawPlaceholderArt(ctx, d)`) draws a
**320×400** (`ART_W`×`ART_H`) canvas deterministically from the card's art seed
(`SeededRandom`, keyed by `artRef ?? id`). Layers, in draw order:

1. **Color-identity background gradient** (top→bottom).
2. **Seeded decorative pattern** — one of five: diagonal rays, concentric arcs,
   hex lattice, cloud scrolls, or a meander key strip.
3. **Tribe emblem** — a large centered SVG path (`TribeEmblems.ts`), chosen by
   subtype/type (`emblemFor`).
4. **Character bust silhouette** (creatures only) — head + shoulders with a
   seeded hair/feature shape (long, ponytail, twintails, bun, short, foxears,
   horns) and a rim light.
5. **Embossed monogram** — the card's initials, bottom-right.
6. **Corner ribbon** accent, top-left.

### The `PALETTES` table

Color-identity palettes are `[gradient top, gradient bottom, accent]`
(`PALETTES` in `PlaceholderArtGenerator.ts`):

| Key    | Top       | Bottom    | Accent    | Used for                    |
| ------ | --------- | --------- | --------- | --------------------------- |
| `W`    | `#f2e8cf` | `#c9a84c` | `#fffef2` | White                       |
| `U`    | `#4a90d9` | `#16294f` | `#a8d4f7` | Blue                        |
| `B`    | `#5a3a70` | `#140d1c` | `#9b6fc4` | Black                       |
| `R`    | `#d95436` | `#5e0f0f` | `#f7b267` | Red                         |
| `G`    | `#4fa06a` | `#123a22` | `#a9dcae` | Green                       |
| `C`    | `#a9adb5` | `#4e535c` | `#dfe3ea` | Colorless (0-color nonland) |
| `gold` | `#e8c95a` | `#7a5a18` | `#fff2b8` | Multicolor (≥2 colors)      |
| `land` | `#b09468` | `#4a3a26` | `#e0cfa8` | Lands                       |

`paletteFor(d)` picks: land → `land`; ≥2 colors → `gold`; 0 colors → `C`;
otherwise the single color.

## Atlas paging

`src/art/ArtAtlas.ts` stitches generated arts into shared **DynamicTexture
pages** instead of one texture per card. Each page is a 6×5 grid (`COLS`×`ROWS`)
= **30 arts per page** at `PAGE_W`×`PAGE_H` = 1920×2000. A card's art becomes a
frame `art-<key>` on its page texture, so 30 cards cost one GPU texture bind
instead of 30. A single reused `art-scratch` canvas draws each art before it is
stamped onto the current page.

## Real-art override — step by step

To replace a card's placeholder with a real illustration:

1. **Author a `640×800` WebP** (the placeholder is 320×400; supply real art at 2×
   for crispness — both are the same **4:5** aspect the art window expects).
2. **Drop it at** `public/assets/art/cards/<cardId>.webp`. The filename (minus
   `.webp`) is the card id — or the shared `artRef` key if several cards share
   art.
3. **Convert/manifest:** run `npm run convert-art-webp` for PNG drops, then
   `npm run gen-art-manifest` scans that folder and
   writes `src/data/art-manifest.json`. `npm run dev` and `npm run build` run it
   for you (see `package.json`).
4. **Done.** `ArtResolver` now returns `artfile-<key>` for that card. No code
   changes; no 404s (the file is in the manifest, so it's requested; unlisted
   files are never requested).

Current inventory (verified 2026-07-31): `public/assets/art/cards/` has **807
WebP files**, `public/assets/art/scenes/` has **17**, and the manifest reports
807 card entries and 17 scene entries (half-res entries appear after a
`gen-art-halfres` run; a fresh local checkout reports 0). Since 1.8.1 the Pages
build makes the half tier on every run (`gen-art-halfres --jobs 4`, Python and
Pillow in the workflow) and the manifest step fails without it
(`gen-art-manifest --require-half`). A local `npm run build` or `app:build`
still uses whatever `cards-half/` holds: rerun `gen-art-halfres` after
regenerating any card art, or the half tier ships the old image. The full-res card
and scene tiers are encoded at q90; `cards-half/` is derived at 320x400, q85.
The converter also covers the standalone hero and coin-face UI art, leaving no
PNG under `public/assets/art`.
The original base-set run completed 2026-07-03 (see the historical run status at
the end of the next section); later expansion art used the same generators.

### Subject-aware generation crop: `scripts/smartcrop.py`

All generated card, land, and spell raws are post-processed through
`scripts/smartcrop.py` before they become the shipped 640x800 WebP. Install the
dev-only Python dependencies with `python -m pip install -r scripts/requirements.txt`
(`pillow` plus `dghs-imgutils`; detector models cache outside the repo via the
normal HuggingFace cache).

The cropper has three modes:

- `character` (used by `scripts/gen-card-art.ts`) runs dghs-imgutils detector
  APIs when available, preferring head detections, then face detections, then a
  person box, then the old center crop. Its focal line is `FOCAL_FRAC`, 153 px
  under the card window's top edge, so the selected head/face point lands
  around y=291 in the 800px output (0.40, y=320, under the 192 window; see
  "The 216 window" below).
- `environment` (used by `scripts/gen-land-art.ts`) never runs detection and
  preserves the old Pillow center cover-crop byte-for-byte, so land output
  stays unchanged.
- `subject` (used by `scripts/gen-spell-art.ts` and the spell group of
  `recrop-art` since 2026-09-17) is for art that is not a creature portrait
  but may still show a person. It runs the head and face detectors only, never
  the loose person box, which fires on distant figures in a landscape. With a
  head or face it crops like character mode at a gentler focal line,
  `SUBJECT_FOCAL_FRAC`, 89 px under the window's top edge (y=227; 0.32 under
  the 192 window); with neither it is the environment center crop
  byte-for-byte, so an effect-only spell is unchanged. Why it exists: spell,
  artifact and enchantment art went through the blind center crop, and when
  the image model drew the woman's head in the top fifth of the raw despite
  the preamble, the card window cut her face off. The owner's Drowned Deep
  hand-audit found 26 such cards in one set. Why the gentler line (then 0.32
  against 0.40): a spell's
  art is about the object or the effect as much as the woman holding it, and
  at the creature target the zoom fallback cut the jar, the wave and the net
  out of their own cards.

Every crop result also carries a `window` block: where the detected subject's
top, focal point and bottom land as fractions of the deliverable, the card
window's own edges (`CARD_WINDOW_TOP_FRAC` 0.173 and `CARD_WINDOW_BOTTOM_FRAC`
0.827, derived in the cropper from the 264x216 art window this doc owns
below), and `focal_visible` / `fully_visible`. The crop is decided against the
frame it will sit in, and a crop that hides a face shows up in the tooling
rather than only on the card. If the frame's art window ever changes, those
two constants change with it, and so do the vertical targets, which the
cropper defines as offsets from the window's top edge.

**The 216 window (1.9).** R13 took flavor text off the card and D18 gave the
room to the art: the window grew from 264x192 (rows 20.9% to 79.1%, y 167 to
633) to 264x216 (rows 17.3% to 82.7%, y 138 to 662). Through 1.8 the cropper's
targets were plain fractions tuned against the 192 window, so in the taller
window a new crop would have put the face 29 px further under the window's
edge than the approved crops sat, and the headroom floor (0.25, y 200) 21 px
under the art bible's rule (head top at or below y 179, 41 px under the band
top; `docs/art-bible/index.md` §3). Since 1.9 each target is the window's top
edge plus a fixed offset in deliverable pixels: the focal line 153 px (y 291),
the headroom floor 41 px (y 179, the rule itself; it was 0.25, y 200), the zoom
trigger 57 px (y 195) and the subject focal line 89 px (y 227). The offsets
keep what the owner approved through the old window at the same distance under
its edge; the 58 extra rows the 216 window shows land at the bottom of the crop
(more body, more prop) rather than as empty sky above the head. Shipped art
keeps its old crop (heads about 60 to 70 px under the new band top instead of
41) until it is re-cropped or regenerated, so a mixed catalogue is expected; a
catalogue re-crop from the cached raws is a separate, owner-gated pass. A
stored `offsetY` in a re-crop list is relative to the new default crop. Measured 2026-09-28 over 60 cached creature
raws (head detections): the median head top moves from y 200 to y 179, no crop
zooms, and the four raws whose head sits too high for any crop stay where they
were (the ceiling crop, top = 0).

**Draft sets and beast-alone entries (1.9).** A set with no card data yet (the
First Dawn pilot) is generated from its draft bible with
`npx tsx scripts/gen-card-art.ts --bible <file> --out-dir <scratch>` and
`npx tsx scripts/gen-spell-art.ts --spec <file> --out-dir <scratch>` (the
spec form skips the 417-id roster check). A draft file requires `--out-dir`,
any `--out-dir` must lie outside `public/`, and a run with `--out-dir` never
calls `gen-art-manifest`, so no draft id can reach the game. Draft files are
never added to `FACTIONS`. In `gen-card-art.ts`, an entry whose Prompt starts
with "NO woman" (a beast-alone frame, art bible §4d) gets `BEAST_PREAMBLE`
instead of the waist-up portrait preamble, whose "her head" and "She reads
as powerful" turned a beast-only token into a monster-girl (`tok-wolf`);
every other entry's prompt is byte-identical to before.

**The figure preamble and crop (First Dawn, 1.9).** First Dawn's woman
entries are drawn head to knees with the story around her (a beast, a nest, a
Hatchling, bones, her tail), and `PREAMBLE`'s "waist-up portrait framing, the
face at the exact vertical center" fought them. Calibration round 1
(2026-09-29, eleven images) measured it: head tops at 12% to 28% of the raw
height, the lower story below the card window, and on Herd-Guardian a head at
12% that tripped the zoom fallback into a 614x767 bust with the nest gone. So
`gen-card-art.ts` carries a third preamble, `FIGURE_PREAMBLE`, selected per
faction (`FACTION_FRAMING`, `first-dawn` only; a `--bible` draft is keyed by
its file stem), and a beast-alone entry keeps `BEAST_PREAMBLE` in every set.
Its composition sentence asks for the top of her head one third of the way
down the canvas (the headroom HARD RULE at the top-third line) and her knees no
lower than three quarters of the way down, every story element beside her
between her head and her knees and never in front of her below her waist, and
her lower legs and the ground free to run off the bottom; its style sentences
are `PREAMBLE`'s, verbatim. The geometry: the 1024x1280 cover crop of a
1024x1536 raw maps 1.6 raw rows to one deliverable row, and the window shows
y 138 to 662 with the head line at y 179, so head top to knees must fit in 483
deliverable rows, 773 raw rows, about half the raw's height. Obeyed exactly,
the head top at raw row 512 moves to y 179 with a crop starting 225 rows down
(the limit is 256), and knees at row 1152 land at y 579, inside the window.
Rounds 1 and 2 asked for a quarter; round 2's heads came in at 13.7% to 23.6%
(mean 18.0%), about seven points high, so round 3 asks for a third, which with
the same bias lands near 26%.

Figure entries also get a figure crop, `--focal-frac 0.1` on the smartcrop
call (the per-card retarget the cropper already had). Character mode's zoom
fallback scales the crop to the face: when the head sits high in the raw
(focal above 24.4% of the crop at the ceiling) it shrinks the crop height to
`focal_y / focal_frac`, so the higher the face, the harder the zoom, and the
default focal line (y 291) also pushes a small full-figure head down to about
y 250, taking the knees out of the window. At 0.1 the headroom floor always
decides the placement (the head top lands on y 179 whenever the raw has the
sky for it) and the zoom's height is the full 1280 rows unless the face centre
sits in the raw's top 128 rows, so a figure keeps the full raw width, and a
head drawn too high shows as a crown clip on the contact sheet, a regeneration,
not a silent bust. On round 1's nine woman raws the figure crop kept the full
width on all nine (Herd-Guardian's zoom gone, its crown 21 px above the
window), and slid six of the other eight crops 30 to 108 raw rows down so
each head top sat on y 179, showing that much more of the lower story (Ashka's
and Ice-Cave Diver's raws have no sky for it, and their crops stay at the
ceiling, heads at y 168 to 171, as before). Proof that
nothing else moved: `--show-prompt` and `--dry-run` for all 17 other factions
(931 prompts) are byte-identical before and after, and `--dry-run` names the
figure preamble and crop on each of First Dawn's 109 woman entries (its 13
beast-alone entries are unchanged). `--recrop` batches carry no faction and
keep the default crop.

Round 2 (2026-09-29, seven images under the figure preamble and crop, zero
refusals): every crop kept the full raw width (round 1 zoomed one of five), and
the relay model carried the composition sentence through its rewrite. The
figures came out smaller, head to knees in frame on all seven. What it did
not move is the head: head tops sat at 13.7% to 23.6% of the raw height (mean
18.7% on the five cards redrawn from round 1, against 19.6% in round 1), so
the "one quarter" target is not met, and three of seven heads sit above the
y 179 line (y 132 to 152), each with the crop already at the
raw's ceiling (no sky to slide into). The story below the knees still falls out of the window
when the entry puts it in front of her (Herd-Guardian's nest, River-Snapper's
bones, 82% to 88% of the raw against a window bottom at 69%), while elements
placed beside her at hip height landed inside it (Nest-Guard's Hatchling,
Vessa's tail). An entry that also asks for "crown to feet, nothing cropped"
fits the whole body and pushes the head up (Nest-Guard, 13.7%).

Round 3 (nine images, the "one third" ask, story beside her, the wide-shot
words removed; zero refusals): six heads landed at 21.7% to 33.9% of the raw
(mean 25.1%), every one of them on the y 179 line, with every crop sliding
47 to 234 rows down and the window bottom at 72% to 84%. Every story element
placed beside her landed inside the window (Herd-Guardian's nest, River-Snapper's
bones, Nest-Guard's Hatchling, Tar-Skin Brute's dropped shield). Three entries
did not move: two Longneck women whose tell is "great height" and one airborne
rider sat at 13.4% to 14.1%, crowns at y 129 to 136, as they had in round 2. The
figure preamble works; those three need entry wording that keeps her small in
the frame (the Longneck's height tell, the rider on a big mount), not a bigger
ask.

Round 4 (five images, that wording: a Longneck's height shown against what
stands beside her and "small enough in the frame that open sky fills the top
third"; a rider's mount with its body at the vertical centre; zero refusals).
The two fresh proofs moved: Plated Longneck's head top at 21.7% of the raw sat
on y 179, and Vyra's at 20.6% (from 14.1%) did too. Cliff-Top Scout landed at
17.4% (y 167) and Herd-Guardian at 15.8% (y 152, from 13.4%), both inside the
window but short of the head line. Nest-Guard came back from the image backend
at 1122x1402, a 4:5 raw instead of the requested 1024x1536 (Walking Mountain did
the same in round 1), which leaves the cover crop no rows to slide; its head top
at 10.6% put the crown 45 px above the window. A crown gate over the
deliverables (head top above y 138, and separately above y 179) catches each of
these, so the bulk run regenerates by measurement rather than by eye.

What a crop cannot fix: every shipped crop already spans the full raw width,
so "zoom out" is impossible, and a head drawn at the very top edge of the raw
can only be brought into the window by zooming in until the rest of the scene
is gone (five of the 26 needed 1.8x to 3.2x). Those want a regeneration with
the composition fixed in the brief, not a crop.

The optional `--margin-scale S` argument (default `1.0`) widens the selected
crop window around the same focal anchor by `S`, zooming out without synthesizing
padding. It preserves the existing focal/headroom rules and `MAX_UPSCALE` floor;
when the raw bounds cap the requested widening, the achieved scale is printed on
stderr and included in the JSON result. At `1.0`, the crop path is unchanged.
The optional signed `--offset-y N` argument (default `0`) then slides that same
crop window vertically by `N` raw pixels, clamped to the raw bounds. The achieved
offset is included as `achieved_offset_y` in the JSON result and reported on
stderr when a non-zero request is made or the raw bounds clamp it. At `0`, the
image crop remains byte-identical.

The window audit is `python scripts/audit-art-window.py` (run it with the
`.venv-art` interpreter; `--prefix dd-` or `--ids a,b` narrow it). It reads the
shipped 640x800 files themselves, loads the detectors once, and lists every
card whose detected head or face sits outside the card window, with whether a
retained raw exists and the zoom a subject-aware re-crop would need: under
about 1.8x is a cheap re-crop, above it the head is at the raw's top edge and
the card wants a regeneration. The detector is trained on anime heads and
fires on some non-human subjects (measured 2026-09-17: a plush rabbit in Dark
Tales, a row of slimes and a lizard in Starborne), so the list is a set of
candidates for a human look. Never bulk-apply re-crops from it, and look at
the generator's per-card detection source when a spell with no figure in its
brief reports `head`. For that look, `python scripts/art-contact-sheet.py`
draws 640x800 images (or shipped/staged pairs from a `--tiles` JSON list) on
one PNG with the card window (y 138, 662) and the head-top line (y 179) on
each: the check for anything the detectors cannot see (art bible section 4d).

The batch review tool is `npm run recrop-art` (`scripts/recrop-art.ts`). It
reads retained raws from `%TEMP%/gen-card-art`, `%TEMP%/gen-land-art`, and
`%TEMP%/gen-spell-art`, writes staged output under `.artcrop-staging/cards/`,
and emits `.artcrop-staging/review.html` with shipped-vs-staged comparisons and
a face/head/person/center detection breakdown. By default it processes
character-mode raws only; use `--all` to include lands and spells. The `--apply`
flag copies staged crops to `public/assets/art/cards/` and rebuilds half-res
art plus the manifest, but human review should happen first. The staged PNG is
encoded to WebP before it reaches the shipped directory. `--apply-ids <file>`
applies only the listed ids from an existing staging run (its `results.json`
and staged PNGs), for a set chosen by review; `--apply` copies every row of
the current run. Point `PYTHON` at the `.venv-art` interpreter (from a worktree,
the main checkout's): the default `python` has no detector. A Windows cleanup can
empty those folders: on 2026-12-29 all three were empty on the owner's PC, and only
Core Set II, Pearls and Plunder and the Brass Court had their raws kept elsewhere
(`DarlingBlades-art`), so older sets cannot be re-cropped.

**The 1.9 catalogue re-crop (2026-09-28, owner ruling P16).** Shipped art was
re-cropped so its heads sit on the y 179 line like new art. Of 755 cached raws,
13 had no shipped file (the First Dawn pilot) and 742 were staged and measured:
each shipped WebP registered back into its raw, and the head top compared in
both crops, in pixels of 800. **324 were re-cropped** (the head rises more than
8 px, the threshold chosen from the measured gap: 11 cards moved 2 to 8 px, 35
moved 8 to 16). The 418 held keep their crop:

| Held | Reason |
| ---: | --- |
| 170 | no head or face detected (the centre crop, unchanged) |
| 80 | the head moves 8 px or less |
| 55 | a spell whose shipped crop is the plain centre crop, from before subject mode |
| 37 | a head box with no face inside it (a mask, a turned head, a non-human) |
| 23 | held by eye: a held prop above the head would leave the window |
| 19 | the zoom would change from the shipped crop |
| 14 | her figure (a raised arm, a weapon, a top-knot) reaches the rows that leave the window |
| 7 | the head top would sit above the window |
| 7 | a hand-tuned shipped crop |
| 3 | another head would leave the window |
| 2 | a person box only |
| 1 | a zoom above 1.8x |

The other 795 shipped card files have no cached raw and keep their crop. One
side effect found on the way: since the smartcrop moved to the 216 window, the
zoom fallback fires less for a head at the raw's top edge (its trigger is now
57 px under the window's top), so a crown clip is accepted there; subject-mode
spells whose 1.8 crop had zoomed would lose that zoom, which is why those 19
are held. New First Dawn prompts keep every head at or below y 179 with sky
above it, so new art should not reach that case.

### WebP conversion and regeneration contract

`scripts/convert-art-webp.ts` is the repeatable migration utility for shipped
runtime art. It scans every PNG below `public/assets/art`, encodes WebP through
Pillow's libwebp encoder, writes atomically, and removes source PNGs only after
the full batch succeeds. The default is q90; use `--keep-png` for a
non-destructive rehearsal or `--dry-run` to inspect the batch.

The card, land, spell, and scene generators keep retained/raw and smart-crop
staging PNGs outside the shipped tree, then call the same converter before
writing a runtime file. `gen-art-halfres.ts` reads full-res WebP and writes
320x400 WebP at q85. Run `npm run gen-art-manifest` after either tier changes;
`npm run build` does this automatically.

### Generating real art: `scripts/gen-card-art.ts`

The generation driver (`npm run gen-card-art`) automates the steps above for
the whole art bible. **Style pivot (2026-07-02):** the art program moved from
painted-anime splash to **crisp cel-shaded gacha anime with fully rendered
scenic backgrounds** (Ascendant-derived); the binding style contract lives in
`docs/art-bible/index.md` §2, and the script injects a matching preamble and
negatives around every entry prompt. Per entry it parses the Prompt line from
the `docs/art-bible/` faction file and assembles
**[composition+style preamble] + [entry prompt] + [negatives]**: the preamble
carries the composition prefix — "waist-up portrait framing **(even for seated
or enthroned poses)**, the face at the exact vertical center … the entire top
**third** of the image is background only" — load-bearing, because pilot
calibration showed unprefixed generations paint the face in the top ~20% of
the canvas, *above* the card window's visible band. The prefix was
**recalibrated mid-run**: under the cel style the original *top-quarter*
wording still put seated/enthroned-pose eyes at y≈140–175 (above the window)
while standing poses landed fine at y≈260–340; top-THIRD headroom plus the
explicit seated-pose clause fixed the seated cases without disturbing the
standing ones. The preamble also carries the cel-shading DNA, heroic register,
and scenic-background lines mirroring the index contract; the appended
negatives block carries the NO-TEXT hard rule and the anatomy/style negatives.
It then generates at **1024×1536** via the chatgpt-imagegen CLI and runs
`scripts/smartcrop.py` in **character** mode to produce the exact **640×800**
deliverable. Runs are **idempotent and resumable**: existing WebPs
are skipped (`--force` regenerates), files are written temp-then-rename (an
interrupted write can never leave a truncated WebP that skip-existing would
treat as done), a Pillow + dghs-imgutils preflight fails fast *before* any quota is spent, and
3 consecutive generation failures abort the batch. Raw uncropped originals are
kept in the temp dir and **reused on rerun** — a leftover raw is re-cropped
instead of paying for a new generation (`--force` always regenerates; its
purpose is a *new* image, not a re-crop of a rejected one). CLI resolution is
`--cli <path>` → `$CHATGPT_IMAGEGEN_CLI` → a search of the local skills-plugin
install → bare `chatgpt-imagegen` on PATH; on Windows the PATH fallback
**fails fast** instead (shell-less spawn only resolves `.exe`, so a `.cmd`
wrapper would ENOENT on every entry). Filters: `--faction <stem>`,
`--only id1,id2`, `--limit N`, `--dry-run`; `--show-prompt` prints the exact
assembled prompt(s) without generating — review text before a batch burns
quota. After a generating batch it re-runs `npm run gen-art-manifest` so the
game picks the new files up.

For a review-only crop pass, `--recrop <file>` reads a JSON array of `{ "id",
"scale"?, "offsetY"?, "tag"? }` entries, uses only retained raws in
`%TEMP%/gen-card-art/`, and overwrites the matching shipped WebPs without
invoking image generation. Omitted `scale` and `offsetY` values default to `1`
and `0`. With `--out-dir <path>`, results are written there as
`<id>[.<tag>].webp` instead, so review variants can coexist without touching
shipped art; manifest regeneration is skipped for this non-destructive mode.
Each entry reports `OK`, `CAPPED` when the raw bounds prevent more than 3% of
the requested widening, or `MISSING-RAW`, plus the requested and achieved
vertical offset.

### Land art: `scripts/gen-land-art.ts`

The 22 **land cards covered by the land-art generator** (5 basic, 10 dual
taplands, and 7 Gothic Monsters lands) have their own art program, separate
from the creature art bible — they are **landscape, not character**.
Direction lives in `docs/land-art.md` (the binding contract + one Prompt line
per land) and the driver is `npm run gen-land-art` (`scripts/gen-land-art.ts`),
a sibling of `gen-card-art.ts` with the same hardened machinery
(1024×1536 → `scripts/smartcrop.py` **environment** mode to **640×800**,
temp-then-rename writes, Pillow + dghs-imgutils preflight,
3-consecutive-failure abort, idempotent skip-existing, and
the `--only` / `--limit` / `--dry-run` / `--show-prompt` / `--force` / `--cli`
flags). The one deliberate difference is the prompt preamble: it is
**environment-first** (wide scenery with the iconic terrain in the central
ART_RECT band, NO character/people/figures) rather than the card driver's
waist-up-portrait prefix, while the appended negatives keep the same NO-TEXT
hard rule plus a no-people guard. Output lands in the **same
`public/assets/art/cards/` directory at the same 640×800 dims** as the creature
faces, so `gen-art-manifest` + `ArtResolver` pick land WebPs up with no code
changes (it re-runs the manifest after a generating batch, exactly like the
card driver). Until a land WebP exists, the land keeps its `land`-palette
procedural placeholder.

### Spell art: `scripts/gen-spell-art.ts`

The 417 **non-creature entries covered by the spell-art generator** (45
base, 9 Ragnarök, 31 Gothic Monsters, 8 removal-cycle spells, 7 returning-mechanics
spells, 84 Sands of the Duat entries, 20 Dark Tales companion spells, 62 Starborne
entries, 97 Drowned Deep entries, 48 First Dawn entries, and 6 regeneration entries) likewise sit
outside the creature art bible and get their own program. Direction lives in
`docs/spell-art.md` and the driver is
`npm run gen-spell-art` (`scripts/gen-spell-art.ts`), a sibling of the card and
land drivers with the identical hardened machinery and flags; it uses
`scripts/smartcrop.py` in **subject** mode, where a detected head or face guides
the crop and an effect-only image keeps the old center crop byte-for-byte. Its
preamble is
**effect-first** — the spell's dramatic magical *moment* (a bolt, a
resurrection, a curse-aura, a gale) is the hero of the frame, centered in the
ART_RECT band, with any figure secondary — and its negatives harden the NO-TEXT
rule specifically against stamped banner-text/seal-glyphs/nameplates (the
banner, seal, and oath cards invite them). Output goes to the same
`public/assets/art/cards/` at 640×800, so the manifest and resolver pick spell
WebPs up automatically.

First Dawn alone has figure framing for spells: the parser selects the explicit
`## First Dawn non-creatures` section (rather than its mixed `fd-` / `fdr-` /
`fdc-` ids), and only a prompt with the positive `EXACTLY … adult woman/women`
marker gets the pulled-back head-to-knees composition plus subject-mode
`--focal-frac 0.1`; `NO woman` and other effect-only entries, and every other
spell group, keep the original preamble and crop. The bulk run motivated the
split: after one redo, 16 of 47 First Dawn spells still had a head above the
card's y=179 head line, including 11 above the y=138 window top.

The spell driver also accepts `--recrop <file>` for entries whose retained
raws live in `%TEMP%/gen-spell-art/`; it uses subject mode and the same
no-generation `OK` / `CAPPED` / `MISSING-RAW` reporting, including the
`--out-dir` review-output mode.

**Entry-coverage traps (learned 2026-07-13):** shipped images can exist with
NO prompt entry anywhere (cf-dawn-torc and cf-silver-thread were generated
outside the doc-driven pipeline during the Celtic Fae expansion) — when adding
a record after the fact, note that the roster contracts are rigid:
`check-art-bible` enforces creatures-only faction files with exact
count/order, and `gen-spell-art.ts` **hard-fails on any id outside its fixed
417-id roster**. Worse, the drivers' entry parsers treat any top-level
`- **Prompt:**` line as the current entry's prompt, so a casually appended
block **silently overwrites the previous entry's prompt**. The safe pattern is
the parser-proof addendum convention at the end of `docs/spell-art.md`
("Celtic Fae non-creature addendum"): `####` headings + indented field
bullets, invisible to the parsers, verified with `--dry-run` after editing. The
current non-creature generator rosters are 417 spell entries and 22 land entries;
the live catalog and manifest inventory is recorded above.

**Historical base-set run status (2026-07-03): COMPLETE — 152/152 on disk**
(plus 152 half-res variants and 11 scene assets). Later expansion runs are
summarized by the current-inventory figures above.
The base run paused twice on the same root
cause: four concurrent lanes raced the CLI's OAuth token refresh at expiry
and invalidated the credential. **Concurrency across a token refresh is a
documented no-go** — after the user re-authenticated (`codex login`), the
remaining 61 generated *serially* without further auth incident.
**2026-07-13 refinement:** parallel generation IS workable as
**faction-disjoint agent lanes that are each strictly serial inside**, with
every lane instructed to halt immediately on any auth error (never retry into
a possibly-dead credential) and a warm token at launch — a 3-lane, ~60-image
feedback-regen round completed with zero auth incidents. The expiry race
remains real; the rails turn a credential kill into a clean pause instead of
a corrupted batch. Lanes must also own disjoint art-bible docs, since re-roll
prompt edits happen mid-run. QA record:
**zero text incidents across all 152 images** (the no-text guard holds);
gender drift held at roughly **1 in 22** (`gk-apollo` rendered male against
its genderbent entry — regenerated with `--force --only`); commons tend to
**over-render their backgrounds** past the art bible's two-value spec
(accepted). Three art-bible QA fixes landed during the run: `tok-peacock`'s
palette was corrected to match the shipped blue-green Hera peacocks;
`bk-batkin-duskwing`'s pose was reworded away from an inverted hang that
failed the face safe zone twice — and after a *third* inverted result under
the perched wording, its Prompt now states the upright cue explicitly
("perched fully upright… definitely not hanging upside down"), which passed
on the next roll.

## The art window & safe-zone math (this doc owns it)

Generation post-process happens before runtime rendering: `scripts/smartcrop.py`
cover-crops each retained raw to the 640x800 deliverable. The crop box is:

```
s   = max(W / W_s, H / H_s)
cw  = min(W_s, round(W / s))
ch  = min(H_s, round(H / s))
left= clamp(round(focalX - cw / 2), 0, W_s - cw)
top = clamp(min(round(focalY - FOCAL_FRAC * ch),
                round(subjectTop - HEADROOM_FRAC * ch)), 0, H_s - ch)
```

`FOCAL_FRAC = 0.364` (153 px under the window's top edge). In character mode,
`focalX` is the selected detection's horizontal center. `focalY` is the face
center for face boxes, `top + 0.55*h` for head boxes, and `top + 0.18*h` for
person boxes. `subjectTop` is the detection's top edge, and
`HEADROOM_FRAC = 0.224` keeps it at least 22.4% into the crop (y 179) when the
raw has the sky for it: CardView's visible band starts at 17.3% (y 138), so
the head-top clears the window edge by the art bible's 41 px.
Raws whose subject sits higher than the ceiling crop can absorb keep max
headroom and accept a crown-clip at the window edge (user-directed
2026-07-09; measured over the 215-raw pool: 103 such raws, avg 6.7% of sky
short). **Zoom fallback (2026-07-16):** a mild crown graze is accepted, but a
full-body/wide raw can leave the face itself hidden above the window band
(the Frost-Jotun class — the Arthurian Court vault, generated before the
waist-up preamble hardening, had ~20/36 such creatures). When the
ceiling-clamped crop leaves the focal above `ZOOM_TRIGGER_FRAC = 0.244`
(57 px under the window's top edge; 0.28 under the 192 window), character mode
shrinks the crop window until the focal reaches `FOCAL_FRAC`, bounded at
`MAX_UPSCALE = 2.0` (deliverables display at ≤282px wide, so a 2× upscale
still downsamples on card). Grazes between the trigger and `FOCAL_FRAC` keep
the full-width ceiling crop; measured over the 36 Arthurian creature raws (at
the 192 window's 0.28 / 0.40) the hidden-face count went 20 → 0. Multiple detections are
ranked by `score * area * horizontal_centrality`, with tiny detections filtered
out at `MIN_DET_FRAC = 0.06` of the image min dimension. If no usable detection
exists, the cropper falls back to the old center crop.

Environment mode and the center fallback do not use `FOCAL_FRAC`; they use the
previous Pillow center cover-crop exactly:

```
left = (W_s - cw) // 2
top  = (H_s - ch) // 2
```

`CardView` (`src/ui/CardView.ts`) draws art into a fixed window
`CARD_FACE.art = { x: -132, y: -164, w: 264, h: 216 }` from
`src/config/cardFaceGeometry.ts` — a **264×216** rectangle in card-local
(center-origin) coordinates (264×192 before 1.9; flavor text left the card,
R13, and the art took the room, D18). `artBand()` in the same module computes
the visible band below.

The art is **cover-fit with a vertical center crop** (`setCard`): the image is
scaled up to fill the window on both axes, and the vertical overflow is cropped
symmetrically top and bottom:

```
scale = max(art.w / srcW, art.h / srcH)
cropH = art.h / scale                    // source-space height that fits the window
crop  = (0, (srcH - cropH)/2, srcW, cropH)   // center vertical band
```

For a **4:5 source**, the window is wider-per-height than the source, so width
drives the scale and the **top and bottom of the source are cropped away**.

### Visible fraction (4:5 source)

- `scale = 264 / (4·k) = 66/k` where the source is `4k × 5k`.
- The horizontal scale (`264/4k`) exceeds the vertical (`216/5k`), so it wins.
- `cropH = 216 / scale = 216·k/66 ≈ 3.273·k`.
- Visible height fraction = `cropH / (5k) = 3.273/5 ≈ **0.655`** → **the middle
  65.5% of the source height is visible** (rows 17.3% to 82.7%).

### Worked example at 640×800

- `scale = max(264/640, 216/800) = max(0.4125, 0.27) = 0.4125`.
- `cropH = 216 / 0.4125 ≈ 523.6` px of source height.
- Cropped margin = `(800 − 523.6)/2 ≈ 138` px top and bottom.
- **Visible vertical band: y ≈ 138 → 662** in the 800-px source (y ≈ 167 → 633
  under the 192 window).

**Keep faces and focal detail in that middle ~65% band** — anything above
y≈138 or below y≈662 (at 640×800) will be cropped off. The top of a head sits
at or below y≈179 (the art bible's headroom rule, §3).

### Full art framing

Full art reads the same file as the regular card but frames it on its own. Its
window (`FULL_ART_FACE.art`, 282×402) shows the file's full height and the middle
88% of its width, with the name plate over the top and the text over the bottom.
Left centered, as it was before 2.2, the text covered over a quarter of what the
regular card shows on 289 of 2,317 cards, while empty sky filled the top.

**The automatic framing** (`autoFullArtFraming` in `src/config/cardFaceGeometry.ts`)
moves the picture up by as much of the regular card's picture as this card's text
would cover. It stops at `FULL_ART_MAX_AUTO_SHIFT` (8.8% of the window), where the
top edge of what the regular card shows reaches the name plate. Because it follows
the text, a card whose rules get longer or shorter is reframed by itself.

**The hand settings** (`src/data/fullArtFraming.ts`) replace it for a picture where
that is not enough: something that matters is still behind the text or the name, or
is cut off at a side. `shift` is how far the picture moves up, as a fraction of the
window's height. `zoom` 1 fills the height and `FULL_ART_MIN_ZOOM` (0.877) shows the
full width.

A picture moved up stops short of the card's foot. `CardView` fills that strip with
the picture's own last rows, mirrored and darkening toward the foot, behind the text
and the badges. The shader foils run across it too, or the foil would end in a hard
edge behind the text.
A player's own image in the Forge stays centered, because the player framed it.

**Check a new set.** Run `npm run cardproof`, pick the set, tick **Full Art** and
**Beside the regular card**, and page through. Give a card a hand setting when its
full-art face hides something the regular one shows and the card is about: a face, a
hand, the thing its name says. A longer rules text on an old card is worth the same
look. A set under review on the art-run tracker page can be framed there instead:
turn on **Full Art** and drag the gold frame (`scripts/art-tracker/README.md`).

### Display sizes at each card scale

The window is 264×216 at full card scale; multiply by the consumer's scale:

| Context             | Card scale  | Art on screen (px)      |
| ------------------- | ----------- | ----------------------- |
| Inspect overlays    | 1.35        | ~356 × 292              |
| Hover zoom (duel)   | 1.3         | ~343 × 281              |
| Pack reveal (rest)  | 0.62        | ~164 × 134              |
| Duel hand (fan)     | 0.4–0.46    | ~106 × 86 – ~121 × 99   |

**Battlefield permanents don't use `CardView`** (2026-07-03 board redesign) —
they render as compact `BoardCardView` tiles (`src/ui/BoardCardView.ts`, a
132×146 tile) whose art window is the whole tile inset by a 4px frame margin:
a **near-square 124×138** window (`ART_W`×`ART_H`). The tile cover-crops the
source with the crop band biased slightly *upward* — the top offset is
`(srcH − cropH) · 0.3` instead of centered — so for a 640×800 source the tile
shows roughly the **y ≈ 26 → 738** band (~89% of the source height), keeping
the smart-cropped focal line (around y=291; y=320 for art cropped before 1.9)
in frame at tile size.

## Holo finishes & per-finish shaders

Holo is **per-copy, not per-card** (2026-07-04): a finish is Axis C of the
`CardVariant` a booster slot rolls (`src/meta/variants.ts`), stored on the
owned copy in `SaveData.collectionVariants`. A card rendered without a
variant gets **no holo** — a **solid per-tier metallic ring** (r silver, sr
champagne-gold, ssr violet, ur crimson; c ringless) + the tier-tinted set symbol still mark
rarity (`RARITY_RING` in `src/ui/CardView.ts`). What each
finish *renders* lives in `src/ui/fx/HoloEffects.ts` (`applyHolo`) and the
shader in `src/ui/fx/IridescencePostFX.ts` (one pipeline, four `mode`s):

| Finish        | Behavior                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------- |
| `none`        | Nothing (the plain-variant majority).                                                            |
| `shiny`       | A cheap Phaser `preFX.addShine` diagonal sweep (WebGL); a drifting sheen `tileSprite` on canvas/lite. |
| `rainbow`     | Shader **mode 2** — **pointer-reactive** prismatic foil bands over value-noise patches; prism `tileSprite` fallback. |
| `pearlescent` | Shader **mode 3** — pink/green oil-slick interference bands, pointer-reactive; pearl `tileSprite` fallback. |
| `fractal`     | A geometric crystal-facet `tileSprite` (all renderers) plus glints.                              |
| `void`        | A dark vignette over the art plus a continuous **inward** mote stream (all renderers; thinned by `particleScale` on lite). |

`rainbow`/`pearlescent`/`fractal` also get a sparse **sparkle particle**
layer (`fx-star`) over the art window. The border-ring shader is **mode 0**
(rainbow flowing along the baked white ring) — it belongs **exclusively** to
the **frame axis** (`rainbow` frame), applied to the ring in `CardView`, not to
the art. Rarity rings are always a plain solid tint (never this shader), so an
iridescent ring unambiguously means a rainbow-frame copy.

Pointer reactivity is fed by `CardView.setHoloPointer(worldX, worldY)`, which
maps a world position into `-1..1` card-relative coordinates and pushes it into
the foil shader (`HoloHandle.setPointer`).

## WebGL vs canvas fallbacks

`src/ui/fx/FXSupport.ts` exposes a single check, `fxAvailable(scene)` (true when
the renderer is WebGL). It is the one branch point for all FX:

- **WebGL:** shaders (`IridescencePostFX`), `preFX` shine, and post-pipelines are
  available.
- **Canvas:** `applyHolo` silently degrades — every finish swaps its shader
  for a baked `tileSprite` overlay (`fx-sheen`/`fx-prism`/`fx-pearl`) — so no
  scene code ever branches on the renderer itself. `fractal`/`void` use
  tileSprite/particle paths on every renderer.

`BootScene` registers the `IridescencePostFX` pipeline only under WebGL.

## Extending

- **New tribe emblem:** add an SVG path to `TRIBE_EMBLEMS` (`TribeEmblems.ts`,
  designed in a 100×100 box centered at 50,50) and route the subtype in
  `emblemFor`.
- **New holo finish:** add it to `HoloFinish` (`src/meta/variants.ts`), give
  it a weight in `DROPS.holo` (`src/config/rules.ts` — the table must keep
  summing to 100), a render branch in `applyHolo` (with a canvas/lite
  fallback), and (if it's a shader) a new `mode` in the `IridescencePostFX`
  fragment shader.
