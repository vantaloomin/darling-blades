<!-- source-of-truth: docs/plan-expansion-slate.md, docs/roadmap.md, docs/plan-1.6.md, docs/plan-mobile-overhaul.md, docs/plan-accessibility-i18n.md, docs/plan-story-mode.md, docs/plan-save-cards.md, docs/plan-1.9.md, docs/plan-1.8.5.md, src/engine/types.ts · last-verified: 2026-12-31 · program doc — the release spine from 1.7 to 3.0; re-verify when a release closes or the slate moves -->

# Road to 2.0

The release spine from 1.7 onward, agreed 2026-08-24. It supersedes the
release-slot column in [plan-expansion-slate.md](plan-expansion-slate.md) (the
mechanic recommendations there are unchanged and still authoritative) and
[plan-road-to-1.0.md](plan-road-to-1.0.md), which closed at 1.0.

**This is a spine, not a contract.** Set concepts and mechanics are chosen;
scope per release is not locked until that release opens.

## Cadence

Expansions alternate **Large / Small / Large**, with **Large on even patches**:

- **Large (1.8, 2.0, 2.2, 2.4):** 250+ cards, plus **one new technical feature** at the
  level of "creatures can tap for something other than attacking". A Large set
  is roughly a whole release on its own; Duat was 245 cards and consumed the
  entire 1.6 train including its art run. Large releases carry the set, the
  engine feature, and little else.
- **Small (1.7, 1.9, 2.1, 2.3):** ~150 cards with new card mechanics but no engine
  feature. Small releases are where the non-card headline features fit.

## The spine

