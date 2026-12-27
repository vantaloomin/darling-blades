<!-- source-of-truth: src/scenes/MainMenuScene.ts, src/scenes/DuelScene.ts, src/scenes/GauntletScene.ts, src/scenes/ShopScene.ts, src/scenes/PackOpeningScene.ts, src/scenes/CollectionScene.ts, src/scenes/DeckBuilderScene.ts, src/scenes/CardShowcaseScene.ts, src/scenes/PreloadScene.ts, src/ui/CardView.ts, src/ui/CardFrameFactory.ts, docs/art-bible/index.md, src/ui/artGate.ts, scripts/gen-scene-art.ts · last-verified: 2026-09-21 -->

# Scene & Menu Art — Direction + Integration Contract

Every non-card visual asset the final game needs: stage backdrops for the eight
Phaser scenes, the card back, and the booster-pack front. This document is the
**binding contract** for authoring them, the parse source for the generation
driver (`scripts/gen-scene-art.ts` reads the entries below the same way
`scripts/gen-card-art.ts` reads the art bible), and the specification a later
integration task implements. Card illustrations are governed by
`docs/art-bible/index.md`; this doc governs everything else.

---

## 1. Global rules (binding)

These apply to **every** entry in section 2. Entries do not restate them and
never contradict them.

- **Same cel-gacha idiom, environment-first.** These are the painted anime
  key-visual environments the card characters live in (the background language
  of `docs/art-bible/index.md` §2) promoted to full frames — clean inked
  environmental linework, hard-edged cel/painted-key-visual rendering, subtle
  depth haze. NOT photoreal, NOT 3D render, NOT rough sketch.
- **These are STAGES, not character splashes.** Deliberately desaturated and
  atmospheric: **characters and cards own saturation, backdrops own mood.**
  Nothing in a backdrop may out-saturate a common card's art or the gold UI
  accents (`#ffd88a`, `#c9a84c`) that render over it. Keep chroma low and
  values deep; the palette anchor is the game's indigo-violet family
  (`#171222`, `#131022`, `#120e20` down to `#0b0812`, `#080610`, `#0d0a14`).
- **NO characters** — or at most distant, unreadable silhouettes where an
  entry explicitly allows them. A backdrop must never compete with card art.
  No faces, no figures, no portrait framing, ever.
- **NO-TEXT hard rule.** No text of any kind anywhere in the image — no words,
  letters, numbers, nameplates, captions, titles, logos, watermarks,
  signatures, calligraphy panels, or CJK glyphs. Banners, seals, and sashes
  render blank or patterned, never lettered. (`scripts/gen-scene-art.ts` rides
  this rule on every prompt as both a positive cue and a negative block,
  exactly like the card driver.)
- **Deliverable: 1280×720 WebP** — the game's design resolution
  (`src/main.ts`, `Phaser.Scale.FIT`), rendered 1:1 with no bleed — **unless
  the entry's Deliverable field says otherwise** (`card-back` and `pack-art`
  are 640×800 portrait).
- **Darkness discipline.** Every backdrop renders UNDER the existing UI —
  lavender text (`#c9bde0`, `#f0e6ff`, `#8f83a8`) and dark plates
  (`#241d3a`, `#2c2344`) drawn directly on top. Each entry lists a
  **Max luminance** line (percent of full white, sRGB relative luminance):
  an average cap for the whole frame, a peak cap for its brightest feature,
  and a tighter cap inside the entry's UI safe zones. Exceed them and UI text
  stops reading; the integration dim (section 3) is a tuning pass, not a
  rescue.
- **Anti-focal composition.** Wide establishing framing; visual interest lives
  at the edges and in atmosphere, never as a strong focal object where UI
  sits. The entry's Composition & safe zones field names the exact regions
  that must stay quiet (low contrast, no high-frequency detail, no hot
  highlights).

---

## 2. Asset entries

Machine-parseable, one entry per asset: `### <Name> — `asset-key`` heading +
fixed fields. The **Prompt** field is one self-contained generation-ready line
ending with the standardized suffix for its class:

- Stage backdrops: `— crisp cel-shaded gacha anime environment art, 1280×720 stage backdrop`
- Card back: `— crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait`
- Pack front: `— crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait`

The **Deliverable** field carries the output dimensions (`<W>×<H>`) that
`gen-scene-art.ts` parses for its per-asset crop.

