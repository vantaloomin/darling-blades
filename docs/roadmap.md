<!-- source-of-truth: tests/, scripts/, scripts/gen-card-art.ts, src/data/catalog.ts, src/data/starterDecks.ts, src/data/opponents.ts, src/data/draftPersonas.ts, src/data/art-manifest.json, src/meta/SaveManager.ts, src/meta/Economy.ts, src/meta/Quests.ts, src/meta/Achievements.ts, src/meta/Limited.ts, src/meta/draftPicker.ts, src/meta/DeckCode.ts, src/meta/collectionFilter.ts, src/meta/deckColorIdentity.ts, src/scenes/AchievementsScene.ts, src/scenes/MainMenuScene.ts, src/scenes/LimitedDraftScene.ts, src/ai/HardAI.ts, src/ai/MediumAI.ts, src/ai/determinize.ts, src/audio/, src/audio/music.ts, src/audio/musicPatterns.ts, src/ui/CardThumbCache.ts, src/ui/SceneBackdrop.ts, src/ui/KeywordGlossaryPanel.ts, src/platform/, tests/ai/winrate.test.ts, tests/meta/quests.test.ts, tests/meta/achievements.test.ts, tests/meta/deckColorIdentity.test.ts, tests/meta/deckCode.test.ts, docs/art-bible/, docs/mobile-lan-plan.md, docs/scene-art.md, docs/design-system.md, docs/plan-design-system-alignment.md, src/meta/DeckStorage.ts, tests/meta/limited.test.ts, tests/meta/draftPersonas.test.ts, src/meta/profileStats.ts, src/ui/deckStats.ts, src/ui/SearchInput.ts · last-verified: 2026-10-08 · review monthly -->

# Roadmap