| | Set | Mechanics | Engine feature | Non-card headline |
| --- | --- | --- | --- | --- |
| **1.7** | **Starborne** (sci-fi) · Small ~150 | Propagate | none | Debt and measurement |
| **1.8** | **Drowned Deep** (cosmic horror) · Large 250+ | Whispers | **Activated abilities with tap costs** | Land economy treatment |
| **1.9** | **First Dawn** (prehistoric) · Small ~150 | Provoked, Hunt | none | Accessibility (Mobile moved to 2.0, ruled 2026-09-25) |
| **2.0** | **Core Set II** (RoTK / Greek / Beastkin) · Large 250+ | The Mandate | Shared game state | Story Mode + Mobile (both shipped); the itch.io launch, once a 2.0.x, was dropped 2026-12-24 |
| **2.1** | **Pearls and Plunder** (pirates of the Eastern Sea) · Small 150 | Plunder, Hoard | none | Resume a duel, Suggest a deck |
| **2.2** | **The Brass Court** (steampunk) · Large, 264 cards locked 2026-12-26 | Salvage, Full Steam, Rig | Rigs: a creature another creature can wear | Story Mode Act 2 |
| **2.3** | **The broken sky and the Jin court** · Small ~150 | Promote, Downfall | none | Replay coaching |
| **2.4** | **The Thrice-Nine Lands** (Slavic folklore) · Large, 260 | Scene, Spellbound | not chosen | Story Mode Act 3, perhaps the first animated cards |
| **2.5** | **[The Adventurers' Guild](expansions/drafts/adventurers-guild-brief.md)** · Small, 175 cards | Masterstroke | not chosen | Open |
| **2.6** | **Angels and demons** · size open | Sway, Last Stand | not chosen | Open |
| **2.7** | **[Smoke and Steel](expansions/drafts/smoke-and-steel-brief.md)** (samurai and ninja) · Small, [150 cards locked](expansions/drafts/smoke-and-steel-cards.md) | Apparition | none | Open |
| **2.8** | **The Midnight Circus**, with the Ghost Market · Large, 264 ([brief](expansions/drafts/midnight-circus-brief.md)) | Snare, Flourish | Snare: a card that lies face down | Open |
| **2.9** | **Dust and Silver**, the wild frontier · Small, 150 ([brief](expansions/drafts/dust-and-silver-brief.md)) | Call Out | none: small, and Snare comes from 2.8 | Open |
| **3.0** | **Core Set III** · Large, 260 ([brief](expansions/drafts/core-set-3-brief.md)) | Sow | every named mechanic | Open |

**The set order from 2.3 to 3.0 is the owner's, 2026-12-27.** The Ghost Market and Core Set III had a question mark until 2026-12-31, when the owner put the Ghost Market into 2.8 and chose Core Set III's theme (the golden apples of the Greek and Norse gods), its size and Sow as its new mechanic. The new mechanics of each set are ruled too (2.3 on 2026-12-27, the rest on 2026-12-28); apart from 2.3's, their names are placeholders. A Scene is an enchantment with the type Scene, not a new card type. Which older mechanics return in which set is for each set's brief. 2.3 is Small and 2.4 is Large (owner, 2026-12-27), which keeps the pattern above. From 2.5 on, a size is settled only where the table gives one.

What is ruled and what is only proposed for 2.1 to 2.5 is [below](#after-20-21-to-25).

**Patches between 1.8 and 1.9 (no set, no new mechanic):**
- **1.8.1** (2026-09-25) closed the 1.8 review findings and opened the Forge
  ([plan-1.9.md](plan-1.9.md), lane 0).
- **1.8.5** (2026-09-28), the scaling rebalance
  ([plan-1.8.5.md](plan-1.8.5.md)):
  - the v4 power scorer, with keywords priced by the Attack of the creature
    carrying them and ramp priced by its cast turn;
  - the AI valuing keywords the same way;
  - 90 card changes.

1.8.5 went ahead of 1.9 wave 0, so First Dawn is costed on the new scorer.

Five remaining concepts, four slots to 2.0. The slate already anticipated this
("five concepts, four slots — one falls past 2.0") and nominated steampunk;
that nomination stands, helped by Union rigs wanting the 1.8 tap-ability work
to exist first.

Every set had an overplanned candidate pool in `docs/expansions/drafts/`
(200 drafted cards for Starborne, and equivalents for brass-court, core-set-2,
first-dawn). **The Drowned Deep overplan was retired 2026-09-07 by owner
decision**: it was not Fable-authored, it was sized for a 120-card Small set,
and it predated the Warchest reserve and the 1.7 rulings, so 1.8's set is
authored fresh (see [plan-1.8.md](plan-1.8.md)). The remaining draft overplans
share that provenance (one commit, 2026-07-26) and are candidate pools, not
specs. A Small set is a cut-down from ~200 to ~150, not a blank page.
**The First Dawn overplan was retired the same way on 2026-09-25** (owner
ruling: a fresh set, drafted by an Opus 5.5 agent; see
[plan-1.9.md](plan-1.9.md)), which leaves the Brass Court and Core Set II
pools as the two from that commit still ahead of their sets.

## After 2.0: 2.1 to 2.5

**The owner grouped these releases on 2026-12-24.** In the owner's words: "2.1 - Resume a Duel, Suggest a Deck, Small Expansion / 2.2 - Act 2 + Large Expansion + QOL? / 2.3 - Replay Coaching, Small Expansion / 2.4 - Act 3 + Large Expansion + First Animated Cards? / 2.5 - ?" No release has a date. The question marks are the owner's: those items are not settled.

**Ruled, 2026-12-24:**

- **2.1's set is Pearls and Plunder**, 150 cards with the mechanics Plunder and Hoard. The tone is "Fun Fantasy Adventure" in daylight. It ships before Story Mode's Act 2 on purpose. Its rules, cards, Red Flag Raiders theme deck and Gauntlet rungs 29-30 (Zheng Yi Sao, Ao Guang) went live with 2.1.0.
- **2.1 can resume a duel.** This lifts the "no mid-duel saves" non-goal in [plan-story-mode.md](plan-story-mode.md). Shipped in 2.1.0 for every mode but the tutorial, on choices the owner confirmed the same day; how it works is in [architecture.md](architecture.md#the-meta-layer), under the saved duel.
- **Act 2 (2.2) is a sea voyage** whose boss is Ao Guang, the Dragon Queen. **The Jin court moves to Act 3 (2.4).**
- **2.2's scope (2026-12-26):** Act 2 of Story Mode; The Brass Court as the Large set, 264 cards ([locked the same day](expansions/drafts/brass-court-cards.md)) from a fresh card list rather than the July draft pool; and all three QOL items, which are the condition chips, playing with a keyboard, and choosing your own lands in Draft. All of it shipped in 2.2.0.
- **Story runs carry on from Act 1 into Act 2 with the same deck** (2026-12-26). Once Act 1 has been cleared, the menu also offers a run that starts at Act 2.
- **The Act 2 script is approved** (2026-12-26). Its art prompts are in [art-bible/story-act-2.md](art-bible/story-act-2.md).
- **2.3's set is the broken sky with the Jin court as one side of it**, about 150 cards (2026-12-27). It is called **The Broken Sky**, with Promote and Downfall as its mechanics ([brief](expansions/drafts/broken-sky-brief.md), approved the same day). It replaces the plan for a Jin court set of its own. Whether Act 3 still ships in 2.4 has not been reopened.
- **2.4's set is The Thrice-Nine Lands**, 260 cards of Slavic folklore with Scene and Spellbound as its mechanics ([brief](expansions/drafts/thrice-nine-lands-brief.md), [cards](expansions/drafts/thrice-nine-lands-cards.md), both ruled 2026-12-31).
- **Replay coaching comes after Suggest a deck**, because it reuses that feature's scoring ([plan-suggested-decks.md](plan-suggested-decks.md)). Suggest a deck shipped in 2.1.0; the coach has not been started.
- **2.8's set is The Midnight Circus**, 264 cards with Snare and Flourish as its new mechanics and the Ghost Market as part of its world ([brief](expansions/drafts/midnight-circus-brief.md), [cards](expansions/drafts/midnight-circus-cards.md), both ruled 2026-12-31).
- **2.9's set is Dust and Silver**, 150 cards with Call Out as its new mechanic and Snare returning from 2.8 ([brief](expansions/drafts/dust-and-silver-brief.md), [cards](expansions/drafts/dust-and-silver-cards.md), both ruled 2026-12-31).
- **The itch.io launch is dropped.** The owner does not think it is worth the effort under itch's new AI policies. No itch build was ever made. The card art packs that were sized for itch's file limit stay, because the website uses them.
- **Cloud saves and accounts are dropped** ([below](#feature-placement)).

**Proposed, waiting on the owner:**

- Share codes for replays, and a trial of about five animated cards, go in 2.3.
- Act 2 ships with still scenes, as Act 1 did. Animated scenes arrive for every act with Act 3, when the story is complete.
- A console-style look on every screen, and a new trailer. These were proposed for 2.5 as a release with no set; the adventurers' guild has that slot now, so they need a new one.
- Player-made card packs (UGC) are parked until players ask for them.

## Why this order

Four constraints did the sequencing. None of them is a preference.

**1. The optimizer sweep gets more expensive every release.** It measured ~37h
for the default 4 rounds at 1,079 cards (2026-08-23, stopped 3h in). Every set
widens the craft space it searches, and until it runs, every balance number
after it is provisional. Running it at 1.7 costs materially less than at 2.0.
This is the strongest single argument for a debt-first 1.7.

**2. Accessibility must precede Story Mode.**
[plan-accessibility-i18n.md](plan-accessibility-i18n.md) names Story Mode as its
deadline driver: Story Mode multiplies authored text, and i18n turns shipped
keys into compatibility contracts. Shipping Story Mode first means retrofitting
keys across a campaign's worth of prose. Accessibility lands 1.9, Story Mode
2.0. (The owner ruled English only on 2026-09-25, so the key half of this
reason is moot; the text-size half still orders the two.)

**3. Tap-abilities ship before the set that leans hardest on them.** Steampunk's
Union rigs and contraptions are the mechanics most dependent on activated
abilities. Building the capability at 1.8 and the set at 2.1 means the set is
designed against a shipped feature rather than co-developed with one. It also
unlocks the artifact design space the slate records as currently blocked:
Fogbell Chime sat parked for months precisely because artifacts carry no
targeted or activated abilities.

**4. A Large set is a release.** See Cadence above. This is why 1.8 and 2.0
carry almost nothing besides their set and engine feature, and why the UI-wide
passes cluster on 1.9.

## The 1.8 fork, closed

**Owner decision 2026-08-24: Drowned Deep (cosmic horror) is the 1.8 Large**,
and Brass Court stays at 2.1 (proposed for 2.2 since 2026-12-24). The reasoning that carried it: Whispers closes an
existing loop, because Dark Tales shipped a discard engine with no discard
payoff and Whispers retro-synergises with Skim across the shared pool.

Tap-abilities remain the 1.8 engine feature and are deliberately
**set-agnostic**. They are not a steampunk mechanic; they are a capability every
later set draws on, and building them at 1.8 means Brass Court is designed
against a shipped feature rather than co-developed with one.

Art lead time for Drowned Deep starts from this decision.

## Load risk

> **Revised 2026-12-24:** the itch.io launch is dropped (owner). The two notes below are the record of when it was planned.
>
> **Revised 2026-10-08 ([plan-2.0.md](plan-2.0.md), P2):** 2.0 ships on bladedarlings.com and the desktop build first; the itch.io launch is a 2.0.x once 2.0 is stable on the site. The itch build target lands in 2.0 behind a flag.
>
> **Superseded in part 2026-09-25.** The owner ruled 1.9's scope
> ([plan-1.9.md](plan-1.9.md)): Mobile moves to 2.0, AI suggested decks and
> the editable Limited Warchest move past 2.0, and 1.9 carries First Dawn,
> Accessibility, card art streaming and the measurement work. 2.0 now holds
> Core Set II, The Mandate, shared game state, Story Mode and Mobile, which
> is against the Large-release cadence rule above. **The owner confirmed 2.0
> on 2026-09-25 (D4)**: 2.0 is the largest update yet, posted on itch.io and
> advertised, so the phone experience ships with it. If 2.0 needs relief,
> Story Mode stays the separable piece. The text below is the 2026-08-24
> reasoning, kept as written.

**1.9 is the heaviest release here**: a set plus two full-scene UI passes.
Accessibility and Mobile are paired deliberately — both sweep every scene for
reflow and both touch the same layout code, so splitting them means two complete
sweeps of the same surface. If 1.9 has to shed weight, **move Mobile to 2.1**.
Accessibility cannot move; Story Mode is waiting on it.

**2.0 is second heaviest**: Core Set II, The Mandate, and Story Mode. If it needs
relief, Story Mode is the separable piece — nothing else depends on it.

## 1.7 in detail

The release that would open next.

- **Starborne**, 151 cards cut from the 200-card overplan, on Propagate
  (concretion locked 2026-08-25; see
  [the overplan](expansions/drafts/starborne-overplan.md)).
- **The optimizer sweep** — RAN 2026-08-27 and stopped by the owner during
  round 2 of 4 after rounds 0 and 1 converged; then RAN TO COMPLETION
  2026-08-31 to 2026-09-03 on the #317 pool (`--rounds 2`, max-rounds without
  convergence, filed in the roadmap 1.7.0 block and retained under
  `scripts/personas/decks/2026-08-31-metagame-*.json`). The
  collection-dilution ruling now has a finished sweep to proceed from.
- ~~**Draft's reserve-native design** — open decision carried from 1.6.~~
  **CLOSED 2026-08-25: it had already shipped during the 1.6 reserve
  migration.** The plan-1.6 entry was stale and was read as blocking work
  twice more after the fact; see plan-1.6.md's closure note. Verify against
  the code, not a plan list.
- **Cheap debts**, all small:
  - A converter legal-target detector. `convertAvatarReserveDecks` keeps a card
    if it is an eligible spell and never checks it has legal targets in the
    format, which shipped four blank cards into 100% of Anubis's games.
  - Release-page automation. `release.yml` sets no `body:`, so v1.6.2 and v1.6.3
    both took notes generated from PR titles alone. Deliberately not touched
    during a cut because it is an untested change to a tag-triggered workflow.
  - The multiplayer correction (below).
  - ~~Remove the vestigial `cosmetics.cardBack` / `cosmetics.playmat` fields.~~
    **DONE 2026-09-17 as the rider on save v35** (the anonymous-stats
    preference). The third trap below turned out to be a live bug, not only a
    trap: `beganAtCurrentVersion` is true only for a save AT the current
    version, so a save one version behind had every earlier one-way field
    re-seeded on upgrade. Measured on the shipped code, a v33 save arriving at
    v34 (the 1.6.4 update) lost its per-deck card back and playmat, its
    collection display pins and its deck-repair acknowledgement, and had both
    Darlings flags reset, which re-offered the one-time free Zhou Yu deck. v35
    replaces the guard with `arrivedAtVersion >= N`, N being the version that
    introduced each field, and a test walks a v34 save carrying all of them.
    What follows is the deferral note as written, kept for the record.
    **DEFERRED 2026-08-25 to the next save-version bump.** The two fields are
    worse than vestigial: they are UNREACHABLE. v33 moved style onto the deck
    and took the Profile picker with it, so nothing can write them and nothing
    reads them; `PackOpeningScene.resolveCardBackTexture` deliberately reads the
    active deck instead and says why. Only `owned` is still live.

    Removing them is a save schema change, and the invariant is that a schema
    change bumps `SaveData.version` with a real `migrate()` and a test. Paying a
    migration that touches every player's save to delete two frozen fields is a
    poor trade on its own, especially with v34 having landed on 2026-08-25; it
    is close to free as a rider on a bump that has to happen anyway.

    **It is therefore a RIDER, not a task.** The next save-version bump takes it,
    whichever release that falls in. The removal steps and the three traps
    (identical field names on the live per-deck fields, the hand-maintained
    version list in the re-walk guard, and that the guard re-walks a current
    save so seeding must key off `beganAtCurrentVersion`) are written on the
    type in `SaveManager.ts`, where whoever does the bump will be reading.

    The only cost actually being paid meanwhile was confusion, and the type now
    says plainly what these are. A stale comment on the LIVE per-deck fields,
    claiming they fall back to the account pick, was corrected at the same time:
    they do not, and the one deckless surface documents the opposite.
- **Save cards** ([plan-save-cards.md](plan-save-cards.md)) and **share replay
  codes** — same codec family, sensible to do together.

## The sweep measured a retired format (finding, 2026-08-25)

Found while sizing worker counts, before the sweep was launched.
`scripts/personas/craft.ts` was still measuring **classic** - the format retired
2026-08-10 and replaced game-wide by Warchest in 1.6. Three independent causes,
all in one harness:

- `referenceComposition` built its columns from `DeckList.cards`, the field
  commented `// 60 cardIds - classic`, rather than `reserveCards`/`landReserve`.
- The measure worker called `playOut` with no `format` and no `landReserves`,
  which is the branch that silently constructs a classic game.
- The crafted decks were 60-card classic lists with basics allocated inside
  them, which a Warchest game rejects outright.

This is the `runAvatarMatrix` failure repeating. The reserve migration
enumerated "all four balance-matrix harnesses"; the persona harness is a fifth
one that was never on that list, and `plan-1.6.md` even scheduled the sweep
"once the reserve field stabilizes" without anyone migrating it.

**Cost avoided:** ~37h of compute measuring a dead format, and the
collection-dilution ruling - which is deferred pending this sweep - would have
been decided on it.

The harness is now reserve-native: 40-card landless decks plus a ten-land
reserve built by the same `buildLandReserve` the reserve matrices use, persona
templates rescaled to `persona-v2.0.0`, and a hard refusal to measure without a
reserve rather than a silent classic fallback. **Retained pre-migration
artifacts are non-comparable** and `--check` now rejects them by name.

## Propagate's gap is COLOUR, not count (corrected 2026-08-25)

**The 2026-08-24 finding recorded here was wrong about the draft** and is
replaced. It claimed the Starborne draft had "essentially no generators" and
that its one mark-adding card was stretch-tagged. Parsing all 200 rows shows
**17 mark generators, 8 of them commons**, including a common enchantment that
marks every creature that arrives under your control. The draft's own Protect
First list already described one of them as a "common mark starter"; nobody
checked the table before the claim propagated into this document.

What IS true, and unchanged: the **live pool** is thin. Across all 1,079
collectible cards, 13 use `addCounters` and 10 mark only themselves. That
constrains cross-set play and Limited, not the set's internal design.

The real gap is distribution. Black has **zero** generators at any rarity and
blue has one flex-tagged rare, while green holds nine of seventeen. Half the
colour pie cannot turn the mechanic on.

**Resolved 2026-08-25:** green primary, red and white support, **blue copies and
moves marks without creating any**, and **black is the anti-mark colour** that
punishes, removes, or steals them. Black's exclusion becomes deliberate identity
and gives Propagate a natural predator, which also answers the mark-snowball
risk with a card type instead of a nerf.

**Seven of the seventeen generators are `flex`**, so enabler density is a cut
constraint, not a preference.

**Set size: 151** (`75 C / 45 R / 14 SR / 10 SSR / 7 UR`), on Duat's shipped
rarity mix. The overplan had been written against 120; the Small-set cadence
here wins. (The 2026-08-25 cut first targeted 150 with 6 UR; Eclipse-Red Queen
was spared, putting the UR share at 4.6%, the shipped-set median — the
overplan's cut-list header records the reasoning.)

## Feature placement

Every Road-to-2.0 feature, and where it lands.

| Feature | Status | Placement |
| --- | --- | --- |
| Expansions | Every set through The Brass Court (2.2) is shipped | 2.3 to 3.0, one each |
| Darling Mode | **Shipped 1.5.5** | — |
| Variant decks | **Shipped** (`SavedDeck.variantPins`) | — |
| Save codes | **Shipped** (`src/meta/SaveCode.ts`) | — |
| Save cards (PNG) | **Shipped 1.7** (codec `src/meta/SaveImage.ts` plus the Profile export/import UI) | — |
| Share replay codes | Spec'd, no code (once placed at 1.7) | 2.3, proposed |
| Accessibility / i18n | Partial (settings ship); approved 2026-09-25; localization RULED English only 2026-09-25 | 1.9 |
| Mobile rebuild | **Shipped 2.0** | — |
| itch.io launch | **DROPPED 2026-12-24** (owner); the build target was never made | — |
| Resume a duel | Shipped in 2.1.0 (`src/meta/savedDuel.ts`) | 2.1 |
| AI suggested decks | Shipped in 2.1.0 ([what shipped](plan-suggested-decks.md#what-shipped-in-21)) | 2.1 (owner, 2026-12-24) |
| Story Mode | **Act 1 and endless shipped 2.0, Act 2 shipped 2.2** ([plan](plan-story-mode.md)) | Act 3 in 2.4 (owner, 2026-12-24) |
| AI replay coaching | Spec'd, no code; needs suggested decks first | 2.3 (owner, 2026-12-24) |
| Cloud saves / accounts | **DROPPED 2026-12-24** (owner); no code was written. The [spec](plan-telemetry-and-accounts.md) stays as a record | — |
| Anonymous telemetry | **Shipped 1.8** (save v35, `playSignals`, the Worker, the first-run notice) | — |
| UGC / mods | Spec'd, no code | Not scheduled; parking it is proposed |
| Async PvP (challenge codes, AI pilot) | **First slice shipped 2.0** as Duel any Deck ([plan](plan-async-pvp.md)) | — |
| Animated art (a printing above Full Art) | Proposal 2026-10-02, no code ([plan](plan-animated-art.md)) | 2.4, not settled (owner: "First Animated Cards?") |
| Starting life above 20 | **Shipped 2.0** at 25 ([background below](#starting-life-a-20-direction)) | — |
| Multiplayer | **CANCELLED** | — |

**Cloud saves and accounts were dropped on 2026-12-24 (owner ruling).** They had been specced on 2026-08-28 and placed at 2.1, and no code was written. Nothing should be planned against them and no release slot is held. Players move a save between devices with the save code or the save card, both shipped. Anonymous play stats came out of the same investigation, shipped in 1.8 and are unaffected. The accounts half of [plan-telemetry-and-accounts.md](plan-telemetry-and-accounts.md) and [rollout-telemetry-and-accounts.md](rollout-telemetry-and-accounts.md) is kept as a design record only.

## Starting life: a 2.0 direction

Owner, 2026-09-29: raise the starting life total by 5 to 10 ("I also think we
should increase the health pool by 5-10"), aimed at 2.0 alongside Core Set II,
the return to the original sets: "If we are never getting to even playing 10
lands, a lot of our most expensive cards are never being played."

**The data behind it.** `state.turn` counts each player's turn, so a round is
two turns:

| Source | Games | Median turns | 90th percentile |
| --- | --- | --- | --- |
| First Dawn lab, Hard AI (2026-09-28/29) | 525k | 19 (about 10 rounds) | 31 |
| First Dawn lab, Medium AI | 108k | 17 | 30 |
| Duat balance pass, Hard (2026-08-20) | 20k | 17-18 | 27-29 |
| Duat balance pass, Easy | 20k | 16 | 22 |

- Each player gets about nine turns in a typical game. Even with a land every
  turn, the 8- and 9-cost cards come online only in the last turn or two, if
  at all.
- About 79% of the lab's games were over by round 12.
- The play stats record a game-length band, but no player duel reports have
  arrived since 1.8, so these are AI-vs-AI numbers only.

**Why 2.0 and not 1.9:**
- Every scorer rate that touches damage, reach, lifegain or paying life is
  measured at 20 life.
- So is every test floor and boss tune.
- First Dawn is costed at 20.
- 2.0 already reopens the original sets, so the change can land with one full
  re-measure instead of two.

**What it touches:**
- `RULES.startingLife`;
- the v4 scorer's life-related terms;
- every win-rate floor and boss tune;
- rules, glossary and tutorial copy that says 20;
- replays recorded under the old total;
- the Hard AI's time per game, which grows with game length;
- the board cap, since longer games fill boards more.

**Open: the number.**
- The board-cap study (2026-09-29) carries a 20 / 25 / 30 arm across a broad
  field of decks. It reports:
  - game length and how games end;
  - each archetype's win-rate shift;
  - the lands in play at the end, and how often cards of each cost get cast.
- It is 2.0 input and runs after 1.9 ships (owner, 2026-09-29).
- Nothing is built.

## Multiplayer is cancelled

Owner decision 2026-08-24. [plan-multiplayer.md](plan-multiplayer.md) is
retained as a design record and marked cancelled at its head; nothing should be
planned against it.

Async PvP ([plan-async-pvp.md](plan-async-pvp.md), a post-2.0 proposal of
2026-09-29) is consistent with this ruling: the opponent is a local Hard AI
playing a shared deck code, with no network, server or P2P connection.

The README promised LAN multiplayer in two places and has been corrected. That
mattered: a promise in shipped copy that will not be kept is the same failure
mode as the 1.6.1 migration claim, which a player found false in under a day.