### Main Menu Key Visual — `scene-mainmenu`
- **Role:** Title screen stage under `MainMenuScene` (currently bare `#0d0a14` — the only scene with no gradient of its own).
- **Deliverable:** 1280×720 WebP (landscape stage).
- **Mood & palette:** The one showpiece backdrop: an Olympian-meets-Three-Kingdoms twilight vista. Deep indigo dusk (`#171222` → `#0b0812`) with a restrained ember-gold horizon (`#c9a84c` desaturated); faint marble cools left, warm lacquer darks right.
- **Composition & safe zones:** Low horizon (bottom ~fifth). Distant marble colonnades and a mountain sanctuary at the far LEFT edge; sweeping Chinese watchtower rooflines and blank war banners at the far RIGHT edge. The center is sky. Safe zones: the central menu column **x 460–820, y 90–710** (title y 140, subtitle y 205, menu items y 300–692, all centered on x 640) stays a calm, near-flat dark gradient band; top-right corner (gold counter) and bottom-left corner (volume control) stay quiet.
- **Max luminance:** average ≤ 18 %; peak ≤ 55 % (horizon glow only, below y ≈ 600); central column and corners ≤ 28 %.
- **Integration:** Image at (640,360), then dim rect `0x0d0a14` at 0.50 over the full frame (raised from the 0.35 starting point 2026-07-03 — the generated vista's horizon glow reaches the lower menu items); added first in `create()` so all text renders above.
- **QA:** Menu hover state (`#ffd700`) must not collide with any warm highlight behind the column; verify title serif at y 140 reads crisply.
- **Prompt:** Twilight fantasy vista where Olympus meets Three Kingdoms China, distant marble colonnades and a mountain sanctuary at the far left edge, sweeping dark watchtower rooflines with blank war banners at the far right edge, a broad calm band of deep indigo dusk sky filling the center, faint ember-gold glow on a low mist-covered horizon, desaturated and atmospheric with no focal object in the middle — crisp cel-shaded gacha anime environment art, 1280×720 stage backdrop

### Duel Battlefield Stage — `scene-duel`
- **Role:** The battlefield under `DuelScene.buildZones()` — the opponent strip plate, the two inset zone plates (0.45–0.5 alpha fills), tiles, and 10px zone labels ALL render over it. Since the 1a "Immersive Fan" redesign (2026-07-04) the backdrop shows THROUGH around the inset plates — more of this art is visible than under the old full-width bands.
- **Deliverable:** 1280×720 WebP (landscape stage).
- **Mood & palette:** The most subdued asset in the program. Night war plain in near-monochrome indigo (`#131022` → `#0a0812`); mood, not scenery.
- **Composition & safe zones:** A vast dark field under low mist, viewed from above the battle lines; the faintest suggestions of distant campfires and torn blank banners at the extreme left/right edges only. NO landmark, no horizon feature, no texture busier than mist anywhere — the whole 1280×720 frame is effectively a safe zone (the strip, both zone plates, the phase rail, and the bottom stage cover or border every region, and the exposed margins must stay featureless).
- **Max luminance:** average ≤ 8 %; peak ≤ 22 % (edge campfire embers only); central 1160px play area ≤ 15 %.
- **Integration:** Replaces the base gradient fill at the top of `buildZones()`; every existing plate/hairline/label draws over it unchanged, plus a dim rect `0x0a0812` at 0.45 between backdrop and plates.
- **QA:** With plates over it, the 10px OPPONENT/YOU labels and land-stack badges must read at a glance; screenshot at hand-fan rest position — no backdrop feature may masquerade as a card edge.
- **Prompt:** Night war plain shrouded in low rolling mist seen from above the battle lines, a vast dark empty field in near-monochrome deep indigo, the faintest ember glints of distant campfires and torn blank banners at the extreme left and right edges, no landmarks, soft dim low-contrast atmosphere throughout — crisp cel-shaded gacha anime environment art, 1280×720 stage backdrop

### Gauntlet Tower — `scene-gauntlet`
- **Role:** Backdrop under `GauntletScene` — right-rail ladder (x 820–1240, y 116–646), left portrait panel (x 166–434, y 132–490), and center text block (x 500–970, y 150–480) render over it.
- **Deliverable:** 1280×720 WebP (landscape stage).
- **Mood & palette:** Mysterious ascent. Slate-indigo night (`#171222` → `#0b0812`) with one cold teal-aurora accent high up, heavily desaturated.
- **Composition & safe zones:** A colossal pagoda-tower silhouette rising from bottom-center-left into aurora-lit clouds, faint floating stone rungs spiraling its flank — the climb reads even mostly occluded. Detail concentrates in the bottom third and extreme top; the middle band y 130–500 (where all three UI blocks sit) stays soft silhouette-on-haze.
- **Max luminance:** average ≤ 12 %; peak ≤ 35 % (aurora crown, above y ≈ 110); middle band ≤ 18 %.
- **Integration:** Replaces the `create()` gradient; dim rect `0x0b0812` at 0.5.
- **QA:** Rung-row stroke states (gold current / grey future) must remain the brightest edges in the rail region; tower silhouette must not create a false column behind the portrait frame.
- **Prompt:** Colossal night pagoda-tower rising from mist into aurora-lit clouds, faint floating stone rungs spiraling up its flank, cold moonlit haze, deep slate-indigo palette with one dim teal aurora glow at the very top of frame, silhouettes only through the middle of frame, dark mysterious low-contrast ascent — crisp cel-shaded gacha anime environment art, 1280×720 stage backdrop

### Merchant Bazaar — `scene-shop`
- **Role:** Backdrop under `ShopScene` — floating pack at (640,360) 238×340, Buy button y 570, title y 70.
- **Deliverable:** 1280×720 WebP (landscape stage).
- **Mood & palette:** Lantern-lit merchant hall interior, warmth allowed but banked: ember lantern accents (`#c9a84c` family, desaturated) over the base indigo (`#171222` → `#0b0812`).
- **Composition & safe zones:** Wooden stalls stacked with scroll cases, card chests, and silk bundles receding into shadow at BOTH side edges; shelf lines converge toward an open, dark center aisle. Safe zone: the central well **x 480–800, y 150–620** (pack + price button) stays open shadow so the shining pack owns it; title band y 40–100 stays quiet.
- **Max luminance:** average ≤ 15 %; peak ≤ 45 % (lantern cores at the edges only); central well ≤ 22 %.
- **Integration:** Replaces the `create()` gradient; dim rect `0x0b0812` at 0.45.
- **QA:** The pack's `preFX` shine must remain the brightest moving element on screen; lantern glow may not bleed into the central well.
- **Prompt:** Dim fantasy merchant bazaar interior, lantern-lit wooden stalls stacked with scroll cases, card chests and silk bundles receding into shadow along both side edges, warm banked ember lantern glow kept desaturated, a dark open aisle filling the center of frame, moody low-contrast interior depth — crisp cel-shaded gacha anime environment art, 1280×720 stage backdrop

### Pack Ritual Treasury — `scene-packopening`
- **Role:** Backdrop under `PackOpeningScene` — pack at (640,340), grid rows start at y 184 with 216px spacing, specials row y 526 at 0.54 card scale, and the post-reveal button tray y 674. The rare-reveal spotlight dims it to 0.7 black at the ritual's peak.
- **Deliverable:** 1280×720 WebP (landscape stage).
- **Mood & palette:** Dim treasury/altar chamber (`#120e20` → `#080610`), near-black violet with sunken gold glints.
- **Composition & safe zones:** A low stone altar dais at bottom-center under a faint shaft of dusty light from above; heaps of coins and relics sunk in deep shadow along the walls; ember-dark braziers. The dais light shaft is vertical and soft, centered near x 640 — it flatters the floating pack without outshining it. Everything above y ≈ 150 fades to black (commons grid + reveal beats live there).
- **Max luminance:** average ≤ 10 %; peak ≤ 30 % (the light shaft core); above y 150 ≤ 12 %.
- **Integration:** Replaces the `create()` gradient; dim rect `0x080610` at 0.5. The existing flash/starburst/slow-mo choreography needs no change.
- **QA:** New-card / new-variant star markers must read against the backdrop at every grid position; inspect-detail panels carry rarity/frame/holo copy, so the backdrop must not compete with those bottom overlays. The shaft must not tint revealed card frames.
- **Prompt:** Dim underground treasury altar chamber, a low stone dais at bottom center under a faint vertical shaft of dusty light, heaps of coins and relics sunk in deep shadow along the walls, ember-dark braziers, near-black violet darkness swallowing the upper half of frame, hushed ceremonial gloom — crisp cel-shaded gacha anime environment art, 1280×720 stage backdrop

### Collection Archive — `scene-collection`
- **Role:** Backdrop under `CollectionScene` — 6×3 thumb grid x 220–1020 / y 210–640, filter chips y 88, pagers at x 80 / x 1200.
- **Deliverable:** 1280×720 WebP (landscape stage).
- **Mood & palette:** Extremely subdued archive/gallery hall. Cool near-black (`#171222` → `#0b0812`), the flattest asset after `scene-duel`.
- **Composition & safe zones:** Tall shadowed shelves and glass display cases receding into darkness at the far left/right edges (outside x 200 / beyond x 1080); a broad flat dark wall behind everything else. NO framed rectangles anywhere — framed shapes read as ghost UI behind a card grid. Center field x 150–1130 stays near-flat.
- **Max luminance:** average ≤ 8 %; peak ≤ 20 % (case-glass glints at the edges); grid region ≤ 12 %.
- **Integration:** Replaces the `create()` gradient; dim rect `0x0b0812` at 0.7 (raised from the 0.6 starting point 2026-07-03 — both generation rolls painted small lantern hotspots at the grid's corner columns; 0.7 keeps the grid region under its effective cap).
- **QA:** Unowned thumbs render at 0.32 alpha — they must still separate from the backdrop; no backdrop edge may align with grid gutters.
- **Prompt:** Extremely subdued archive hall interior, tall shadowed shelves and glass display cases receding into darkness at the far left and right edges, a broad flat near-black wall filling the center, faint cool lamplight pooling low, minimal detail, very low contrast, no rectangular frames — crisp cel-shaded gacha anime environment art, 1280×720 stage backdrop

### War-Room Strategy Table — `scene-deckbuilder`
- **Role:** Backdrop under `DeckBuilderScene` — pool grid on the left, and the right 400px is covered by the existing deck panel (`0x1c1730` at 0.85).
- **Deliverable:** 1280×720 WebP (landscape stage).
- **Mood & palette:** Dim war-room interior, muted slate-violet (`#171222` → `#0b0812`) with lacquered-wood darks.
- **Composition & safe zones:** A great strategy table edge with an UNMARKED campaign map (blank vellum — the no-text rule bites hardest here), brush stands and a shaded lantern in the lower foreground; blank faction banners hanging in shadow behind. Upper half fades to black. Left/center x 40–880 (pool grid + pager glyphs) stays quiet; the right 400px may carry slightly more detail since the panel covers it.
- **Max luminance:** average ≤ 10 %; peak ≤ 25 % (lantern shade rim); pool-grid region ≤ 15 %.
- **Integration:** Replaces the `create()` gradient (drawn before the right-panel fill); dim rect `0x0b0812` at 0.55.
- **QA:** The blank map MUST be blank — no glyph-like markings; 12px status text (bottom-right, `#f0b0a0`) reads against the panel, not the art, but verify anyway at panel alpha 0.85.
- **Prompt:** Dim candlelit war-room interior, the edge of a great strategy table with a blank unmarked vellum campaign map, brush stands and a shaded lantern in the lower foreground, blank faction banners hanging in shadow behind, muted slate-violet palette, upper half of frame fading to black, quiet contemplative gloom — crisp cel-shaded gacha anime environment art, 1280×720 stage backdrop

### Showcase Void — `scene-showcase`
- **Role:** Backdrop under `CardShowcaseScene` — three FX cards at x 256 / 538 / 922, y ≈ 370, title y 48.
- **Deliverable:** 1280×720 WebP (landscape stage).
- **Mood & palette:** Abstract pedestal/spotlight void, deep indigo-black (`#171222` → `#0b0812`) — a jewelry-case nothing that makes holo FX the show.
- **Composition & safe zones:** A dark polished floor plane catching a faint cool reflection across the bottom quarter; one soft god-ray falling from high center into empty space; drifting dust motes; no architecture, no pedestals (card positions may change — the void must not anchor them). Center band y 150–620 stays quiet so all three cards and their labels pop.
- **Max luminance:** average ≤ 8 %; peak ≤ 30 % (god-ray core); center band outside the ray ≤ 12 %.
- **Integration:** Replaces the `create()` gradient; dim rect `0x0b0812` at 0.4.
- **QA:** Galaxy-foil SCREEN blending lightens darks — the void behind the rare (x ≈ 922) must stay deep enough that the nebula reads on the card, not the wall; god-ray must not overlap any card slot.
- **Prompt:** Abstract dark exhibition void, a polished black floor plane catching a faint cool reflection across the bottom of frame, a single soft god-ray falling from high center into empty space, drifting dust motes, deep indigo-black gradient walls with no architecture and no objects, pristine museum stillness — crisp cel-shaded gacha anime environment art, 1280×720 stage backdrop

### Boot Loading Backdrop — `scene-preload`
- **Role:** Behind `PreloadScene`'s "Unsheathing Blades… N%" label at (640,360). Special load order: this file is queued by `BootScene` (the manifest JSON is a build-time import, so Boot can check it) since Preload's own queue is what it decorates.
- **Deliverable:** 1280×720 WebP (landscape stage).
- **Mood & palette:** The quietest asset: near-black void (`#0d0a14` family) with the faintest indigo nebula haze.
- **Composition & safe zones:** A handful of dim stars toward the edges, an almost imperceptible horizon glow at the very bottom; the entire center is empty darkness (the label sits dead center).
- **Max luminance:** average ≤ 6 %; peak ≤ 15 %; center third ≤ 8 %.
- **Integration:** Image at (640,360) added before the label; no dim needed at these levels.
- **QA:** The 22px `#8f83a8` label must read at every progress tick; no star may sit within 200px of center.
- **Prompt:** Near-black cosmic void with the faintest indigo nebula haze, a sparse scattering of dim stars kept toward the frame edges, an almost imperceptible cool glow along the very bottom horizon, the entire center empty and dark, absolute quiet — crisp cel-shaded gacha anime environment art, 1280×720 stage backdrop

### Card Back — `card-back`
- **Role:** The face-down card design. Today `bakeCardFrames` (`src/ui/CardFrameFactory.ts`) paints a procedural 600×840 `cardback` canvas — dark violet radial field (`#3a2a55` → `#171024`) on `#141318`, gold border `#8a6d1f`, inner hairline, and a triple gold diamond sigil with a `#d4af37` core — which `CardView.back` displays at 300×420. **Face-down cards render via `CardView.setCard(null)`, used today by `PackOpeningScene`** (commons dealt face-down + the specials row). Since 2026-08-24 `DuelScene` also renders card backs: the mulligan and bottoming ritual draws the LIBRARY as a stack of them at 124x172, using the active deck's chosen back (save v33). The opponent hand remains a HUD count. Any future face-down context inherits this texture automatically.
- **Deliverable:** 640×800 WebP (portrait, 4:5 — same as card faces).
- **Mood & palette:** Continuity with the procedural back: deep violet field, radial glow, gold filigree (`#8a6d1f`/`#d4af37`), central diamond sigil motif. Richer than a stage (it IS a card object) but darker than any card face.
- **Composition & safe zones:** Ornamental and **fully symmetric on both axes**: central golden diamond sigil, concentric filigree frames, mirrored corner flourishes, subtle arcane line engraving. Integration cover-crops 640×800 → the 600×840 (5:7) texture, cutting **≈ 34 px off each side** — all border ornament and any element whose symmetry matters stays inside **x 34–606**; full height survives. For a new back, put the frame's outer rim on the card's edge (x 34 and x 606, top and bottom), with no plain band outside it (owner, 2026-12-27).
- **Max luminance:** average ≤ 20 %; peak ≤ 60 % (sigil core only) — it must sit visually *behind* face-up cards in the same shot.
- **Integration:** In `bakeCardFrames`, when the real texture is loaded, draw it cover-cropped into the 600×840 `cardback` canvas inside the existing rounded-rect clip (r 34) instead of the procedural painting; `CardView` needs no change. Falls back to the procedural back when absent.
- **QA:** Print-test symmetry (flip horizontal — must be identical within the x 34–606 zone); confirm it reads as "a card back" at 0.1 scale (the deal-in animation's start size); zero letterforms in the engraving.
- **Prompt:** Ornate symmetrical trading-card back design, deep violet field with a soft radial glow behind a central golden diamond sigil, concentric gold filigree frames and mirrored corner flourishes, subtle arcane line engraving, rich dark royal palette, perfect two-axis symmetry, blank of any lettering — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Storm Gold — `card-back-ragnarok-storm-gold`
- **Role:** The `back-ragnarok-storm-gold` cosmetic (`src/meta/cosmetics.ts`). Painted procedurally by `bakeStyledCardBack` until 2026-08-24; the Ragnarök-flavoured back, blurb "Thunder has a filing system. It is mostly gold."
- **Deliverable:** 640×800 WebP (portrait, 4:5 — same as the default back).
- **Mood & palette:** Storm-forged gold on near-black bitumen. Field `#17120d` deepening to `#24180d`, ornament in tarnished bronze-gold `#70531f` rising to a bright `#f1c35b` core. Colder and harder than the house violet back; the metal should read as struck, not gilded.
- **Composition & safe zones:** Ornamental and **fully symmetric on both axes**. A central gold thunder-sigil (a stylised bolt bound inside a ring), concentric Norse knotwork frames, mirrored corner flourishes shaped like anvil horns, faint engraved storm lines radiating outward. Integration cover-crops 640×800 → 600×840, cutting **≈ 34 px off each side** — all border ornament and anything whose symmetry matters stays inside **x 34–606**; full height survives.
- **Max luminance:** average ≤ 20 %; peak ≤ 60 % (bolt core only). It sits behind face-up cards in the same shot and must not out-shout them.
- **Integration:** `bakeCardFrames` draws it cover-cropped into the 600×840 `cardback-back-ragnarok-storm-gold` canvas inside the rounded-rect clip (r 34); falls back to `bakeStyledCardBack` when absent.
- **QA:** Flip horizontal — identical within x 34–606. Reads as a card back at 0.1 scale and at the 124×172 the mulligan library draws. Zero letterforms, no runic writing (knotwork only).
- **Prompt:** Ornate symmetrical trading-card back design, a large brightly lit tarnished-gold thunder sigil of a stylised lightning bolt bound inside a ring filling the centre, heavy bronze and gold Norse knotwork frames clearly visible around it, mirrored corner flourishes shaped like anvil horns, engraved storm lines radiating outward, warm metallic highlights catching every ornament edge, all of it set on a deep charcoal-brown field, perfect two-axis symmetry, blank of any lettering or runes — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Moonlit Veil — `card-back-silver-veil-moonlit`
- **Role:** The `back-silver-veil-moonlit` cosmetic. Procedural until 2026-08-24; blurb "Silver light, a patient crescent, and one secret kept behind glass."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** Cold silver-blue night. Field `#0d1420` to `#101b31`, ornament in slate blue `#324b70` lifting to pale moon-silver `#c4e0ff`. The one back allowed to feel translucent rather than metal.
- **Composition & safe zones:** Ornamental and **fully symmetric on both axes**. A central waning crescent held behind a pane of frosted glass, concentric silver filigree frames of thin interlocking arcs, mirrored corner flourishes like frost growth, a veil of fine parallel hatching drawn across the whole field. Cover-crop 640×800 → 600×840 cuts **≈ 34 px off each side** — keep all ornament inside **x 34–606**.
- **Max luminance:** average ≤ 20 %; peak ≤ 60 % (crescent only). The pale palette makes this the easiest entry to overexpose: keep the field genuinely dark and let only the crescent approach the cap.
- **Integration:** As the default back, into `cardback-back-silver-veil-moonlit`; falls back to `bakeStyledCardBack`.
- **QA:** Flip horizontal — identical within x 34–606. Confirm the average luminance cap holds despite the silver palette. Zero letterforms.
- **Prompt:** Ornate symmetrical trading-card back design on a very dark near-black midnight blue field, a single pale waning crescent moon behind frosted glass as the ONLY bright element, concentric silver filigree frames of thin interlocking arcs rendered dim and shadowed in dark pewter rather than bright silver, mirrored corner flourishes growing like frost kept deep in shadow, a veil of fine parallel hatching across the field, heavily shadowed overall with most of the card in darkness, perfect two-axis symmetry, blank of any lettering — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Cursed Storybook — `card-back-dark-tales-storybook`
- **Role:** The `back-dark-tales-storybook` cosmetic, the Dark Tales back. Procedural until 2026-08-24; blurb "The cover is shut. The story is still making plans."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** Plum leather and tarnished rose. Field `#1a1018` to `#261020`, ornament in deep wine `#6b314f` lifting to dusty rose `#e2a2bd`. It should read as a closed book cover, not a card printed with a book.
- **Composition & safe zones:** Ornamental and **fully symmetric on both axes**. The whole card IS the book: a tooled leather cover with a raised central medallion, a vertical clasp strap running top to bottom through the centre with its lock at the middle, concentric thorned-vine frames, mirrored corner bosses. Cover-crop cuts **≈ 34 px off each side** — keep the clasp and every boss inside **x 34–606**.
- **Max luminance:** average ≤ 20 %; peak ≤ 60 % (the clasp's metal catch only).
- **Integration:** As the default back, into `cardback-back-dark-tales-storybook`; falls back to `bakeStyledCardBack`.
- **QA:** Flip horizontal — identical within x 34–606; the clasp must be dead-centre or the mirror fails. Zero letterforms, and no title panel on the cover.
- **Prompt:** Ornate symmetrical trading-card back design shaped as a closed book cover, tooled plum leather field, a raised central medallion of tarnished rose metal, a vertical clasp strap running the full height through the centre with its lock at the middle, concentric thorned-vine frames, mirrored corner bosses, deep wine and dusty rose palette kept dark, perfect two-axis symmetry, blank of any lettering and no title panel — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Neon Yokai — `card-back-yokai-neon`
- **Role:** The `back-yokai-neon` cosmetic, the Yokai Nights back. Procedural until 2026-08-24; blurb "Bright signs, bad omens, excellent timing."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** Wet black lacquer under cyan sign-light. Field `#071516` to `#071d27`, ornament in deep teal `#0b5554` lifting to a bright fox-fire cyan `#68f3dc`. The only back with an emissive palette, so the darkness discipline does the heavy lifting.
- **Composition & safe zones:** Ornamental and **fully symmetric on both axes**. A central hollow fox-mask emblem, an ornament rather than a character's face, rendered as a single unbroken neon tube line, a torii silhouette framing it, concentric frames of neon piping with visible tube ends, mirrored corner flourishes of drifting fox-fire motes, faint wet reflections below. Cover-crop cuts **≈ 34 px off each side** — keep all piping inside **x 34–606**.
- **Max luminance:** average ≤ 20 %; peak ≤ 60 % (the brightest tube run only). Neon tempts a bright frame: the lacquer field must stay near-black so the tubes read as light rather than as paint.
- **Integration:** As the default back, into `cardback-back-yokai-neon`; falls back to `bakeStyledCardBack`.
- **QA:** Flip horizontal — identical within x 34–606. Confirm the tubes still read at 0.1 scale without blooming into a solid shape. Zero letterforms, and no shop signage or kana anywhere.
- **Prompt:** Ornate symmetrical trading-card back design, near-black wet lacquer field, a central hollow fox-mask emblem hanging as an ornament, an object and not a character's face, drawn as one unbroken cyan neon tube line, a torii silhouette framing it, concentric frames of neon piping with visible tube ends, mirrored corner flourishes of drifting fox-fire motes, faint wet reflections below, emissive teal and cyan on a genuinely dark ground, perfect two-axis symmetry, blank of any lettering, no signage and no kana — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Seed of Light — `card-back-starborne-seed`
- **Role:** The `back-starborne-seed` cosmetic, the Starborne back. Procedural until this asset ships; blurb "Plant one light and count again tomorrow."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** A living hull grown shut around one seed of light. Field hull dusk `#1a1430` to `#241b3e`, ornament in chrome `#8b97a5` lifting to pearl `#c8d2dc`, nebula violet `#7b4bd8` as the soft secondary, and biolume cyan `#5ff0e0` ONLY inside the central seed emblem and its three rising motes — the Mark motif is the one lawful home for cyan, and it stays there.
- **Composition & safe zones:** Ornamental and **fully symmetric on both axes**. The whole card is a pearlescent hull plate: a central teardrop seed emblem inlaid as living light with three small motes rising through it (largest at the base, smallest at the tip), concentric frames of chrome hull ribs, mirrored corner bosses as smooth pearl nodes, faint membrane filigree between the frames. Cover-crop cuts **≈ 34 px off each side** — keep every rib and boss inside **x 34–606**.
- **Max luminance:** average ≤ 20 %; peak ≤ 60 % (the seed core only).
- **Integration:** As the default back, into `cardback-back-starborne-seed`; falls back to `bakeStyledCardBack`.
- **QA:** Flip horizontal — identical within x 34–606; the seed and its three motes must sit dead-centre on the vertical axis. Cyan appears nowhere but the seed and motes. Zero letterforms.
- **Prompt:** Ornate symmetrical trading-card back design shaped as a pearlescent living-hull plate, dark violet-dusk field, a central teardrop seed emblem inlaid as glowing biolume cyan living light with exactly three small round motes rising through it, largest at the base and smallest at the tip, concentric frames of chrome hull ribs, mirrored corner bosses of smooth pearl, faint organic membrane filigree between the frames, chrome and pearl ornament over deep violet dusk with soft nebula violet accents, the cyan strictly confined to the seed and its three motes, perfect two-axis symmetry, blank of any lettering — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Crossed Cutlasses — `card-back-pearls-and-plunder-cutlasses`
- **Role:** The `back-pearls-and-plunder-cutlasses` cosmetic, the Pearls and Plunder back. Live since 2.1.0. Procedural until this asset ships; blurb "Two gold blades and one good pearl on sea blue."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** The lid of a well-kept treasure chest in clear daylight water. Field sea blue `#1f7fa6` deepening to `#123a5c`, ornament in warm gold `#f2cf7a`, the pearl warm white `#fff6ea` with a coral blush `#f7b7a3`. No storm, no night, no black; `#0b2236` is the depth floor, at the outermost rim only.
- **Composition & safe zones:** Ornamental and **mirrored left to right**. The set emblem in the centre: exactly two short curved cutlasses crossed like an X, points up and outward, hilts down, plain straight guards, one large round pearl over the crossing. Around it a round porthole ring of gold rope, two concentric gold frames with stylised wave curls between them, and a small closed scallop shell in each corner. Cover-crop cuts **≈ 34 px off each side**, so every frame and shell stays inside **x 34–606**.
- **Max luminance:** average ≤ 30 %, higher than the other backs because the owner asked for daylight in this set; peak ≤ 70 % (the pearl only). It must still sit behind face-up cards.
- **Integration:** As the default back, into `cardback-back-pearls-and-plunder-cutlasses`; falls back to `bakeStyledCardBack`.
- **QA:** Flip horizontal: the same within x 34–606 apart from which blade passes in front. Exactly two blades and two hilts, each blade in line with its own hilt. The pearl is one clean circle on the centre line. Reads as a card back at 0.1 scale. No skull, no ship, zero letterforms.
- **Prompt:** Ornate symmetrical trading-card back design in clear daylight sea blue `#1f7fa6` deepening to `#123a5c` at the edges, a central flat inlaid emblem: exactly two short curved cutlasses in warm gold `#f2cf7a` crossed like the letter X, both points up and outward, both hilts down, plain straight guards, each blade in one straight line with its own hilt, and one large round pearl in warm white `#fff6ea` with a soft coral blush `#f7b7a3` covering the point where they cross, a round porthole ring of gold rope around the emblem, two concentric gold frames with stylised mirrored wave curls between them, one small closed scallop shell in gold in each corner, cheerful and polished like the lid of a treasure chest, the field kept a mid-dark sea blue so the gold and the pearl stand out, no storm, no night, no black, no skull, no ship, left and right halves mirrored, blank of any lettering, no glyphs — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Silver Grail — `card-back-grail-oath-chalice`
- **Role:** The `back-grail-oath-chalice` cosmetic, free. New in 2.2; the picture was approved on 2026-12-27. Blurb "A silver cup on deep blue, framed in knotwork."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** Moonlit chapel silver on deep blue. Field `#2a4a86` at the centre deepening to `#101d40`, ornament in cool silver `#dfe8f5`, one small sapphire on the cup. `#0b1226` is the depth floor, at the outermost rim only. No gold.
- **Composition & safe zones:** Ornamental and **mirrored left to right**. In the centre: one plain silver chalice with a round foot and a single small sapphire on its bowl, standing inside a round silver ring. Around it: a ring of interlaced knotwork around the emblem, two concentric silver frames with knotwork between them, and a small three-loop knot in each corner. Cover-crop cuts **≈ 34 px off each side**, and the frame runs to the card's edge: its outer rim sits on **x 34 and x 606** and on the top and bottom, with no plain band outside it.
- **Max luminance:** average ≤ 25 %; peak ≤ 65 % (the emblem only). A bought finish is laid over the whole back, so keep the field plain and mid-dark.
- **Integration:** As the default back, into `cardback-back-grail-oath-chalice`; falls back to the drawing in `src/ui/cardBackSigils.ts`.
- **QA:** Flip horizontal: the same within x 34–606. Exactly one cup, upright, on the centre line, with one gem. Every knot strand is continuous. No cross, no light beam. Reads as a card back at 0.1 scale, and is told apart from the other backs at that size. Zero letterforms.
- **Prompt:** Ornate symmetrical trading-card back design like a moonlit chapel treasure, a central flat inlaid emblem: one plain silver chalice with a round foot and a single small sapphire on its bowl, standing inside a round silver ring, with a ring of interlaced knotwork around the emblem, two concentric silver frames with knotwork between them, and a small three-loop knot in each corner. Palette: Moonlit chapel silver on deep blue. Field `#2a4a86` at the centre deepening to `#101d40`, ornament in cool silver `#dfe8f5`, one small sapphire on the cup. The field stays a mid-dark blue so the silver stands out, no gold, no cross, no light beam, left and right halves mirrored, blank of any lettering, no glyphs — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Desert Sun — `card-back-sands-of-the-duat-sun`
- **Role:** The `back-sands-of-the-duat-sun` cosmetic, free. New in 2.2; the picture was approved on 2026-12-27. Blurb "A gold sun set in dark blue stone."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** A painted tomb ceiling: dark blue stone `#24368a` deepening to `#111844`, inlay in warm gold `#f3c04f`, the sun disc in burnt orange `#e2582f`, small touches of teal. `#0c1130` is the depth floor, at the outermost rim only.
- **Composition & safe zones:** Ornamental and **mirrored left to right**. In the centre: one round burnt-orange sun disc with straight gold rays of alternating length, above one pair of spread wings in gold and teal inlay. Around it: two concentric gold frames with a stepped square-key pattern between them, and a square key in each corner. Cover-crop cuts **≈ 34 px off each side**, and the frame runs to the card's edge: its outer rim sits on **x 34 and x 606** and on the top and bottom, with no plain band outside it.
- **Max luminance:** average ≤ 25 %; peak ≤ 65 % (the emblem only). A bought finish is laid over the whole back, so keep the field plain and mid-dark.
- **Integration:** As the default back, into `cardback-back-sands-of-the-duat-sun`; falls back to the drawing in `src/ui/cardBackSigils.ts`.
- **QA:** Flip horizontal: the same within x 34–606. Exactly one disc and two wings, the same length on both sides. The rays are evenly spaced. No eye, no scarab, no hieroglyphs or anything that could pass for writing. Reads as a card back at 0.1 scale, and is told apart from the other backs at that size. Zero letterforms.
- **Prompt:** Ornate symmetrical trading-card back design like inlaid stone from a royal tomb, a central flat inlaid emblem: one round burnt-orange sun disc with straight gold rays of alternating length, above one pair of spread wings in gold and teal inlay, with two concentric gold frames with a stepped square-key pattern between them, and a square key in each corner. Palette: A painted tomb ceiling: dark blue stone `#24368a` deepening to `#111844`, inlay in warm gold `#f3c04f`, the sun disc in burnt orange `#e2582f`, small touches of teal. The field stays a dark blue stone so the gold stands out, no eye, no scarab, no hieroglyphs, left and right halves mirrored, blank of any lettering, no glyphs — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Drowned Lantern — `card-back-drowned-deep-lantern`
- **Role:** The `back-drowned-deep-lantern` cosmetic, free. New in 2.2; the picture was approved on 2026-12-27. Blurb "A green lantern, still lit on the sea floor."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** Deep green water, still and quiet. Field `#0f4d43` deepening to `#04201d`, ornament in old brass, the flame pale green `#a6f7b8`. `#041411` is the depth floor, at the outermost rim only.
- **Composition & safe zones:** Ornamental and **mirrored left to right**. In the centre: one closed brass ship lantern with a ring handle and four plain panes, a single pale green flame inside, and a few small round bubbles rising above it. Around it: two concentric frames of weathered brass with mirrored fronds of kelp between them, and a small round rivet in each corner. Cover-crop cuts **≈ 34 px off each side**, and the frame runs to the card's edge: its outer rim sits on **x 34 and x 606** and on the top and bottom, with no plain band outside it.
- **Max luminance:** average ≤ 25 %; peak ≤ 65 % (the emblem only). A bought finish is laid over the whole back, so keep the field plain and mid-dark.
- **Integration:** As the default back, into `cardback-back-drowned-deep-lantern`; falls back to the drawing in `src/ui/cardBackSigils.ts`.
- **QA:** Flip horizontal: the same within x 34–606. Exactly one lantern and one flame, on the centre line. The handle joins the lid at both ends. No creature, no skull, no hand. Reads as a card back at 0.1 scale, and is told apart from the other backs at that size. Zero letterforms.
- **Prompt:** Ornate symmetrical trading-card back design like brass fittings from a sunken ship, a central flat inlaid emblem: one closed brass ship lantern with a ring handle and four plain panes, a single pale green flame inside, and a few small round bubbles rising above it, with two concentric frames of weathered brass with mirrored fronds of kelp between them, and a small round rivet in each corner. Palette: Deep green water, still and quiet. Field `#0f4d43` deepening to `#04201d`, ornament in old brass, the flame pale green `#a6f7b8`. The field stays a dark green so the flame stands out, no creature, no skull, no hand, left and right halves mirrored, blank of any lettering, no glyphs — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Gauntlet Gate — `card-back-reward-gauntlet`
- **Role:** The `back-reward-gauntlet` cosmetic, earned by clearing the Gauntlet. New in 2.2; the picture was approved on 2026-12-27. Blurb "An iron gate under a gold crown."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** A castle gate by firelight. Field dark stone brown `#4d3a3a` deepening to `#1b1315`, ironwork in cool steel, a low red glow behind the bars, the crown and frames in gold `#f2c65a`. `#120f10` is the depth floor, at the outermost rim only.
- **Composition & safe zones:** Ornamental and **mirrored left to right**. In the centre: one arched iron portcullis with straight vertical and horizontal bars and pointed feet, a low red glow behind it, and one gold crown with three points and one ruby above the arch. Around it: two concentric gold frames with small iron studs between them, and a triangular gold corner plate in each corner. Cover-crop cuts **≈ 34 px off each side**, and the frame runs to the card's edge: its outer rim sits on **x 34 and x 606** and on the top and bottom, with no plain band outside it.
- **Max luminance:** average ≤ 25 %; peak ≤ 65 % (the emblem only). A bought finish is laid over the whole back, so keep the field plain and mid-dark.
- **Integration:** As the default back, into `cardback-back-reward-gauntlet`; falls back to the drawing in `src/ui/cardBackSigils.ts`.
- **QA:** Flip horizontal: the same within x 34–606. Exactly one gate and one crown, both on the centre line. The bars are straight, evenly spaced and meet the arch. No figure behind the gate, no weapon. Reads as a card back at 0.1 scale, and is told apart from the other backs at that size. Zero letterforms.
- **Prompt:** Ornate symmetrical trading-card back design like the gate of a champion's hall, a central flat inlaid emblem: one arched iron portcullis with straight vertical and horizontal bars and pointed feet, a low red glow behind it, and one gold crown with three points and one ruby above the arch, with two concentric gold frames with small iron studs between them, and a triangular gold corner plate in each corner. Palette: A castle gate by firelight. Field dark stone brown `#4d3a3a` deepening to `#1b1315`, ironwork in cool steel, a low red glow behind the bars, the crown and frames in gold `#f2c65a`. The field stays a dark warm stone so the gold and steel stand out, no figure, no weapon, left and right halves mirrored, blank of any lettering, no glyphs — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Hundred Darlings — `card-back-reward-hundred-darlings`
- **Role:** The `back-reward-hundred-darlings` cosmetic, earned by winning with 100 different Darlings. New in 2.2; the picture was approved on 2026-12-27. Blurb "A rose-gold crown in a ring of small gems."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** A jewel case lined in deep rose. Field `#8a2c55` deepening to `#360f24`, ornament in rose gold `#f6c2a6`, small gems in many soft colors. `#1c0a14` is the depth floor, at the outermost rim only.
- **Composition & safe zones:** Ornamental and **mirrored left to right**. In the centre: one rose-gold crown with three points and three pink gems along its band. Around it: a ring of about twenty small round gems in different colors, evenly spaced, around the emblem, two concentric rose-gold frames, and a slim curled flourish in each corner. Cover-crop cuts **≈ 34 px off each side**, and the frame runs to the card's edge: its outer rim sits on **x 34 and x 606** and on the top and bottom, with no plain band outside it.
- **Max luminance:** average ≤ 25 %; peak ≤ 65 % (the emblem only). A bought finish is laid over the whole back, so keep the field plain and mid-dark.
- **Integration:** As the default back, into `cardback-back-reward-hundred-darlings`; falls back to the drawing in `src/ui/cardBackSigils.ts`.
- **QA:** Flip horizontal: the same within x 34–606. Exactly one crown, on the centre line, with three points. The gems are the same size and evenly spaced. No face, no figure, no heart. Reads as a card back at 0.1 scale, and is told apart from the other backs at that size. Zero letterforms.
- **Prompt:** Ornate symmetrical trading-card back design like the lid of a jewel case, a central flat inlaid emblem: one rose-gold crown with three points and three pink gems along its band, with a ring of about twenty small round gems in different colors, evenly spaced, around the emblem, two concentric rose-gold frames, and a slim curled flourish in each corner. Palette: A jewel case lined in deep rose. Field `#8a2c55` deepening to `#360f24`, ornament in rose gold `#f6c2a6`, small gems in many soft colors. The field stays a deep rose so the rose gold stands out, no face, no figure, no heart, left and right halves mirrored, blank of any lettering, no glyphs — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Back, Five-Color Seal — `card-back-reward-every-card`
- **Role:** The `back-reward-every-card` cosmetic, earned by owning every card. New in 2.2; the picture was approved on 2026-12-27. Blurb "All five colors set in one gold seal."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** The grandest back in the game, and still quiet. Field dark slate violet, ornament in bright gold `#ffd76a`, and the five colors only in the gems: white `#f5f0dc`, blue `#4a90e2`, black `#4a3b63`, red `#e2543f`, green `#4caf6a`.
- **Composition & safe zones:** Ornamental and **mirrored left to right**. In the centre: one round gold seal with five round gems set on a circle, clockwise from the top white, blue, black, red and green, and one clear gem in the middle. Around it: a halo of fine straight gold rays around the seal, two concentric gold frames, and a gold diamond in a ring in each corner. Cover-crop cuts **≈ 34 px off each side**, and the frame runs to the card's edge: its outer rim sits on **x 34 and x 606** and on the top and bottom, with no plain band outside it.
- **Max luminance:** average ≤ 25 %; peak ≤ 65 % (the emblem only). A bought finish is laid over the whole back, so keep the field plain and mid-dark.
- **Integration:** As the default back, into `cardback-back-reward-every-card`; falls back to the drawing in `src/ui/cardBackSigils.ts`.
- **QA:** Flip horizontal: the same within x 34–606. Exactly five outer gems and one centre gem, in that order. The halves mirror apart from the gem colors. No mana symbol, no numerals. Reads as a card back at 0.1 scale, and is told apart from the other backs at that size. Zero letterforms.
- **Prompt:** Ornate symmetrical trading-card back design like a royal seal of office, a central flat inlaid emblem: one round gold seal with five round gems set on a circle, clockwise from the top white, blue, black, red and green, and one clear gem in the middle, with a halo of fine straight gold rays around the seal, two concentric gold frames, and a gold diamond in a ring in each corner. Palette: The grandest back in the game, and still quiet. Field dark slate violet, ornament in bright gold `#ffd76a`, and the five colors only in the gems: white `#f5f0dc`, blue `#4a90e2`, black `#4a3b63`, red `#e2543f`, green `#4caf6a`. The field stays a dark slate violet so the gold stands out, no symbols inside the gems, no numerals, left and right halves mirrored, blank of any lettering, no glyphs — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait
### Card Back, Brass Clock — `card-back-brass-court-clock`
- **Role:** The `back-brass-court-clock` cosmetic, The Brass Court back. Hidden with its set until `FEATURES.brassCourtLive` flips. Drawn in code until this asset ships; blurb "A brass gear with a clock face in it."
- **Deliverable:** 640×800 WebP (portrait, 4:5).
- **Mood & palette:** The lid of an old instrument case. Field soot brown `#3a261a` deepening to dark green `#1d3a33`, ornament in aged brass `#d9a441`, the clock face in warm cream `#f1e3c4`. Soft lamplight and a little coal haze, the smoke strength the owner picks for the card pictures; `#17100b` is the depth floor, at the outermost rim only.
- **Composition & safe zones:** Ornamental and **mirrored left to right**, apart from the clock hands. In the centre one twelve-toothed gear with a clock face inside it: twelve plain marks, no numerals, exactly two hands meeting at the centre. Around it two concentric brass frames with evenly spaced rivets between them, and one small gear in each corner, its teeth not touching the frame. Cover-crop cuts **≈ 34 px off each side**, so every frame and gear stays inside **x 34–606**.
- **Max luminance:** average ≤ 25 %; peak ≤ 65 % (the clock face only). It must sit behind face-up cards.
- **Integration:** As the default back, into `cardback-back-brass-court-clock`; falls back to `bakeStyledCardBack`.
- **QA:** Flip horizontal: the same within x 34–606 apart from the hands. Exactly twelve marks and two hands, no numerals. Teeth evenly spaced and all the same size. Reads as a card back at 0.1 scale. Zero letterforms.
- **Prompt:** Ornate symmetrical trading-card back design on a soot brown field `#3a261a` deepening to dark green `#1d3a33` at the edges, a central flat inlaid emblem: one large gear in aged brass `#d9a441` with exactly twelve even teeth, and inside it a round clock face in warm cream `#f1e3c4` with exactly twelve plain dark marks, no numerals, and exactly two dark hands meeting at the centre, two concentric aged brass frames around the emblem with small evenly spaced rivets between them, one small brass gear in each corner clear of the frame, soft warm lamplight and a faint coal haze, slightly worn metal, muted color, perfect left-right symmetry apart from the clock hands, blank of any lettering or numbers — crisp cel-shaded gacha anime ornamental card-back art, 640×800 portrait

### Card Backs, the Story heroines and bosses — `card-back-story-guanyu`, `card-back-story-persephone`, `card-back-story-yutu`, `card-back-story-simayi`, `card-back-story-aoguang`
- **Role:** A heroine's is earned by clearing Story Mode's Act 2 as her; Sima Yi's and Ao Guang's by clearing Act 1 and Act 2 with all three heroines. Built, not generated: `python scripts/story-card-backs.py` sets the Story portrait over a background from her story (a heroine's Act 1 opening, a boss's duel) inside a metal frame. Run it again when either picture changes.
- **Deliverable:** 600×840 WebP, the size a card back is baked at, so nothing is cropped.
- **QA:** Her face, her weapon or keepsake and both ears of Yutu stay inside the frame. Each reads at 0.1 scale by its color: green, crimson and violet, pale blue, black and silver, royal blue and gold.

The Story playmats use the Story backgrounds as they are (`picture` in `src/meta/cosmetics.ts`), shaded in code. Raise the playmat's backdrop `alpha` when the phase list beside the board gets hard to read.

### Booster Pack Front — `pack-art`
- **Role:** The booster pack shown floating in `ShopScene` and torn open in `PackOpeningScene`. Today `bakePackArt` (`src/scenes/ShopScene.ts`, shared) paints a procedural 280×400 canvas displayed at 238×340: violet gradient (`#3a2a63` → `#1c1433` → `#4a1c4a`), gold border `#c9a84c`, dark crimp bands top/bottom (26px each at texture scale), a foil shimmer band, and a triple gold diamond sigil. **The pack face is intentionally text-free.**
- **Deliverable:** 640×800 WebP (portrait).
- **Mood & palette:** Product-hero continuity with the procedural pack: dark royal violet deepening toward top and bottom, gold trim, central radiant diamond sigil over a restrained violet-magenta nebula. This is the ONE asset allowed near card-art saturation — it's merchandise, not a stage.
- **Composition & safe zones:** Integration cover-crops 640×800 → 560×800 (7:10), cutting **≈ 40 px off each side** — keep all trim and the sigil inside **x 40–600**. Keep the top and bottom **~52 px free of ornament** because code overlays the crimp zones there.

> **The crimp-zone rule (binding for every pack front).** "Free of ornament"
> means no trim, filigree, sigil, or glints in the top and bottom ~52 px. It
> does **not** mean paint a bar there: the background art must run all the way
> to the top and bottom edges. A source that bakes its own flat dark bars ends
> up letterboxed twice, because `bakePackArt` stamps the crimp over whatever it
> is given. Measured 2026-07-29, the three sources authored under the earlier
> "solid matte near-black bars, as if masked off" phrasing had baked bars of
> 73/72 px (Gothic Monsters), 52/52 px (Dark Tales), and 69/67 px (Yokai
> Nights), wasting 13–18 % of each pack face; the four older sources carry 0–7
> px and always rendered correctly. Those three are compensated in code by
> `PackArtOpts.trimY` in `src/scenes/ShopScene.ts`. **If any of them is ever
> regenerated under the corrected wording above, drop its `trimY` back to 0.**
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (sigil core / foil glints).
- **Integration:** In `bakePackArt`, when the real texture is loaded, draw it cover-cropped into the 280×400 canvas inside the rounded clip (r 14), then re-stamp only the crimp bands over it; both consuming scenes pick it up automatically via the shared `packart` texture key.
- **QA:** Verify the pack still reads as a sealed product (not a card) at 238×340 with the shine FX; crimp zones plain; zero baked letterforms.
- **Prompt:** Booster pack front key art, a radiant golden diamond sigil floating over a restrained swirling violet and magenta nebula, ornate gold trim frame, faint sparkling foil glints, dark royal-violet field deepening toward the plain top and bottom edges, dramatic sealed-product presentation with no lettering — crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait

### Ragnarök Booster Pack Front — `pack-art-ragnarok`
- **Role:** The Ragnarök expansion booster in `ShopScene`'s three-pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` under the `packart-ragnarok` key; until this asset ships the SKU falls back to the procedural tinted pack.
- **Deliverable:** 640×800 WebP (portrait).
- **Mood & palette:** The set's twilight-of-the-gods identity as sealed product: ash-grey storm field, ember-orange rim light, raven-black wings, glacier teal accents, gold trim continuity with the base pack. Same product-hero saturation allowance as `pack-art`.
- **Composition & safe zones:** Identical to `pack-art` — cover-crop cuts ≈40 px per side (keep trim + sigil inside x 40–600); top and bottom ~52 px bands plain for the code-stamped crimps.
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (ember glints / sigil core).
- **Integration:** `bakePackArt(scene, { key: 'packart-ragnarok', sceneArtKey: 'scene-pack-art-ragnarok' })` — already wired; the asset landing on disk + manifest is the whole switch.
- **QA:** Reads as sealed product at 238×340; crimp zones plain; zero letterforms (Norse knotwork stays abstract — no runes).
- **Prompt:** Booster pack front key art, a golden diamond sigil wreathed in raven wings floating over an ash-grey storm sky with ember-orange rim light and a faint glacier-teal aurora, abstract Norse knotwork gold trim frame with no runes, faint sparkling foil glints, dark field deepening toward the plain top and bottom edges, dramatic sealed-product presentation with no lettering — crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait

### Celtic Fae Booster Pack Front — `pack-art-celtic-fae`
- **Role:** The Celtic Fae expansion booster in `ShopScene`'s three-pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `CELTIC_FAE_PACK_ART`; until this asset ships the SKU falls back to the procedural silver-green tinted pack.
- **Deliverable:** 640×800 WebP (portrait).
- **Mood & palette:** The Silver Veil as sealed product: silver moonlight over moss green, blackthorn silhouettes, drifting mist, pale gold torc-like trim, a glassy-pool shimmer. Gold trim continuity with the other packs.
- **Composition & safe zones:** Identical to `pack-art` — keep trim + sigil inside x 40–600; top and bottom ~52 px bands plain for the code-stamped crimps.
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (moon glints / sigil core).
- **Integration:** `bakePackArt(scene, CELTIC_FAE_PACK_ART)` — already wired; the asset landing on disk + manifest is the whole switch.
- **QA:** Reads as sealed product at 238×340; crimp zones plain; zero letterforms (no ogham marks — keep stones/trim abstract).
- **Prompt:** Booster pack front key art, a pale golden diamond sigil crowned with blackthorn floating over silver moonlit mist and deep moss-green twilight, thin silver-and-gold trim frame like a woven torc, faint glassy foil shimmer and drifting fae light motes, dark field deepening toward the plain top and bottom edges, dramatic sealed-product presentation with no lettering and no ogham marks — crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait

### Arthurian Court Booster Pack Front — `pack-art-arthurian-court`
- **Role:** The Arthurian Court expansion booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `ARTHURIAN_COURT_PACK_ART`; until this asset ships the SKU falls back to the procedural white-gold tinted pack.
- **Deliverable:** 640×800 WebP (portrait).
- **Mood & palette:** The Grail Oath as sealed product: polished steel and white-gold radiance over deep twilight blue, a grail glow at the sigil's heart, crimson pennant accents, chapel-window glints. Gold trim continuity with the other packs.
- **Composition & safe zones:** Identical to `pack-art` — keep trim + sigil inside x 40–600; top and bottom ~52 px bands plain for the code-stamped crimps.
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (grail glow / steel glints).
- **Integration:** `bakePackArt(scene, ARTHURIAN_COURT_PACK_ART)` — already wired; the asset landing on disk + manifest is the whole switch.
- **QA:** Reads as sealed product at 238×340; crimp zones plain; zero letterforms (heraldry stays pure imagery).
- **Prompt:** Booster pack front key art, an upright sword-in-stone sigil haloed by soft grail radiance floating over deep twilight blue and polished-steel sheen, thin white-gold trim frame like cathedral filigree, faint crimson pennant ribbons and chapel-window glints, dark field deepening toward the plain top and bottom edges, dramatic sealed-product presentation with no lettering and no heraldic text — crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait

### Gothic Monsters Booster Pack Front — `pack-art-gothic-monsters`
- **Role:** The Gothic Monsters expansion booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `GOTHIC_MONSTERS_PACK_ART` (`packart-gothic-monsters` / `scene-pack-art-gothic-monsters`); until this asset ships the SKU falls back to the procedural crimson-tinted pack.
- **Deliverable:** 640×800 WebP (portrait).
- **Mood & palette:** Nocturne Manor as sealed product: crimson velvet and black lace over moonlit stone, cathedral-gold trim, candle-warm glow against storm cold, grave roses at the sigil's foot and one thin white-lightning glint. Same product-hero saturation allowance as `pack-art`; luxurious, never grimy.
- **Composition & safe zones:** Identical to `pack-art` — cover-crop cuts ≈40 px per side (keep trim + sigil inside x 40–600); the top and bottom ~52 px are the code-stamped crimp zones, so no filigree, trim, lace, roses, glints, or ornament of any kind may enter them (user review 2026-07-18: the prior render ran filigree into the crimp bands), but the background must still run through them to the edge. See the crimp-zone rule under `pack-art`.
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (candle glints / lightning glint / sigil core).
- **Integration:** `bakePackArt(scene, GOTHIC_MONSTERS_PACK_ART)` — already wired; the asset landing on disk + manifest is the whole switch.
- **QA:** Reads as sealed product at 238×340; crimp zones unornamented but still carrying background to the edge, never flat bars, per the crimp-zone rule; zero letterforms (invitations, seals, and lace stay blank or patterned, never lettered).
- **Prompt:** Booster pack front key art, the top and bottom edges carrying only quiet unornamented background atmosphere that runs all the way to the edge, zero ornament, zero gold, zero trim, zero filigree, zero pattern there, and never a flat black bar or letterbox, a golden diamond sigil wreathed in black lace and dark crimson grave roses floating over rich crimson velvet drapery and moonlit gothic stone, warm candlelight rising from below against a cold storm-blue upper gloom crossed by one thin white lightning glint, ornate cathedral-gold trim frame confined to the middle of the composition, faint sparkling foil glints only in the central art, all decoration ending well before the top and bottom edges, dramatic sealed-product presentation with no lettering, crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait — the top and bottom edges carrying only quiet unornamented background atmosphere that runs all the way to the edge, zero ornament, zero gold, zero trim, zero filigree, zero pattern there, and never a flat black bar or letterbox

### Dark Tales Booster Pack Front — `pack-art-dark-tales`
- **Role:** The Dark Tales expansion booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `DARK_TALES_PACK_ART` (`packart-dark-tales` / `scene-pack-art-dark-tales`); until this asset ships the SKU falls back to the procedural midnight-violet tinted pack.
- **Deliverable:** 640×800 WebP (portrait).
- **Mood & palette:** Dark Tales as sealed product: midnight blue-violet gloom over silver-thorned briar, gold-leaf storybook filigree, pale moonlight, a single glass-slipper glint at the sigil's foot. Distinct from Nocturne Manor's crimson velvet: this pack reads as a cursed fairytale storybook, glamorous and adult, never cute. Same product-hero saturation allowance as `pack-art`.
- **Composition & safe zones:** Identical to `pack-art` — cover-crop cuts ≈40 px per side (keep trim + sigil inside x 40–600); the top and bottom ~52 px are the code-stamped crimp zones, so no filigree, trim, thorns, glints, or ornament of any kind may enter them (the Gothic Monsters lesson, user review 2026-07-18), but the background must still run through them to the edge. See the crimp-zone rule under `pack-art`.
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (moonlight / slipper glint / sigil core).
- **Integration:** `bakePackArt(scene, DARK_TALES_PACK_ART)` — already wired; the asset landing on disk + manifest is the whole switch.
- **QA:** Reads as sealed product at 238×340; crimp zones unornamented but still carrying background to the edge, never flat bars, per the crimp-zone rule; zero letterforms (the storybook motif stays closed or shows blank decorative pages, never lettered).
- **Prompt:** Booster pack front key art, the top and bottom edges carrying only quiet unornamented background atmosphere that runs all the way to the edge, zero ornament, zero gold, zero trim, zero filigree, zero pattern there, and never a flat black bar or letterbox, a golden diamond sigil wreathed in silver briar thorns and deep violet rose vines floating over a closed gold-leaf storybook and midnight blue-violet gloom, pale moonlight falling from above and one small glass-slipper glint below the sigil, ornate gold trim frame confined to the middle of the composition, faint sparkling foil glints only in the central art, all decoration ending well before the top and bottom edges, dramatic sealed-product presentation with no lettering, crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait — the top and bottom edges carrying only quiet unornamented background atmosphere that runs all the way to the edge, zero ornament, zero gold, zero trim, zero filigree, zero pattern there, and never a flat black bar or letterbox

### Yokai Nights Booster Pack Front — `pack-art-yokai-nights`
- **Role:** The Yokai Nights expansion booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `YOKAI_NIGHTS_PACK_ART` (`packart-yokai-nights` / `scene-pack-art-yokai-nights`); until this asset ships the SKU falls back to the procedural teal-tinted pack.
- **Deliverable:** 640×800 WebP (portrait).
- **Mood & palette:** Yokai Nights as sealed product: electric magenta and cyan neon against rain-slick black glass, holographic lantern glow, a blank kitsune mask and thin neon torii silhouette behind the sigil, gold trim continuity with the other packs. Deliberately apart from Nocturne Manor's crimson velvet and Dark Tales' midnight violet: this pack reads as neon-noir yokai metropolis merchandise, glamorous and adult, never cute. Same product-hero saturation allowance as `pack-art`.
- **Composition & safe zones:** Identical to `pack-art` — cover-crop cuts ≈40 px per side (keep trim + sigil inside x 40–600); the top and bottom ~52 px are the code-stamped crimp zones, so no filigree, trim, neon tubes, rain streaks, glints, or ornament of any kind may enter them (the Gothic Monsters lesson, user review 2026-07-18), but the background must still run through them to the edge. See the crimp-zone rule under `pack-art`.
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (neon glow / holo glints / sigil core).
- **Integration:** `bakePackArt(scene, YOKAI_NIGHTS_PACK_ART)` — already wired; the asset landing on disk + manifest is the whole switch.
- **QA:** Reads as sealed product at 238×340; crimp zones unornamented but still carrying background to the edge, never flat bars, per the crimp-zone rule; zero letterforms (every lantern panel and holo screen is blank or carries a single geometric emblem, never glyph columns — the set's blank-signage rule applies at pack scale too).
- **Prompt:** Booster pack front key art, the top and bottom edges carrying only quiet unornamented background atmosphere that runs all the way to the edge, zero ornament, zero gold, zero trim, zero neon, zero pattern there, and never a flat black bar or letterbox, a golden diamond sigil glowing like a holographic emblem before a blank white kitsune mask and a thin electric magenta torii gate silhouette, floating over rain-slick black glass towers with cyan and magenta neon reflections and blank holographic lantern panels, ornate gold trim frame confined to the middle of the composition, faint sparkling foil glints only in the central art, all decoration ending well before the top and bottom edges, dramatic sealed-product presentation with no lettering and no glyphs on any lantern or screen, crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait — the top and bottom edges carrying only quiet unornamented background atmosphere that runs all the way to the edge, zero ornament, zero gold, zero trim, zero neon, zero pattern there, and never a flat black bar or letterbox

### Sands of the Duat Booster Pack Front — `pack-art-sands-of-the-duat`
- **Role:** The Sands of the Duat expansion booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `SANDS_OF_THE_DUAT_PACK_ART` (`packart-sands-of-the-duat` / `scene-pack-art-sands-of-the-duat`); until this asset ships the SKU falls back to the procedural lapis-tinted pack. The SKU itself is liveness-gated: it enters the shop row only when `FEATURES.duatLive` flips at the shared balance pass.
- **Deliverable:** 640×800 WebP (portrait).
- **Mood & palette:** The Sealed Door (promoted from the drafts-file brief): a vertical lapis panel framed by a deliberately blank gold cartouche border, Bastet's profile as a flat gold-leaf silhouette backed by a rising barge-fire sun disc, sandstone texture at the panel edges only, a hairline crack across the middle of the intact seal as the tear line. Exactly three lapis values `#16294f` / `#1f3f7a` / `#2f5fae`, two gold values `#c9a84c` / `#e8c95a`, one barge-fire value `#ff8a3d`. No heart-red `#c8253a` anywhere on the pack; no true black — resin brown `#3a2a1c` is the depth floor. Deliberately apart from the three night packs: this pack reads as sealed tomb-door product, monumental and bright-metaled, never cluttered.
- **Composition & safe zones:** Identical to `pack-art` — cover-crop cuts ≈40 px per side (keep border + profile inside x 40–600); the top and bottom ~52 px are the code-stamped crimp zones, so no cartouche border, gold trim, fire glow, dust motes, or ornament of any kind may enter them (the Gothic Monsters lesson, user review 2026-07-18), but the lapis panel background must still run through them to the edge. See the crimp-zone rule under `pack-art`. Symmetrical, vertical, and sealed; the Bastet profile stays a flat silhouette with no facial detail; the hairline tear crosses the middle.
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (sun disc / gold leaf / seal glint).
- **Integration:** `bakePackArt(scene, SANDS_OF_THE_DUAT_PACK_ART)` — wired with the SKU; the asset landing on disk + manifest is the whole switch.
- **QA:** Reads as sealed product at 238×340; crimp zones unornamented but still carrying lapis background to the edge, never flat bars; zero letterforms (the cartouche border and every band stays blank — the set's NO-TEXT register applies at pack scale); the set symbol is a shape-only gold mark, never letters or glyph-like writing.
- **Prompt:** Booster pack front key art, the top and bottom edges carrying only quiet unornamented lapis panel background that runs all the way to the edge, zero ornament, zero gold, zero trim, zero fire glow, zero pattern there, and never a flat black bar or letterbox, a symmetrical vertical sealed tomb door as sealed product, lapis panel in exactly three lapis values `#16294f`, `#1f3f7a`, `#2f5fae`, framed by a deliberately blank gold cartouche border in exactly two gold values `#c9a84c`, `#e8c95a` confined to the middle of the composition, flat gold-leaf Bastet cat-profile silhouette with no facial detail backed by one rising barge-fire orange sun disc `#ff8a3d` as named practical key, sandstone texture only at the panel edges, one hairline crack across the middle of the intact seal, one lapis-cool rim from the panel edge and seal inlay, faint gold foil glints only in the central art, all decoration ending well before the top and bottom edges, dramatic sealed-product presentation with no lettering, NO-TEXT, no hieroglyphs, no glyphs, no writing, no inscriptions, no face detail, no characters, no heart-red anywhere, no true black, darkest visible value resin brown `#3a2a1c`, crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait — the top and bottom edges carrying only quiet unornamented lapis background that runs all the way to the edge, zero ornament, zero gold, zero trim, zero pattern there, and never a flat black bar or letterbox

### Starborne Booster Pack Front — `pack-art-starborne`
- **Role:** The Starborne expansion booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `STARBORNE_PACK_ART` (`packart-starborne` / `scene-pack-art-starborne`); until this asset ships the SKU falls back to the procedural violet-tinted pack.
- **Deliverable:** 640×800 WebP (portrait).
- **Mood & palette:** A living hull wrapped as product: a vertical pearlescent hull panel with breathing seams, framed by a deliberately blank chrome border, the seed-of-light set emblem at centre as inlaid living light, a violet cloudbank glow behind the panel edges. Exactly three hull values `#e8ecf5` / `#c8d2dc` / `#8b97a5`, two violet values `#7b4bd8` / `#2a2140`, and biolume cyan `#5ff0e0` ONLY in the seed emblem and its three motes. No true black — hull dusk `#2a2140` is the depth floor. Apart from every other pack: this one reads as grown, not manufactured.
- **Composition & safe zones:** Identical to `pack-art` — cover-crop cuts ≈40 px per side (keep border + emblem inside x 40–600); the top and bottom ~52 px are the code-stamped crimp zones, so no border, chrome trim, glow, motes, or ornament of any kind may enter them, but the pearl hull panel background must still run through them to the edge. Symmetrical and vertical; the seed emblem stays a flat inlaid shape with no scene behind it; one hairline seam crosses the middle as the tear line.
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (the seed core and one pearl highlight).
- **Integration:** `bakePackArt(scene, STARBORNE_PACK_ART)` — wired with the SKU; the asset landing on disk + manifest is the whole switch.
- **QA:** Reads as sealed product at 238×340; crimp zones unornamented but still carrying pearl background to the edge, never flat bars; cyan confined to the seed emblem; zero letterforms — the set's NO-TEXT register applies at pack scale.
- **Prompt:** Booster pack front key art, the top and bottom edges carrying only quiet unornamented pearl hull background that runs all the way to the edge, zero ornament, zero chrome, zero trim, zero glow, zero pattern there, and never a flat black bar or letterbox, a symmetrical vertical pearlescent living-hull panel as sealed product with soft breathing seams, exactly three hull values `#e8ecf5`, `#c8d2dc`, `#8b97a5`, framed by a deliberately blank chrome border confined to the middle of the composition, a central flat inlaid teardrop seed emblem of glowing biolume cyan living light `#5ff0e0` with exactly three small round motes rising through it, a violet cloudbank glow `#7b4bd8` behind the panel edges, one hairline seam crossing the middle as the tear line, all decoration ending well before the top and bottom edges, dramatic sealed-product presentation with no lettering, NO-TEXT, no writing, no inscriptions, no characters, no faces, cyan strictly confined to the seed emblem and its motes, no true black, darkest visible value hull dusk `#2a2140`, crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait — the top and bottom edges carrying only quiet unornamented pearl hull background that runs all the way to the edge, zero ornament, zero chrome, zero trim, zero pattern there, and never a flat black bar or letterbox

### Drowned Deep Booster Pack Front — `pack-art-drowned-deep`
- **Role:** The Drowned Deep expansion booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `DROWNED_DEEP_PACK_ART` (`packart-drowned-deep` / `scene-pack-art-drowned-deep`) once the retail wiring lands with the set data; until then the asset is inert on disk. Shop blurb, proposed: "The lamps are lit, and the Deep is owed."
- **Deliverable:** 640×800 WebP (portrait).
- **Mood & palette:** Still black water wrapped as product: a vertical panel of flat black water `#0d1a22` to `#16303a`, framed by a deliberately blank border of wet granite grey `#7d8590` with a single thread of salt-white `#eef0ea` foam along its inner edge, the drowned-bell set emblem at centre inlaid in bell bronze `#a8783c` (a bell with one wave band punched across its lower body and the clapper hanging free below the lip), and the register's reserved drowned gold `#d6e07c` rising from below the surface of the water directly beneath the emblem and nowhere else. No lamps, no amber, no cyan. No true black; wet-stone grey `#2b3238` is the depth floor. Apart from every other pack: this one reads as a still surface with something under it.
- **Composition & safe zones:** Identical to `pack-art` — cover-crop cuts ≈40 px per side (keep border and emblem inside x 40–600); the top and bottom ~52 px are the code-stamped crimp zones, so no border, foam, gold, glow or ornament of any kind may enter them, but the black-water panel background must still run through them to the edge. Symmetrical and vertical; the emblem stays a flat inlaid shape with no scene behind it; one hairline seam crosses the middle as the tear line.
- **Max luminance:** average ≤ 20 %; peak ≤ 60 % (the drowned gold under the emblem and the foam thread only).
- **Integration:** `bakePackArt(scene, DROWNED_DEEP_PACK_ART)`, wired with the `drowned-deep` SKU in the retail wave (2026-09-15).
- **QA:** Reads as sealed product at 238×340; crimp zones unornamented but still carrying black-water background to the edge, never flat bars; drowned gold confined to the water beneath the emblem, none on the bronze; no amber, no cyan; the bell reads as the set symbol at 40 px; zero letterforms — the set's sea NO-TEXT register applies at pack scale.
- **Prompt:** Booster pack front key art, the top and bottom edges carrying only quiet unornamented still black-water background that runs all the way to the edge, zero ornament, zero trim, zero foam, zero glow, zero pattern there, and never a flat black bar or letterbox, a symmetrical vertical panel of flat still black water `#0d1a22` to `#16303a` as sealed product with faint surface reflections, framed by a deliberately blank border of wet granite grey `#7d8590` confined to the middle of the composition, the border's top edge and bottom edge and any ornament on them at least 110 px inside the top and bottom canvas edges so a broad band of plain water lies above and below the frame, with a single thin thread of salt-white `#eef0ea` foam along its inner edge, a central flat inlaid emblem in bell bronze `#a8783c` shaped as a plain bell with one wavy water band cut across its lower body and a round clapper hanging free below its lip, a soft glow of drowned gold `#d6e07c` rising from below the surface of the water directly beneath the emblem only, the water the only bearer of that gold and none of it on the bronze or the granite, no lamps, no amber light, no cyan anywhere, one hairline seam crossing the middle as the tear line, all decoration ending well before the top and bottom edges, dramatic sealed-product presentation with no lettering, NO-TEXT, no writing, no inscriptions, no characters, no faces, no lettered bells, no true black, darkest visible value wet-stone grey `#2b3238`, crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait

### First Dawn Booster Pack Front — `pack-art-first-dawn`
- **Role:** The First Dawn expansion booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `FIRST_DAWN_PACK_ART` (`packart-first-dawn` / `scene-pack-art-first-dawn`).
- **Deliverable:** 640×800 WebP (portrait).
- **The set emblem (owner, 2026-10-01): a horned skull before the sun.** A flat three-horned beast skull in silhouette (two long brow horns curving forward, one short nose horn, a broad frill fanned behind the head) in front of a rising half sun disc. The same mark is the set icon and the rarity mark, so it must read as a plain shape at 40 px: no teeth, no eye detail, no cracks on the skull.
- **Mood & palette:** Basalt and first light wrapped as product: a vertical panel of dark volcanic basalt `#26292d` to `#3c4147`, framed by a deliberately blank border of bone ivory `#efe6d0`, the emblem at centre with the skull inlaid in bone ivory and the half sun behind it in dawn peach `#ffc7a0` warming to dawn coral `#f08a5d` at its lower edge, and a faint dawn-peach haze breathing up from behind the emblem and nowhere else. No cyan anywhere (cyan is First Dawn's Mark colour and stays on the cards), no gold, no true black; basalt `#26292d` is the depth floor. Apart from every other pack: this one reads as old stone with the first sunrise behind a fossil.
- **Composition & safe zones:** Identical to `pack-art`: the cover-crop cuts about 40 px per side (keep the border and emblem inside x 40-600); the top and bottom ~52 px are the code-stamped crimp zones, so no border, haze, sun or ornament of any kind may enter them, but the basalt panel background must still run through them to the edge. Symmetrical and vertical; the emblem stays a flat inlaid shape with no landscape behind it; one hairline crack crosses the middle as the tear line.
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (the sun disc's upper rim only).
- **Integration:** `bakePackArt(scene, FIRST_DAWN_PACK_ART)`, wired with the `first-dawn` SKU.
- **QA:** Reads as sealed product at 238×340; crimp zones unornamented but still carrying basalt to the edge, never flat bars; the skull reads as three-horned at 40 px; the sun is a half disc behind it, not a full ring; no cyan, no gold; zero letterforms.
- **Prompt:** Booster pack front key art, the top and bottom edges carrying only quiet unornamented dark basalt background that runs all the way to the edge, zero ornament, zero trim, zero glow, zero pattern there, and never a flat black bar or letterbox, a symmetrical vertical panel of dark volcanic basalt stone `#26292d` to `#3c4147` as sealed product with faint mineral sheen, framed by a deliberately blank border of bone ivory `#efe6d0` confined to the middle of the composition, the border's top edge and bottom edge and any ornament on them at least 110 px inside the top and bottom canvas edges so a broad band of plain basalt lies above and below the frame, a central flat inlaid emblem: one three-horned beast skull in plain bone-ivory silhouette, two long brow horns curving forward, one short nose horn and a broad fanned frill behind it, no teeth, no eye detail, no cracks on the skull, in front of one rising half sun disc in dawn peach `#ffc7a0` warming to dawn coral `#f08a5d` at its lower edge, a faint dawn-peach haze rising from behind the emblem and nowhere else, one hairline crack crossing the middle of the panel as the tear line, no cyan anywhere, no gold anywhere, all decoration ending well before the top and bottom edges, dramatic sealed-product presentation with no lettering, NO-TEXT, no glyphs, no runes, crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait

### Core Set II Booster Pack Front — `pack-art-core-set-2`
- **Role:** The Core Set II booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `CORE_SET_2_PACK_ART` (`packart-core-set-2` / `scene-pack-art-core-set-2`). Shipped 2026-10-13 (owner's pick of two Codex rolls); without the file the SKU falls back to the procedural jade-and-lacquer pack. The SKU is liveness-gated: it shows only on the dev server until `FEATURES.coreSet2Live` flips at the 2.0 cut, and the booster art guard requires this file from that moment.
- **Deliverable:** 640×800 WebP (portrait).
- **The set emblem (owner, 2026-10-12): the fallen Mandate.** A flat round jade bi disc (a broad ring with a round hole at its centre) split top to bottom by one jagged crack through the ring. It is the set icon too, so it must read as a plain shape at 40 px: no carving, no characters, no cord.
- **Mood & palette:** Lacquer and jade wrapped as product, the homecoming set's golden hour: a vertical panel of deep lacquer red `#b3202a` darkening to lacquer-brown `#2b1a17` at the corners, framed by a deliberately blank border of river-gold `#d4a83a`, the emblem at centre inlaid in pale celadon jade `#8fd3b0` shading to `#3f9a78`, a soft heaven-gold glow `#fff1b0` breathing out of the crack and nowhere else. No cyan, no true black; lacquer-brown `#2b1a17` is the depth floor. Apart from every other pack: this one reads as a lacquered imperial box with the Mandate's jade split across its lid.
- **Composition & safe zones:** Identical to `pack-art`: the cover-crop cuts about 40 px per side (keep the border and emblem inside x 40-600); the top and bottom ~52 px are the code-stamped crimp zones, so no border, glow or ornament of any kind may enter them, but the lacquer panel background must still run through them to the edge. Symmetrical and vertical; the emblem stays a flat inlaid shape with no landscape behind it; the disc's crack runs vertically and doubles as the tear line.
- **Max luminance:** average ≤ 25 %; peak ≤ 70 % (the glow inside the crack only).
- **Integration:** `bakePackArt(scene, CORE_SET_2_PACK_ART)`, wired with the `core-set-2` SKU.
- **QA:** Reads as sealed product at 238×340; crimp zones unornamented but still carrying lacquer to the edge, never flat bars; the disc reads as a ring with a centre hole at 40 px; the crack is one jagged line, not shards; no characters or seal script anywhere; zero letterforms.
- **Prompt:** Booster pack front key art, the top and bottom edges carrying only quiet unornamented deep lacquer background that runs all the way to the edge, zero ornament, zero trim, zero glow, zero pattern there, and never a flat black bar or letterbox, a symmetrical vertical panel of glossy deep lacquer red `#b3202a` darkening to lacquer-brown `#2b1a17` at the corners as sealed product with a soft polished sheen, framed by a deliberately blank border of river-gold `#d4a83a` confined to the middle of the composition, the border's top edge and bottom edge and any ornament on them at least 110 px inside the top and bottom canvas edges so a broad band of plain lacquer lies above and below the frame, a central flat inlaid emblem: one round jade bi disc, a broad flat ring of pale translucent celadon jade `#8fd3b0` shading to `#3f9a78` with a round hole at its centre, plain and polished, no carving, no characters, no cord, split from top to bottom by one jagged vertical crack through the ring, the two halves still in place, a soft heaven-gold glow `#fff1b0` breathing out of the crack and nowhere else, no cyan anywhere, no true black, all decoration ending well before the top and bottom edges, dramatic sealed-product presentation with no lettering, NO-TEXT, no glyphs, no Chinese characters, no seal script, no calligraphy, crisp cel-shaded gacha anime booster-pack key art, 640×800 portrait

### Pearls and Plunder Booster Pack Front — `pack-art-pearls-and-plunder`
- **Role:** The Pearls and Plunder booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `PEARLS_AND_PLUNDER_PACK_ART` (`packart-pearls-and-plunder` / `scene-pack-art-pearls-and-plunder`). Without the file the SKU falls back to the procedural sea-blue pack. Live since 2.1.0, and the booster art guard requires this file.
- **Deliverable:** 640×800 WebP (portrait).
- **The set emblem (owner, 2026-12-25): crossed cutlasses and a pearl.** Two short curved cutlasses crossed like an X, points up and outward, hilts down, with one round pearl over the crossing. It is the set icon too, so it must read as a plain shape at 40 px: simple straight guards, no tassels, no rope, no skull.
- **Mood & palette:** A sunny sea wrapped as product, the set's fun daylight adventure. The owner chose this version on 2026-12-25, "Shell and coral": a ground of clear sea blue `#1f7fa6`, lighter `#a9e3ea` at the top and deep `#123a5c` at the bottom corners; an arched frame of slim gold coral branches and gold wave crests; inside it a sunlit shallow sea with pearls and gold coins heaped along the bottom; the blades at centre in bright gold over an open scallop shell in pale coral and gold; the pearl in warm white `#fff6ea` with a coral blush `#f7b7a3`. No storm, no night, no black; deep sea `#123a5c` is the depth floor.
- **Composition & safe zones:** Identical to `pack-art`: the cover-crop cuts about 40 px per side (keep the border and emblem inside x 40-600); the top and bottom ~52 px are the code-stamped crimp zones, so no border, glow, wave or ornament of any kind may enter them, but the sea-blue panel background must still run through them to the edge. Symmetrical and vertical; the emblem is raised gold relief over the shell, with no ship or island behind it.
- **Max luminance:** average ≤ 45 %, higher than the other packs because the owner asked for daylight in this set; peak ≤ 85 % (the pearl's highlight only).
- **Integration:** `bakePackArt(scene, PEARLS_AND_PLUNDER_PACK_ART)`, wired with the `pearls-and-plunder` SKU.
- **QA:** Reads as sealed product at 238×340; crimp zones unornamented but still carrying sea blue to the edge, never flat bars; exactly two blades and two hilts, each blade in line with its own hilt; the pearl is one clean circle; no skull, no ship; zero letterforms.
- **Prompt:** Booster pack front key art for a sealed trading card pack, portrait 4:5, clear sunny sea blue `#1f7fa6` running to every edge of the canvas, lighter `#a9e3ea` toward the top and deep `#123a5c` at the bottom corners, never black, never a letterbox. The top tenth and the bottom tenth of the canvas carry only that plain quiet blue, with zero ornament, zero trim and zero glow. Everything else sits inside a TALL PORTRAIT frame, clearly taller than it is wide, about 78 percent of the canvas width and about 78 percent of the canvas height, centred. The attached picture is the set emblem: keep its shape, exactly two short curved cutlasses in bright gold crossed like the letter X, points up and outward, hilts down, plain straight guards, each blade in one straight line with its own hilt, and one large round pearl in warm white `#fff6ea` with a soft coral blush `#f7b7a3` covering the point where they cross. The frame is an arched window of slim gold coral branches and curling gold wave crests, open at the centre, and inside it lies a sunlit shallow sea seen as flat stylised layers: pale turquoise light from above, soft light rays, and rows of round pearls and gold coins heaped along the bottom of the frame. Behind the emblem a wide open scallop shell in pale coral and gold spreads like a fan, and the pearl sits at its heart, glowing softly. The emblem is large and central, in thick polished gold relief. Perfectly symmetrical left to right. The richness and finish of a premium gacha card pack: deep layered relief, crisp cel shading, bright specular highlights on gold, cheerful noon daylight. No skull, no ship, no rope, no tassels, no person, no storm, no night, no plastic wrapping or creases. NO-TEXT, no letters, no glyphs, no numbers.

### The Brass Court Booster Pack Front — `pack-art-brass-court`
- **Role:** The Brass Court booster in `ShopScene`'s pack row and its `PackOpeningScene` tear. Consumed by `bakePackArt` via `BRASS_COURT_PACK_ART` (`packart-brass-court` / `scene-pack-art-brass-court`). Not made yet: until the file lands the SKU falls back to the pack drawn in code. The SKU is hidden until `FEATURES.brassCourtLive` flips at the 2.2 cut, and the booster art guard requires this file from that moment.
- **Deliverable:** 640×800 WebP (portrait).
- **The set emblem:** the owner's pick of set icon, still to be made. The plain gear in `src/art/setIcons.ts` is a stand-in. Write the prompt once the icon is picked, because the pack front and the icon show the same emblem.
- **Mood & palette:** The Grand Exposition by lamplight: a vertical panel of soot brown `#3a261a`, lighter brass brown `#8a5a2b` at the top and dark green `#1d3a33` at the bottom corners, framed by a deliberately blank border of aged brass `#d9a441`, the emblem at centre in the same brass with cream `#ffe9c2` highlights, a few flat pipes and rivets in the panel behind it and a little smoke. The smoke strength follows the owner's pick for the card pictures.
- **Composition & safe zones:** Identical to `pack-art`: the cover-crop cuts about 40 px per side (keep the border and emblem inside x 40-600); the top and bottom ~52 px are the code-stamped crimp zones, so no border, glow, pipe or ornament of any kind may enter them, but the brown panel background must still run through them to the edge. Symmetrical and vertical; the emblem stays a flat inlaid shape with no building or airship behind it.
- **Max luminance:** average ≤ 35 %; peak ≤ 75 % (the emblem's highlight only).
- **Integration:** `bakePackArt(scene, BRASS_COURT_PACK_ART)`, wired with the `brass-court` SKU.
- **QA:** Reads as sealed product at 238×340; crimp zones unornamented but still carrying brown to the edge, never flat bars; every gear has even teeth and every pipe ends somewhere; no figure; zero letterforms.

---

## 3. Integration contract

This section defines the integration contract — **now implemented** in
`src/ui/SceneBackdrop.ts` (`applyBackdrop` / `sceneTextureKey`, called at the
top of every scene's `create()`), with the loader in `PreloadScene`/`BootScene`
and the two bake-function consumers in `CardFrameFactory`/`ShopScene`. The
first 14 assets are generated (`scripts/gen-scene-art.ts`), on disk under
`public/assets/art/scenes/`, and manifest-listed (the original 11-asset
program plus the Ragnarök, Celtic Fae, and Arthurian Court pack fronts); the
descriptions below match what shipped. The Gothic Monsters pack front
(entry added 2026-07-17) is authored but not yet generated — its `ShopScene`
wiring already falls back to the procedural tinted pack until the asset lands.

### Files & manifest

- Assets land at **`public/assets/art/scenes/<asset-key>.webp`** (the filename
  minus `.webp` is the asset key from the section-2 heading). This is where
  `scripts/gen-scene-art.ts` writes.
- **Mechanism (implemented): `scripts/gen-art-manifest.ts`** scans the scenes
  folder and emits a `scenes` array alongside `cards`/`half` in
  `src/data/art-manifest.json` (additive — `ArtResolver` reads only
  `.cards`/`.half`, so the change is backward-compatible). `PreloadScene` then
  queues `load.image('scene-<key>', 'assets/art/scenes/<key>.webp')` for each
  listed key — the card-manifest discipline exactly: only manifest-listed files
  are ever requested, zero runtime 404s.
- Texture-key convention: **`scene-<asset-key>`** for all entries, including
  `scene-card-back` and `scene-pack-art` (uniform loader; their consumers are
  the two bake functions, not scene backgrounds).

### Attach points, dim, and depth

Scene art is unaffected by the 1.8 two-phase card-art load: `PreloadScene`
still queues every `scene-<key>` file itself, so a backdrop is ready before any
scene runs. What moved is CARD art (`src/art/artLoader.ts`) — the scenes that
draw cards now wrap their `create()` body in `gateOnArt`
(`src/ui/artGate.ts`), so for those the attach point named below is the top of
the gated build rather than the literal first line of `create()`. While a gate
waits it covers the scene with the boot loading label, so the backdrop still
arrives with the rest of the scene.

Each Phaser scene checks `this.textures.exists('scene-<key>')` at the **top of
`create()`** (or the named bake/build function): if present, add the image at
(640, 360), draw the dim rect from the table over it, and skip or retain the
procedural fill as listed; if absent, current procedural rendering is the
unchanged fallback. Backdrops are added first, so display-list order keeps
them under everything — **no `setDepth` needed anywhere** (DuelScene's
explicit depths start at 40 for arrows/overlays, all above).

| Asset | Scene file · attach point | Replaces | Dim over the art |
|---|---|---|---|
| `scene-mainmenu` | `MainMenuScene.create()` | nothing (scene had no bg) | `0x0d0a14` @ 0.50 |
| `scene-duel` | `DuelScene.buildZones()` | base gradient only — strip + inset zone plates/labels stay | `0x0a0812` @ 0.45 |
| `scene-gauntlet` | `GauntletScene.create()` | gradient | `0x0b0812` @ 0.50 |
| `scene-shop` | `ShopScene.create()` | gradient | `0x0b0812` @ 0.45 |
| `scene-packopening` | `PackOpeningScene.create()` | gradient | `0x080610` @ 0.50 |
| `scene-collection` | `CollectionScene.create()` | gradient | `0x0b0812` @ 0.70 |
| `scene-deckbuilder` | `DeckBuilderScene.create()` | gradient (right-panel fill stays) | `0x0b0812` @ 0.55 |
| `scene-showcase` | `CardShowcaseScene.create()` | gradient | `0x0b0812` @ 0.40 |
| `scene-preload` | `BootScene` queues; `PreloadScene.preload()` displays | nothing | none |
| `card-back` | `CardFrameFactory.bakeCardFrames()` — `cardback` canvas | procedural back painting | n/a (cover-crop 640×800 → 600×840, rounded clip r 34) |
| `pack-art` | `ShopScene.bakePackArt()` — `packart` canvas | procedural pack painting | n/a (cover-crop 640×800 → 280×400, rounded clip r 14; crimps re-stamped by code) |

Dim values are calibrated starting points, tuned per scene against the
section-2 Max-luminance lines during integration — raise the dim before ever
asking for a darker regeneration.

---

## 4. QA checklist (run per asset)

1. **No text** — full-resolution sweep, including banners, seals, sashes,
   spines, and map surfaces; engraving and filigree must contain zero
   letterforms or glyph-like marks (CJK included).
2. **Luminance** — histogram average and peak within the entry's
   Max-luminance caps; then screenshot the asset behind the live scene UI
   (dev server) and confirm every text element reads without squinting,
   including the dimmest (`#57506e` duel labels, `#8f83a8` captions).
3. **Style match** — cel/painted key-visual idiom per section 1; desaturated
   (except `pack-art`); no characters or faces (distant silhouettes only
   where the entry allows); no photoreal, 3D, or sketch drift.
4. **Safe zones** — the entry's named regions are quiet: no hot highlights,
   no high-frequency detail, no false UI shapes (frames, columns, panels)
   under real UI; for `card-back`/`pack-art`, all critical ornament inside
   the crop-safe zone and symmetric where required.
5. **Integration screenshot** — after the dim rect, the scene's cards/UI own
   the saturation in frame; if the backdrop competes, raise the dim first,
   regenerate second.