See [Planned](#planned) for current release work. The snapshot below records version 1.8.5 on 2026-09-28.

## Status snapshot

- **The game is named _Darling Blades_** (renamed from "WaifuTCG" 2026-07-03).
  The rename swept all display text/docs/package name (`darling-blades`)/launch
  configs; the save key moved to `darlingblades.save.v1` with a one-time read
  of the legacy `waifutcg.save.v1` key so existing saves survive. The on-disk
  repo folder is now `DarlingBlades` (renamed from `WaifuTCG`).
- **Playable end-to-end.** First launch offers an optional **tutorial**, then
  shows the anonymous-stats notice with its switch; a new player claims a
  free starter deck in the shop and plays the **Avatar Gauntlet** (a 28-rung
  tower on a daily-reshuffled ladder, the First Dawn pair at rungs 27-28
  built for 1.9) or Practice duels, then rewards, shop, pack opening, collection
  and deck builder, all wired, with procedural SFX and ambient music. The menu
  opens in about a second and card art streams behind it (1.8).
- **Feature- and art-complete for desktop + phone-over-LAN (Tier 1).** The
  1,482-card collectible pool spans ten sets; every card carries finished art,
  Drowned Deep at 252/252 plus four tokens. The remaining eyes-on work is the
  standing real-device pass and the by-ear/by-eye polish listed under Planned.
- **4,238 tests green** (+4 skipped balance-tool assertions; count
  refreshed 2026-09-28 at the 1.8.5 cut) across 278 files, from engine
  rules, keywords, mana, RNG and determinism through catalog integrity, save
  migrations, the meta layer, audio recipes, platform gestures, layout rules,
  AI behaviours and the win-rate gates. The suite was audited 2026-09-22
  against three rules (no tautological tests, no change-detector tests, no
  bug-named regression tests without a behavioural gap;
  [test-audit-2026-09-22.md](test-audit-2026-09-22.md)). It runs in about
  thirteen minutes on the release-prep Windows host.
- **1,482 collectible cards across ten sets** (`CARD_DB`): the Base Set,
  Ragnarök, Silver Veil, Grail Oath, Nocturne Manor, Dark Tales, Yokai Nights
  (Hauntlink), Sands of the Duat (Rite, Nine Lives, Preserve), Starborne
  (Marks, Propagate), and Drowned Deep (Whispers, Tithe), each with its own
  set-scoped booster. Duty, the tap ability, is game-wide since 1.8: 82 cards
  carry one, 27 of them the former utility taplands.
- **5 starter precons, 10 theme decks and 5 Darlings precons** (17 theme
  decks and 14 Darlings precons from 2.2)
  (`src/data/starterDecks.ts`, `src/data/darlingsPrecons.ts`), the starters covering all five colours, each
  colour in exactly two lists.
- **Audio complete in structure**: a procedural WebAudio SFX layer
  (`src/audio/`, 18 recipes) wired into every scene with persisted volume +
  SFX toggle, plus **generative ambient music** (`src/audio/musicPatterns.ts`
  + `src/audio/music.ts`, four moods, a persisted toggle) — all driven from
  the `SettingsScene`. **2.0 adds a Classic / New "Sound style" setting**
  (`settings.soundStyle`, riding the v38 bump): New plays recorded CC0
  placeholder samples and one music loop per mood (`src/audio/soundSet.ts`,
  built into `public/assets/audio/` by `scripts/build-sound-set.ts` from the
  Kenney and Not Jam packs), falls back to Classic for anything not loaded,
  and adds card shuffle, draw and pack-tear sounds Classic has no recipe for.
  Classic stays the default and fetches nothing. `SaveData` is **v26** (v7→v8 keyword-reminders, v8→v9 shop
  restructure, v9→v10 tutorial-done, v10→v11 achievements, v11→v12 gauntlet
  clear-style counters, v12→v13 daily quests/streaks, v13→v14 Limited,
  v14→v15 per-deck hero images, v15→v16 draft personas, v16→v17 persona
  familiarity, v17→v18 Premium Draft, v18→v19 premium weekly allowance,
  v19→v20 deterministic replays, v20→v21 Full Art three-segment variant
  keys, v21→v22 tower roster stamp + per-basic land styles, v22→v23 one
  atomic migration for the Darlings fields, the Warchest Reserves, and
  variant-deck pins, v23→v24 the empty-block confirmation preference, and
  v24→v25 the Warchest id reveal plus collection-level display pins, and
  v25→v26 the Darlings command zone, Darlings tutorial, and free Zhou Yu
  claim, and — since — v32→v33 per-deck card back and playmat, v33→v34
  the land-drop confirmation, and v34→**v35** the anonymous-stats preference
  (`settings.shareAnonStats`, `settings.statsNoticeVersion`) with the two dead
  account-level cosmetics fields removed — see
  Recently shipped and the Full Art entry under Planned). By-ear tuning remains open (see Planned).

## Recently shipped (2026-09-25 and 2026-09-28 · 1.8.1 and 1.8.5)

- **1.8.5, the scaling rebalance (SHIPPED 2026-09-28 as v1.8.5; `main`
  ed1cb26, a two-parent merge of `release/1.8.5`).**
  [plan-1.8.5.md](plan-1.8.5.md). The scorer priced every creature keyword as
  a flat constant, so a Forge-built 10/1 Twin Blades flier read Under Value.
  It shipped ahead of 1.9 wave 0 (D8), so First Dawn is costed on the new math
  from its first card.
  - **The v4 scorer (#459).** Magic through 2020, 624,640 games in our own
    engine and an audit of every other rate agree: Twin Blades, Skyborne, Blood
    Oath, First Blade and Warcry scale with attack, Bulwark's penalty grows
    with it, Deathblade shrinks with it, and the body is priced power over
    toughness with a gentle taper. The lords and the level flags were measured
    in-engine before any rate changed (D4, D6, D10).
  - **The attack-aware AI (#461).**
  - **A card slate that play backs (#460).** 131 changes were approved card by
    card. The owner then kept only the 27 nerfs the metagame sweep backs with
    play and reverted the other 48 (D11-D13).
  - **Ramp priced by cast turn against the 10-land reserve (#462, D12).** Six
    late-ramp buffs followed (#463, D14).
  - **Lane 5 validation (#464).** Stand as One went to {W}, and seven summit
    floors ratcheted up (D15-D17). The Drowned Deacon and the Marsh-Mother
    were retuned back to their 2026-09-16 levels.

  The result is 90 cards changed: 27 down, 63 up. Release notes:
  [release-notes/v1.8.5.md](release-notes/v1.8.5.md).

  Measured on the release: 4,238 tests. The boss ladder, the floors and the
  Darlings rows raised no flags, apart from F15 sitting on its band minimum, a
  recorded noise-level dip. About 1.3 million simulated games went into the
  new rates. What it hands to 1.9 is listed in
  [plan-1.9.md](plan-1.9.md) ("Carried from 1.8.5").
- **The 1.8.1 patch (grouped by the owner 2026-09-25).** Lane 0 of
  [plan-1.9.md](plan-1.9.md): the seventeen art regenerations of
  [plan-art-regen-2026-09-22.md](plan-art-regen-2026-09-22.md) (five
  close-ups and twelve hidden faces, prompts authored), the Drowned Deep
  duplicate split (#436), anything egregious the post-release sweep finds,
  and the 21 open 1.8 review findings G1-G21, re-checked against `main` the
  same day, in nine PRs by file set on a `release/1.8.1` train. Cut when the
  sweep reads. No save schema change; the replay log goes to v15.
  **BUILT AND STAGED 2026-09-25** on `release/1.8.1` (#439-#455 plus the cut
  staging PR): all G1-G23 findings closed, with G22 (glossary keywords)
  and G23 (Rage never skips combat) found during the build. Two adversarial
  engine reviews also closed two crashes and two freezes (one crash and the
  Tithe soft-lock were live in 1.8.0), with two owner rulings the same day
  (a dies-triggered raise passes over a legend you control; a Rite or Tithe
  fodder's choice always comes before the response window). Also in the
  release: the Hauntlink Apex recost (D7-A),
  21 achievements, the privacy policy naming Cloudflare, a bounce no longer
  counting as a death, and **the Forge** (the Card Builder sub-site at
  `/forge/`, announced in the notes by the owner's ruling). Measured on the
  staged tip: 4,218 tests; the floors matrix with no flags; the avatar and
  Darlings matrices identical to their baselines within a point or two, with
  one older finding carried to 1.9 (the Darlings summit, R23-R26 at 10-28%).
  Release notes: [release-notes/v1.8.1.md](release-notes/v1.8.1.md).
  **SHIPPED 2026-09-25** on the owner's word ("cut now, we can always patch
  again"), ahead of D6: main carried a live crash, and the post-release sweep
  measures 1.8.0, not 1.8.1. Its round 0 read clean on 2026-09-24; a lost
  runner stopped round 1 and the watcher resumed it (run 36196954110). A
  later round's finding lands in a 1.8.x patch or in 1.9. The Darlings
  summit tune waits for 1.9 (owner, same day).

## Recently shipped (2026-09-24 · 1.8.0)

The full player-facing account is [release-notes/v1.8.0.md](release-notes/v1.8.0.md);
the program plan is [plan-1.8.md](plan-1.8.md).

- **Drowned Deep, the tenth set (#364-#374).** 252 cards on Whispers (cast a
  card from the graveyard it just reached, until the opponent's next Dawn)
  and Tithe (sacrifice creatures as you cast, a discount per two points of
  their Defense), complete art plus four tokens, its own boosters and shop
  deck. Two cards were redesigned in release review (#429).
- **Duty, the tap ability (#355 and the land economy #386, #393, #394).** The
  set-agnostic activated-ability engine feature ruled at the 1.7 opening,
  taught as Duty with the tap icon on the card. The 27 utility taplands
  nobody could play became Duty artifacts; 82 cards carry a Duty.
- **The tower climbs to 26 (#367-#370, #384, #399-#402, #407, #409).**
  Deacon of the Drowned Choir and Lanterns Below at 25-26; six older bosses
  rebuilt; every floor re-baselined on the reserve-native harness and the
  rungs 1-13 bands re-centred on QC day; the two manual matrices joined the
  cut checklist.
- **The AI brain audit (#375-#383).** Forty behaviours written down and
  tested: spell reading before casting, correct passing, combat around Twin
  Blades, Sentinel and First Blade, sensible sacrifice, link movement, mana
  held for a Duty, mechanic-aware drafting.
- **Anonymous play stats (#388-#398).** Save v35, `playSignals`, the
  Cloudflare Worker with a daily random salt, the rollup to the
  `signals-data` branch, the first-run dialog with the switch, and the three
  legal pages linked from Settings (#417).
- **The menu first (#410).** Card art streams behind the menu: 16 seconds to
  under one; a duel's cards arrive about a hundred milliseconds after the
  tap. The failed-download retry followed in review (#432).
- **QC day and the release-candidate review (#406-#414, #423-#432).** One
  rhythm for Settings, every menu control inside the title-safe frame on all
  four edges, one pitch for the main menu, the test-suite audit, and ten fix
  PRs the day before launch (engine sacrifice payment, deck data loss, the
  duel choosers, menu input, the shop, desktop legal links, updates).
- **The metagame sweep on GitHub-hosted runners (#415, #418-#422).** Six
  personas fanned out across runners, crafts that span jobs on a time budget,
  byte-identical to the in-process loop. By owner ruling the 1.8 sweep runs
  AFTER launch on five personas (weenie excluded for cost) and any egregious
  finding ships as a 1.8.x hotfix.

## Recently shipped (2026-09-04 and 2026-09-05 · 1.7.1 and 1.7.2)

Two patches built from the first day of play on 1.7.0, each a `release/`
train into `main` (PRs #341 and #344; notes in `docs/release-notes/`).

- **Hauntlink reacts when it should (#334, #336, #343).** Rules revision 4: a
  Hauntlink permanent gets its own window to move to a new host whenever a
  trigger is about to resolve and at the combat damage step, before damage.
  Ordinary Charms keep their timing; only Hauntlink breaks the rule, and only
  when its controller can pay. The same report uncovered an engine bug: a
  creature burned to death by a targeted arrival trigger survived to cleanup
  because no state-based check ran after a deferred trigger resolved. 1.7.2
  then fixed the 1.7.1 hardlock where the new window's Pass button did nothing
  (the DuelScene click switch had not learned the new `Awaiting` kind, now a
  registered trap in the playbook).
- **Ramp got its floor (#333).** A one-mana extra-land ritual put six lands on
  the table on turn two. `extraLandDrop` is rated 1.9 and no card below two
  mana grants one; eight cards moved, net-zero mana, pinned by
  `tests/data/rampFloor.test.ts`.
- **Three cards from play (#335, #337-#339).** No non-creature permanent may
  be a one-time effect (Chrome Medallion now Foresees every Dawn, Redline
  Salvage became the Ritual it was; classifier fixed and the guard now covers
  every set); Renenutet's Empower returns a creature from the graveyard and
  gains three life instead of granting land drops a ten-land reserve cannot
  use; Jade-Crown Elder is the green Yokai lord after the Yokai row parser was
  found to drop any clause it did not recognise (it now throws; Yokai is the
  20th Axis). Umbral Antenna gave up its flavor text for room.
- **Own the cards, own the deck (#340).** A shop deck whose every card the
  collection already holds is owned: Clone Deck replaces Buy, the first press
  grants it free, later presses copy it.

## Recently shipped (2026-08-31 · 1.7.0)

- **Starborne, the ninth expansion (#282, #293-#294, #298-#304, #309-#310).**
  151 cards on Marks and Propagate, complete art plus three tokens, the
  seed-of-light set icon, and the engine wave that made it expressible:
  targeted triggers, the mark vocabulary, the sever brand, and Quest
  chapters. The colour pie held: green grows, red/white ride, blue moves,
  black eats.
- **The Starborne metagame (#307).** Chrome Broodmother (rung 23) and The
  Violet Signal Queen (rung 24) extend the tower; the Chrome-Violet
  Broodship joins the shop. The measurement caught and fixed a real AI bug:
  mixed counter-casts discarded their permanent targets at medium and hard.
- **The seeded AI pass on the threshold cards (2026-09-03).** The cut list's
  standing obligation: Halo Motherboard, Signal Cathedral, and Propagation
  Choir, plus Starborne Relay, Umbral Antenna, and Gullet of the Hive, each
  planted (two copies) into the hard-AI Starborne boss that can cast it and
  played 600 seeded Warchest games against six Medium-piloted columns
  (`scripts/ai-watch-pass.ts`). The AI casts them (56-77% of copies seen,
  held 7-10 turns) but never assembles their thresholds: Chrome Broodmother
  averages 0.21 marked creatures at her own dawns and reaches four in 3% of
  games and five in 1%, so Cathedral's 5-mark draw fired on 0 of 664 dawns
  on board, Relay's 4-mark draw on 1%, Antenna's on 2%. Choir is fully
  live at 4.0 triggers per game on board; Gullet's arrival finds 0.11
  opposing marked creatures. No shipped AI deck carries any of the six, so
  1.7 ships with no player-facing exposure. The AI half of the debt was paid
  the same day: marks now carry a body premium in `permValue`, the hard
  evaluator credits threshold progress and Propagate in hand, mark targeting
  prefers survivable and unmarked bodies, and Propagate and mark-all casts
  wait for a board that multiplies them, all five win-rate gates unchanged.
  What that bought is small (marked creatures at dawn 0.21 to 0.25, Relay's
  gate 1% to 3%) because the ceiling is board size: Broodmother averages 1.3
  creatures at her dawns, and a deliberately passive pilot holds 1.35, since
  her bodies die blocking and to removal far more than attacking. Four- and
  five-creature thresholds are a design lever, not an AI one. Measured both
  counts: by TOTAL marks (what Propagate compounds) the same gates open three
  to four times as often, Cathedral 0% to 5% of dawns on board, Relay 3% to
  12%, Antenna 2% to 10%, and Broodmother reaches four total marks in 11% of
  games and five in 5%, against 3% and 1% by marked creatures.
- **The quality-check day (2026-09-03, #323-#327).** The AI learned what a
  Mark is worth (a marked-body premium in `permValue`, threshold progress in
  the evaluator, survivable mark targeting, board-aware Propagate and
  mark-all sequencing; all five win-rate gates unchanged), the three tokens
  no card could create were cut, sixteen Starborne portraits were reframed
  from their own paid generations, and the shared filter dropdown became one
  content-sized surface with two-column long lists and a fixed-width
  label-and-value trigger.
- **Three minterless tokens cut (2026-09-03).** Lumen Drone, Violet Hullguard
  and Void Mote had finished art and no card that could ever create them, in
  the shipped set or the 200-card overplan; the Rite-unlock ruling had promised
  six token types and three were never given a minter. Removed from the data,
  the attack-FX table and the art bible; the art files stay on disk for a
  future minter. Broodling, Chrome Husk and Nebula Firefly ship.
- **The v3.1 balance program (#305-#306, #308, #313).** The power formula
  was rebuilt (pip-weighted budget, additive rarity, colour-pie premium),
  over three hundred cards re-costed under owner adjudication, Rage landed
  on Lu Bu as the one required engine mechanic, four drifted bosses and
  five weak decks were re-tuned on measured evidence, and floors for the
  new rungs were set from the final post-everything band.
- **The card-text templating rulings (#311-#312).** "During your Dawn",
  Mark as a taught keyword, bare Propagate, one consistent text order, and
  the mark system narrowed to creature scope in the engine with a
  guarantee sweep. Rendered text no longer says "permanent" anywhere.
- **The debt block (#271-#283) and the 1.7 quality review (#288-#291).**
  PNG save cards, sweep durability and byte-identical resume, the
  converter legal-target detector, release-page automation, round
  browsing, and Limited pip-demand basics.
- **The 1.7 metagame sweep (2026-08-31 to 2026-09-03).** The first sweep to
  run to completion on the reserve-native harness: six personas, 150 seeds x
  80 iterations, a seed round plus two best-response rounds (owner-set
  `--rounds 2`), launched from #317's pool with Starborne, the v3.1 slate,
  and Rage, 8 workers, 2.7 days. Final scores against the 13 prefab columns
  plus the other five personas: draw-go 87.7 / midrange 83.9 / burn 79.2 /
  attrition 71.5 / reanimator 71.2 / weenie 62.0, zero honesty flags, zero
  quota shortfalls. It stopped at max-rounds without converging, every deck
  still swapping about half its 40 cards per round, so under ruling 2.24 it
  stays informational and blocks nothing. Two readings worth carrying: the
  archetype order has inverted since 1.3 (go-wide led that field at 77.6 and
  now trails; control and midrange lead this one), and the prefab columns
  split sharply, Sands of the Duat and Crimson Muster holding the personas
  to 70-74% while Celtic Fae, Starborne, and Ragnarok concede 92-95%.
  Artifacts retained as `scripts/personas/decks/2026-08-31-metagame-*.json`;
  `--check` re-measured all six on the 10ed528 tip at 0.0 percentage points
  drift, once `--check` learned to forward the retained land reserve.

## Recently shipped (2026-08-25 · 1.6.4)

Four player-reported items off the 1.6.3 release, plus two gaps the graveyard
work exposed, neither of which was a regression: both had been true since the
features shipped. Two of the four reports were the same fault seen from
different sides: the graveyard is an ordered pile and the game had stopped
saying so anywhere.

- **Preserve had no button at all (#PR).** The engine has emitted
  `preserveCard` since 1.6 and the AI has been taking it, but nothing in
  `src/scenes` or `src/ui` ever offered it: a human player could not activate
  one of the Duat mechanics, on any card, ever. It is a graveyard action, so it
  is a chip on the graveyard tile beside Retell, committing through `act` and
  letting the engine solve the mana the way the Darling tax paydown does. The
  grave pile's pulse counts Preserve slots too, and the log says "Preserved X
  from your graveyard" instead of narrating a bare sever. A tile holds ONE
  action chip, so a catalog test now fails if a card is ever printed with both
  Retell and Preserve, rather than letting one of them go quiet again.
- **The Limited builder had no mana curve (#PR).** Your draft pool is fixed, so
  the curve and the colour split ARE the deck decisions, and the one builder
  that most needs the chart was the one without it. The Details panel gained
  the curve plus the shape line, drawn from the same `curveBars` helper the
  constructed builder now uses. Fitting it meant giving the panel a real
  ledger, which also fixed a live overlap: the selected card's name was drawn
  at y+92 and the Warchest duals line at y+100, so selecting a card struck
  through the duals text.

- **A deck one card short lost its mana curve (#PR).** The repair banner was a
  panel drawn OVER the stats block, so any invalid intermediate state (i.e.
  most of deck building) hid the curve and the color balance behind "This deck
  needs repair". The whole summary stack lifted 24px, which buys the status
  band its second line back with the stats still on screen; blocking issues are
  status lines now, and a SAVED deck that has gone illegal swaps its dead Save
  button for "⚠ Fix Deck (N)", opening a modal with every issue plus the bulk
  land strip 1.6.2 added. A deck still being built from scratch is merely
  incomplete and keeps a plain disabled Save, with no alarm.
- **`raise top` stopped saying "top" (#PR).** The 2026-08-21 self-return fix
  re-templated the op to "return another creature card from your graveyard",
  which hid WHICH card comes back. Reverted to "the top creature card of your
  graveyard" everywhere, with "the top **other** creature card" carrying the
  dies-trigger exclusion on the one card that needs it (Sitra).
- **The graveyard view showed no order at all (#PR).** It collapsed duplicates
  and sorted by type and cost, so a cycled card landed mid-grid and "top"
  meant nothing on screen. The graveyard (only) now lists one tile per physical
  card, newest first, with the top of the pile chipped "Top"; the header says
  "newest first". Retell chips moved from card-id keys to graveyard indexes, so
  two copies each carry their own.
- **The Warchest land drop was easy to forget (#PR).** Lands live in a pile you
  have to open, so nothing on the board nags the way a land in hand did. The
  Reserves pile now pulses while a drop is legal, and ending the turn on an
  unused drop takes a second press ("Confirm: skip land" on the smart button, a
  notice toast on ⏭ End Turn). Save v33 → v34 adds `settings.confirmLandDrop`,
  defaulting on, with a Settings toggle under "Your turn".

## Recently shipped (2026-08-24 · 1.6.3 release)

Four player-reported items, one of which turned out to rest on a false premise
and reshaped the other three.

- **The Gauntlet tower crushed itself at 22 rungs (#PR).** `rowH` was
  `min(52, 500 / (rungs - 1))`, so every rung added shrank every row: at 22 the
  ladder ran ~24px pitch with ~12px plates behind a 16px font. Independently,
  the row placed its name at a fixed offset with NO width cap while the
  difficulty stars sat at a fixed right offset in the same 420px box, so long
  avatar names ran under the stars. Rows now hold a 52px pitch at any tower
  length, the column scrolls and opens on the rung being climbed, and
  `gauntletTowerLayout` subtracts the star column from the name budget so the
  overlap is unrepresentable rather than merely fixed. Verified against real
  Cinzel metrics: exactly the two reported names ellipsize, worst gap 14px.
- **Style became a property of the deck, save v32 -> v33 (#PR).** `SavedDeck`
  gains `cardBack` and `playmat` beside the existing per-deck `landStyle`.
  Every deck starts on the catalog default rather than inheriting the account
  pick (owner ruling), and `null` on a deck means the catalog default, full
  stop. The account-level fields stay in the save and keep migrating; only
  `owned` is still read, by the unlock plumbing.
  **The premise that broke first:** the plan assumed a one-line DuelScene fix
  would make the card back visible in a duel. There was nothing to wire it to.
  The opponent hand is a `PileView` (icon plus count), and `CardView.back` only
  shows via `setCard(null)`, whose sole caller was PackOpeningScene. Owner
  direction moved it to the LIBRARY: the mulligan and bottoming ritual drew the
  deck as painted rounded-rect plates, and those are now real card backs.
  **Two migration defects the new tests caught:** the shared re-walk guard
  enumerates versions explicitly plus CURRENT, so moving CURRENT to 33 silently
  dropped 32 out of the chain (every future bump must add the previous
  current); and that block rewinds an already-current save to v22 and re-walks,
  so an unconditional seed reset per-deck style on every load. The seed keys off
  `beganAtCurrentVersion` instead, since "field absent" is unusable as a signal
  once `normalizeSavedDecks` has stamped null.
- **Deck Options, so the new fields are editable (#PR).** A third deck-pane
  VIEW (Cards | Warchest | Style) rather than a new chrome row, because the
  pane spans 900-1260 with the CTA row packed edge to edge and only ~54px free
  on the View row, under the 90px hit-width floor. The chooser moved out of
  ProfileScene into `src/ui/CosmeticPicker.ts` and now takes a current id plus
  an equip callback, so one modal serves an account setting and a per-deck one.
  Equipping the catalog default persists null, never the id, so a retired
  cosmetic cannot pin a deck to something the catalog no longer has.
- **Real art for the four procedural card backs (#PR).** Generated through the
  house pipeline: four new `docs/scene-art.md` entries carrying the full
  contract, then `gen-scene-art.ts` -> `gen-art-manifest.ts`, with
  `bakeCardFrames` falling back to the procedural painting when a WebP is
  absent. Two generation defects caught by MEASURING rather than looking: Storm
  Gold returned a pure black image (1 distinct colour, 0% luminance) while the
  CLI reported success, tell being 972 bytes against ~200 KB; and Moonlit Veil
  came back at 31.7% average luminance against its own 20% cap. Final set
  18.6 / 9.2 / 22.2 / 21.5 % against the house back's 20.0 %. The ornament
  preamble in `gen-scene-art.ts` also hardcoded "a dark royal-violet base with
  gold accents" and would have washed all four palettes violet; the entry now
  governs hue.
- **Profile stat tabs (#PR).** Practice | Gauntlet | Draft | Collection, on the
  LEFT panel so Replays keep their full 608x450. Draft needed no new tracking:
  `computeDraftSummary` folds `limited.history` in the pure meta layer, and
  "record" means COMPLETED runs only, so an abandoned or in-flight draft cannot
  inflate it and legacy `sealed` rows are excluded. Collection reuses
  `collectionCompletion`. Style is deleted from this screen rather than moved.

## Recently shipped (2026-08-24 · 1.6.2)

A second same-day patch, from four more player reports. Three of the four were
one defect wearing different clothes: a term the player could see on a card but
the software could not find, name, or draw.

- **Search could not find the newer keywords (#268).** `matchesSearch` matched
  against the raw `Keyword` enum keys, so `twinBlades` answered to "twin" but
  never to "Twin Blades", and the mechanics that are not keywords at all (Nine
  Lives, Preserve, Retell, Rite, Hauntlink) had nothing to match against in any
  spelling. The cause was structural rather than a missed case: search lives in
  `src/meta`, the layer-purity lint forbids `src/meta` from importing `src/ui`,
  and the vocabulary lived in `src/ui/rulesText.ts`. It moved to a pure
  `src/data/glossary.ts` (re-exported by `rulesText.ts`, so no import changed)
  which now owns `cardMechanics` — structural detection from fields and effect
  ops, never from generated prose — and `cardTermNames`, the printed-spelling
  vocabulary including keywords a card only grants. The card-inspect Keyword
  Guide reads the same detector, so the guide and the search box cannot
  disagree.
- **The Glossary collided with itself (#268).** It pinned a Y coordinate per
  section heading. Combat Traits reached twelve entries, its measured rows ran
  under the Mechanics heading and that section's two-at-a-time pager, and four
  mechanics (Mark, Rite, Nine Lives, Preserve) had never been listed at all.
  Rebuilt as a category rail plus one measured, scrollable, searchable list,
  with every coordinate from `glossaryFrame` / `glossaryRowsLayout`; adding a
  keyword now changes how far the list scrolls and nothing else.
  `tests/ui/layout.test.ts` gates the frame ordering and row non-overlap.
- **Nineteen of forty-two glossary rows had no icon (#268).** Only Champion
  Awakening had a mechanic glyph and Card Types had none. Twenty were added and
  all three icon families made total records over their unions, so a new
  keyword or mechanic fails the typecheck until it has one. Six were redrawn
  after baking the whole set onto a single sheet, which is the only way to see
  the binding constraint: Champion Awakening's eye read as a duplicate of
  Warding Gaze, Artifact's gem as a shield one row from Bulwark, Enchantment's
  orb as a crosshair, Warchest as a house, Nine Lives as an owl, and Retell's
  arrowhead floated across the band instead of capping it.
- **Two Empower cards were uncastable (#268).** Empower is the only ADDITIVE
  cost in the game: Retell, Preserve, Hauntlink and Skim are all paid instead
  of the printed cost, so only Empower can print a card no board can cast.
  Against a ten-land Warchest, Silt-Crowned Harvester asked 11 and Ra, Helm of
  the Night Barge asked 12. Both recosted to 9 by owner ruling.
  `tests/data/empowerCeiling.test.ts` gates a hard ceiling at
  `LAND_RESERVE_SIZE` plus a design ceiling of 9, with the two cards printed at
  10 (Renenutet, Silt-Fat Behemoth) on a named allowlist, so a third is a
  ruling rather than an accident.
- **A retired classic deck never said what was wrong (#268).** The builder ran
  the plain 60-card check on it, so the banner reported a card count while the
  actual blocker was the format; the retirement copy named a "Warchest" button
  that the 2026-08-18 rename had replaced with "Standard"; and the Format row
  lit neither tab, which read as broken rather than as a deck sitting on a dead
  format. The banner leads with the retirement issue now, the copy names the
  tabs that exist, and the row label reads "Classic". Consequence worth
  recording: a *legal* 60-card classic deck now shows Save disabled, matching
  `deckHealth`, which has always treated every classic deck as blocked.
  Conversion still works because `selectFormat` does not go through the save
  gate.

## Recently shipped (2026-08-24 · 1.6.1)

A same-day patch for two player-reported problems, one of them a dead end.

- **Migrated decks could not be repaired at all (#267).** `renderDeckRows`
  filtered basics out of the deck list unconditionally. That is right in
  constructed, where the +/- basics block owns them, but in a reserve format
  that block is replaced by the Warchest panel, so nothing owned them: a deck
  migrated from classic kept its whole mana base, the banner demanded exactly
  40 cards, the deck held 60, and the ~20 basics making up the difference were
  INVISIBLE and UNREMOVABLE. Duals did show, which is why the screen looked
  partly functional rather than broken. The filter is format-aware now, and the
  repair banner gained a bulk "Remove N lands" action, because removing twenty
  rows one tap at a time was never the "couple of clicks" the flow promises.
  This had made the migration promise in the 1.6 README and release notes false
  for any deck containing basics.
- **The land picker never said what a land does (#267).** It rendered only
  `card.name`, though lands already carry `manaAbility` and `entersTapped`.
  Each choice now shows its colour pips and a tapped marker, and basics sort
  first instead of being buried behind dozens of duals.
- **Profile rows and the cosmetic pickers had no isolation space (#267).** Row
  text was placed on the panel's own edges, a cosmetic name ran under its own
  Change button, and both pickers hardcoded coordinates instead of using the
  `modalShell` tracks, which left the cosmetic grid centred 68px off the panel.

## Recently shipped (2026-08-23 · the 1.6 cut)

**The 1.6 release train.** Warchest became THE mana system of Darling Blades
and classic constructed retired, so all 1.6 balance work happened once, on the
reserve field.

- **The Warchest migration and classic retirement (#197-#199, and the
  `FEATURES.classicRetired` switch).** Format parameters were owner-ratified
  from measured evidence on 2026-08-07: **40-card decks, a 5-card opening hand,
  no reserve colour cap**. The gate's own tuning matrices refuted the
  five-colour-pile concern (measured gradient mono > 2c > 3c > 5c) and confirmed
  the hand-clog one. The Tower now fields each avatar's designed `reserveDeck`,
  granted decks arrive reserve-native, the builder stopped offering Constructed,
  and player-built classic decks are preserved and routed to the flag-and-fix
  flow rather than deleted. Save **v27/v28** carry it.
- **Sands of the Duat, the first large set (#243-#250).** 245 cards, QA-passed,
  reserve-native from concretion, on Rite / Nine Lives / Preserve, with its own
  booster, precon, achievements and set icon. Live behind `FEATURES.duatLive`,
  which stays as the pattern for the next unreleased set.
- **The Duat summit pair and a 22-rung tower (#251).** Anubis, Who Holds the
  Scale at rung 21 and Bastet, Mistress of the Ninth Return as the final rung
  22.
- **The Dark Tales companion wave (#252, #259, #260).** 60 cards reprising Nine
  Lives, Preserve and Empower, taking the live pool to **1,079 across eight
  sets**. Recorded honestly: the wave's balance premise did NOT hold. An
  all-`dt-` Midnight Storybook measured 24pp worse than the cross-set build, so
  only rung 17 and an 8-copy option-B Midnight adopted it; the wave's value is
  collection, achievements, draft depth and set identity, not power.
- **Cosmetics (#SHIPPED 2026-08-18).** Account-level card backs and playmats,
  save **v32**, with an economy-free reward seam.
- **Premium UX Waves B and C.** Carry-cast on a shared CastIntent state, the
  Card Atelier, the Pack Runway (one rail of every pull in ascending rarity with
  a fixed reveal gate), the mulligan ritual, land-carry out of Reserves, and the
  five-wing Trophy Hall with Profile showcase pins (save **v30/v31**).
- **The keyword sprinkle wave (2026-08-18).** Ten data-only low-rarity cards
  spread Empower, twinBlades, Skim, Retell, Quests and Champion Awakening beyond
  their home sets; the policy is codified in adding-cards.md.
- **A Warchest-native tutorial.** The opening lesson is the Warchest itself,
  followed by taking a land from Reserves. Pinned to rules revision 1.
- **The card-health triage (#257).** 68 cards adjudicated, two spec-row parser
  bugs fixed, three detector defects fixed. The parser bug is the durable one:
  `parseKeywords` silently DISCARDS vocabulary it does not know, which had
  shipped nine Hauntlink riders with no keyword at all.
- **The rung floors stopped pricing a retired format (#261).** `runAvatarMatrix`
  still played the classic lists, so `tests/ai/winrate.test.ts` had gated the
  tower on a format retired on 2026-08-10. Migrated reserve-native; floors
  15-22 re-centred from a 9,000-game 200-seed measurement and `FLOOR_BANDS`
  21-22 re-baselined from `--floors --seeds 80`. It exposed two soft rungs,
  both then tuned: **Anubis 33% to 57%** (her build retained four cards with no
  legal targets in the format) and **The Bride 54% to 69%** (the curve cap had
  halved her mv6 legend, and her reanimation had nothing worth raising).

Measured pool at the cut: **1,079 collectible cards across 8 sets**, all with
finished art; **22 tower rungs**; suite 1,646 tests green.

## Recently shipped (2026-08-04 · the 1.5.5 cut)

**The 1.5.5 release train (PRs #172-#190).** The measurement-gated Warchest
and Darlings reveal closed with reserve and precon baselines, the Darlings
command-zone respec, five shop precons and their tutorial, collection display
pins and collapsed deck rows, the single-tab save guard, the Foresee ordering
repair, player-feedback batches, and the Yokai art round. The original
collection metric rework and art riders landed alongside this wider release
scope; 1.6 remains the Warchest launch train.

## Recently shipped (2026-07-31 · the 1.5.0 cut)

The 1.5 train closed 2026-07-31: the combined balance pass (#165, twelve
waves, W7 200-seed re-baseline, floors re-centred down under user
authorization), the premium UX Wave A (#166, five waves of duel feel plus
the owner's live-playtest batch), the shop CTA fix (#167), and the economy
re-date (#168, canonical baseline vs 764 collectible, all persona bands
re-centred inside noise) all merged green. The metagame deep sweep was
explicitly WAIVED for this cut (user 2026-07-31: the 1.5.5/1.6 docket will
invalidate its field). Warchest and Darlings ship **revealed** in 1.5.5
(user decision 2026-07-31).

- **Cyberpunk Yokai Nights, the sixth expansion (#138, #145, #147).** 120
  cards (pool 638→758) with the **Hauntlink** headline mechanic (revised for
  1.6 to cast normally, then pay a repeatable Charm-speed battlefield link
  cost; a linked carrier dies with its host), engine-first with dedicated tests;
  ally-pair tapped dual cycle replacing
  the set's five mono taplands; full retail wiring (set booster, 525g at launch
  and 450g in 1.9, precon, 8 achievements, set icon, attack FX); the entire
  120-card art run
  QA-passed and user-approved with art bible coverage 470/470.
- **Bosses 19-20 + tower to 20 floors (#151).** Queen of the Lanterned Roof
  and Kitsune Neon Tyrant (R19 71% / R20 75% at 40 seeds, provisional floors
  pending the 1.5 re-baseline), 410/430g clear rewards.
- **Warchest + Darlings formats, revealed in 1.5.5 (#139,
  #140, #141, #144, #148, #149, #150, #152, #157).** Three-format deck
  model (constructed / darlings / warchest) with a chosen 10-land Warchest
  (max 5 duals, asymmetric destruction), SaveData **v25** through atomic
  migration, replay log v4, card-instance variant pins (positional),
  SaveCode profile export/import (checksum + zip-bomb hardening), builder
  format switch + Darlings picker + Warchest Reserves panel, duel reserve strip
  and reserve-format launches, Profile SaveCode flow, and the Darlings command-zone
  respec (79 spells plus an external Darling). All player-facing
  entry points ship behind `FEATURES.reserveFormats = true`; saves and legacy
  replays stay lossless.
- **Shop Card Packs wave (#153) + Practice picker strip (#154).** Boosters
  tab renamed Card Packs and made the default landing unless a free deck is
  genuinely claimable; **Base Set booster scoped to base-set-only cards**
  (economy bands re-centred with user approval after the 758-pool dilution
  was separated from a broken measurement model); 4-visible drag strip with
  set blurbs, New tags, faded quantity chips, Yokai pack art; the Practice
  rival picker became a two-row drag strip with large portraits.
- **One back-navigation convention (#155).** Destination-named upper-left
  back button on every screen (the shared widget's label is now a required
  parameter, so the compiler forbids the lying-label defect class), ESC =
  topmost overlay then back, DeckBuilder save prompt, draft leave-confirm.
- **Collection binder set filter fixed at the root (#156).** The dropdown
  derived from a new single `SET_IDS` list instead of a hand-written copy
  that had silently omitted two sets (240 cards unfilterable).
- **Card health pass Wave 1 (#158, #159, #160).** Two 1:1 Wizards-common
  reproductions renamed (Divination → Twice-Read Water, Lava Axe → Molten
  Cleaver); Sudden Insight recost {2}{U}→{3}{U}; five dead sorcery-speed
  fog lines and byte-duplicate cards fixed across four sets; four one-shot
  team-pump artifacts retyped Ritual; rules-text templating stops printing
  "+0/+0" and mid-sentence capitals. Measured: duplicates 65→62, dominance
  pairs 349→335, inert permanents 37→32. The modern-era creature curve is
  now **declared policy** in adding-cards.md rather than drift.
- **Hygiene riders (#142, #143, #146).** Subtype consolidation (tribes
  9→12, Wolfkin→Wolf, Ghost/Wisp→Spirit and friends), Lancelot keyword
  flip, honest "any color" mana-rock prose, `optimizerCap` CI timeout
  raised, plan PR (#137) with the Hauntlink keyword-map row.

## Recently shipped (2026-07-26 · the 1.4 close-out)

- **The full 1.4 program, built as a release train** on `release/1.4` (PRs
  #104 through #128, with CI gating each merge):
  - **Pillar 0 (PRs #108, #110, #111, #112, #114, and #115): Dark Tales,
    The Cursed Storybook.** The 120-card expansion plus four set-unique
    tokens landed as a 638-collectible-card, six-set pool. Skim and Retell
    were implemented engine-first with seeded headless tests, then surfaced
    in the duel UI and the paged seven-entry glossary. The art run accepted
    124 Dark Tales card/token arts, and the manifest-gated `dark-tales` basic-
    land style shipped alongside it. The summit pair measured at 40
    seeds/cell as Glass-Coffin Queen 77% and Abyssal Songstress 87%, with
    every cell decided and zero draws. After the complete Pillar 1 field
    pass, the final avatar averages were 76% and 87%; the 18-floor
    re-baseline at 80 seeds/cell had no flags, with floor averages
    F1-F18 = 25.8%, 21.1%, 23.0%, 26.6%, 33.9%, 28.0%, 32.8%, 34.5%,
    34.3%, 47.0%, 52.3%, 52.5%, 59.8%, 59.9%, 62.2%, 75.2%, 72.9%,
    72.7%.
  - **Pillar 1 (PR #119): the board-answer balance pass.** Six recosts and
    the Midnight Storybook rebuild moved its 300-seed-per-cell round-robin
    result from 6.7% to 30.5% across 13,500 games. That misses the requested
    40-55% band and remains an honest 1.5 Dark Tales power-pass debt. The
    retained weenie artifact measured 78.1% aggregate (1,172/1,500, zero
    draws) and 72.7% in its worst matchup (109/150), versus the 1.3 reference
    of 77.6% aggregate and 73% worst matchup. The sweeper gap did not close;
    both debts carry to 1.5.
  - **Pillar 2 (PR #104): the persona metagame loop.** The deterministic
    retained-field loop is an informational, dev-only instrument. It reports
    convergence and oscillation findings without promoting itself to a CI
    balance gate or a player-facing feature.
  - **Riders and release tooling.** The doc-sync foundation and codex-dash
    stream board landed in PRs #106, #107, and #109. The Dark Tales booster,
    shop odds, and related UI fixes landed in PR #116. Retell graveyard
    affordances and the glossary/UI interaction pass landed in PR #117.
    Collection variants and odds disclosure landed in PR #118. The 124-art
    WebP conversion in PR #120 reduced the measured payload from 729.65 MiB
    of PNGs to 133.57 MiB of WebPs, a 5.5x reduction. Playtest batch 3 in PR
    #122 closed 18 items, including the EasyAI self-target fix. PR #121 added
    the 1.5-to-2.0 roadmap and expansion slate documents. PR #123 recorded
    the post-Dark-Tales economy baseline: 10 personas x 8 seeds x 60 days,
    4,800 daily snapshots, day-60 medians of 60.2665% collection and 1.2167
    packs/day, with `craftedUniques` at 0.0 for every persona as a watch item.
- **1.4.0 release-prep status:** engineering is complete. The package/doc
  sweep and the final metagame deep sweep remain release-prep work; the sweep
  runs last against the final field. The `release/1.4` to `main` merge and the
  `v1.4.0` tag remain with the user.
  - **Release-window riders (PRs #124-#128):** the metagame sweep progress
    hook + live dashboard (:5185), the v1.4.0 version/README/roadmap doc
    package, seven overplanned 1.5-to-2.0 expansion concept drafts (~1,400
    candidates), the sweep turbo harness (worker-pool + memoization,
    byte-identical by test; 4.61x measured at 14 workers), and the
    legendary-crown z-order fix caught by the release playtest.

## Recently shipped (2026-07-21 · the 1.3 close-out)

- **The full 1.3 program, built as a release train** (long-lived `release/1.3`
  integration branch; each pillar a feature branch merged back by PR, with the
  CI ladder gating every PR). Four pillars plus riders and UX fixes:
  - **Pillar 0 (PR #92): Gothic Monsters, Nocturne Manor.** 81 cards (`gm-`,
    B/R/W vampire-gothic), the **Dreaded** (menace) and **Empower** (kicker)
    engine mechanics landed headless-first and AI-aware at all three
    difficulties, the `gothic-monsters` booster (525g at launch, 450g in 1.9),
    the **Bloodmoon Masquerade** precon, eight achievements, bosses
    **Carmilla** (rung 15) and
    **The Bride** (rung 16), full user-accepted art, and a nine-card removal
    answer cycle across five sets (pool to 518).
  - **Pillar 1 (PR #94): daily tower rotation with floor-scaled AI.** A seeded
    `NoisyAI` decision-noise decorator turns the three brains into a measured
    monotonic six-tier ladder (`src/ai/tiers.ts`, stamped 18/23/31/48/60/76 at
    80 seeds/cell); `daySeed` + Fisher-Yates shuffle the 16-avatar roster daily;
    the floor sets the tier, the avatar brings deck + personality; the whole
    16-floor tower re-baselined (`--floors` matrix + `FLOOR_BANDS`) folding in a
    300-seed prefab retune (Questing Table 24→45, Bloodmoon 70→57, spread inside
    42-60).
  - **Pillar 2 (PR #95): per-basic land-art selector.** 15 curated vaulted
    variants, a per-basic `landStyle` map on `SavedDeck` (shared `SaveData` v22
    bump with Pillar 1's tower roster stamp), a manifest-gated resolver
    fallback, human-side-only duel rendering, plus the shop odds pool captions,
    the set theme-title pass, and the collection filter-row reflow.
  - **Pillar 3 (PR #100): a dev-only persona deck-crafting harness.**
    `scripts/personas/` builds and seeded-hill-climbs six archetype decks from
    the pool against the field, retaining committed JSON artifacts. Inaugural
    sweep: weenie 77.6 / midrange 67.3 / burn 67.1 / reanimator 64.0 / attrition
    63.7 / draw-go 63.7, zero quota shortfalls, flagging go-wide as the field's
    open answer gap.
  - **Riders and UX.** Sealed dead-code removal (PR #96, saves untouched), the
    "+1/+1 mark" retheme (PR #97), the phase-CTA isolation hotfix (PR #93),
    pack-open inspect hotkeys (PR #98), and inline mana pips in card text and
    the Empower chooser (PR #99). A new `docs/ui-components.md` catalogs the
    reusable UI layer.
- **1.3.0 release cut**: version bump + tag `v1.3.0`, README rewritten
  (condensed 1.2 notes, full 1.3 "Nocturne Manor" notes, 518-card /
  16-rung / 993-test numbers swept).

## Recently shipped (2026-07-17 · the 1.2 close-out)

- **PR #85 merged** (squash `dc50189`) — the 2026-07-16/17 playtest batch:
  all 8 playtest items (coin flip with the play/draw choice, history
  foresee/sever detail + [bracketed] tappable names, Esc menu, failure
  screen rework with count-aware recap grid and plain end-reason copy,
  foresee/firstBlade verifications pinned by tests), the `--prefabs`
  balance harness + measured Glimmer/Grave tuning (29.8→46.5 /
  63.9→54.3 Hard aggregate at 500 seeds/cell), the cleanup-step deferred-
  decision engine crash fix, the shop rework (two-column deck grid with
  color pips, claim-aware default tab, per-pack odds modal replacing the
  drawer), the **Full Art axis** (0.25% booster-only roll, ×25 shards,
  SaveData v21 — Premium Draft excludes it, see the Planned entry's gate
  numbers), the coin-flow follow-up (call Heads/Tails before the reveal,
  defer both opening hands until the play/draw choice resolves, and isolate
  both two-CTA rows at the compact-touch spacing floor), and
  docs/plan-1.3.md (the locked 1.3 decisions).
- **1.2.0 release cut**: version bump + tag `v1.2.0`, README rewritten
  (condensed 1.1 notes, full 1.2 "The Grail Oath" notes, 429-card /
  14-rung / 825-test / Full-Art numbers swept).

## Recently shipped (2026-07-16 · the 1.2 build)

- **The whole 1.2 release built in one orchestrated session** (plan file
  session-handoff-begin-1-2-glimmering-meteor; user decisions locked
  up front: full Quest/Awakening engine build, rungs 13–14 now, replays
  full-but-phased, one-Practice-row picker). The four 1.2 features:
  1. **Practice opponent picker** — the Play submenu's three difficulty
     rows collapsed into one Practice entry opening
     `PracticePickerScene`: all 14 tower avatars appear as a compact
     portrait-and-name roster, followed by Easy/Medium/Hard actions that
     launch the selected real deck and personality at that AI tier. No
     tower state is touched.
  2. **Deterministic replays** — `src/meta/Replay.ts` records every
     non-tutorial duel (seed + both decklists + every successful submit,
     both seats) into **SaveData v19 → v20** (`replays[]`, newest-first,
     cap 10, real `migrate()` + tests). A card-db content stamp
     hard-refuses drifted logs (engine-code drift instead rides a
     documented `REPLAY_LOG_VERSION` discipline). Golden test: a
     recorded game replays to a byte-identical state AND event stream.
     The viewer: a Replays reel on Profile (Watch / drift notices) and a
     locked-input DuelScene playback mode (play/pause/step/speed/exit,
     'Replay complete' banner, never the rewards flow) — live-verified
     save-byte-identical through a full watch. A probe found and fixed a
     real pre-existing bug: a stale `aiTimer` stranded the next duel
     after abandoning one mid-AI-decision.
  3. **Limited run-history achievements** — four schema-free mastery
     goals over `limited.history`/`bestDraftWins` (first draft, 5 drafts,
     3-0 Clean Sweep, Premium Keeps); unlocks latch so the 20-entry FIFO
     cannot revoke them.
  4. **The Arthurian Court expansion** (below).
- **3rd expansion: "Arthurian Court — The Grail Oath" (80 collectible
  cards — set `arthurian-court`, prefix `ac-`) + the Quest/Champion
  Awakening engine mechanics** (spec: the concretized
  [expansions/arthurian-court.md](expansions/arthurian-court.md); folded
  into 1.2 by user decision 2026-07-16). New engine surface, landed pure
  + tested before card data per the set precedent: **Quests**
  (`CardDef.chapters` — chapter I on arrival, one chapter per controller
  dawn in battlefield order, final chapter leaves via the normal dies
  path; chapter ops are trigger-safe and ride the existing
  pendingDecisions FIFO), **Champion Awakening** (`awakening` stat/keyword
  block + one-way `Permanent.awakened` flip via the trigger-safe `awaken`
  op), and the **`questActive` condition** on abilities, spell bodies, and
  statics (+ `StaticDef` scope `'self'`). An adversarial review pass
  confirmed one real latent engine bug (an all-whiff dawn foresee drain
  stranded the turn), fixed with a red-test-proven regression. W/U/R
  knight tribal with 7 chapter Quests and five awakening carriers; the
  1/1 W Squire token (`tok-squire`); set booster SKU at 525g at launch
  (450g in 1.9) with a five-point crown set icon; the **Questing Table** precon; 8 schema-free
  set achievements; Duel UI chapter badges (I/II plates), awakened gold
  rings, and history narration; the Glossary teaches all four game
  mechanics in a recut 2×2 grid. **Art**: all 80 raws were pre-generated
  in the vault and audited card-by-card by vision sub-agents against the
  art-bible rules (76/80 first-pass; zero text violations), then two
  user-review rounds drove 21 content regens + the Squire token and a
  crop-side rescue: `smartcrop.py` gained a zoom fallback
  (hidden-face count 20 → 0 on the wide pre-preamble raws) plus per-card
  `--band-frac`/`--focal-frac` review flags; two cards were renamed from
  review (**The Sword in the Stone**, **Rallying Horn**). The art bible
  (294 entries incl. the token) retrospectively describes the approved
  art. **Balance, measured honestly**: rungs 13–14 (Morgan of the Thorn
  Crown, Artoria) first measured 59% with a ladder inversion; six
  50-seed deck iterations (walls measured WORSE three times — the CF
  tuning law re-confirmed; base-set interaction splash was the real
  lever) plus two user-approved card-buff rounds moved the tower rows to
  66%, bands calibrated fresh at R13 ≥ 60 / R14 ≥ 62 with the residual
  ~10pp gap vs R11/12 documented in `opponents.ts` (W/U Quest tribal has
  no in-color removal; R10 Brunhild has been the tower's power peak
  since Celtic Fae). Full clear now 2,770g; all economy gates green; the
  post-AC 10×8×60 baseline is date-stamped beside `ECONOMY` (every
  persona −5–11pp completion, the expected effect of a 23% larger pool;
  Hardcore-Optimizer window drift flagged as an open design question).
  **Copy rule (user, 2026-07-16): the word "saga" is retired everywhere**
  (MTG-distinctive) — the Ragnarök 'Saga Binder' achievement is now
  **'Edda Binder'**. 798 tests + 3 skipped green; live probes throughout
  (a real Quest awakened a Camelot Banneret in play).

## Recently shipped (2026-07-16)

- **The 1.1 Limited economy TUNING pass — the last 1.1 engineering item**
  (user knob decisions 2026-07-16; measured end-to-end per
  [plan-economy-testing.md](plan-economy-testing.md)'s tuning record, which
  carries the full numbers). Instrumentation first: sim-side experiment
  knobs + a `scripts/tuning-sweep.ts` candidate driver (default-off, default
  path byte-identical, adversarially reviewed — two instrument defects fixed
  before any decision was read off it), a 12-candidate screening sweep
  (4 seeds × 60d) and a 9-config finalist sweep (6 seeds × 75d). The three
  shipped changes: **(1) Premium Draft weekly allowance** — 2 entries per
  UTC week (**SaveData v18 → v19**, hub copy "N left this week" / "Weekly
  limit · Resets in N days"; Limited Fan 35 → 18 runs/60d, collection held
  at 97.3%, first premium stays day 3); **(2) premium runs pay no run-end
  gold** (entry buys the 45 kept picks; free-draft payouts untouched) —
  the only measured lever that closes the premium shard-farm (mean 1,127.5g
  → 827.5g vs the 1,000g entry; the `it.fails` pin in exploits.test.ts is
  now a hard EV gate; the run-gold trim measured too weak at 1,007g and was
  dropped); **(3) shard-crafting catch-up** — craft one plain copy of any
  wholly unowned collectible at 6× dupe value (C/R/SR/SSR/UR =
  30/60/300/900/3,000g; Craft chip in the Collection inspect honoring
  `confirmDestructive`; Collection gains the shared gold badge since it now
  spends — supersedes the 2026-07-12 currency-placement pick, flagged to
  the user). Crafting fixes the measured ~90% pack-route asymptote:
  Hardcore Optimizer completes day 68 median (4/6 seeds at 75d),
  Completionist 63.5 (6/6) — inside the locked 50–75-day window for the
  first time. Gates re-measured 2026-07-16 (gauntlet/premium 2.488× vs the
  intact 1.20× floor; the premium≥1.35×-practice GOLD inequality is
  intentionally void — premium's value is cards now); post-tuning canonical
  baseline (10×8×60 daily) date-stamped beside `ECONOMY`; dashboard
  Artifact refreshed. 745+ tests green; live-probed on :5174 (allowance
  states, refused payment, craft arm/confirm, history rendering, zero
  console errors); adversarial review 2 dimensions, zero confirmed
  findings. Visual by-eye pass of the new hub/craft copy flagged for a
  live screen.

## Recently shipped (2026-07-15)

- **Economy instrumentation — phases 2b + 3 of
  [plan-economy-testing.md](plan-economy-testing.md): the locked
  decisions became CI gates, and the exploit probes went live** (two
  concurrent Codex streams on disjoint files + two adversarially-reviewed
  fix rounds). Phase 2b: `tests/meta/economyGates.test.ts` pins the
  Layer-1 EV inequalities (measured: full gauntlet 15.07 g/min ≥ 1.2×
  successful premium 11.41 gross; free draft ≤ 1.0× practice at 0.60×;
  premium total value 639g < the 2,170g full clear) plus coarse
  progression bands at a measured 1.17s CI config; `--check` runs the
  full matrix with fine bands flag-only (coarse bands gate only when
  their calibration cohort/day is present); a date-stamped 10×8×60
  baseline table lives next to `ECONOMY` in rules.ts. Phase 3:
  `scripts/optimizerPolicy.ts` (greedy g/min probe over the EV surface,
  driven through a new exported `dailyPolicy` persona seam — scripted
  personas verified byte-identical) gated at ≤ 1.5× the best honest
  persona (measured 0.585×), plus named exploit regressions
  (concede-farm, free-draft spam at 0.44× practice, retire-scumming,
  and reachable-state shard-loop Monte Carlos: base pack pays 96.9g mean
  vs 450g). **One measured live finding**, pinned honest-red as
  `it.fails`: the premium-draft shard-farm (finished collector nets mean
  1,127.5g vs the 1,000g entry) — a tuning-pass input, alongside the
  measured completion-curve verdict that pack-only routes asymptote near
  90% (catch-up mechanism on the agenda).

- **Economy instrumentation — phases 0–2a of
  [plan-economy-testing.md](plan-economy-testing.md)** (PRs #78/#80; two
  concurrent Codex streams for 0/1, orchestrator-built dashboard for 2a).
  The progression sim now simulates the shipped game (draft-only, the real
  `scorePick` picker with skill profiles, persona-Personality opponents,
  Premium Draft through the real entry/grant APIs, shard income, per-rarity
  acquisition); `src/meta/economyModel.ts` ships the analytic EV surface
  with four hard CI invariants (computed pack dupe-EV 67.5g at full
  completion, verifying the ≈68g claim). The eight Phase-2 design decisions
  are locked in the plan doc (headline: gold ordering Full Gauntlet >>>
  successful Premium Draft >> Practice >= Free Draft > failed Premium).
  The full **10 personas × 8 seeds × 60 days baseline** ran with daily
  snapshots and is live as a filterable data-insights site (private
  Artifact; generator repeatable via `scripts/econ-dashboard/`). Baseline
  headlines: Limited Fan reaches **97% collection on 35 premium drafts
  with 4 boosters ever bought** (first premium: day 3) — premium dominance
  confirmed in play; casuals land 53–57% (on the ≈50% target); the
  Hardcore Optimizer reaches 90% (slightly behind the 50–75-day window);
  harness verdict UNEVEN. Phases 2b + 3 shipped later the same day (see
  the bullet above); only the tuning pass remains (see Planned).

- **Achievements screen — full UX pass** (PR #79; unled gpt-5.6-sol review,
  findings audit-verified, Codex-implemented). Rows center one
  `count · percent` cluster on a single shared rail (the old counter/percent
  diagonal pair is gone) with a stable `+N Gold` reward column in every
  state and three distinct row states; the summary bar became a full-width
  KPI strip with the baked mana beads; header/pager moved onto the
  title-safe tracks (the pager previously breached the frame and overlapped
  the last row's Claim hit band by 2px); pagination re-cut 20/20/8 →
  16/16/16; All/Ready/In Progress/Claimed filters added; Claim All is the
  lone primary; the unreachable 'Unlocked' branch died.
  `sceneHeaderFooter` gained a default-on `showCurrency` flag. Live-probed
  with crafted save states; flagged for eyes: KPI pip optical centering,
  longest-copy ellipses, claimed-state contrast.

- **Deck-preview wave 2 — modal contract, signature cards, paging** (Sol
  consult items 8–10, user-directed bundle; Codex-implemented under a file
  contract, orchestrator-reviewed + live-probed). The preview and inspect
  modals now sit on the shared overlay machinery: one scene-owned
  `OverlayCoordinator` whose leases **ModalGuard the underlying Shop
  controls** (tabs, SKUs, quantity chips, deck rows, Back, the shop odds modal
  surfaces, with state-verified disable and restore while a modal is open; the
  stacked inspect lease guards the preview's own controls), all content
  anchored to the shell's title/content/footer tracks. The odds disclosure is
  now a per-pack modal that closes synchronously before the preview opens.
  Each deck shows **2–3 signature-card thumbnails** with count badges,
  tap-to-inspect (picks hand-authored in the new Phaser-free
  `src/data/deckInfo.ts` — `DECK_INFO` moved there with a purity test
  pinning every featured id into its deck; Burning Tides features Sun Ce).
  The card list adopts an **explicit overflow policy**: stable 9-row column
  pairs through `deckPageCount`/`deckPageSlice` + the shared pager (hidden
  today — every deck fits one page), headers repeat across columns/pages,
  and ←/→ inspect stepping walks the full list regardless of page. Verified:
  tsc/lint/**713 tests** (+2)/build/doc checkers green (independent re-run of
  Codex's ladder); live :5174 probe (guard on/off by state, Esc layering,
  claim-from-preview while the guard lease is live, save byte-exact, zero
  console errors). Still parked from the consult: prev/next deck comparison
  (item 7). Visual by-eye pass of the thumbnails flagged for a live screen.

## Recently shipped (2026-07-14)

- **Shop deck-preview overhaul** (user-directed; design consult by
  gpt-5.6-sol run unled, its items 1–6 shipped). The precon preview modal is
  now a buying aid rather than a name manifest: an **honest decision footer**
  (price · balance · post-purchase balance or exact shortfall; Buy disabled
  when unaffordable and the modal only closes on a successful purchase; the
  free-starter claim states its consequence — "the other starters cost 🪙 350
  once you claim it"), **full card names** (the old `split(',')` chopped
  every subtitle — 32 of 99 rows were wrong; long names shrink-to-fit, never
  truncate) in aligned count/name/mana-value columns on hoverable row bands,
  an authored **"How it plays"** paragraph per deck (`DECK_INFO`, which also
  drives the deck-row blurbs), a **mana curve + composition + color totals**
  block reusing `computeDeckStats` with the real baked mana-bead icons
  (color identity in the header renders as beads too, not letters), a
  **"What you get" grant preview** (`previewDeckGrant` in `src/meta/Economy.ts`,
  a read-only mirror of `grantDeckCards` with a lockstep test — says exactly
  how many new copies a purchase adds given your collection), and **tap-any-
  row card inspect** (full `CardView` layered above the preview; ←/→ steps
  the list, Esc closes top-most only — inspect first, then the preview; the
  footer buttons also moved onto the shell's footer track, fixing a 2px
  overhang). Probed live end-to-end on :5174 (free-claim/unaffordable/
  affordable/owned footers, disabled-Buy inert, buy-from-preview and
  claim-from-preview both land and re-render the rows, keyboard stepping,
  save restored byte-exact, zero console errors). The consult's items 8–10
  (modal contract, signature cards, paging) shipped the next day — see
  Recently shipped 2026-07-15; only item 7 (prev/next deck comparison)
  remains parked.

- **Base facet display history: "Core Set" in 1.1, "Base Set" in 1.5**
  (plan-1.1 Pillar 5.2; placed into 1.1 by the 2026-07-14 handoff). The 1.1
  relabel shipped as **Core Set**. The 1.5 rename now displays **Base Set** in
  the Collection filter dropdown, the deck-builder pool filter, and the Shop
  booster SKU, so the label can't read as "all cards". Copy-only per the
  locked 2026-07-10 decision (plan-v1.1-post-launch Feature 4 option 2): the
  `CardDef.set` id `'base'`, pack pools, collection math, achievement
  definitions, and saves are all untouched. Recorded in the same pass:
  **mixed-set packs are the decided Limited set choice** (packs intentionally
  draw from all three sets; single-set drafts shelved unscheduled) and
  **Limited run-history achievement goals are scheduled to 1.2** with the
  opponent picker.

- **Limited Draft re-implementation — 20 AI draft personas** (still
  menu-hidden). The Bot Draft's seven bot seats are now **named characters**:
  a 20-persona roster (`src/data/draftPersonas.ts` — grounded millennial
  first names, 10f/10m; male portraits use non-character card art per the
  portrait rule) where each persona pairs a **`PickerProfile`** draft style
  (`src/meta/draftPicker.ts` — one parameterized scorer; frozen
  `DEFAULT_PICKER` reproduces the old heuristic bit-for-bit, lockstep-tested
  on the live pick path across 20 full drafts AND per-card over the whole
  `CARD_DB`, which also pins the shared auto-build scoring) with a duel
  **`Personality`** spread. Rare-chaser, swarm drafter, tribal loyalist,
  mono-forcer, chaos drafter (pure-hash noise — determinism holds), curve
  perfectionist, and 14 more. Seats are a seeded shuffle stored in
  `DraftState.personaIds` — **`SaveData` bumped v15 → v16** with migration +
  tests. The personas seated at 1–3 **pilot your three matches**: DuelScene
  wears their name/portrait/Personality (deck = their actual drafted pool;
  difficulty stays the easy→medium→hard ladder), the results screen names
  who's next, and the hub shows "Match 2/3 · vs Kyle".
  `LimitedDraftScene` was **fully rebuilt** on the theme system: an 8-seat
  table strip with portrait discs + tap-for-identity-card popups, the pack as
  real card thumbnails (select / right-click / long-press inspect; **inspect
  hotkeys**: ←/→ browse the pack, Space/Enter selects then — pressed again —
  picks), and a picks panel with live color/curve readouts. Polish rounds the
  same day: the seat row draws **You, 7, 6, … 1** so the engine's pass-left
  hand-off moves visually left (centered "← PASS LEFT ←" label + real arrow
  glyphs between seats, direction flipping per pack) and every within-pack
  pick plays a **pass animation** (pack tokens slide one seat over with an
  edge-wrap twin; skipped at pack boundaries and on non-full animation
  settings); the hub renamed the free entry **"Free Draft"**, hides all
  seed/reroll controls (seeds stay a gauntlet affordance; runs roll hidden
  seeds), regained its **gold badge**, and aligned all CTA rows on one shared
  two-column grid; the **inspect modal's right column became a pick-impact
  panel** (rarity·MV line, pool colors + curve with gold before→after deltas
  for the inspected card, the shared Keyword Guide when relevant, premium
  variant/owned-count lines) instead of duplicating the card face — design
  settled by two independent reviews (Claude + gpt-5.6-sol, consulted unled);
  and all color readouts use the real baked mana bead icons with the word
  "pips" removed from player-facing text. **Persona
  familiarity** (user-directed): identities reveal progressively over
  completed drafts together — 1st meeting name+portrait, 2nd the color
  habits (`colorHint`), 3rd the theme, 4th the full profile — tracked in
  `limited.personaSeen` (**SaveData v16 → v17**, migration + tests;
  counters tick only when a draft's 45 picks finish, so retire-scumming
  teaches nothing). **Premium Draft** (user-directed): a second hub entry at
  **1,000g** (`ECONOMY.premiumDraftEntry`, paid via `spendGold`) whose packs
  roll **frame + holo variants** from the run seed (Full Art excluded until
  its booster axis ships) — variants ride slot-aligned parallel arrays
  through every pass/pick (duplicate-safe via the selected cell index), show
  as frame-tinted plates + holo pips in the grid and real FX in inspect, and
  the player **keeps all 45 picks**: granted into the collection through
  `Collection.addCard` (identical playset/melt rules to pack opening) the
  moment the draft completes, once-guarded by the draft→build status
  transition, at all three completion sites. Auto-added basics are never
  granted; the free draft is bit-identical to before (lockstep-tested) and
  grants nothing. **SaveData v17 → v18** (premium/variant fields + history
  flag) with migration + tests. Both modes advance persona familiarity and
  pay the same run-end gold. Verified: tsc/lint/**673 tests**
  (+28)/build/doc-checkers green; adversarial review (2 dimensions, majority
  of candidates refuted; 2 confirmed findings — portrait mask undercoverage
  and inverted pass chevrons — both fixed and re-probed); a full browser
  probe of draft → auto-build → match 1 → results with zero console errors
  and the save restored byte-clean. Visual by-eye pass (portrait crops,
  45-pick density) still wants human eyes on a live screen.

- **"Play" submenu — and Draft goes public (user-directed 2026-07-14).**
  MainMenu's four game-mode rows (Avatar Gauntlet + Practice ×3) collapsed
  into a single **Play** entry opening a new `PlayScene` submenu: Avatar
  Gauntlet, **Draft**, Practice · Easy/Medium/Hard, Return. Draft routes to
  the Limited hub, making the persona Bot Draft **publicly reachable for the
  first time** (supersedes the PR #54 hide); **Sealed was removed from the
  hub entirely** (follow-up user decision the same day — the hub is retitled
  "Draft"; Sealed's meta core, reveal scene, and tests stay in the codebase,
  just unoffered). The MainMenu subtitle ("Three Kingdoms · Olympus · The
  Wilds") was retired. Gauntlet and
  the Limited hub's back buttons retarget to Play. Probed live end-to-end
  (all six rows navigate; back-paths land on Play; save byte-identical;
  zero console errors). ⚠ Known-open economics: draft runs are free to
  enter and pay `limitedRunGold` [40/100/180/300] on completion — the
  run-reward tuning blocker
  ([plan-v1.1-post-launch.md](plan-v1.1-post-launch.md) Feature 5) is now
  player-facing rather than hidden, accepted by user direction.

## Recently shipped (2026-07-12)

- **Playtest feedback batch** (PR #68): Settings Gameplay column no longer
  overflows its panel (content-driven row pitch) and fresh saves default to
  1440p; "Bloodoath" displays as **Blood Oath**; the concede-replay 20g farm is
  closed (practice losses before 3 full rounds pay 0, with an explainer on the
  results screen); **engine SBA deaths now batch** — all simultaneous deaths
  leave the battlefield before dies triggers fire, fixing the dies-token
  spawner losing tokens at the creature cap; the AI prices its own **net dawn
  self-bleed clock** (convex eval term + scored desperation attacks), closing
  the "stall a full bench while the bot bleeds out" cheese win; createToken
  rules text names the token ("create 2 1/1 Bloomling tokens"); and dual mana
  reads as *either*, not *both* — card faces show `[T] → [W] or [G]` and the
  playmat strips give flexible sources one split-pip bead with its own
  untapped/total count (signatures WUBRG-normalized). Balance re-measured at
  40 seeds: no flags; baseline table refreshed in `src/data/opponents.ts`.
  Follow-up rounds in the same PR: alignment fixes (Gameplay label inset,
  armed-concede overlap, pager centerline), text-heavy card faces re-wrap to
  fill the full text box, the Collection search input hides under the inspect
  overlay, and **MTG-style set symbols** replace the rarity diamond — shape
  names the set (base heart-and-blade, Ragnarök Mjölnir, Celtic Fae
  crescent-veil; `src/art/setIcons.ts`), tint names the tier.

- **2nd expansion: "Celtic Fae — The Silver Veil" (80 collectible cards —
  set `celtic-fae`, prefix `cf-`) + the exile/scry engine mechanics** (PR #64,
  bundling the stacked train #56/#59–#63; spec: [plan-1.1.md](plan-1.1.md)
  Pillar 1). New engine surface: a **one-way public exile zone** (exile /
  exileGrave / exileTop ops, no dies-triggers, unreachable by raise/reclaim)
  and **scry n** as a deferred decision (the `pendingFetch` seam generalized
  to a `pendingDecisions` FIFO; the awaiting's revealed cards are redacted to
  `[]` in the opponent's view; a shared deterministic AI scry policy in
  `src/ai/scry.ts` serves all brains). U/B/G tempo-control set with W fae
  knights and R wild-hunt pressure; 8 multicolor cards, all named legends
  (11 generic concept-multicolors were mono-colored in review to keep the
  multicolor⇒legendary idiom meaningful). Ships with: DuelScene exile piles +
  zone modals + a mandatory scry picker, 80 smart-cropped finals from
  retained raws (zero generation quota; 41/42 head-detected), a 42-entry
  art bible with the headroom demand in every prompt, a set-scoped
  booster at 525g at launch (450g in 1.9) with generated pack art (both
  expansions got real pack fronts; crimp bands now translucent for full-bleed
  faces), the **Glimmer Bargain**
  U/B/G precon, 8 schema-free achievements, and pull-odds "1:N" leading the
  pack-inspect details (runtime-derived from DROPS; god roll ≈ 1:4.94M,
  Monte-Carlo verified over 18M slot rolls). The premium-hero shop toggle
  was retired (superseded by per-deck hero cards). Balance note: no new
  gauntlet rungs yet — the CF-bosses-vs-daily-rotation decision is open
  (plan-1.1 Pillar 5). *Retheme note (2026-07-12): the exile/scry mechanics
  were renamed Tier-3 into the Darling Blades voice — **Sever** (`sever` /
  `severGrave` / `severTop` ops, `severed` zone) and **Foresee** (`foresee`
  op/action, `src/ai/foresee.ts`) — per the
  [plan-de-mtg-rethemes.md](plan-de-mtg-rethemes.md) convention.*
- **Glossary of Terms** (PR #57): a MainMenu learning-corner scene with all
  11 keyword trait icons + reminder text, card-type definitions, mana
  symbols, and rarity gems — data-driven so Exile/Scry rows are one-line
  additions.
- **Dev-only gold cheat** (`__cheat.setGold()`, uncommitted
  `src/dev/cheats.local.ts`): dev-server-only by three layers (gitignored,
  DEV-gated loader, non-eager glob); production absence grep-verified
  against a built dist.

## Recently shipped (2026-07-10)

- **UI/UX refresh — all waves landed** (PRs #41–#53; plan in
  [plan-ui-ux-refresh.md](plan-ui-ux-refresh.md), execution record in
  [plan-ui-refresh-wave2-wave3-impl.md](plan-ui-refresh-wave2-wave3-impl.md)).
  Wave 1/1.5 play-field motion + mirrored play-mat + phase track, Wave 2 larger
  battlefield tiles + shared modal shell, Wave 3A–3D all-scene theme migration
  (DeckBuilder, Shop/MainMenu/PackOpening, Collection/Gauntlet/Achievements/
  Profile, Settings two-column — which closed the last QOL follow-up:
  in-Settings `confirmDestructive` + `keywordReminders` toggles), plus two
  post-wave duel-feedback rounds (#52/#53: End Turn declines combat, icon pile
  columns, zone-contents modals, clickable mana strips, artifact/enchantment
  bands, in-portrait life squares). The by-eye pass over the new theme system
  is still open (flagged "eyes on deploy" in the impl doc).
- **Launch economy retune + progression simulation (PRs #35/#36).** Collection
  boosters became **9 rolls at 450g** (Ragnarök 525g at launch, 450g in 1.9).
  Limited packs stay 15 cards; daily quests pay 50g; streak payouts reduced; duplicate refunds
  tuned so the expected plain-dupe refund (~68g/pack at full completion) stays
  bounded below pack price. Grounded in a new deterministic
  **progression-sim harness** (`scripts/progression-sim.ts`, 10 personas,
  7/14/30/60-day checkpoints).
- **Limited descoped from the 1.0 launch (user decision 2026-07-10).** PR #54
  removed the Limited entry from MainMenu — the Sealed/Draft scenes, meta core,
  and tests all remain in the codebase, just unreachable. Limited ships in a
  post-1.0 release alongside a future expansion after more testing; the
  blocker list (auto-build balance texture, run-economy tuning, flow polish)
  is recorded in [plan-v1.1-post-launch.md](plan-v1.1-post-launch.md).

## Recently shipped (2026-07-09)

- **Subject-aware "smart crop" for card art.** The generation post-process is no
  longer a blind center crop: `scripts/smartcrop.py` detects the character with
  the MIT-licensed `dghs-imgutils` anime detectors (ONNX/CPU, models cached
  outside the repo) and positions the crop so the face lands at
  `FOCAL_FRAC = 0.40` of the deliverable with the head-top held
  `HEADROOM_FRAC = 0.25` clear of the card window's edge, falling back
  head → face → person → center; environment mode (lands/spells) reproduces the
  old center crop **byte-identically** (proven 15/15 against shipped land PNGs).
  All three `gen-*art.ts` drivers now call it, and a new
  `scripts/recrop-art.ts` batch tool re-cropped the whole pool from the 282
  retained 1024×1536 raws at zero generation quota — staged behind a
  before/after `review.html` (in-game CardView + BoardCardView mocks per row,
  card names from `CARD_DB`, `results.json` + `--sheet-only` for cheap sheet
  iteration) and human-approved before `--apply` touched shipped art.
  Measured over the pool: 212/215 head-detected (98.6%), 1 person, 2 center
  (headless constructs); 77 cards gained explicit headroom, 111 sit at the
  raw's ceiling and keep the accepted crown-clip (the raws lack sky — avg 6.7%
  short; user-directed 2026-07-09: no synthesized padding, no regeneration).
  Fixes the reported Frost Jotun decapitation class of bug (face above the
  window's visible band). Details: [art-pipeline.md](art-pipeline.md).

## Recently shipped (2026-07-08)

- **QOL follow-up polish.** The remaining high-friction items from
  `docs/plan-qol.md` are mostly closed: DeckBuilder now supports Shift+Click to
  fill a pool card to its constructed cap / owned count and Shift+Click a deck
  row to remove all copies; the deck-builder pool now has Collection-style
  search, facets, sorting, and a pull-out filter panel; Duel and Collection
  inspect overlays include a separate keyword glossary panel; and Gauntlet runs
  end on a success/failure recap with Main Menu and Start Over actions. The
  pack-opening flow also now uses click/right-click inspect, star markers for
  new cards/variants, centered pull-details text, suppressed text badges, a
  text-free booster wrapper, and a guard that prevents the best-card spotlight
  zoom from stacking with inspect.

- **Per-deck hero images.** DeckBuilder now adds an empty/filled star control
  beside each non-basic deck-list row. Exactly one card can be starred per
  saved constructed deck, and `DuelScene` uses that card as the player commander
  image for that deck before falling back to the old account default/premium
  behavior. **`SaveData` bumped v14 -> v15** (`SavedDeck.heroCardId`) with
  migration + tests.

- **Deck share codes (Road-to-1.0 Feature 4).** `src/meta/DeckCode.ts` adds a
  pure versioned `DBD2-...` codec for exact decklist export/import, with
  backward-compatible `DBD1-...` import and malformed-code errors surfaced as
  friendly strings. DeckBuilder now exposes styled **Export Code** and
  **Import Code** controls; export requires a legal constructed deck, and import
  decodes then validates through
  `DeckStorage.validateDeck` so unowned cards, illegal counts, tokens, unknown
  ids, and wrong deck sizes are rejected. No schema bump: codes are transient,
  and accepted imports use the existing **Save Deck** action.

- **Sealed / Draft Limited mode (Road-to-1.0 Feature 3).** _(Hidden from
  MainMenu 2026-07-10, PR #54 — descoped to a post-1.0 release; see Recently
  shipped 2026-07-10.)_ MainMenu exposed
  **Limited**, with Sealed and Bot Draft runs. Sealed opens six seeded temporary
  boosters; Draft runs three pick-one-pass packs with seven deterministic bot
  seats. `src/meta/Limited.ts` owns side-effect-free pack rolling, draft state,
  bot pick heuristics, limited auto-builds, and duel payloads. `DeckStorage`
  adds `validateLimitedDeck` for exactly 40 cards from the run pool plus
  unlimited basics, no tokens. `DuelScene` routes Limited result markers through
  `applyLimitedMatchResult`, paying gold only after the third match and never
  adding Limited cards to the collection. **`SaveData` bumped v13 -> v14**
  (`limited: { activeRun, history, bestSealedWins, bestDraftWins }`) with
  migration + tests.

- **Daily quests + win streaks (Road-to-1.0 Feature 2).** MainMenu now includes a
  **Daily Blades** panel with three deterministic daily quests, progress bars,
  explicit claim buttons, and per-quest rerolls capped at three total rerolls
  per day. `src/meta/Quests.ts` is the Phaser-free core: a 25-objective bank,
  deterministic `rollDailyQuestIds(day)`, event-batch progress folds, claim and
  reroll helpers, and `recordDailyWin()` for the streak reward. Duel progress is
  driven from public `GameEvent[]` batches; the streak advances only from the
  result path when the human wins, so losses/games played never count by
  themselves. **`SaveData` bumped v12 → v13** (`daily: { day, quests,
  rerollsUsed, streak }`) with migration + tests. Verified locally:
  tsc/lint/**534 tests**/build/doc-checkers.

- **Achievements + collection goals (Road-to-1.0 Feature 5).** The game now has
  a pure `src/meta/Achievements.ts` catalog/evaluator with five buckets:
  collection, variants, theme, mastery, and economy. The themed set includes
  RoTK leader tiers, the legendary Greek god court, the Beastkin leadership
  council, a larger Ragnarök pass scaled to its 69-card expansion size
  (percentage completion, headline cast, Valkyries, Draugr, and Jotun/Wolf
  goals), and mono-/dual-color Avatar Gauntlet clear goals recorded via the pure
  `deckColorIdentity` helper at final-rung completion. The `AchievementsScene`
  is reachable from MainMenu, paged, shows
  locked/unlocked/claimed status, and supports explicit per-achievement or
  claim-all gold rewards; MainMenu shows a claimable count. `collectionFilter.ts`
  now exposes reusable completion summaries, and Collection displays overall
  pool completion plus special-variant coverage. **`SaveData` bumped v10 → v11**
  (`achievements: { unlocked, claimed }`) and **v11 → v12**
  (`gauntlet.clearStyles`), each with real migrations + tests; the archetype and
  expansion achievement follow-up is schema-free because it derives from existing
  collection/variant data. Verified locally: tsc/lint/**527 tests**/build.

- **Optional first-launch tutorial + onboarding rework (PR #28).** The
  Road-to-1.0 **tutorial (Feature 1)** landed: an optional, skippable, on-rails
  scripted duel against a fail-safe teaching AI (`src/ai/ScriptAI.ts`), driven by
  a hard-constrained coach-mark guide (`src/ui/CoachMark.ts` +
  `src/data/tutorial.ts`'s pure, tested `tutorialCue`) that teaches goal → play a
  land → play a creature → summoning sickness → attack → block → **Ritual**
  (sorcery-speed) → **Charm** (instant-speed, cast at end of turn), locking input
  to the one taught control each step. It reuses the real engine + `DuelScene`
  through new optional `create(data)` overrides (fixed deck/seed/`ScriptAI`) — no
  engine fork. Offered once on first launch ("New to card games?"), replayable
  from a "How to Play" menu entry. The old **first-launch deck picker was removed**
  — new players claim ONE free starter deck in the shop's Decks tab
  (`Economy.claimFreeStarter`), and both playing and skipping grant the same
  `startingGold` onboarding bonus. **`SaveData` bumped v9 → v10** (`tutorialDone`,
  with a real `migrate()` that derives it from the win/loss record so veterans
  skip it, + a migration test). Verified: tsc/lint/**510 tests**/build/doc-checkers,
  plus live preview runs of the whole flow (zero console errors).

## Recently shipped (2026-07-07)

- **De-MTG term re-theme — Tier-3 full engine rename (PR #14, doc sweep PR #16).**
  The game now speaks its own voice in the code, not just the UI: the 11
  evergreen keyword ids renamed (`flying` → `skyborne`, `firstStrike` →
  `firstBlade`, `deathtouch` → `deathblade`, `lifelink` → `bloodoath`, …) and
  the Magic-distinctive card types renamed (`instant` → `charm`, `sorcery` →
  `ritual`), per [plan-de-mtg-rethemes.md](plan-de-mtg-rethemes.md) — which
  supersedes the display-only
  [plan-keyword-rethemes.md](plan-keyword-rethemes.md). Safe by audit: the save
  blob stores only card ids/counts/seeds/settings, so no migration was needed.
  Generic gaming vocabulary (creature, enchantment, artifact, land) was
  deliberately kept. Residual MTG terms survive only in internal comments,
  helper-local field names (e.g. the combat `Hit` struct), and `src/data/cards/`
  file names — no player-facing or engine-id surface.

## Recently shipped (2026-07-06)

- **Quality-of-life pass — all 15 features shipped ([docs/plan-qol.md](plan-qol.md)).**
  The day-to-day friction-reducers a modern-TCG player expects, landed across
  three PR waves off the Ragnarök-integrated `main`. Two `SaveData` bumps, each
  with a real `migrate()` + migration test: **v6 → v7** (`settings.confirmDestructive`,
  Feature 1) and **v7 → v8** (`settings.keywordReminders`, Feature 9).
  - **Wave 1 — quick wins (F1–F4, F6, F7).** F1 concede/shard confirm behind a
    unified two-tap `confirmDestructive` policy; F2 `reasonUncastable`
    (`src/engine/actions.ts`, view-safe) → the dimmed-card skip toast tells you
    *why*; F3 a targeting arrow from a pending cast to the hovered legal target;
    F4 always-visible gold badge on Collection/Deckbuilder/Settings; F6
    Space/Enter = pass/confirm, Esc = cancel hotkeys; F7 desktop deck-list paging
    (fixes the latent `y > 560` row-clipping bug). _(F5 pack-odds display shipped
    with the Ragnarök expansion, not this pass.)_
  - **Wave 2 — flagship medium features (PR #5).** F14 read-only `ProfileScene`
    over `stats`/`gauntlet` (pure `src/meta/profileStats.ts` win-rate math);
    F13 deck statistics (curve/color-pie/type-counts, pure `src/ui/deckStats.ts`)
    + one-click add-a-playset; F11 undo-before-commit (a one-deep `Game.clone()`
    snapshot in `DuelScene.act()`, invalidated the instant priority passes to the
    AI or combat animates — the strongest advertisement for the determinism
    guarantee); F12 combat/lethal forecast via a **pure `previewCombat`** factored
    out of `combat/damage.ts` (golden-tested against `resolveCombatDamage`); F9
    keyword reminder text on card faces + a `keywordReminders` toggle; F10 buy/open
    **N packs at once** (pure `openPacks` + a batch-summary reveal path).
  - **Final wave (PR #6) — F8 + F15.** F8 card-text search
    (name/type/subtype/keyword) — a pure, tested `matchesSearch` clause wired into
    both the collection filter and the deck-builder pool, driven by the codebase's
    **first Phaser `this.add.dom` `<input>` overlay** (`dom: { createContainer: true }`
    in `main.ts` + reusable `src/ui/SearchInput.ts`; positions correctly under the
    render-scale setting and tears down on scene shutdown — sidesteps the
    "never `setInteractive` a scaled Container" trap). F15 multiple saved decks —
    pure `DeckStorage` ops (`deleteDeck`/`copyDeck`/`renameDeck`/`generateDeckId`,
    preserving the `activeDeckId`-always-valid invariant) behind a "☰ Decks" picker
    modal (select / new / copy / rename / two-tap delete); no migration (the
    `decks[]` + `activeDeckId` model already existed). Plus a **`fix(build)`**:
    the dev-module loader switched from an eager to a non-eager (tree-shaken) glob
    so a local `src/dev/*.local.ts` cheat can never bundle into the prod build.
  - Verified: tsc / lint / **491 tests** / build / all doc-checkers green, plus
    live preview probes (search filters both scenes; DOM input positioned under
    render-scale k=1.5 and cleaned up on shutdown; deck picker new/copy/select).
    **Deferred follow-ups (tracked):** the in-Settings toggles for
    `confirmDestructive` + `keywordReminders` remain open because the full
    settings panel needs a wider / 2-column relayout. F13 remove-all and F9's
    separate inspect-overlay glossary legend shipped in the 2026-07-08 QOL
    follow-up.
- **UX-polish pass — three waves (PRs #7 / #8 / #9).** Follow-on presentation +
  shop work on top of the QOL pass. **Wave A (#7):** mulligan cap hard-lock fix,
  owned-cards default filter, dev-gated card showcase, on-screen version label.
  **Wave C (#8):** card-face mirror layout, playmat battlefield-tile redesign,
  dropdown filters. **Wave B — shop restructure (#9):** Boosters / Decks tabs,
  a per-pack drop-rate % modal, a buyable deck store with preview, and a unique generated
  Valkyrie hero portrait — the **v8 → v9** `SaveData` bump.

## Recently shipped (2026-07-05)

- **1st expansion: "Ragnarök" (69 collectible cards — set `ragnarok`, prefix
  `rg-` — plus 3 tokens, which stay in the `base` set).** A Norse headline faction (Valkyries, Norns, Jotun, Draugr, the
  death-goddess Hel) with a graveyard soul, plus "deepening" cards that give the
  existing worlds their own returning dead (Shu/Wei twin blades duelists, a Greek
  underworld shade). Three new mechanics: the **`twinBlades`** keyword (two edits
  in `combat/damage.ts` — every interaction falls out of the existing two-step
  damage), and the **`grind`** + **`raise`** EffectOps birthing a true
  graveyard/reanimator archetype the base set lacked. All pure data in
  `src/data/cards/ragnarok.ts`, tagged by a new `CardDef.set` field stamped in
  `catalog.buildDb` (existing 200 default to `'base'`; no `SaveData` bump —
  `collection`/`decks` are id-keyed). Ships with: a **set filter** in the binder, a
  **Ragnarök booster** SKU (set-scoped `packPool`/`openPack`; the shop shows two
  packs), a buyable **precon** ("Valhalla's Muster", B/G reanimator, via
  `Economy.buyThemeDeck` + the previously-unused `preconPrice`), and **two new
  gauntlet bosses at rungs 9-10** — Hel (U/B grind-reanimator, 71%) and Brunhild
  (R/W Valkyrie twin blades, 88% — the summit wall), with `gauntletRungGold`
  extended to 10 rungs and GauntletScene de-hardcoded off `8`. Balance measured
  2026-07-05 (40 seeds, no flags); win-rate gates untouched (they run on
  `TEST_DB`). The current build now also has a scaled achievement pass for set
  completion, headline legends, and major sub-archetypes. Art-bible entries
  generated by `scripts/gen-ragnarok-artbible.ts`
  (Card-facts computed from the data → checker-clean); Ragnarök card art first
  shipped as procedural placeholders on 2026-07-05, then real illustrations via
  the `gen-card-art --faction ragnarok` run — all 69 `rg-` PNGs now on disk
  (2026-07-06). Added
  engine specs (twinBlades/grind/raise) + meta coverage (set filter, ragnarok
  pool, `buyThemeDeck`, rungs 9-10). See the session memory for the full breakdown.
- **Four player-facing features + four design plans (user-directed).** One
  `SaveData` bump (**v5 → v6**, with a real `migrate()` + tests: adds
  `heroCardId` (null = auto) and stamps any in-progress gauntlet run with a seed).
  1. **Player hero image.** Any collected card can front your in-duel commander
     portrait. New `SaveData.heroCardId` (null → the auto-derived `faceCardFor`
     face, the pre-v6 behavior); DuelScene reads it (falling back if unknown),
     the existing `CommanderPortrait` already takes the card id. Set/cleared via
     a **☆ Set as hero** toggle in the Collection inspect overlay (owned cards).
  2. **Manual shard / sell.** The playset (4) is now **per-variant** — each
     distinct frame|holo counts to 4 of its own. Plain copies still auto-melt
     past 4 *plain*; specials accumulate and the player sells copies past 4 of a
     given variant for **variant-scaled gold** (`shardValue` = `dupeGold[tier] ×
     frameMult × holoMult`; `src/config/rules.ts`) via a two-tap **⛏ Shard**
     button in the Collection overlay. Pure `shardExcess` / `shardableCount` /
     `shardGold` in `src/meta/Collection.ts`, unit-tested.
  3. **Seeded Tower runs.** The Avatar Gauntlet ("the Tower") picks one run seed
     when a run begins; every rung's duel derives a distinct seed from it (pure
     `rungSeed` in `src/meta/gauntletSeed.ts`) — so a run is one reproducible,
     shareable playthrough and two runs diverge. GauntletScene shows the seed
     with **↻ Reroll** / **⌨ Set…** before the run locks it; practice duels stay
     freshly random. The engine RNG was already seeded — only *where the seed
     comes from* changed (no engine/AI/balance touch).
  4. **Sequenced combat.** Combat damage now plays back attacker-by-attacker on
     a stagger instead of all at once (feature: "slower combat, see cards attack
     sequentially"). A pure planner (`src/ui/combatSequence.ts`, `planCombat`,
     unit-tested) orders the engine's atomic `combatDamage` hits per attacker;
     DuelScene lunges + strikes + floats each in turn and **defers** the board
     sync + AI/auto-skip/end-turn follow-ups (through one `afterEvents` seam)
     until the sequence finishes, so the pre-combat board stays up while it
     plays. Engine untouched (still one atomic resolution); gated to
     `animations: 'full'` — reduced/off keep the instant path.
  Verified: tsc/lint/**390 tests**/build/doc-checkers green, plus a live preview
  probe — a real AI attack engaged and cleared the combat sequence with damage
  applied and no freeze (8 turns, no stall); Tower seed bar + reroll; a live
  v5→v6 save migration; and the hero + shard buttons set/shard correctly
  (SSR blue-frame ×2 → 900g). **Four design plans** were also authored for
  upcoming work: [Commander mode + 8 decks](plan-commander-mode.md),
  [MOD/UGC packs](plan-mod-ugc.md), [MTG-keyword rethemes](plan-keyword-rethemes.md),
  and [road to 1.0 — five features](plan-road-to-1.0.md). (Their proposed
  `SaveData` version numbers are illustrative — this session claimed v6, so each
  would land at v7+.)

## Recently shipped (2026-07-04)

- **Hand auto-organize + summoning-sickness affordance (2026-07-05, user-directed).**
  The player's hand is now sorted for readability — **lands first, then ascending
  mana value, then like colors clustered (WUBRG)** — by a new pure, unit-tested
  module (`handDisplayOrder` in `src/ui/handSort.ts`, 15 tests). It returns
  a *display* permutation of hand slots only; the engine's hand array (and the
  `handIndex` every click/cast/pick addresses) is never reordered, so `syncHand`
  carries a visual `pos` alongside the true `handIdx` and the reorder is purely
  cosmetic + determinism-safe. The mulligan/bottom-cards/discard pick overlay
  shares the ordering (its picks still map to true hand indices). Battlefield
  creatures that are **summoning-sick** (entered this turn, no warcry — the engine's
  `isSummoningSick` is the source of truth) now show a moonlight-swirl badge in the
  tile's top-right corner and a slight art fade (`BoardCardView.setSummoningSick`),
  so it's obvious at a glance which creatures can't attack yet. Engine/AI/balance
  untouched (pure UI). Verified: tsc/lint/**370 tests** (+15)/build/all doc-checkers
  green, a live preview probe (hand order matches spec end-to-end; sick A/B tile
  contrast; save byte-identical), and a 5-dimension adversarial review (index-seam,
  pick-overlay seam, sickness lifecycle, purity) that returned **zero findings**.
- **Standalone desktop app via Tauri 2** (user-directed). The game now bundles
  into a native Windows app whose window hosts the OS webview (WebView2) instead
  of a full Chromium — the installer is a small native shell plus the game's own
  assets. **The web frontend is untouched**: `src/` knows nothing about Tauri, the
  desktop app loads the exact `dist/` that `npm run build` produces and
  `npm run play:lan` serves. New `src-tauri/` (stock Tauri-2 Rust shell, no custom
  commands, `core:default` capability only), `npm run app:build` (→ NSIS
  `…_x64-setup.exe`) / `app:dev` (live-reload native window), a dark-titlebar
  1280×720 centered resizable window, and an app icon derived from the card-back
  emblem. `security.csp` stays `null` (fully-offline game). Full guide:
  [desktop-build.md](desktop-build.md). Caveats: the installer is large (~260 MB
  of bundled art) and the app has its own `localStorage` (a browser save doesn't
  carry over). Toolchain (Rust + MSVC + WebView2) is present on the dev machine.
- **Render size is now hard-coded 16:9 resolutions — the "Automatic" option was
  removed** (user-directed). `settings.renderScale` is `1 | 1.5 | 2`
  (1280×720 / 1920×1080 / 2560×1440); the Settings chips read out the explicit
  resolution and no longer offer Auto, and `resolveRenderScale` simply passes
  the choice through (still capped to 1 on the lite tier for the VRAM budget).
  This drops a persisted enum value, so **`SaveData` bumped v4 → v5** with a
  real `migrate()` that coerces any legacy `renderScale: 'auto'` (or
  out-of-range value) to the 1080p default while preserving explicit choices,
  plus migration tests. New saves default to 1080p. **The setting now resizes
  the actual desktop (Tauri) window** to the chosen resolution — clamped to the
  screen work area and re-centered (`desktopWindowSize` + the guarded
  `src/platform/desktopWindow.ts`, which dynamic-imports `@tauri-apps/api`); a
  plain browser can't resize itself, so the factor stays supersampling-only
  there. Needs the `core:window:allow-set-size`/`allow-center` capabilities and
  a rebuilt installer.
- **In-game layout rebuilt to wireframe 1a "Immersive Fan"** (user-picked from
  the six-direction wireframe set). The old full-width bands and gold phase
  seam are gone: a full-width **opponent strip** (avatar disc from
  `portraitCardId`/deck face art, targetable life, hand-back fan ×N, deck/grave
  `PileView` piles, per-color opponent mana pips — public info, and the
  ⏩ Auto-skip chip), two **inset zone plates** (lands at the outer edge,
  creature tiles at the inner edge, Arena-style; skip toast + stack readout
  float in the gap), a left **phase rail** (turn/step pills, whose-turn tag,
  hint + log), and a bottom stage: the **`CommanderPortrait`**
  (`src/ui/CommanderPortrait.ts`) showing your deck's face card — derived by
  the pure, tested `faceCardFor` (`src/meta/deckFace.ts`) — with damage-flinch
  and cast-glow reactions, an **arced hand fan** (pure, tested
  `src/ui/handFan.ts`; hover straightens the card), and a right cluster: ⏭ End
  Turn above the **circular smart button** (input on an `Arc`, so relabeling
  can't hit the Text hit-area trap), your piles, Concede. All engine
  interaction semantics (act loop, auto-skip race guard, End Turn
  stop-at-attackers, burn targeting, right-click inspect) unchanged; touch
  targets keep their 90px floors. Verified: tsc/lint/353 tests/build green,
  10-turn live probe with screenshots (boot, mulligan, fan hover, smart-button
  advance, auto-skip chain, save byte-identical) plus an adversarial review.
  Details: architecture.md ("The duel board").
- **Duel-screen UX pass — six features.** (1) A right-edge **History
  slide-out** (`src/ui/HistoryPanel.ts`): a vertical tab toggles a translucent
  move-log mirroring the duel feed (newest first). (2) The phase auto-skip is
  now a **live in-duel toggle** (⏩ Auto-skip chip, persists `settings.autoSkip`)
  plus a **⏭ End Turn** fast-forward: it auto-passes your empty phases but
  *stops at your attack step whenever you have eligible attackers* (user-chosen
  behavior), resumes after, and clears when the turn flips to the AI. (3)+(4)
  **`BoardCardView` battlefield tiles redesigned** (132×146): a framed art
  window (no more art spilling past the border) with the name below the art and
  the P/T plate below the name (no overlap, all within bounds). (5) **Card
  flavor** on the full card face moved to its own italic, no-quotes, sepia
  `Text` at the bottom of the box (below a hairline), with fit math so rules +
  flavor never overflow onto the P/T plate. (6) **Attack animations**
  (`src/ui/CombatFx.ts`): lunge-on-declare + a themed impact flourish on combat
  damage, keyed to a per-creature **attack archetype** (12 kinds) reviewed
  across all 152 creatures into the pure `src/data/attackFx.ts` (explicit map +
  keyword/subtype/color fallback; 5 coverage tests). FX are `fxPolicy`-gated,
  self-disposing, and pure decoration. Verified in-browser (tiles, flavor,
  history feed, End Turn stop/resume/clear, toggle persistence) and through an
  adversarial review (2 findings — a 3px plate overflow and an unguarded
  history tab — both fixed). Details: architecture.md ("The duel board").
- **Land + spell art — the pool is now 100% illustrated.** The 152 creature/
  token entries left the 15 lands and 43 non-creature spells on procedural
  placeholders; both got their own art programs (`docs/land-art.md` +
  `scripts/gen-land-art.ts` for landscapes; `docs/spell-art.md` +
  `scripts/gen-spell-art.ts` for effect scenes), siblings of the card driver
  with the same hardened machinery but environment-/effect-first preambles.
  All 58 generated serially (detached process, collision-safe alongside the
  concurrent rarity refactor — it reads only the prompt docs, never the
  catalog), bringing the on-disk total to **210 cards + 210 half-res + 11
  scenes** (`gen-art-manifest` confirms). QA of the risk-concentrated sample
  (no-text banners/seals/oaths, canon lands, effect scenes) passed — the
  NO-TEXT guard held on the Hegemon banner, Imperial Jade Seal, and Peach
  Garden Oath. Every card in the game renders real art.
- **Multi-axis rarity system.** The pool re-bucketed onto five tiers —
  `Rarity = 'c'|'r'|'sr'|'ssr'|'ur'` (old commons→C, uncommons→R, the 32
  rares hand-split SR 13 / SSR 11 / UR 8; UR = the marquee legends: Cao Cao,
  Sun Quan, Liu Bei, Guan Yu, Lu Bu, Athena, Zeus, Gaia). Boosters are now
  15 **independent triple-rolls** (`src/meta/PackOpener.ts` over the `DROPS`
  weight tables in `src/config/rules.ts`): tier (C 50 / R 30 / SR 14 / SSR 5 /
  UR 1 %), frame (white 50 / blue 30 / red 15 / gold 3.55 / rainbow 1 /
  black 0.45 %) and holo finish (none 60 / shiny 20 / rainbow 10 /
  pearlescent 8 / fractal 1.55 / void 0.45 %) — god roll UR·black·void
  ≈ 1 in 4.94 M ("1 in 5,000,000" spec). SR+ card picks stay dupe-protected
  in-tier. **`SaveData` is v4**: `collectionVariants` (per-copy frame|holo
  counts, invariant-checked against the aggregate `collection`) + the new
  settings block; stepwise v1→v4 migration with tests. Melt rule: plain
  copies past the playset convert to tier-scaled gold; **special variants
  never melt**. Frames render as ring/wash treatments (rainbow = the mode-0
  border shader), holo finishes as per-finish FX with canvas/lite fallbacks
  (`src/ui/fx/HoloEffects.ts`, new `IridescencePostFX` mode 3 pearlescent);
  the per-card signature holo (and `CardDef.holo`) was **removed** — holo is
  a pull cosmetic now. Pack reveal renders rolled variants with tier-keyed
  escalation; `CardShowcaseScene` became the frame×holo QA showcase. This
  supersedes the old locked C/U/R + 11C/3U/1R booster economy (user-directed
  2026-07-04). Seeded 2000-pack distribution measured within bands
  (`tests/meta/variants.test.ts`).
- **Collection binder redesign.** `CollectionScene` rewritten as a two-page
  open-binder spread (2×(3×2) pockets, animated page turns): nothing overlaps
  a card face (badges/tier labels on the pocket lip below; the old cropped
  bottom row and buried page label are gone), color/type/rarity/owned filter
  chips + sort cycler (rarity/mana/name) over a pure, unit-tested
  `src/meta/collectionFilter.ts`, and an inspect overlay showing the best
  owned variant with a tappable list of every owned variant.
- **Settings menu.** `SettingsScene` (gear on the MainMenu, which replaced
  the old VolumeControl widget): SFX toggle + master volume, music toggle,
  animation level full/reduced/off (intersected into `fxPolicy` +
  `tweens.timeScale` via `src/platform/animPolicy.ts`), **render size**
  720p/1080p/1440p/auto — implemented as a supersampled backing store
  (canvas 1280k×720k + per-scene camera zoom via `applySceneSettings`, Text
  rasterization at k) with all scene layouts migrated to design-space
  constants; capped at 720p on the lite tier — and the auto-skip toggle.
  Settings persist in `SaveData.settings` (v4).
- **Phase auto-skip.** Pure engine predicate `forcedAction`
  (`src/engine/actions.ts`) + a paced DuelScene driver: main phases with
  nothing playable, attack steps with no able attacker, and block steps with
  no legal blocker auto-pass (300 ms hops) with a transient notice; response
  windows/mulligans/discards are never skipped, and the engine state machine
  is untouched (AI decision streams and win-rate baselines stay valid).
  Toggleable in Settings. 22 headless tests (`tests/engine/autopass.test.ts`).
- **Vector icon set.** Hand-authored SVG-path mana symbols (sun/droplet/
  skull/flame/tree/crystal + tap arrow, `src/art/iconPaths.ts`) baked over
  the existing pip beads at 64 px (`src/ui/ManaSymbols.ts`) — no more
  letter-in-a-bead, no webfont dependency; land card faces finally show
  their mana identity ([T] → color pips in the textbox); rarity gems rebaked
  for the five tiers.

## Recently shipped (2026-07-03)

- **Renamed WaifuTCG → Darling Blades** across the whole repo (display text,
  docs, `package.json` name, `.claude/launch.json` config names, `.bat`
  files, LAN banner, art-bible headers). The `localStorage` save key became
  `darlingblades.save.v1`; `SaveManager` reads the legacy `waifutcg.save.v1`
  key once so a pre-rename collection/gold/gauntlet save is preserved (a
  dedicated test covers this). The repo folder stays `WaifuTCG` for path
  stability. The loading label was re-themed "Summoning waifus…" →
  "Unsheathing Blades…" (user-approved); generic "waifu" genre wording in the
  design docs stays. Verified: `npx tsc`, `npm run lint`,
  247 tests, `npm run build`, and all three doc checkers green; a repo grep
  confirms zero stray brand tokens outside the intentional legacy-key code.
- **Art program execution — COMPLETE. All 152/152 card entries on disk**
  with 152 half-res variants and all 11 scene assets, everything in
  `src/data/art-manifest.json`. The remaining 61 generated serially after the
  user re-authenticated the CLI (`codex login`). Run QA: gender drift hit
  `gk-apollo` (male; regenerated female per the bible's genderbent entry);
  `bk-batkin-duskwing` composed inverted a third time even under the perched
  wording — its bible Prompt now states the upright/head-at-top cue
  explicitly ("definitely not hanging upside down"), and the fourth roll
  passed the safe zone; zero text incidents across the full 152. Spot-checks
  of the canonically-female TK-other set and the enthroned poses all passed
  the crop band.
- **Tier-1 mobile / LAN play (phone hits the served game).** Per
  [mobile-lan-plan.md](mobile-lan-plan.md); PvP (Tier 2) is deliberately
  back-burnered. Platform half (`scripts/serve-lan.ts` + `npm run play:lan`):
  a zero-dep static server for `dist/` on the LAN with a terminal QR to join
  from a phone, auto-build-if-stale, best-effort half-res refresh that never
  blocks serving; `index.html` viewport/overscroll/`dvh`/safe-area fixes,
  self-hosted fonts, a pure-CSS portrait rotate overlay; iOS `AudioContext`
  `'interrupted'`-state resume with a `play()` self-heal + `pagehide` save
  flush; an FX-lite quality tier (`src/platform/quality.ts` +
  `FXSupport` `FxPolicy` table) that gates post-FX/particles on mobile GPUs
  while leaving desktop byte-for-byte unchanged; a half-res art pipeline
  (`scripts/gen-art-halfres.ts`, 320×400 into `cards-half/`, ~78 MB vs
  ~311 MB VRAM) picked up by `ArtResolver` on the lite tier. Touch half
  (`src/platform/gestureCore.ts` pure state machine + `gestures.ts` binder):
  tap = activate, long-press ~450 ms = sticky zoom preview with the release
  consumed (never casts), tap-preview / tap-actionless-card = full inspect,
  hover-lift/hover-SFX/wheel/Z all suppressed or replaced on touch, and 90-px
  hit-area inflation across the audited undersized targets (Concede moved out
  of the corner gesture zone). Two adversarial reviews (duel-UX: 9 findings;
  platform: 5 findings incl. a live-verified `GET /%00` LAN-server DoS) — all
  fixed. Desktop mouse path proven unchanged. **246 tests** (+40 this day).
  Still needs a real-device pass (gesture thresholds, iOS audio, FIT feel).
- **Scene / menu backdrop layer — art GENERATED and live (2026-07-03).**
  `src/ui/SceneBackdrop.ts` + `docs/scene-art.md` (the 11-asset stage-art
  contract) + `gen-scene-art.ts`: every scene renders a real
  `scene-<key>.png` under a per-scene dim, else its exact current gradient.
  All **11 assets are on disk** (`public/assets/art/scenes/`, in the
  manifest) and verified rendering in every scene, including the card-back
  and pack-art bakes (crimps re-stamped over the real art).
  QA'd against the §2 luminance caps; `scene-collection` and
  `scene-showcase` were rerolled once for safe-zone hotspots, and two dims
  were raised from their starting points (mainmenu 0.35→0.50, collection
  0.60→0.70 — rationale inline in the §3 table and scene comments). Still
  wants a human by-eye pass in the running game (duel 10px labels, card-back
  gold brightness next to face-up cards, pack wrapper readability).
- **Duel board legibility redesign + card zoom** — shipped through an
  adversarial review that surfaced and fixed **9 findings** (right-button
  input gating, guard/listener lifetimes, occlusion and mid-dwell teardown
  traps). `src/scenes/DuelScene.ts` was restructured into horizontal zone
  bands (opponent HUD strip / opponent lands + creatures / gold phase seam /
  your creatures + lands / hand) with per-player HUD plates, carried by three
  new ui components: `src/ui/BoardCardView.ts` (compact battlefield tiles —
  cover-cropped art, name strip, color-coded effective-P/T badge, ✦ aura
  badges, tap rotation, highlight states; global enchantments/artifacts now
  have board presence for the first time), `src/ui/LandStackView.ts` (per-type land piles
  from cached thumbs with untapped/total badges and tap state), and
  `src/ui/CardZoomPreview.ts` (reusable 400 ms hover-dwell docked preview;
  Z skips the dwell). Right-click gives an instant full inspect modal on any
  card; the hand got clip-proof dynamic spacing/scaling, hover lift, and
  castable-now gold dots from `legalActions`, with WUBRG available-mana pips
  alongside. Details: docs/architecture.md ("The duel board" subsection).
- **Art run: 7 → 91 of 152 on disk, then paused on auth.** The full run
  progressed Shu 22/22, Wei 22/24, Wu 21/23, Beastkin 19/25 on top of the 7
  Greek pilots, then **paused on an imagegen auth failure**: four concurrent
  lanes raced the CLI's OAuth token refresh at expiry and invalidated the
  credential — **concurrency across a token refresh is a documented no-go**;
  the remaining ~61 images resume serially after user re-auth. Tooling
  hardening in `scripts/gen-card-art.ts`: raw-original reuse on rerun (no
  double quota spend; `--force` always regenerates), temp+rename PNG writes,
  a Pillow preflight, a 3-consecutive-failure abort, a win32 fail-fast for
  the PATH fallback, `--show-prompt`, and a **recalibrated composition
  prefix** — top-THIRD headroom plus an explicit "(even for seated or
  enthroned poses)" clause, because the cel style put seated-pose eyes at
  y≈140–175 under the old top-quarter wording. QA lessons: zero CJK-text
  incidents in the 65 Three Kingdoms images; ~1-in-22 gender drift; commons
  over-render backgrounds past the two-value spec. Two art-bible QA fixes:
  `tok-peacock`'s palette corrected to match the shipped Hera blue-green,
  `bk-batkin-duskwing`'s pose reworded from an inverted hang that failed the
  safe zone twice.

## Recently shipped (2026-07-02)

- **Generative ambient music.** `src/audio/musicPatterns.ts` — the pure,
  headless-testable pattern core (a seeded Markov chord walk over diatonic
  triads that always excludes the previous two degrees, nearest-neighbor
  voice leading, sparse chord-tone plucks; unit-tested in
  `tests/audio/musicPatterns.test.ts`) — plus `src/audio/music.ts`
  (`MusicDirector` / the `Music` singleton: a 300 ms scheduler with 2.8 s
  lookahead, per-chord fade nodes, crossfading mood swaps, `Music.duck()`
  under the win/loss stings, and a ~0.3 sub-gain under the SFX master via the
  new `AudioManager.bus` getter). Four moods: menu (C-major calm), duel
  (A-minor tenser), gauntlet (D-dorian mysterious), shop (light — also
  PackOpening/Collection/DeckBuilder). A ♪ toggle on the MainMenu
  `VolumeControl` (widget since replaced by `SettingsScene`, 2026-07-04)
  persists as `SaveData.settings.musicOn` — **`SaveData` was
  bumped to v3** (v5 as of 2026-07-04), with a stepwise `migrate()` (`src/meta/SaveManager.ts`;
  migration tests in `tests/meta/`). By-ear tuning of the `MOODS` table is
  the remaining open item (see Planned).
- **MediumAI trick respect is now evidence-gated** (`MediumAI.trickBuff`;
  `HardAI.openManaBuff` shares the gate for Hard's combat baselines): the
  +2/+2 open-mana trick buff fires only after the opponent has **shown ≥ 1
  charm this game** (public graveyard — honest info only). This resolved
  the "Medium only ~57% over Easy on real starters" anomaly: the difficulty
  round-robin on Crimson/Wild now reads **Medium over Easy 68%/68%** (60
  seeds/cell; the residual vs the 82.5% TEST_DB gate is structural — Crimson
  Muster has zero charms, so Medium's interaction edges have nothing to act
  on). Knock-on fixes: Wild Communion (the only zero-charm starter) lost
  its phantom open-mana respect and its mirror row collapsed — fixed with a
  3-card swap (−2 gk-nike, −1 bk-bunny-vanguard, +3 in-wild-surge); the
  avatar ladder was re-measured (40 seeds/cell, rung avgs
  31/21/31 | 46/59/57 | 72/73 — all bands green). Hard vs Medium moved
  77.5% → **78.0%**. Full measurement history + matrices live in
  `src/data/opponents.ts` (baseline comment) and `src/ai/MediumAI.ts`
  (change-site comment).
- **Art program started — tooling + a 7-card Greek pilot.**
  `scripts/gen-card-art.ts` (`npm run gen-card-art`) parses the art-bible
  Prompt lines, generates at 1024×1536 via the chatgpt-imagegen CLI, and
  center cover-crops to the exact 640×800 deliverable with Pillow —
  idempotent skip-existing, raw-original reuse, temp+rename writes, a Pillow
  preflight, and a 3-consecutive-failure abort. A composition prefix
  ("waist-up, face at exact vertical center, top quarter background-only")
  is injected because unprefixed generations put faces above the card crop's
  visible band. The 7 Greek pilot PNGs are live (see Status snapshot);
  ~93 s/image measured; 145 entries remain — the full-run go/no-go is with
  the user.
- **Hard-AI gate met and exceeded — 78.0% vs Medium** (200-seed suite,
  measured 2026-07-02; the old plan gate was 60%, the CI floor is now **0.70**
  in `tests/ai/winrate.test.ts`). The win came from **search, not opponent
  modeling**: a greedy hill-climb block search (unblock / add / gang-up / move
  from Medium's plan, +1.5 sim-score margin), a score-margin response search,
  and multi-world score aggregation on top of the existing full-turn attack
  lookahead (`src/ai/HardAI.ts`) — plus one critical fix: HardAI's internal
  Medium brains must be built on `simDb(db)`, because raw-db brains threw on
  the `__unknown_*` stand-ins and silently collapsed every lookahead world to
  `-Infinity`. Honest history: 53% → 62.5% (block/response search) → 77.5%
  (simDb fix) → 78.0% (the trick-respect evidence gate above). Richer
  hidden-card opponent models (land/cost-curve priors,
  always-held removal/tricks, multi-world hand sampling) were **measured as
  losses**; the negative results are documented in `src/ai/determinize.ts`.
- **Balance-matrix harness + gauntlet retune.** `scripts/balance-matrix.ts`
  (`npm run balance-matrix`) produces `--avatars` / `--starters` /
  `--difficulty` win-rate matrices with fully deterministic per-cell seeds and
  guidance-band FLAGS; the skipped suite `tests/ai/balance.test.ts` shares the
  same code path. The retuned gauntlet baseline of that pass (40 seeds/cell,
  avatar win% averaged over the 5 starters) was R1 35%, R2 28%, R3 35%,
  R4 55%, R5 57%, R6 52%, R7 69%, R8 73% — all bands green — and has since
  been superseded by the post-trick-gate re-measure above; the current
  date-stamped matrix lives in `src/data/opponents.ts`. The two old soft
  spots are fixed: Sima Yi
  38%→52% avg (passivity moderated, still a plotter) and Meng Huo's worst
  starter cell 65%→48%.
- **Starter-deck expansion: 2 → 5 precons** (`src/data/starterDecks.ts`),
  drawing on the full 210-card pool: Crimson Muster (R/W aggro), Wild
  Communion (G/W creatures), **Burning Tides** (U/R Wu tempo-burn), **Shadow
  Mandate** (U/B Jin control), **Grave Harvest** (B/G deathblade attrition).
  Legality + termination tests in `tests/data/starterDecks.test.ts`; the
  MainMenu starter picker was relaid out for five.
- **Audio layer.** Procedural WebAudio SFX — pure-data recipes
  (`src/audio/recipes.ts`, 15 cues), a gesture-gated `AudioManager` (autoplay
  policy respected, retrigger dedupe, headless no-op), and the `Sfx` singleton
  (`src/audio/sfx.ts`) wired into all scenes (cast/land/attack/hit/death/
  lifeLoss/win/loss/coin/flip/shimmer/rungClear/click/hover). A
  `VolumeControl` widget on the MainMenu (since replaced by `SettingsScene`,
  2026-07-04) drives `SaveData.settings.volume`,
  which is now actually consumed and persisted. Phaser's own sound system is
  off (`audio: { noAudio: true }` in `src/main.ts`).
- **Collection / DeckBuilder thumbnail cache.** `src/ui/CardThumbCache.ts`
  bakes each card once into a global `DynamicTexture` and hands the grids
  single Images (~270 → ~18 live objects per Collection page). Inspect
  overlays still build live `CardView`s with full FX.
- **Docs upkeep scripts.** `scripts/check-docs.ts` (anti-rot mtime warner over
  every doc's `source-of-truth` header; `--strict` exits 1),
  `scripts/check-art-bible.ts` (152-entry coverage / field / Card-facts
  checker) and `scripts/gen-docs-tables.ts` (regenerates the three
  `GENERATED` blocks in rules.md / adding-cards.md / architecture.md;
  `--check` mode for CI). npm scripts: `check-docs`, `check-art-bible`,
  `gen-docs-tables`.
- **Earlier the same day:** `CardView` input-bug fixes (invisible child `Zone`
  hit areas, `ModalGuard` overlays) and the **AI Avatar Gauntlet** itself —
  10 themed opponents with personality knobs (`src/ai/personality.ts`,
  `src/data/opponents.ts`), ladder rewards, `GauntletScene`, and **`SaveData`
  v2** with a real v1→v2 migration (since bumped to v3 by the music toggle —
  see above).

## Planned

- **2.1 to 2.5 (grouped by the owner 2026-12-24).** [plan-road-to-2.0.md](plan-road-to-2.0.md#after-20-21-to-25) holds the list, what is ruled and what is only proposed. In short: **2.1** is Pearls and Plunder (150 cards), resuming a duel and Suggest a deck; **2.2** is Story Mode Act 2 and a Large set; **2.3** is replay coaching and the broken sky with the Jin court, a Small set; **2.4** is Act 3, Slavic folklore as a Large set and perhaps the first animated cards. The owner set the order of the sets after that on 2026-12-27: the adventurers' guild (2.5), angels and demons (2.6), samurai and ninja (2.7), the midnight circus (2.8), the wild frontier (2.9) and Core Set III (3.0), which has its [brief](expansions/drafts/core-set-3-brief.md) and [260 cards](expansions/drafts/core-set-3-cards.md) since 2026-12-31. 2.1 shipped as 2.1.0 and 2.2 as 2.2.0 (next entry); 2.3 is being built on `release/2.3`. **The itch.io launch is dropped**, and so are cloud saves and accounts.
- **The 2.2.0 release (SHIPPED 2027-01-01, #813, tag `v2.2.0`).** Release notes: [release-notes/v2.2.0.md](release-notes/v2.2.0.md). In: **The Brass Court** (264 cards, Full Steam, Salvage and rigs, three theme decks, rungs 31-32, a card back and a playmat), **Story Mode Act 2**, nine **Darlings decks**, 74 achievements with earned card backs and playmats, card back finishes, card backs in the Duel, keyboard play, condition chips, own lands in Draft, four stronger shop decks, and The Long Crossing at three mana. The entries below marked "part of 2.2" have the details. Staging flips `FEATURES.brassCourtLive` and `FEATURES.storyAct2Live` on in every build. The save schema moves from v40 to **v42**, so a 2.2 save can't be opened by 2.1; the card database changes, so replays recorded before 2.2 no longer play. The play-stats Worker was redeployed first, for rungs 31 and 32.
- **The 2.1.0 release (SHIPPED 2026-12-26, #771, tag `v2.1.0`).** Release notes: [release-notes/v2.1.0.md](release-notes/v2.1.0.md). In: **Pearls and Plunder** (150 cards, Pearls, Plunder and Hoard, the Red Flag Raiders theme deck, rungs 29-30, a card back and a playmat), **Resume a duel**, **Suggest a deck**, twelve achievements and one balance change (the next two entries). Staging flips `FEATURES.pearlsAndPlunderLive` on in every build. Save schema stays at v40; the card database changes, so replays recorded before 2.1 no longer play. The play-stats Worker was redeployed first, for rungs 29 and 30.
- **Core Set III (planned 2026-12-31, part of 3.0).** The owner chose the theme, the golden apples that the Greek and the Norse gods both want, and accepted the [260 cards](expansions/drafts/core-set-3-cards.md) the same day. The [brief](expansions/drafts/core-set-3-brief.md) holds the story, the new mechanic (Sow, which shuffles Golden Apples into your deck) and what could ship with the set, which is still a proposal. No code exists yet: 88 of the cards wait for mechanics from 2.4 to 2.9. On 2027-01-01 the owner picked the look (the painted world for the UR and SSR cards, wide and bright scenes for the rest) and the set icon, an apple with a lightning bolt. Next: a test batch of 24 pictures, then the rest of the art.
- **The Broken Sky (started 2026-12-27, part of 2.3).** The owner approved the [brief](expansions/drafts/broken-sky-brief.md) and locked [151 cards](expansions/drafts/broken-sky-cards.md) on 2026-12-29. Its two mechanics are in the engine: Promote and Downfall ([rules.md](rules.md#board-caps)). The AI, the scorer, the draft bots, the Duel and the Forge know them ([ai.md](ai.md#promote-and-downfall-23)). The cards are in `src/data/cards/broken-sky.ts` with two tokens, the Conscript and the Magpie, and 88 older Three Kingdoms creatures now have the Human type, so they can be promoted. Everything but that type is behind `FEATURES.brokenSkyLive`. The balance lab is done, with seven card changes the owner approved ([ai.md](ai.md#the-broken-skys-balance-lab-23)). The theme deck Four Times Restored, the Darlings deck Havoc in Heaven, led by Sun Wukong, rungs 33 (Sima Yue) and 34 (Gonggong), six achievements, the booster, a card back and a playmat are built and wait for the same switch. Both rivals stay out of Story's endless run until Act 3. The art is in: the set icon, the pack front, the card back, and a picture for every card and both tokens, with their [art bible entries](art-bible/broken-sky.md). The owner reviewed and approved all 153 pictures on 2027-01-01, nine of them after a redraw. Characters drawn as women now have women's titles (owner, 2027-01-01), which also renames three cards from older sets, for the 2.3 release notes: Sima Yan, First Empress of Jin; Dionysus, Lady of the Revel; and The Drowned Fisherwoman. The Jade Emperor and the Monkey King keep their names. The [quick sweep](metagame-sweep.md#the-quick-sweep) ran twice on 2027-01-02, with sixteen new decks built around the set, and asks for no card change. In the first pass the best deck is the same blue-red one as on December 30, at 63.9% (it was 70.3%), with one Broken Sky card. In the second it is a white-blue deck of Magpie tokens with 13 cards of the set, at 62.1%, then 58.7% on 2,700 fresh games, and three decks beat it. No card is worth 10 points over its best replacement. The closest is Magpies over the Capital, 9.1 points over the best of ten automatic replacements in that deck, but the sweep never tried cheap fliers there: against Hermes, or two Wind-Up Pigeons and a Moon Palace Kitten, it is worth 3 to 4 points (891 fresh games each). Bridge of Magpies is worth 3 to 5 in the same deck, and The Whole Clan Pays about 1 in black-green. Still to do: the play-stats Worker needs a redeploy before 2.3 because its rung cap is now 34.
- **The Thrice-Nine Lands (started 2026-12-31, part of 2.4).** The owner ruled on the [brief](expansions/drafts/thrice-nine-lands-brief.md) and locked [260 cards](expansions/drafts/thrice-nine-lands-cards.md) on 2026-12-31. The [decks, rivals and names](expansions/drafts/thrice-nine-lands-decks.md) were approved the same day. No code yet. The art comes first: the 45 legends in a lacquer box look, everything else as bright storybook scenes. Art and code for this set go to `release/2.4`. Before any card is built, the Scene rules need a trial, because the AI has to judge a card that helps both players.
- **Release branches for 2.4 to 3.0 (owner, 2026-12-31).** `release/2.4` exists, cut from `release/2.3`, and later changes on `release/2.3` are merged forward into it. The sets for 2.5 to 3.0 stay as documents on `release/2.3` until each one has approved art or code to merge. Its branch is then cut from the release branch before it.
- **Smoke and Steel (planned 2026-12-31, part of 2.7).** The samurai and ninja set. The owner answered the [brief](expansions/drafts/smoke-and-steel-brief.md), which settles the name, how Apparition works, Masterstroke coming back from 2.5, and what ships with the set: one theme deck, a Tomoe Gozen Darlings deck, two Tower rivals (Hattori Hanzō and Oda Nobunaga), six achievements, a card back and a playmat. The owner locked [150 cards](expansions/drafts/smoke-and-steel-cards.md) the same day, with 32 in reserve, and approved the [decks, rivals and names](expansions/drafts/smoke-and-steel-decks.md). No code exists yet. Next: the seven UR cards are drawn in three looks, and the owner picks one. The rules wait until 2.5 has built Masterstroke.
- **The Brass Court (started 2026-12-26, part of 2.2).** The owner approved the [brief](expansions/drafts/brass-court-brief.md) and locked [264 cards](expansions/drafts/brass-court-cards.md). Its three mechanics are in the engine: Full Steam, Salvage and rigs ([rules.md](rules.md#board-caps)). The AI, the scorer, the draft bots, the Duel and the Forge know them ([ai.md](ai.md#full-steam-salvage-and-rigs-22)). The cards, three theme decks, rungs 31 and 32 (Captain Nemo and the Brass Queen), eight achievements, the booster, a card back and a playmat went live with 2.2.0. The balance lab, the art and three passes of the quick sweep are done; the last pass, on the final cards, asked for no change (#811).
- **The Midnight Circus (planned 2026-12-31, part of 2.8).** The owner answered the [brief](expansions/drafts/midnight-circus-brief.md)'s questions and took [264 cards](expansions/drafts/midnight-circus-cards.md), and approved the [decks, rivals and names](expansions/drafts/midnight-circus-decks.md), on 2026-12-31. The Ghost Market is part of the set. The owner picked the look the same day: show lights for the circus, lantern light for the Ghost Market, and printed posters for twelve real performers. No code yet. The art comes first. Snare is the largest piece of engine work, because it puts hidden cards on a board that has always been open. Apparition comes from 2.7.
- **Dust and Silver (planned 2026-12-31, part of 2.9).** The wild frontier set. The owner answered the [brief](expansions/drafts/dust-and-silver-brief.md)'s questions and took [150 cards](expansions/drafts/dust-and-silver-cards.md) on 2026-12-31. No code yet. The art comes first. The seven URs are drawn, and the owner picked a mix of three looks. Call Out is the new mechanic, and the AI has to learn when to use it. Snare comes from 2.8.
- **More achievements, earned card backs and card back finishes (built 2026-12-26, part of 2.2).** The owner approved all four parts. The first win with each different Darling pays 50 gold (Practice, Medium or harder), and there are new goals for Darlings, total wins, Expert and Master, the Gauntlet, Story, Draft, each set, packs and fixed card counts (`src/meta/moreGoals.ts`). Every card back and playmat from before 2.2 stays free; three free card backs and three free playmats join them, and eight card backs and ten playmats are earned. Among them, on the owner's ideas: a playmat of a place from each heroine's story for clearing each act as her, her own card back for clearing Act 2, and the act's boss, Sima Yi or Ao Guang, on a card back for clearing it with all three. Any card back can be bought in five finishes: Shiny 3,000 gold, Rainbow 7,500, Pearlescent 15,000, Fractal 30,000 and Void 75,000. Save schema v41. In a trial of the proposed goals (about 42,000 gold), the days to own half of 2,048 cards fell from 369 to 238 for a casual player, 252 to 189 for a weekend player, 72 to 57 for a daily one and 20 to 16 for a hardcore one; [plan-economy-testing.md](plan-economy-testing.md) says how that is measured. The owner approved the pictures for the six new card backs on 2026-12-27 ([briefs](scene-art.md)).
- **The Adventurers' Guild (planned 2026-12-31, part of 2.5).** The owner answered the [brief](expansions/drafts/adventurers-guild-brief.md)'s questions and took [175 cards](expansions/drafts/adventurers-guild-cards.md) on 2026-12-31. It ships with a white and red theme deck, a Larthia Darlings deck, two Tower rivals (Perpetua and Aurinia), six achievements, a card back and a playmat. No code yet. The art comes first. The seven URs are drawn, and the owner picked a mixed look from them: dungeon cards lit by the color of their floor, and busy scenes above ground. Masterstroke was tried in a throwaway build, so its price is a first estimate until the balance lab.
- **Card backs in the Duel (owner, 2026-12-27; part of 2.2).** Until now a card back showed only on the opening hand and in packs. Your deck now lies beside the board as a stack of cards with its back and finish, getting thinner as you draw, and the opponent's deck and hand show theirs. Opponents play the back of the set their portrait is from (Zheng Yi Sao has Crossed Cutlasses), Sima Yi and Ao Guang play the ones with their own picture, and a duel against one of your own decks shows that deck's back. In the Gauntlet the finish climbs with the rungs, on the owner's idea: Plain, Shiny, Rainbow, Pearlescent, Fractal, then Void on the last ones, five or six rungs each. It follows the rung, because the daily Gauntlet shuffles the opponents. On the phone the back, with its finish, replaces the deck icon beside the count.
- **The Long Crossing costs three (owner, 2026-12-27; part of 2.2).** The second [quick sweep](metagame-sweep.md#the-quick-sweep) with the Brass Court found this older Starborne card: at two mana, four copies were worth 17 points over the best of six replacements in the blue-green deck. {2}{G} was its cost until 1.8.5, which lowered it and doubled its Broodlings; it keeps the second Broodling. With the new cost, and no other card swapped, that blue-green deck goes from 68% to 61% against the other tuned decks, and green-white from 56% to 49%. Two lists in the game run one copy, and neither was retuned: Chrome-Violet Broodship goes from 43% to 39% against the 21 other shop decks (840 Hard games each way), and Chrome Broodmother's Darlings deck from 60% to 59% (1,000 games each way).
- **A Darlings deck for every set (owner, 2026-12-29; part of 2.2).** The shop sold five Darlings decks and had added none since Dark Tales. Nine more fill the gaps, at 750 gold each: Gawain (Grail Oath), Redline Queenpin (Yokai Nights), Osiris (Sands of the Duat), Voidflare Empress (Starborne), Mother Hydra (Drowned Deep), Oru (First Dawn), Lady Bian (Core Set II), Sinbad (Pearls and Plunder) and the Brass Queen. On the owner's rule, a deck uses only cards of its own set and the sets before it; a test holds new decks to that. The first five decks are older than the rule and stay as they are, by the owner's choice. Each new deck has its own goal, three wins for 200 gold. Lists and readings: [plan-darlings.md](plan-darlings.md#curated-precon-slate-shipped). Nine more decks give the most active players new cards sooner: in `collection-pace.ts` (4 seeds) a daily player owns every card after 13 months instead of 15, and the most active one after 4 months instead of 6.
- **Six Hard floors in the Gauntlet (owner, 2026-12-29; part of 2.2).** Hard now covers rungs 13 to 18, as many as Easy (1 to 6) and Medium (7 to 12), and Expert stays the highest, from rung 19 to the top; Master is not used. The Gauntlet screen now shows Expert rungs with a fourth star and "(expert)"; before, they read as Hard. Rungs 16 to 18 were Expert. On the same seeds, those three win 65% against the starter decks (Medium in the player's seat, 1,200 games) where they won 79% before.
- **Full art gets its own framing (owner, 2026-12-29; part of 2.2).** Full art and the regular card used the same middle crop, and full art's text hid key parts, such as Agathe Vane's lantern. Now a full-art picture moves up from behind its text by as much as the text needs, and 48 cards have a position and size set by hand (`src/data/fullArtFraming.ts`). The regular card's picture behind the text goes from over a quarter on 289 of 2,317 cards to none that high. No picture file, save or rule changes. How it works and how to check a new set: [art-pipeline.md](art-pipeline.md#full-art-framing).
- **Clearer text on two Mark cards (owner, 2026-12-29; part of 2.2).** Mark of the Veteran (live since Core Set II) and Sudden Growth Spurt (the Brass Court) now read "Mark target creature you control. It also gets +1/+1…", because "then that creature gets +1/+1" could be taken for what the Mark does. Both play as before.
- **Four stronger shop decks (owner, 2026-12-30; part of 2.2).** The [ranking](https://claude.ai/artifact/FDfQSPjoMgeGrbuEQhhCic) of every shop deck against the 32 Gauntlet rivals put four far below the rest, so each swaps its weakest cards. Win rates for Medium / Hard / Master AI: Lanterns Below 17 / 29 / 33 to 42 / 56 / 69 (8 cards), Glimmer Bargain 17 / 25 / 33 to 35 / 50 / 61 (14 cards), Valhalla's Muster 15 / 32 / 50 to 33 / 51 / 72 (7 cards) and Sunwell Ledger 13 / 31 / 38 to 23 / 50 / 57 (14 of 79 cards). A stronger Sunwell Ledger with 20 swaps (28 / 56 / 66) took the Chrome Broodmother under her Darlings floor, so the owner chose the lighter one. Medium and Hard compare both lists over 20 games a rival; the new Master figures are 12 games a rival, and the old ones come from the ranking's 200. Prices stay the same. Earlier buyers are given the added cards (save schema v42) and their saved lists are left alone, as with Hooves and Fire in 1.9.1. The retired 60-card lists are unchanged, because the save migration compares them with old saves.
- **Dragon Banner of the Mandate costs two (owner, 2026-12-26; part of 2.1).** The [quick sweep](metagame-sweep.md#the-quick-sweep) found it: at one mana, four copies were worth about 10 points to the best deck, and the 2.0 sweep had never tried the card. Nothing else about it changes. With the new cost, and no other card swapped, that blue-red deck goes from 70% to 63% against the 20 other tuned decks. The best of them now wins 66%, and none beats all the others. Three lists in the game run one copy, and none was retuned: The Wei Court goes from 65.5% to 61.9% against the 17 other shop decks (Hard), Ao Guang's Darlings deck from 68% to 67%, and Act 1 clears against Sima Yi stay level (437 of 900 runs before, 442 after).
- **Resume a duel (built 2026-12-25, part of 2.1).** A duel is saved after every action, so closing the game no longer costs it. The duel menu gains Save and quit, and while a duel is saved the main menu's gold button resumes it and names the mode, such as Resume Gauntlet (Play stays beside it). Practice, Duel any Deck, the Gauntlet, Draft and Story all resume; the tutorial does not. One duel is kept: starting another names the mode in progress, warns that its progress will be lost and offers to resume it; giving it up counts as a loss in the Gauntlet, Draft and Story. If an update changes the saved duel, it is called off with no loss. It lives in its own storage slot (`src/meta/savedDuel.ts`, [architecture.md](architecture.md#the-meta-layer)), so the save schema stays at v40.
- **The 2.0.10 patch (merged into `main` in #753, 2026-12-25; cut from `main` at 2.0.9).** Release notes: [release-notes/v2.0.10.md](release-notes/v2.0.10.md). One desktop fix, taken from #752 on `release/2.1`: a zone-window button whose label ends in a mana cost (Retell, Preserve, Whisper for) shows the cost. Phaser's advanced wrap trimmed the padding that holds the symbols; `padManaTextSegments` now ends such a label in a zero-width space. Save schema stays at v40. Tag the merge commit on `main` after the [pre-tag checks](git-workflow.md#desktop-release-tags).
- **The 2.0.9 patch (merged into `main` in #743, 2026-12-25; cut from `main` at 2.0.8).** Release notes: [release-notes/v2.0.9.md](release-notes/v2.0.9.md). A UI and UX review of 2.0.8 on desktop and phone (#743), and everything the owner approved from it: the shared end-of-duel screen (`src/ui/DuelResultScreen.ts`), Story scenes, rewards and run endings, the Draft page, first steps, a free Base Set pack for the first win (`src/meta/firstWinPack.ts`), a Darlings pool that starts on legal cards, Glossary basics, separate music and effects levels, a card hold that follows the length of the text, and one set of words (opponent in a duel, rival in the menus, Gauntlet, sell). It also carries the Forge print sheet fix (#742) and the docs that drop cloud saves and accounts (#744). No rule, card, AI or Worker change. The **save schema moves to v40** (`settings.musicVolume`, `firstWinPack`; a save that already has a win starts with the pack spent). Tag the merge commit on `main` after the [pre-tag checks](git-workflow.md#desktop-release-tags).
- **The 2.0.8 patch (merged into `main` in #741, 2026-12-23; cut from `main` at 2.0.7).** Release notes: [release-notes/v2.0.8.md](release-notes/v2.0.8.md). Two owner requests. Practice offers Expert and Master (#741), the Duel any Deck searches with the rival's own personality: on boss-deck mirrors Expert took 36 of 55 games from Hard and Master 218 of 370 from Expert. They pay as Hard and are recorded as themselves, which moves the **save schema to v39** (`stats.byDifficulty` gains `expert` and `master`); play stats still report both as Hard. The Forge gains a print sheet (#740, web only): a deck code or Your Set, 3 x 3 upright or 3 x 2 sideways, on Letter or A4. Tag the merge commit on `main` after the [pre-tag checks](git-workflow.md#desktop-release-tags).
- **The 2.0.7 patch (merged into `main` in #739, 2026-12-23; cut from `main` at 2.0.6).** Release notes: [release-notes/v2.0.7.md](release-notes/v2.0.7.md). Two AI fixes. The first was found by the Lab and reproduced before it was built: the 2.0.6 filter that keeps Easy and Medium from casting a spell whose own damage kills them now also counts a draw from an empty library, tracking the library through self-mill (Hel cast Seeress of the Mist Well with three cards left and lost on the spot), and reads a Quest's first chapter, damage the cast aims at its own caster, the arrival of a creature the cast returns from the graveyard, a Skim with no library and an activated ability that draws past the end. The second is the owner's pick (2026-12-23) for Hel running out of cards in ordinary play: a cast that mills its own caster is held once it would leave fewer than `LIBRARY_RUNWAY` (6) cards, and Hard's evaluation counts a library under 10 cards against its owner, for both sides. Hel's 200-seed average goes from 67.6 to 79.8 and her harness band from .61 to .73; the Drowned Deacon reads 72; the other 26 rungs are unchanged at 40 seeds. Save schema stays at v38. Tag the merge commit on `main` after the [pre-tag checks](git-workflow.md#desktop-release-tags).
- **The 2.0.6 patch (merged into `main` in #738, 2026-12-22; cut from `main` at 2.0.5).** Release notes: [release-notes/v2.0.6.md](release-notes/v2.0.6.md). Fixes picked by the owner from the Lab's findings: a drawn game shows DRAW in Practice and a true caption in every mode (it still pays and records as a loss); Easy and Medium no longer cast a spell whose own damage kills them, and a noisy Tower tier's random mistake leaves those casts out; an until-Sunset shrink sweep is worth nothing for the creatures that survive it, so the AI stops firing Creeping Malaise into boards where nothing dies; the Story run-deck floor (`ACT1.economy.minDeckSize`) goes from 12 to 28; Yutu's A Gift of Steel names her one SR; a Story loss before the third fight says the run does not count toward unlocks; the Animations chip "Reduced" reads "Fewer effects". Save schema stays at v38.
- **The 2.0.5 patch (merged into `main` in #737, 2026-12-22; cut from `main` at 2.0.4).** Release notes: [release-notes/v2.0.5.md](release-notes/v2.0.5.md). One desktop duel fix: the Mandate's seal stacks with its holder's life badge along the portrait's edge (below yours, above the foe's) instead of sitting beside it over the face. Save schema stays at v38.
- **The 2.0.4 patch (merged into `main` in #736, 2026-12-22; cut from `main` at 2.0.3).** Release notes: [release-notes/v2.0.4.md](release-notes/v2.0.4.md). Carries the three fixes that sat on `release/2.0` and missed 2.0.3: deck codes import without owning the cards (#731), the desktop duel life badges sit in the portrait corners (#732), and a held Space or Enter no longer confirms the duel's two-press guards (#733). Save schema stays at v38.
- **The 2.0.3 patch (merged into `main` in #735, 2026-12-14; staged on `release/2.0.3`).** Release notes: [release-notes/v2.0.3.md](release-notes/v2.0.3.md). Preserves existing saves when storage fails, rejects incomplete profiles, clears stale import previews, provides a way to retry startup, keeps the stats choice visible on short screens and recognizes stable desktop updates from release candidates. The release checks exercise the built game with mouse and touch. Save schema stays at v38.
- **The 2.0.2 patch (merged into `main` in #730).** Release notes: [release-notes/v2.0.2.md](release-notes/v2.0.2.md). Adds `update.bat`, which installs the newest Windows build from GitHub Releases, and marks hyphenated tags (release candidates) as prereleases. Also carries the dawn-target turn lock fix (#724, player report 2026-12-01: Cassia Tree of the Moon). Also fixes the Animations "Off" setting (#725): pulsing cues hold still instead of strobing, the turn banner, opponent's cast and skip notice stay up long enough to read, camera shake, flash and zoom obey the setting, and the desktop "Opponent casts" caption sits above its card. Also in: deck buys add copies on top of owned ones up to 4 (#726), hand-aware auto-tap (#727), and the Cost, multi-color, multi-type and multi-rarity card filters (#728).
- **The 2.0.1 patch (SHIPPED 2026-10-26, tag `v2.0.1`; staged on `release/2.0.1`, cut from `main` at v2.0.0).** Release notes: [release-notes/v2.0.1.md](release-notes/v2.0.1.md). Fixes reported after 2.0 shipped: the main menu top bar lines up, desktop Settings fills the width, the duel life badges share one portrait-corner offset, the Play tiles lose their scrim lines and square corners, the Shop's pack strip stops jumping and shows arrows, Story's deck list swipe-scrolls on phones, the AI waits for the Mandate seal to land, and the Warchest ramp text loses its no-Warchest clause.
- **The 2.0 train (SHIPPED as 2.0.0 on 2026-10-26, tag `v2.0.0`; staged 2026-10-25 on `release/2.0`).** [plan-2.0.md](plan-2.0.md) is the program plan. Release notes: [release-notes/v2.0.0.md](release-notes/v2.0.0.md). In: **Core Set II** (250 cards, the Mandate and Sworn), **Story Mode** Act 1 and endless, **starting life 25** with the one-time floor reset and the tower retune, the **mobile overhaul** and the desktop menus on its layouts, **Duel any Deck** with Expert and Master, and the **Sound style** setting. Staging flips `FEATURES.coreSet2Live` and `FEATURES.storyLive` on in every build. What follows is the 2.1 to 2.5 entry at the top of this section.
- **The 1.9 train (every decision ruled 2026-09-25; 1.8.1 and 1.8.5 have
  shipped; SHIPPED as 1.9.0 on 2026-10-08 from `release/1.9`).**
  [plan-1.9.md](plan-1.9.md) is the program plan. Release notes:
  [release-notes/v1.9.0.md](release-notes/v1.9.0.md). The pre-release sweep's
  round 0 (8 personas, `sweep-data` `sweeps/2026-10-07-13003-race`) read
  nothing egregious, so no sweep-driven balance changes ship. In:
  - **First Dawn**, a fresh ~150-card set drafted by an Opus 5.5 agent (the
    July overplan is retired), on **Provoked** and **Hunt**, both approved.
    It is costed on the 1.8.5 scorer (§4u keyword scaling, §4v ramp).
  - **Back-catalog booster pricing** (owner ruling 2026-10-01). Base and
    older expansions cost 450g; the three newest live expansions cost 525g.
    `BOOSTER_SKUS` release order drives the tier in `src/meta/boosterSkus.ts`.
    Hidden sets take no premium slot. First Dawn, Drowned Deep and Starborne
    are premium for 1.9; Duat costs 450g when live. Appending a new set
    automatically moves the oldest premium set to the back catalog.
  - **Accessibility.**
  - **Card art streaming** (load on demand, unload under a budget).
  - The **mechanic usage audit**.
  - **Weenie's cost** in the Hard brain and the two remaining **sweep
    levers**.
  - **Flavor text removed entirely** (R13, ruled 2026-09-25), with the art
    window growing into the room it frees.
  - **What 1.8.5 carried over**: the AI's ramp valuation (the ramp anchor stays 1.9, ruled 2026-09-28),
    the 48 reverted nerfs to measure, Starborne Apotheosis, and two art
    regenerations.

  **1.8.1** (the 1.8.x items and every open 1.8 review finding) and
  **1.8.5** (the scaling rebalance) shipped first. Out: the
  **mobile overhaul** (to 2.0), **AI suggested decks** and the **editable
  Limited Warchest** (both past 2.0). Ruled 2026-09-25: D1 the keyword is
  **Provoked**, D2 the set is **150-165 cards**, D3 **English only** (no
  localization scaffold), D4 Mobile at **2.0**, D5 the usage audit's
  recommended answers, D6 1.8.1 cuts when the post-release sweep reads, D8
  the older-set near-duplicates get a review and plan resolved in a
  **1.9.x**, D10 and D11 the two 1.8.1 design questions as recommended.
  D7 the 1.8 balance items (the Hauntlink Apex slate rides 1.8.1; the top
  tier, rung 19 and collection dilution in wave 4); D9 the 1.9 sweep runs
  last before the cut on six personas if it fits in a night. Every decision
  is ruled. **Wave 0 began 2026-09-28** with four more rulings: the waves
  re-ordered around the First Dawn critical path (D15: lane A split into A1
  and A2, the art pilot before the cut, the first usage audit in wave 2),
  the follow-ups logged at the 1.8.1 cut placed early as lane I (D14), the
  sweep gaining personas in First Dawn's colours (D12), and the AI fixes
  1.8.5 handed on approved (D13). Wave 0 cuts `release/1.9` from `main`,
  then lands the duplicate-comparator fix and a Foresee-on-an-empty-deck
  rules fix on the train, where nothing deploys until the 1.9.0 cut. **Wave 0
  closed the same day** (#469, #470 on `release/1.9`). Then **D16**: the
  First Dawn cards are designed before the engine spec (brief, design-first
  overplan, concretion audit, spec, engine and measured rates, rescore,
  cut), so the engine builds what the cards need. **Overcharge (A1.7, ruled
  2026-09-29):** a token refused at the 8-creature cap gives a same-name token
  its controller controls +1/+1 instead (never another creature; at most
  `RULES.overchargeLimit` on one, 3, measured; not a Mark), after a
  28,224-game board-cap study found it recovers First Dawn's go-wide deck where
  a wider cap does not ([rules.md](rules.md), "Board caps").
- **Dropped 2026-12-24 (owner): there will be no itch.io launch.** The two entries below are kept as the record.
- **Revised 2026-10-08 ([plan-2.0.md](plan-2.0.md), P2):** 2.0 ships on bladedarlings.com and the desktop build first; the itch.io launch is a 2.0.x once 2.0 is stable on the site. The itch build target lands in 2.0 behind a flag.
  The 2026-09-25 entry follows as written.
- **2.0 is the itch.io launch (owner ruling 2026-09-25).** The largest update
  the game has had, with the mobile overhaul, Core Set II and Story Mode, and
  the release that is posted on itch.io and advertised. No plan exists yet;
  one is owed when 2.0 opens. **Story Mode's direction was ruled 2026-09-29:**
  a roguelite run with a story spine, played as one of three characters (a
  Three Kingdoms, an Olympian and a Beastkin legend, unlocked in that order)
  and keeping one card per act cleared
  ([plan-story-mode.md](plan-story-mode.md)). Researched 2026-09-25: itch caps
  an HTML5 game at 1,000 files, so card art ships in range-readable packs (1.9
  lane D designs for it); every itch game shares one origin and one small,
  easily cleared storage, so saves do not carry over from bladedarlings.com
  and the save-code export matters more (never tick itch's SharedArrayBuffer
  option, which moves the game to a new origin); the play-stats Worker must
  allow itch's origin and the itch build's CSP must allow itch's own beacon;
  the Windows build goes up as the portable app folder with itch's `butler`
  tool, which the itch app updates, rather than the installer; itch asks for
  an AI-content tag (Graphics at least) and hides adult content from browse
  and search. **Mobile duel layout decided the same day: Version C, "Command
  column (hand-first)"** ([plan-mobile-overhaul.md](plan-mobile-overhaul.md)).
- **Animated art: a printing rarer than Full Art (proposal 2026-10-02; 2.4 if the
  owner settles on it, nothing built; the itch.io limits below no longer apply).** The owner asked for a new top printing
  whose art moves in a seamless loop. The two hard parts are perfect loops
  and storage: the itch.io launch caps a game at 500 MB and 1,000 files,
  and the shipped art is already 249 MB. Video for every card would not
  fit. **Direction ruled 2026-10-02: (A) to start, (B) long term "if we can
  find a good solution".** (A) is procedural "living art" (a small per-card
  depth and motion map, shader-driven, so every loop is perfect by
  construction, at about 20-60 KB a card), piloted on about 5 cards; (B) is
  generated video, adopted only when its loops pass review at a cost the
  launch budget can carry. Three questions still wait for the owner: which
  cards, the axis shape and rates, and where any video files would live
  ([plan-animated-art.md](plan-animated-art.md)).
- **A metagame sweep that fits in a night (2026-09-22; levers 1 and 4
  shipped in 1.8).** [plan-sweep-speed.md](plan-sweep-speed.md). Fan-out
  across GitHub-hosted runners shipped (#418, #421, #422; the owner's machine
  idle). **Levers 2 and 3 APPROVED for 1.9 (2026-09-25)**, behind flags:
  racing swaps with early stopping and a Medium screen before the Hard
  measurement ([plan-1.9.md](plan-1.9.md) lane F).
- **Weenie's game cost in the Hard brain (1.9, APPROVED 2026-09-25).** Measured 2026-09-23 on the
  hosted sweep: a weenie game costs the Hard brain about ten times a midrange
  game (long go-wide boards), near twenty minutes per 150-seed measurement
  and 27 hours per craft, which is why the 1.8 sweep excluded the persona.
  Profile the combat evaluation on wide boards, fix without changing
  decisions where possible, re-admit weenie to the sweep. Any brain change
  is measured against the floors; in 1.9 they ratchet once, at the end of
  wave 4 ([plan-1.9.md](plan-1.9.md), Sequencing).

> **The release spine from 1.7 to 2.0 lives in
> [plan-road-to-2.0.md](plan-road-to-2.0.md)** (2026-08-24): the Large/Small
> expansion cadence, which set lands in which release, where each Road-to-2.0
> feature is placed, and the sequencing constraints behind the order. Entries
> below remain the per-item detail; that doc is the schedule.
>
> Two standing corrections it carries: **multiplayer is cancelled** (the README
> promised it in two places and has been fixed), and **cloud saves and accounts
> are dropped** (owner, 2026-12-24; they had been specced for 2.1 and never
> built). Saves move between devices with the save code or the save card.

- **Mechanic usage audit (proposal 2026-09-19; ON THE 1.9 LIST 2026-09-25).**
  [plan-mechanic-usage-audit.md](plan-mechanic-usage-audit.md) proposes the
  missing fourth layer of AI measurement. A policy proves the brain has a
  rule, the documented-behaviour suite proves it CAN make a play, and the
  win-rate gates prove the boss wins ENOUGH; nothing says how often she USES
  a mechanic when she could. A read-only decorator on the row AI, riding the
  existing matrices behind a `--usage` flag, counts per boss and per mechanic
  the turns with a chance, the turns taken, "cast when seen" per card, and
  uses per cast. Done by hand three times on 2026-09-19, it cleared a
  suspected Hauntlink policy, pointed two tuning passes at the real cause,
  and stopped a card recost. No engine change, no AI change, no player
  telemetry, no CI gate at first. **All five RULED 2026-09-25**: on the 1.9
  list ([plan-1.9.md](plan-1.9.md) lane E), with the doc's recommended
  answers to U2-U5.
- **AI brain modernization (audit, 2026-09-15). ✅ COMPLETE 2026-09-17.**
  All five phases (proof, cast ladder, 1.7 and 1.8 mechanics, combat
  keywords, draft picker) are merged on release/1.8 and 40 of 40 documented
  behaviours pass; [ai.md](ai.md) carries the results and the tuning passes
  that followed. The original entry is kept below as the audit's finding at
  the time, and **its gaps are closed**: in particular the brains DO act in
  the Hauntlink window since phase B (`src/ai/hauntlinkPolicy.ts`). As
  written on 2026-09-15: [plan-ai-modernization.md](plan-ai-modernization.md)
  is the answer to "can the tower and draft AIs play every card as intended":
  legally yes, as intended no. The widest gap predates 1.8: Medium's cast
  ladder reads only kill removal, counters, pumps, draw and reach burn, so 41
  Charms are never cast and 148 Rituals are cast by mana value (nine wraths
  into the AI's own winning board); Hard cannot pass. The 1.8-specific gaps:
  Tithe sells only damaged bodies, no brain acts in the Hauntlink window, the
  draft picker is mechanic-blind. Five phases proposed (proof, cast ladder,
  1.7 and 1.8 mechanics, combat keywords, draft picker), each behind the
  existing gates. (All five were authorized and built; see above.)
- **The 1.8 train (proposal, 2026-09-07).** [plan-1.8.md](plan-1.8.md) is the
  opening pass: what the spine committed 1.8 to (Drowned Deep at 250+ cards,
  Whispers, activated abilities with tap costs, the land economy treatment,
  anonymous telemetry), what 1.7.x left behind, and the ten owner decisions
  that gate the train. Two findings it carries: the Drowned Deep overplan was
  not Fable-authored, was sized for a 120-card Small set and predated the
  Warchest reserve and the 1.7 rulings, so the owner retired it (2026-09-07)
  and the set is authored fresh once the engine specs exist; and the land
  economy headline has no spec, while the pool holds 27 utility taplands no
  deck can play. **Nothing in it is authorized or implemented.**
- **Land economy: the 27 utility taplands are Duty artifacts. ✅ BUILT
  2026-09-18** (1.8 lane D, [plan-land-economy.md](plan-land-economy.md)).
  Every converted card keeps its id, set, rarity and art; the mana colour
  became the pip and the arrival effect became a repeatable tap ability,
  seven of them at a tap cost of two or three. All 27 open from packs, draft,
  craft and count toward set completion again, so four completion targets
  rise. The converter moved ten avatars: nine Darlings lists are
  regenerated, and Artoria keeps her standing reserve list as a registered
  hand-tune after the converter's new cut measured 60% against her 68%. Owed: the Duty cost line
  printing mana first, the local database and Assay rebuild, an eyes-on pass
  for landscape art in artifact frames.
- **Run the toolchain and CI on Node 24. ✅ IMPLEMENTED 2026-09-07** (the
  first 1.8 wave-0 chore; owner took the defaults). The v1.7.1 release run
  had warned that `actions/checkout@v4`, `actions/setup-node@v4`, and
  `softprops/action-gh-release@v2` still targeted Node 20 ahead of GitHub
  removing it from the runner on 2026-09-23. Both workflows now pin
  `node-version: 24`, `engines` and `.nvmrc` declare it (a warning, not
  strict), the three actions sit on their smallest node24 majors (v5, v5,
  v3), and the README and desktop-build doc name the prerequisite. The Linux
  `verify` job proved the toolchain on the PR; the Windows `release.yml` leg
  is proven by the next `v*` tag, so the first 1.8 tag is the remaining
  check. Record: [plan-node-24-upgrade.md](plan-node-24-upgrade.md).
- **Anonymous telemetry (✅ SHIPPED in 1.8) + optional cloud accounts (DROPPED 2026-12-24, owner).**
  There will be no cloud saves and no accounts, and no release slot is held for them. The rest of this entry is the record as written from 2026-08-28 to 2026-09-17.
  Two independent capabilities specced together in
  [plan-telemetry-and-accounts.md](plan-telemetry-and-accounts.md) because they
  share one privacy posture and one hard prohibition: they must never be
  joinable. **Telemetry** carries no identifier of any kind (state snapshots,
  never user timelines; streak/achievement values are reported as bucketed
  numbers the client already computes), which is what keeps GDPR/ePrivacy,
  CCPA/CPRA, and COPPA compliance to a Settings toggle, a privacy page, and
  honouring GPC rather than a consent banner. Proposed carrier is our own
  Cloudflare Worker writing to Workers Analytics Engine, so no third-party
  analytics vendor ever receives player data; free tier is 100k requests/day and
  100k data points/day with fixed 90-day retention. **Cloud accounts** are
  optional, unlock nothing, and are fully self-managed (see, edit, export,
  delete) on Supabase's free tier, sitting behind the `SaveSyncProvider`
  interface [plan-save-portability.md](plan-save-portability.md) already
  specifies; the shipped `src/meta/SaveCode.ts` envelope is the blob, so this is
  transport rather than a new format. Known risks written down: Supabase free
  projects pause after a week of inactivity, Tauri webview OAuth redirects are
  the wave that can fail, and a full decklist is a fingerprint (hence per-card
  rows carry no deck reference and a k-anonymity floor applies at query time).
  **All eight decisions were RULED 2026-08-28** — stats default ON with a
  one-time notice, no client identifier, two vendors, **both renames**
  (`src/meta/telemetry.ts` becomes `balanceTelemetry.ts`; the new pure module is
  `playSignals.ts` — owner ruling), telemetry rides 1.8 and accounts stay 2.1,
  an account never unlocks anything, accounts are 16+ with no gate on the game,
  and the desktop build reports. The execution plan is
  [rollout-telemetry-and-accounts.md](rollout-telemetry-and-accounts.md): wave 0
  is the rename (3 importing files) plus the **v35 save bump**, which finally
  carries the `CosmeticsSave.cardBack`/`playmat` removal that had been parked
  since v33 waiting for exactly this. **The owner opened the build on
  2026-09-17:** the rename landed 2026-09-07, the v35 bump and the pure
  `playSignals` core (wave T1) are built, and nothing sends anything yet. The
  transport, the Settings toggle, the privacy page and the Worker are wave T2.
- **Save cards: a PNG that carries your save — ✅ SHIPPED in 1.7 (2026-09-01).**
  Export a save as an image instead of a text code: the player picks card art
  they own from a searchable grid, the game composites a titled cover, and the
  existing `DBS1-…` string rides in a PNG `tEXt` chunk, the way character-card
  tools do it. A new CARRIER, not a new format, so `decode()` and all its
  validation apply unchanged. The codec landed 2026-08-24 (`SaveImage.ts`,
  verified against Pillow); the UI half (`src/ui/saveCard.ts` + the Profile
  export/import modals) completed it in the 1.7 cut. Spec and locked decisions
  in [plan-save-cards.md](plan-save-cards.md).
- **Fogbell Chime redesign. SHIPPED in the 1.6 small-debts batch (#257).**
  The card had been a deliberate duplicate of Glimmerdust Trick since 2026-07-30,
  parked because its design-table intent (a common Artifact that taps a creature)
  was unbuildable: artifacts carry no targeted or activated abilities, the
  1-mana instant-tapper alternative is a modern rate the era pass rejected, and
  every cheap target-free artifact effect collided with a shipped card. Hauntlink
  is what unparked it, exactly as the entry predicted: it is now a `{0}U` common
  artifact whose Hauntlink grants its host `dreaded`, so it is a cheap host that
  earns its slot without needing an activated ability.
- **The 1.1 Limited economy TUNING pass — ✅ SHIPPED 2026-07-16** (see
  Recently shipped; the full measured record lives in
  [plan-economy-testing.md](plan-economy-testing.md)'s tuning-pass note).
  With it, **the 1.1 release ladder's engineering is complete** — what
  remains for the 1.1 cut is release mechanics (version bump + tag, doc
  sweep) plus the standing carry-over validation passes below. The quest
  claim-rate spread (41–89% by deck/style) stays explicitly OUT of the
  pass (quest-pool fairness, its own item).
- **Full Art variant — a 4th booster axis (decided 2026-07-13).** Locked
  user picks: an INDEPENDENT per-slot roll at **0.25%** (rarer than Black
  frame / Void holo at 0.45% each; ~1 pull per 45 packs) that **stacks**
  with the frame and holo axes; shard multiplier **×25** (above the ×15
  Black ceiling; a full-art UR shards for 12,500g). Rendering: the
  existing 640×800 art cover-fits the whole 300×420 frame (no new art
  assets — the deliverable is taller than the frame's aspect), with the
  name/type/rules bands re-rendered as translucent faded plates in their
  usual positions. Implementation requirements: `CardVariant` gains the
  axis (variant-key format change ⇒ `SaveData.version` bump + real
  `migrate()` + test; old keys parse as non-full-art), `variantRank`
  places full art above black frame, the never-auto-melt special rule
  includes it, `DROPS` gains the table (odds drawer derives
  automatically), and the drop math gets a fresh Monte-Carlo
  verification. **Stage 1 (the render mode) SHIPPED 2026-07-13 in PR
  #73**: `CardView.setCard({ fullArt: true })` — no lore line, WCAG-floor
  faded plates, text layered above holo, bottom-anchored content-sized
  rules plate with the type band seated on it, vanilla cards render pure
  art; preview via the Card Showcase FULL ART toggle. Remaining work is
  the axis wiring above (variants/DROPS/save/economy) plus routing
  `variant.fullArt` into the shipped render flag, and a Full Art toggle
  on the card proof sheet for catalog-wide QA. **Stage 2 (the axis)
  SHIPPED 2026-07-17 on the PR #85 branch**: `CardVariant.fullArt` with
  the three-segment variant key (SaveData v20 → v21, real migrate() +
  tests; old two-segment keys parse as non-full-art), the 0.25% DROPS
  table + Monte-Carlo verification, ×25 shard multiplier, rank above
  black frame, never-auto-melt, the flag routed through collection /
  pack reveal / duel previews / showcase / draft inspection, the odds
  modal's FULL ART section, and the cardproof toggle. **Premium Draft
  packs exclude the axis permanently** (pinned by test): including it
  measured the premium shard-farm EV at 1,096.5g per 1,000g entry
  across the 10 fixed gate seeds, re-opening the exploit the 1.1
  economy pass closed; with the exclusion the gate passes at 966.5g
  mean. Full Art is a booster-only pull.
- **"Mark" counter retheme. SHIPPED 1.3 (PR #97, 2026-07-21).** Player-facing
  copy only, same treatment as the Sever/Foresee retheme: "+1/+1 counter"
  became "+1/+1 mark" in generated rules text, the glossary, rules.md, and
  the keyword-map MTG mapping row; engine op ids (`addCounters`) unchanged;
  the counterspell verb stays "cancel".
- **Basic-land art variants. SHIPPED 1.3 (PR #95, 2026-07-21).** Decided
  2026-07-17 as a deck-builder land-style selector (B-lite): cosmetic only,
  not collectible. Shipped as a per-basic `landStyle` map on `SavedDeck`
  (15 curated variants from the vault, base/Ragnarök/Celtic-Fae art sets,
  one style per basic type), a manifest-gated `ArtResolver` fallback, and
  human-side-only duel rendering. No catalog, drops, or deck-code surface.
- **Core design-system alignment.** The shipped theme foundation is now
  formalized in [design-system.md](design-system.md); the repository-wide audit
  and dependency-ordered implementation program live in
  [plan-design-system-alignment.md](plan-design-system-alignment.md). No P0
  defect was found. The first required work is shared title-safe/control/modal
  geometry, followed by bounded non-Duel collision fixes and surgical Duel
  alignment waves. Existing gameplay geometry, specialist card/material
  palettes, engine behavior, and current user-owned Deck Builder work remain
  protected by the plan's explicit boundaries.
- **UI/UX refresh (greenlit 2026-07-09, in progress).** User-directed: the UI
  "feels dated and clunky, especially the play field."
  [plan-ui-ux-refresh.md](plan-ui-ux-refresh.md) is the spec, grounded in
  2026-07-09 audits of DuelScene and the cross-scene design system. Locked
  picks: modernize the Immersive Fan in place, refined-current art direction,
  larger battlefield tiles. Four waves: theme token module + factories →
  play-field motion/depth → play-field hierarchy + tile growth → all-scene
  theme migration (which closes the QOL Settings-toggles follow-up below).
  Status: ✅ **ALL WAVES SHIPPED 2026-07-10** (PRs #40–#45, Wave 2
  tiles/modal-shell, Wave 3's four scene-migration batches, plus two
  post-wave duel-feedback rounds — pile icon columns, zone-contents
  modals, clickable mana strips, artifact/enchantment bands, in-portrait
  life squares; execution record in
  [plan-ui-refresh-wave2-wave3-impl.md](plan-ui-refresh-wave2-wave3-impl.md)).
  The Settings toggles closed the last QOL follow-up below.
- **The 1.1 program (scoped 2026-07-10; RE-SCOPED 2026-07-14).**
  [plan-1.1.md](plan-1.1.md) is the spec — see its re-scope note. The release
  ladder now reads: **1.1** = Celtic Fae (✅ shipped) + the public persona
  Draft (✅ shipped 2026-07-14) + the Limited **economy sim/tuning pass**
  (✅ shipped 2026-07-16 — 1.1's engineering is complete);
  **1.2** = practice opponent picker + deterministic replays + Limited
  run-history achievement hooks + the Arthurian Court expansion (folded
  into 1.2 by user decision 2026-07-16) — **✅ 1.2 RELEASED 2026-07-17**
  (engineering shipped 2026-07-16, PR #85 + the v1.2.0 cut closed it
  out 2026-07-17 — see Recently shipped · the 1.2 close-out); the
  standing validation passes remain;
  **1.3** = SHIPPED 2026-07-21 (v1.3.0 cut — see Recently shipped · the 1.3
  close-out): the **Gothic Monsters: Nocturne Manor** expansion (81 cards,
  Dreaded + Empower mechanics, rungs 15-16), the seeded daily tower rotation
  with a floor-scaled six-tier AI ladder and its 16-floor re-baseline, the
  deck-builder land-style selector, and the dev-only "Hardcore MTG Fan"
  deck-crafting persona harness (rescoped from a player-facing picker to a
  balance instrument);
  **1.4** = **SHIPPED 2026-07-26** (engineering complete; see Recently
  shipped · the 1.4 close-out and [plan-1.4.md](plan-1.4.md)): the **Dark
  Tales: The Cursed Storybook** expansion, Skim/Retell, the 638-card pool,
  duel UI and glossary recut, 124 accepted Dark Tales arts plus the
  dark-tales land style, rungs 17-18, the 18-floor re-baseline, the six
  recosts and Midnight Storybook rebuild, the informational dev-only persona
  metagame loop, the WebP conversion, and the 1.5-to-2.0 roadmap/slate docs.
  The release-prep metagame deep sweep runs last against the final field; the
  `release/1.4` to `main` merge and `v1.4.0` tag remain with the user.

  **The 1.5 → 2.0 ladder (user-scoped 2026-07-24).** Standing cadence rule:
  **every major release ships expansion-scale set work** — 1.5 carries both
  the Yokai Nights set (moved up from 1.6 by user decision 2026-07-24) and
  the Dark Tales health pass. Expansion 6 is named; 7-10 are TBD pending
  the expansion-ideation session (the next planning discussion).

  **1.5** = **SHIPPED 2026-07-31** (v1.5.0 cut — see Recently shipped; the
  program plan is [plan-1.5.md](plan-1.5.md)): **"Darlings"**, the Commander/EDH-style format (the parked
  commander→darling doc-rename draft on `claude/commander-naming-review-ee50e3`
  is its spec seed) + the **Cyberpunk Yokai Nights** expansion (Expansion 6 —
  moved up from 1.6 by user decision 2026-07-24: it is the only fully-known
  next set; needs its engine-first concretion pass) + **variant deck
  building** (a deck slot pins a specific owned frame/holo/full-art
  treatment — `SaveData` bump + builder UI + duel rendering) + the
  **Dark Tales power pass** riding the set work (the two measured 1.4 debts:
  Midnight Storybook at 30.5% for want of rate-efficient DT threats, and the
  unclosed go-wide gap at weenie 78.1 / worst 72.7) + **save export/import
  codes** (the first rung of save portability; groundwork for 1.8/1.9) +
  ~~metagame-loop CI promotion~~ (decided 2026-07-28: stays
  informational-only — the 1.4 release sweep hit max-rounds without
  convergence; revisit after the 1.5 sweep);
  **1.5.5** = **SHIPPED 2026-08-04** (v1.5.5 cut; the close-out record is
  [plan-1.5.5.md](plan-1.5.5.md)): the measurement-gated **Warchest +
  Darlings reveal**, **collectionPct metric rework**, sweeper/tribal **art
  riders**, and the release-scope additions recorded in Recently shipped;
  **1.6** = **the Warchest launch train** (north star ratified 2026-07-31,
  draft program in [plan-1.6-draft.md](plan-1.6-draft.md)): Warchest
  becomes the game-wide mana system and classic constructed retires (decks
  preserved and flagged for a Deck Builder fix flow, never deleted), with
  the priority-window reopening, Premium UX Wave B, the returning-mechanics
  sprinkle, the cosmetics layer, and the first large (~240-250 card)
  reserve-native expansion; the previously sketched 1.6 items (**suggested
  decks v1**, **player-facing replays v1**) re-slot at the 1.6 planning
  session once 1.5.5's measurements exist;
  _(The slots from here on were SUPERSEDED 2026-08-24 by the release spine in
  [plan-road-to-2.0.md](plan-road-to-2.0.md): 1.7 = Starborne, shipped
  2026-09-03; 1.8 = Drowned Deep + tap-cost activated abilities + anonymous
  telemetry, opened 2026-09-07 in [plan-1.8.md](plan-1.8.md); 1.9 = First
  Dawn + accessibility + mobile; 2.0 = Core Set II + Story Mode; UGC at 2.1;
  multiplayer cancelled; cloud saves dropped 2026-12-24. The text below is kept as the
  2026-07-24 record, not as the plan.)_
  **1.7** = **Story Mode** + Expansion 8 (slate — candidate: themed to carry
  the story campaign) + **accessibility wave 1** (colorblind-safe
  mana/rarity cues, text scaling). DECIDE-BY-1.7: **localization** —
  every string is hardcoded English; "English forever" is a valid answer,
  but it must be chosen, because retrofitting i18n after 1.8 is expensive;
  **1.8** = the **complete mobile UX overhaul** + Expansion 9 (slate) +
  **cloud save sync** (the full account/portability layer atop 1.5's export
  codes — hard prerequisite for 1.9) + the i18n scaffold if 1.7 decided
  yes. DECIDE-BY-1.8: the **P2P trust model** — the seeded-deterministic
  engine + `PlayerView` redaction is a lockstep-ready foundation, but pure
  P2P leaks hidden information without commit-reveal shuffles or a thin
  relay; honor-system vs cheat-resistant changes the 1.9 architecture;
  **1.9** = **P2P multiplayer** (invite codes / lobby URLs, built to the
  1.8 trust decision) + **spectating** (multiplayer × the replay layer) +
  Expansion 10 (slate);
  **2.0** = **MOD/UGC packs** (the long-standing anchor) + **Core Set II**
  as the anniversary set slot (user-picked 2026-07-24: circle back to the
  Three Kingdoms / Greek base rosters and flesh them out) + **the persona
  tutor** (suggested decks v2: a replay-annotating coach — "here is where
  the line was Doom Bolt, not attack").

  **The expansion slate for slots 7-10** (user-curated 2026-07-24, order
  TBD after the mechanics discussion): **Egyptian underworld** (+ the
  Bastet catgirl angle — user-liked), **Cosmic Horror**, **sci-fi alien
  girls**, **prehistoric cavewomen + dinosaurs**, **steampunk** — five
  concepts for four slots, one falls to post-2.0. Slavic, Mesoamerican,
  and Hindu-epic lanes were considered and passed on (2026-07-24).

  **Sealed is cancelled outright** (2026-07-14) and
  its dormant code was removed 2026-07-20; the hub offers only Draft. Legacy
  save history and records remain inert, and an active legacy Sealed run loads
  safely as no active run.
  **Placements locked (2026-07-14 handoff):** the base-facet relabel shipped
  in 1.1 as **"Core Set"**; 1.5 renames the current display to **"Base Set"**
  (see Recently shipped); **mixed-set packs are the
  decided, shipped Limited set choice** (single-set drafts shelved
  unscheduled); **Limited run-history achievement goals land in 1.2** with
  the practice opponent picker.
- **Limited public release (partially live as of 2026-07-14).**
  **The Bot Draft half is now public**: re-implemented around 20 AI draft
  personas and reachable via the Play submenu (user decision 2026-07-14 —
  see Recently shipped; supersedes the PR #54 hide for draft). **Sealed was
  removed from the hub UI and its dormant implementation was deleted
  2026-07-20.** Remaining blockers, now partially
  player-facing:
  Limited balance/economy (auto-build texture via the balance harness,
  run-reward tuning — draft runs are free to enter and pay
  `limitedRunGold` on completion). Blocker
  detail: [plan-v1.1-post-launch.md](plan-v1.1-post-launch.md).
- **The Starborne engine wave (ruled 2026-08-28, spec awaiting owner
  approval).** The mark vocabulary the locked set assumes: targeted arrival
  triggers (the "Triggers never target" snapshot guideline retires by owner
  ruling), mark-event triggers, marked static filters and conditions, the
  mark ops (move, remove, board-wide, per-marked drains), fetchLand,
  colorless {C} production, and Ritual quest chapters. Spec:
  [plan-starborne-engine-wave.md](plan-starborne-engine-wave.md). Gates the
  merge of the 151-card transcription (`feat/starborne-cards`, 65 UNMAPPED
  entries are the acceptance list) and therefore the set going live.
- **Editable Limited Warchest, after automatic filling (ruled 2026-08-19,
  reconfirmed 2026-08-28; MOVED PAST 2.0 on 2026-09-25).** The
  [2026-08-19 ruling §2.1](plan-1.6-rulings-2026-08-19.md) stands: the Limited
  build screen exposes the 10 reserve slots so the player sets the basic split
  and chooses which drafted duals ride, with the automatic build as the
  default fill. PR #279 (1.7) shipped ONLY the default-fill half: the
  pip-demand-weighted split with a per-colour floor, displayed in the builder.
  It is the better default underneath this UI, not a replacement for it; do
  not read that PR as closing this item. Engine plumbing already exists
  (`selectedDuals` on `completeDraftRun`, `run.landReserve`); the work is the
  build-step UI plus persistence. Owner ruling 2026-09-25: after 2.0
  (it had been deferred to 1.9 by the 1.8 ruling D7).
- **Duel Deck Codes, in 2.0 (owner, 2026-10-16).** The async PvP proposal below moved into 2.0: paste a deck code, someone else's or your own, and duel it with the AI piloting it, at three levels: Hard (today's), Expert and Master. Built: the "Duel any Deck" Play tile and screen, the code check, picking one of your own decks, and the duel at the chosen level. Expert (58.6% vs Hard) and Master (58.3% vs Expert) were built for this mode; Practice offers them too since 2026-12-23 (owner), with the rival's own personality and Hard's rewards; code duels pay no gold. Status in [plan-async-pvp.md](plan-async-pvp.md).
- **Async PvP: challenge codes piloted by the Hard AI (proposal,
  2026-09-29; moved into 2.0 as Duel Deck Codes above).** The owner's request: share a deck
  code, and a Hard AI pilots that deck against whoever pastes it, "a
  semblance of PvP without making any P2P connections". No network, server
  or accounts, so it stands with the ruling that multiplayer is cancelled.
  It builds on `DBD3-` deck codes, the Hard brain and the duel's
  opponent-deck override. Plan and open questions:
  [plan-async-pvp.md](plan-async-pvp.md). Nothing is built.
- **Starting life above 20, with Core Set II (owner direction, 2026-09-29;
  2.0).** Games between AIs end around each player's ninth or tenth turn
  (the First Dawn lab's Hard median is turn 19, counting both players'
  turns), so the most expensive cards rarely get cast. The owner wants 5 to
  10 more starting life in 2.0, alongside the return to the original sets;
  the number waits on a 20 / 25 / 30 measurement. Every scorer rate, test
  floor and boss tune is measured at 20, so it lands with a full
  re-measure, and 1.9 (First Dawn included) stays at 20. Details:
  [plan-road-to-2.0.md](plan-road-to-2.0.md#starting-life-a-20-direction).
- **Every keyword in every set (owner, 2026-09-29).**
  - Each set carries all 13 evergreen keywords. Small sets add a handful of
    returning set mechanics as one- or two-card cameos; Large sets (2.0's Core
    Set II) carry every named mechanic too.
  - **First Dawn** fills its gaps before the cut: First Blade, Twin Blades and
    Blood Oath.
  - **The ten shipped sets** get a backfill (approved; proposed for 1.9.x
    beside D8), either as extra cards or as keywords added to underpowered
    cards that fit.
  - **A data check** makes every new set carry all 13, starting with First
    Dawn.
  - Details: [plan-1.9.md](plan-1.9.md), the decisions record and "Moved out of
    1.9".
- **Design plans authored 2026-07-05.** Four senior-level design docs, each
  grounded in the current code and respecting the iron invariants —
  **Commander mode and MOD/UGC were greenlit into the 1.1 program
  2026-07-10** (see above); the keyword-retheme and road-to-1.0 plans have
  shipped:
  - [Commander mode + 8 themed decks](plan-commander-mode.md) — a
    Darling-Blades EDH-lite format (singleton, one legendary commander) layered
    into `src/data`/`src/meta`/`src/scenes` with no engine change.
  - [MOD / UGC packs](plan-mod-ugc.md) — data-only custom cards (art/name/stats)
    with a validator that enforces **no new mechanics** (whitelist against the
    engine's `Keyword`/effect-op unions), namespaced ids, browser + Tauri loaders.
  - [MTG-keyword rethemes](plan-keyword-rethemes.md) — ✅ **superseded and
    shipped 2026-07-07**: the display-only proposal was upgraded per user
    direction to the Tier-3 full engine rename in
    [plan-de-mtg-rethemes.md](plan-de-mtg-rethemes.md), which landed as PR #14
    (see Recently shipped 2026-07-07). Its keyword name-table was reused
    verbatim.
  - [Road to 1.0 — five features](plan-road-to-1.0.md) — tutorial (✅ **shipped
    2026-07-08**, PR #28 — see Recently shipped), achievements + collection
    goals, daily quests, Sealed / Bot Draft Limited, and deck share codes
    (✅ **all shipped 2026-07-08**). Deterministic replays are no longer a 1.0
    gate and are deferred to 1.1/1.2.
- **Quality-of-life pass (15 features).** ✅ **Shipped 2026-07-06** — see Recently
  shipped and [docs/plan-qol.md](plan-qol.md). Follow-up status: F13 remove-all,
  F9 inspect glossary, deck-builder filtering/sorting, pack-opening inspect/new
  markers, and Gauntlet recap are now shipped. The remaining QOL follow-up is
  exposing in-Settings toggles for `confirmDestructive` + `keywordReminders`
  (needs a wider Settings relayout).
- **Mobile Tier 1 follow-up — real-device pass.** Tier 1 phone-over-LAN play
  SHIPPED 2026-07-03 (see Recently shipped); the tiered design doc is
  [docs/mobile-lan-plan.md](mobile-lan-plan.md). What remains of the plan is
  the Tier-1 **real-device pass** (gesture thresholds, iOS audio, FIT feel).
  Tier 2 LAN PvP and the Tier 3 stretch items are CANCELLED with the rest of
  multiplayer (2026-08-24 ruling — see the note at the top of Planned and
  [plan-multiplayer.md](plan-multiplayer.md)); the engine's seat-checked
  redacted-view seam stays, as engine hygiene rather than a PvP foundation.
- **A by-ear / by-eye polish pass.** The ambient-music `MOODS` table
  (`src/audio/musicPatterns.ts`) still needs an iterative-listening pass, and
  the perceptual list grew with the 2026-07-04 features: SFX loudness balance
  across the 15 recipes, pack-opening cascade + tier-escalation choreography,
  the six holo finishes and frame tints by eye (the Showcase scene is the QA
  surface), binder badge legibility over the backdrop art, render-scale at
  k=2 on a real hiDPI display, and auto-skip notice pacing in real play.
  This is the known WebGL-/audio-headless limitation: tests assert
  structure, not how things look and sound in a real browser.
- **Informational balance notes** (measured, in-band, no action planned):
  - The starter mirror matrix (`npm run balance-matrix -- --starters`) shows
    mild rock-paper-scissors texture — Burning Tides and Grave Harvest have
    strong rows (~55% avg on the pre-trick-gate measure; re-measured after
    the Wild Communion swap — current notes in the `src/data/opponents.ts`
    baseline comment). Within the 25/75 informational flags; accepted as
    precon spice.
  - The difficulty round-robin on real starters
    (`npm run balance-matrix -- --difficulty`) — the old "Medium only ~57%
    over Easy" anomaly is **resolved** by the trick-respect evidence gate
    (see Recently shipped): Medium over Easy is now 68%/68% on Crimson/Wild
    (60 seeds/cell; full numbers in the `src/data/opponents.ts` baseline
    comment). The residual gap vs the 82.5% TEST_DB gate is structural —
    Crimson Muster runs zero charms, so Medium's interaction edges have
    nothing to act on there. No further action planned.
