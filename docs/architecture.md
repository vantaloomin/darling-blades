<!-- source-of-truth: src/meta/SaveManager.ts, src/meta/cosmetics.ts, src/meta/Achievements.ts, src/scenes/DuelScene.ts, src/scenes/ProfileScene.ts, src/scenes/PackOpeningScene.ts, src/scenes/PreloadScene.ts, src/scenes/ArtLoaderScene.ts, src/art/artLoader.ts, src/art/artSource.ts, scripts/pack-art.ts, src/ui/artGate.ts, src/ui/CardFrameFactory.ts, src/ui/CardView.ts, docs/design-system.md · last-verified: 2026-09-28 -->
     If you change those files, update this doc or re-verify the date. -->

# Architecture

Darling Blades is layered so the game rules never depend on how the game looks.

```
        data ──────────────────┐
          │                    │
          ▼                    │
        engine  ───────────────┤
        ╱      ╲               │
      ai        meta           │
        ╲      ╱   ╲           │
       scenes / ui  audio ◄────┘
```

Read it top-down: `data` supplies card definitions; `engine` is the pure rules
core; `ai` and `meta` sit on top of the engine; `scenes`/`ui` (Phaser) and
`audio` (raw WebAudio, no Phaser) are the presentation layer that consumes
everything and renders/sounds.

## The iron rule: the engine is pure

Everything under `src/engine/` is **pure TypeScript with zero Phaser imports**.
The rules are a function of data:

> `(decklists, seed, action sequence) → identical GameState + event stream`

on every machine, every run. This is what makes replays, the AI's simulation,
and the determinism tests possible.

Concretely:

- **State is plain JSON.** `GameState` (`src/engine/types.ts`) holds only
  numbers, strings, arrays, and plain objects — no class instances, no
  functions, no `Map`/`Set` inside the state.
- **`structuredClone` is the whole cloning story.** `Game.clone()` is literally
  `Game.restore(structuredClone(this.st), this.db)` (`src/engine/Game.ts`).
  Because state is plain JSON, a structural clone is a perfect deep copy — no
  hand-written clone logic to drift out of sync.
- **Randomness lives in the state.** The PRNG is a 4-number
  xoshiro128** array stored at `state.rng` (`src/engine/rng.ts`), mutated in
  place. Cloning the state clones the RNG, so a cloned game replays identically.

### The network layer is scene-side only (`src/net`)

`src/net/` is the one impure directory that reaches the network, for the
anonymous play stats (spec in
[plan-telemetry-and-accounts.md](plan-telemetry-and-accounts.md)). The pure
half lives in `src/meta/playSignals.ts`: the field allowlist and the builders
that turn local state into bucketed digests. `src/net` only gates and sends
what those builders return, adding nothing. `eslint.config.js` fences
`**/net/*` off `engine/ai/data/meta`, exactly as it fences the presentation
layer, because the balance matrices and the metagame sweep walk duel
completion thousands of times and must never be able to emit. The only
importers are `src/gameBoot.ts` and `src/scenes/DuelScene.ts`, and a test pins
that list.

### The Forge: a second page on the same core (`src/power`, `src/forge`)

The Forge ([forge.md](forge.md)), the card designer at `/forge/`, is a second
Vite page built by its own config (`vite.forge.config.ts`) after the game's.
It reuses the production `CardView` to draw the card and scores it with
`src/power/scoreCore.ts`, the power scorer, which is headless like the engine
(the ESLint purity block covers `src/power/**`) and is also what the local
balance CLI runs. `src/forge/` splits the same way: its state, hint, store and
vocabulary modules are Phaser-free and DOM-free and are what the tests import;
`main.ts` and `scene.ts` are the browser side. The page shares the game's
origin, so it never touches browser storage (the game save lives there), and
its bundle swaps the save-reading `FXSupport` for a stub.

## The `Game` facade

`src/engine/Game.ts` is the only public entry point to the engine. Its contract
is **validate → apply → emit**:

```ts
submit(player, action): GameEvent[]   // throws if the action is illegal
```

- `validateAction` (`src/engine/actions.ts`) returns an error string or `null`;
  `submit` throws on any error before mutating anything.
- `apply` mutates `state` and pushes `GameEvent`s into a buffer.
- The buffer of events is returned to the caller (the scene, or the AI's
  simulation).

Other facade methods:

- `state` / `awaiting` — read-only accessors.
- `legalActions(player)` — the full legal action menu for a decision point.
- `viewFor(player)` — the **redacted** view (see below).
- `clone()` / `static restore(state, db)` — deep-copy / reconstruct a game from
  a bare state.
- `initialEvents` — events produced during construction. The legacy/default-off
  path includes the first-player roll and opening draws; opted-in normal duels
  initially emit only the coin winner, then emit both opening draws after the
  play/draw choice resolves.

**The `CardDb` is injected, not imported.** `Game`'s constructor takes
`{ decks, seed, db }`. The engine never imports `src/data/catalog.ts`; it only
ever reads the `db` it was handed. This is what lets tests inject a tiny pool —
`TEST_DB` in `tests/helpers.ts` is ~40 cards, and every engine test runs against
it. Production passes `CARD_DB` (282 cards — the 210-card `base` set plus the
69-card + 3-token Ragnarök expansion).

## The event stream

The event stream is the **only** thing the presentation layer animates from.
Events carry full information; redaction happens separately in `viewFor`, and
the presenter is responsible for not *displaying* hidden cards.

The full `GameEvent` union (`src/engine/events.ts`):

<!-- BEGIN GENERATED: GameEvent table (events from src/engine/events.ts · run: npm run gen-docs-tables · payload/meaning prose is hand-maintained) -->

| Event                   | Payload (besides `e`)                                     | Meaning                                                                                                                                                                                                               |
| ----------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `coinFlipped`           | `winner`                                                  | Opt-in play/draw choice (`playDrawChoice`): the seeded flip picked who chooses.                                                                                                                                       |
| `playDrawChosen`        | `player`, `play`                                          | The flip winner chose to play first (`play: true`) or draw first.                                                                                                                                                     |
| `firstPlayerChosen`     | `player`                                                  | The starting player is set (directly from the seeded flip, or after the play/draw choice resolves).                                                                                                                   |
| `turnBegan`             | `player`, `turn`                                          | A new turn started for `player`.                                                                                                                                                                                      |
| `stepChanged`           | `step`                                                    | The turn advanced to a new step.                                                                                                                                                                                      |
| `untapped`              | `iids`                                                    | These permanents untapped during the untap step.                                                                                                                                                                      |
| `drew`                  | `player`, `cardId`                                        | `player` drew a card (full info — presenter hides opponent's).                                                                                                                                                        |
| `mulliganTaken`         | `player`, `count`                                         | `player` mulliganed; `count` is their running mulligan total.                                                                                                                                                         |
| `handKept`              | `player`                                                  | `player` kept their opening hand.                                                                                                                                                                                     |
| `cardsBottomed`         | `player`, `count`                                         | `player` put `count` cards on the bottom (London mulligan). Also emitted with `count: 0` by `recall` as a UI resync nudge.                                                                                            |
| `landPlayed`            | `player`, `iid`, `cardId`                                 | A land entered under `player`.                                                                                                                                                                                        |
| `manaTapped`            | `player`, `iids`                                          | These sources tapped to pay for a spell.                                                                                                                                                                              |
| `darlingTaxPaidDown`    | `player`, `tax`                                           | (describe me)                                                                                                                                                                                                         |
| `darlingReturned`       | `player`, `cardId`, `tax`, `reason`                       | (describe me)                                                                                                                                                                                                         |
| `skimmed`               | `player`, `cardId`                                        | (describe me)                                                                                                                                                                                                         |
| `whispered`             | `player`, `cardId`                                        | A Whispers cast was announced from a fresh graveyard entry; emitted beside the cast event, for narration                                                                                                              |
| `spellCast`             | `sid`, `cardId`, `controller`, `targets`                  | A spell went on the stack.                                                                                                                                                                                            |
| `responseWindowOpened`  | `player`, `reopened?`                                     | A response window opened for `player`; `reopened: true` marks a revision-2 post-flush offer.                                                                                                                          |
| `spellResolved`         | `sid`                                                     | A stack item resolved.                                                                                                                                                                                                |
| `spellCountered`        | `sid`                                                     | A stack item was countered off the stack.                                                                                                                                                                             |
| `targetsFizzled`        | `sid`                                                     | Every target became illegal; the spell fizzled to the graveyard.                                                                                                                                                      |
| `permanentEntered`      | `perm`                                                    | A non-token permanent entered the battlefield.                                                                                                                                                                        |
| `hauntlinkFormed`       | `linkIid`, `hostIid`, `cardId`, `controller`              | (describe me)                                                                                                                                                                                                         |
| `hauntlinkBroken`       | `linkIid`, `hostIid`, `cardId`, `owner`                   | (describe me)                                                                                                                                                                                                         |
| `rigAttached`           | `rigIid`, `hostIid`, `cardId`, `controller`               | A rig was put on a creature, or moved to another (2.2).                                                                                                                                                               |
| `rigReleased`           | `rigIid`, `hostIid`, `cardId`, `controller`               | A worn rig is a creature again, because its wearer left or was itself put on another creature (2.2).                                                                                                                  |
| `promoted`              | `iid`, `cardId`, `fromIid`, `fromCardId`, `controller`    | A creature took the place of another (Promote). The old card did not die: it lies underneath.                                                                                                                         |
| `underReleased`         | `iid`, `cardId`, `owner`                                  | A card that lay under a Promoted creature went to its owner's graveyard as that creature left.                                                                                                                        |
| `downfallPaid`          | `iid`, `cardId`, `player`, `life`                         | A creature with Downfall died, so `player` loses `life`. The `lifeChanged` comes next.                                                                                                                                |
| `chapterAdvanced`       | `iid`, `cardId`, `chapter`                                | A Quest entered its next chapter (I on arrival, then one per controller dawn); its chapter ops follow.                                                                                                                |
| `awakened`              | `iid`, `cardId`                                           | A creature's Champion Awakening flipped on (one-way); its awakening stats/keywords now apply.                                                                                                                         |
| `attackersDeclared`     | `iids`                                                    | The active player declared these attackers.                                                                                                                                                                           |
| `blockersDeclared`      | `blocks`                                                  | The defender declared these blocker→attacker pairs.                                                                                                                                                                   |
| `combatDamage`          | `hits[{source, target, amount}]`, `firstStrike`           | A batch of simultaneous combat damage was computed.                                                                                                                                                                   |
| `damageMarked`          | `iid`, `amount`                                           | Damage was marked on a permanent.                                                                                                                                                                                     |
| `hunted`                | `hunter`, `prey`, `hunterDamage`, `preyDamage`            | A Hunt's exchange, emitted before its damage lands.                                                                                                                                                                   |
| `lifeChanged`           | `player`, `delta`, `now`                                  | A player's life total changed.                                                                                                                                                                                        |
| `died`                  | `iid`, `cardId`, `owner`                                  | A permanent left the battlefield to the graveyard.                                                                                                                                                                    |
| `recalled`              | `iid`, `cardId`, `owner`, `token?`                        | A permanent returned to its owner's hand (a token ceased to exist). Not a death: no dies trigger, and quests and telemetry do not count it                                                                            |
| `nineLivesReturned`     | `player`, `iid`, `cardId`                                 | A Nine Lives creature died markless and returned to the battlefield with its +1/+1 mark (telemetry counts these returns)                                                                                              |
| `discarded`             | `player`, `cardId`                                        | A card went from hand to graveyard.                                                                                                                                                                                   |
| `milled`                | `player`, `cardId`                                        | A card went from the top of a deck to the graveyard (the `grind` op).                                                                                                                                                 |
| `graveyardTriggerFired` | `cardId`, `owner`, `when`, `instanceId?`                  | A card's entersGraveyard ability fired as it was put into its owner's graveyard from any zone (dies, sacrifice, discard, mill, fizzle)                                                                                |
| `severed`               | `player`, `cardId`, `from`, `iid?`                        | A card was severed (removed from the game) from the battlefield, a graveyard, or a deck into `player`'s severed pile                                                                                                  |
| `preserved`             | `player`, `cardId`                                        | A Preserve activation severed the card from the graveyard and created its token copy (disambiguates from severGrave for telemetry)                                                                                    |
| `activated`             | `player`, `iid`, `cardId`, `abilityIndex?`, `marksSpent?` | A tap-cost ability (Duty) was used (`abilityIndex` names which Duty on a multi-Duty card; omitted means the first): the source permanent tapped and its ops ran off-stack; emitted before the ops, after `manaTapped` |
| `manaActivated`         | `player`, `iid`, `cardId`, `abilityIndex`, `times`        | A repeatable mana ability (A1.5) was used `times` times as one action: no tap, off-stack, at Charm speed; emitted after `manaTapped` and before the ops' events (one set per activation)                              |
| `foresaw`               | `player`, `kept`, `bottomed`                              | A foresee resolved: cardIds left on top / sent to the bottom (full info; the presenter redacts the opponent's).                                                                                                       |
| `triggerFired`          | `iid`, `when`                                             | A permanent's triggered ability fired.                                                                                                                                                                                |
| `triggerFizzled`        | `iid`                                                     | A queued targeted trigger had no legal target when its decision drained; no effect ran.                                                                                                                               |
| `effectApplied`         | `op`, `detail?`                                           | One `EffectOp` executed (op name for logging).                                                                                                                                                                        |
| `tokenCreated`          | `perm`                                                    | A token permanent entered.                                                                                                                                                                                            |
| `overcharged`           | `player`, `iid`, `cardId`, `tokenCardId`, `total`         | A token refused at the creature cap gave `iid`, a same-name token `player` controls, one Overcharge (+1/+1, not a Mark) instead; `total` is its count now; nothing entered (1.9 A1.7)                                 |
| `tokenRefused`          | `player`, `tokenCardId`                                   | A token was refused at the creature cap with no same-name token eligible for an Overcharge; nothing entered and no state changed (1.9 A1.7).                                                                          |
| `pearlSold`             | `player`, `tokenCardId`, `life`                           | A Pearl its player already controls was sold for `life` instead of entering; the life gain follows as its own `lifeChanged` (2.1).                                                                                    |
| `mandateChanged`        | `from`, `to`, `reason`                                    | The Mandate changed hands (2.0): `reason` is `effect` for a claim effect, `combat` for combat damage to its holder. `from` is null while it was unclaimed.                                                            |
| `mandateDraw`           | `player`                                                  | The Mandate's holder is about to take its dawn draw (2.0); the `drew` follows, before any dawn trigger. The duel names that draw in its history.                                                                      |
| `positionNote`          | `note`                                                    | Debug/log line only — never load-bearing.                                                                                                                                                                             |
| `gameEnded`             | `winner`, `reason`                                        | The game ended (`reason`: `life`/`deck`/`concede`/`turnLimit`).                                                                                                                                                       |

<!-- END GENERATED -->

### Replay discipline and rules revisions

`ReplayLog.v` selects observable engine behavior as well as validating the log
shape. New v16 logs (1.9) run under current rules revision 4, as do versions
11 through 15; versions 8 through 10 run under revision 3, version 7 under
revision 2 with the former Hauntlink cast mode, and version 6 under revision 1
with the classic single-window path. From v15 an action names a graveyard card
by its instance id as well as its position; an older log names the position
only, and `Game.submit` binds it to the card there when the action is
submitted. That is the card the recorded game chose except where 1.8.0 read a
shifted position (a Retell cast whose target sat above its own source, or a
response that moved the graveyard before the spell resolved): there the
replay returns the card the position named at submission. 1.8.0 logs are
refused anyway, since the 1.8.1 card-text changes moved the card-data stamp.
1.8.5 changed card data only, so the log version stayed 15. Its 90 card
changes moved the stamp again, and 1.8.1 logs are refused under it: the stamp,
not a version bump, is what retires a replay when cards change. v16 (1.9)
marks an ungated engine fix: a Foresee that finds an empty deck when it is
offered still resolves the ops after it, where earlier builds dropped them
(rules.md, Foresee). An older log still replays identically except through
such a Foresee. Until 1.9's first card-data change moves the stamp, a 1.8.5
log is still accepted and would replay differently only on that path; the
1.9.0 release carries card changes (R13, First Dawn), so no pre-1.9 log
reaches it on a release build. No client code replays a log today:
`ProfileScene` reads `canReplay` for its badge only.
A current-version log containing the explicit legacy
Hauntlink cast marker selects revision 2 as well. These paths are preserved
behind `GameConfig.rulesRev`; legacy `GameState` JSON omits both `rulesRev` and
revision-2 episode bookkeeping. A gated behavior change may keep an older
replay version executable only while its complete old path remains intact.
An ungated observable change bumps `REPLAY_LOG_VERSION`. Older versions stay
executable only where their recorded games replay the same, or where the
card-data stamp already refuses every log the change could affect (G6 in
1.8.1, the Foresee fix in 1.9). Database-stamp drift always fails closed.

## Hidden information: `viewFor` redaction

AIs — at *every* difficulty — receive only a `PlayerView` from
`viewFor(state, player)` (`src/engine/view.ts`), never the raw `GameState`.
Redaction:

- **Your own hand** is exact (`SelfView.hand`), but **your deck becomes a
  count** (`deckCount`) — you know your decklist, not its draw order.
- **The opponent's hand and deck become counts** (`OpponentView.handCount`,
  `deckCount`).
- **Battlefield, stack, combat, and both graveyards are public** and cloned into
  the view (`structuredClone`), so an AI can mutate its view freely. Public
  cards keep their physical identity: permanents and stack items carry
  `instanceId`, and each graveyard's identities are listed index-aligned in
  `graveyardInstances` (always, since 1.8.1), which is what lets graveyard
  targets and determinized simulations name the same card the real game does.

This is the single choke point for hidden information: if it's not in the view,
no AI can see it.

## The decision-state machine: `Awaiting`

At any moment the engine is waiting on exactly one decision, encoded in
`state.awaiting` (`Awaiting` in `src/engine/types.ts`). Each variant names the
player who must act and the kind of choice:

| `Awaiting.kind`       | Extra fields         | The player must…                                        |
| --------------------- | -------------------- | ------------------------------------------------------- |
| `choosePlayDraw`      | —                    | choose to play first or draw first.                    |
| `mulligan`            | —                    | keep or mulligan the opening hand.                      |
| `bottomCards`         | `count`              | put `count` cards on the bottom (London mulligan).      |
| `foresee`             | `cards`              | decide which of the revealed cards to put on the bottom. |
| `chooseTarget`        | `sourceIid`, `abilityIndex`, `targets`, optional `decision` | choose a target or a permanent to sacrifice. |
| `main`                | —                    | act in Morning or Afternoon (which one is in `state.step`). |
| `declareAttackers`    | —                    | pick an attacker set (`[]` skips combat).               |
| `declareBlockers`     | —                    | assign blockers.                                        |
| `respond`             | `over` (spell/attackers/blockers) | respond to the named item or pass.        |
| `endStepWindow`       | —                    | cast an instant at Sunset, or pass.                      |
| `hauntlinkWindow`     | `over` (trigger/combat damage) | link a Haunt or pass.                       |
| `discardToHandSize`   | `count`, optional `decision` | discard the required cards.                  |
| `gameOver`            | —                    | nothing — the game is over (no `player` field).         |

`legalActions` reads `awaiting` and enumerates exactly the actions valid for that
decision; `validateAction` cross-checks any submitted action against it.

## Scene map

Scenes are registered in `src/gameBoot.ts` and flow:

```
Boot → Preload → MainMenu → { Gauntlet→Duel, Duel, Shop→PackOpening, Collection, DeckBuilder, Limited→Duel, Achievements, Showcase }
                 └ ArtLoader (launched, runs beside every scene for the session)
```

- **Boot** (`BootScene.ts`) — registers the WebGL post-FX pipeline, then jumps
  to Preload.
- **Preload** (`PreloadScene.ts`) — **phase A of a two-phase load (1.8)**: only
  what the menu needs. Scene backdrops, premium hero portraits, coin-flip
  faces, webfonts, the shared texture bakes (frames, mana pips, FX, the
  `art-loading` stand-in) and the placeholder art atlas. It then *launches*
  ArtLoader and starts MainMenu.
- **ArtLoader** (`ArtLoaderScene.ts`, key `ArtLoader`) — **phase B**: the 1,537
  manifest card images (216 MiB), streamed in 48-file batches beside whatever
  scene is on screen. Preload used to queue all of them itself, which put 16 s
  between the splash and a menu that draws no card art (measured 2026-09-21,
  production build, local disk). The scene is a thin shell over
  `src/art/artLoader.ts`, which owns the load order (tutorial decks → starter
  decks → avatar portraits → this save's decks → the rest of the manifest →
  styled basic-land files), a front queue, and the module API
  (`isArtLoaded` / `ensureArt` / `artProgress` / `requestArt`, plus the
  `art-file` / `art-progress` / `art-complete` events on `game.events`).
  A scene that draws card art wraps its `create()` body in
  `gateOnArt(scene, ids, build)` (`src/ui/artGate.ts`): the ids jump the queue,
  the boot loading label shows while they arrive, and the build runs
  synchronously once they are in — which is every case after the session has
  finished loading. A gate covers only what that scene actually draws, so the
  Shop waits on its deck-grid faces and each deck preview waits on its own
  list; something that opens OVER a built scene (a modal) uses `awaitArt`
  instead — the same wait without the full-screen overlay, drawing the loading
  line in its own chrome. `ArtResolver.getArt` returns the neutral
  `art-loading` texture for a file that is still queued, as a backstop, never
  as the mechanism.

  **Where the bytes come from (1.9, lane D).** `src/art/artSource.ts` is the
  seam the coming art store reads through
  ([plan-art-streaming.md](plan-art-streaming.md) section 5). The *loose*
  source fetches `assets/art/cards/<key>.webp` (or `cards-half/`); the *packs*
  source reads a card with one HTTP range request out of a content-hashed pack,
  one per set per tier (`assets/art/packs/<tier>-<set>.<hash>.webp`), whose
  offsets come from `src/data/art-packs.json`, generated by
  `scripts/pack-art.ts` and bundled. When a host answers badly the packs source
  falls back without the caller knowing: a 200 or a compressed answer puts that
  pack in whole-pack mode (download once, slice), a 404 reads the loose file,
  and only a network error, 5xx or timeout comes back as `transient` for the
  store's retry. The `__ART_SOURCE__` define picks the source: `'packs'` for a
  web production build, `'loose'` for dev, tests and the desktop app (Tauri
  ignores `Range`, see [desktop-build.md](desktop-build.md)). Until the store
  lands (S3, behind a flag), nothing in the game reads the source, and the
  ArtLoader stream above still loads loose files.
- **MainMenu** (`MainMenuScene.ts`) — the menu + starter picker.
- **Gauntlet** (`GauntletScene.ts`) — the Avatar Gauntlet ladder, reached from
  the MainMenu "Avatar Gauntlet" item; shows the ten rungs and launches
  gauntlet duels.
- **Limited** (`LimitedScene.ts`, `LimitedDraftScene.ts`,
  `LimitedDeckBuilderScene.ts`) — Bot Draft run setup, pack picking, 40-card
  limited deck building, then launch into Duel with deck overrides. Legacy
  Sealed history and records remain inert in old saves; an active legacy Sealed
  run is discarded safely at load.
- **Duel / Shop / PackOpening / Collection / DeckBuilder / Achievements / Showcase** — the
  remaining feature scenes.

**Scene-data passing** uses Phaser's `scene.start(name, data)`:

- **Duel's full init contract** is
  `{ difficulty?, opponentId?, gauntletRung?, deckOverride?, opponentDeckOverride?, limitedMatch? }`
  (`DuelScene.create`).
  MainMenu's Practice items pass just `{ difficulty }`; the Gauntlet passes
  `{ opponentId, gauntletRung }`, and an `opponentId` puts the duel in gauntlet
  mode — the avatar's themed deck, brain difficulty, and personality override
  any `difficulty` passed. After a gauntlet win, "next rung" restarts the Duel
  scene in place with the next avatar
  (`scene.restart({ opponentId, gauntletRung })`) instead of routing back
  through the menu. Limited uses the override fields plus `limitedMatch` so
  match results route back to the active Limited run instead of normal constructed
  rewards.
- Shop → PackOpening passes the `PackResult` (the rolled cards) directly, so
  the opening scene animates a reveal without re-rolling.

## UI and visual-system boundary

Application chrome is built on the Phaser-free tokens in `src/ui/theme.ts`
and the shared Phaser factories in `src/ui/themeWidgets.ts`. Scenes compose
those primitives for buttons, panels, modals, navigation, currency, and
paging; card materials, mana identity, board geometry, and FX remain reusable
specialist systems in their owning UI modules. The full visual language,
component rules, interaction floors, and exception policy live in
[docs/design-system.md](design-system.md). The audited gaps, dependencies,
file ownership, and implementation waves are maintained in
[docs/plan-design-system-alignment.md](plan-design-system-alignment.md).

This split is deliberate: tests can inspect the token contract without
importing Phaser, while renderer-dependent factories stay in `src/ui`. It is
the UI equivalent of the engine/render boundary, not permission for scenes to
reimplement generic chrome locally.

## Anatomy of one turn in `DuelScene`

`src/scenes/DuelScene.ts` is a thin controller over the engine. The loop for a
single human action:

1. **Input → Action.** A click handler (`onHandClick`, `onBattlefieldClick`,
   `onButton`) builds a concrete `Action`. Targeted spells enter a "pending
   cast" state (`pendingCasts`) and wait for the player to click a target.
2. **Submit.** `act(action)` calls `this.duel.submit(HUMAN, action)`, which
   returns the event batch.
3. **Narrate the batch.** `processEvents(events)` walks the events (via
   `narrateEvent`) to spawn floating damage/life numbers and log lines — it does
   *not* rebuild the board from events. A batch that lands combat damage is
   instead **choreographed** (see *Sequenced combat* below) at `animations:
   'full'`; every other batch narrates instantly.
4. **Declarative re-render.** `sync()` reads the *current* `GameState` and
   reconciles the whole board: it diffs battlefield `iid`s against the live
   `BoardCardView` tile map (adding/removing/tweening), rebuilds the land
   stacks, the available-mana pips, the hand, the HUD, targeting arrows, and
   any overlay. Rendering is a pure function of state; events only drive the
   transient floats.
5. **Hand off to the AI.** The post-batch tail (`sync` + `maybeRunAI` +
   `maybeAutoSkip` + `endTurnTick`) runs through one `afterEvents()` seam so a
   playing combat sequence can defer it. `maybeRunAI()` schedules a delayed
   call; when the AI is to act it calls `ai.chooseAction(viewFor(AI),
   legalActions(AI))`, submits, and repeats the narrate + sync cycle.

**Sequenced combat.** The engine resolves all combat damage in one atomic step
and emits it as a single `combatDamage` batch (all hits at once). To let the
player watch attackers strike the defenders one at a time, a pure planner
(`src/ui/combatSequence.ts` `planCombat`) orders the hits per attacker, and
`playCombatSequence` plays each step (lunge + themed strike + damage float) on a
stagger while **deferring** `afterEvents()` (the sync + AI/auto-skip/end-turn
follow-ups) until the last strike lands — so the pre-combat board stays up and a
combat-lethal game-end shows only once the dust settles. `animatingCombat` gates
the act loop meanwhile. The engine is untouched; reduced/off motion keeps the
instant all-at-once path.

The split — *events animate the deltas, state renders the board* — keeps the UI
from ever desyncing from the engine.

### The duel board: the mirrored "Immersive Fan" stage (2026-07-04 wireframe 1a; top half mirrored 2026-07-09, Wave 1.5a; polished Wave 1.5c)

The board follows the user-picked **wireframe 1a "Immersive Fan"** (Arena-pole,
casual density — the stage backdrop shows through around two inset zone
plates), with the top half rebuilt as a **point-mirror of the player's half**
in the UI-refresh Wave 1.5a (plan-ui-ux-refresh.md). Layout regions (the
`LAYOUT` const in `DuelScene.ts`, 1280×720 design res):

- **Top stage (mirrored)**: the old thin opponent strip is gone. The
  opponent's **`CommanderPortrait`** (same 200×180 as yours, the
  `edge: 'top'` variant descending from the screen's top edge) sits
  top-right at (1056,8) with their **targetable life disc** snapped
  badge-style onto the portrait's board-facing bottom-left corner (1056,188);
  their deck/grave **`PileView`** piles sit top-left; their hidden-hand
  **card-back ×N** row is top-center at (640,24). Their land row and
  left-aligned mana pips sit on y 78, inside the raised opponent plate. The
  **turn banner** drops in top-center at y 74 instead of over midfield.
- **Two zone plates** (inset rounded rects): both stop at x 1046 to leave a
  right sidebar. The opponent plate is (108,40)-(1046,306); the player plate is
  (108,312)-(1046,532). Both creature rows center on x 577 with 860 px usable
  width, so tiles span 147..1007 at full load-bearing width. Your lands remain
  left-aligned from x 210 on y 484; your available-mana pips right-align to
  end at x 1014. The **skip toast and the stack readout** float in the gap
  between the plates.
- **Left rail** (outside the mat): only the Undo chip at (52,410). Decision
  hints come from the smart button and tutorial CoachMark; log lines live
  only in the History slide-out.
- **Phase track** (right sidebar): the non-interactive turn pill (`T6`) sits
  atop the column at (1113,322) — all turn info in one spot — above a
  display-only vertical DAWN · MORNING · COMBAT · AFTERNOON · SUNSET list at
  x 1113, with rows starting y 356 on a 34 px
  rhythm (ending y 492). The current step rides a highlighted pill
  (gold-stroked on your turn, muted on the opponent's) that cycles as steps
  advance; the step→row mapping is the pure, tested `src/ui/phaseTrack.ts`.
- **Bottom stage**: the **`CommanderPortrait`** (bottom-left, rising from the
  screen edge) shows your deck's **face card** — derived by the pure
  `faceCardFor` (`src/meta/deckFace.ts`: legendary creatures first, then copy
  count / rarity / mana value / name) — with your deck's name on its plate and
  your **targetable life badge** pinned inside the portrait's board-facing
  upper-right corner (the foe's sits in its portrait's lower-left corner, on
  top of the name plate; `DUEL_LAYOUT.myLife` / `oppLife`); both portraits **react** to
  their owner's plays (cast glow) and pain (damage flinch), pure decoration.
  Center: the **arced hand fan** (pure math in `src/ui/handFan.ts`). Right:
  the **circular smart button** above the **⏭ End turn** chip (the 1a "PASS"
  circle — an `Arc` carries the input so relabeling the separate label Text
  can never hit the Text hit-area trap), your deck/grave piles, and the Menu
  button whose pause panel houses Resume, quick toggles, the matchup subtitle,
  and Concede.
  There is **no HUD auto-skip control** — auto-skip is a settings/pause-menu
  toggle (fresh saves default it **off**; pre-existing saves keep their
  stored value).

Seven dedicated ui components carry the board:

- **`BoardCardView`** (`src/ui/BoardCardView.ts`) — a compact 132×146
  battlefield tile whose **art fills the whole tile** (a near-square 124×138
  window inset by a 4px frame margin, cover-cropped with a slight upward bias)
  with the readouts **overlaid** on it: a translucent **name-scrim band + name
  text**, and an **effective-P/T badge in the bottom-right corner**
  (creatures only). The P/T badge is color-coded by state (damaged /
  buffed / weakened / normal, fed from `getEffectiveStats`); a `✦N` badge marks
  attached auras (top-left corner); 90° tap rotation and highlight states mirror
  the old full-card tint predicates (legal target, selected/declared attacker,
  blocker, eligible). A **summoning-sick** creature (entered this turn, no
  haste — the engine's `isSummoningSick` is the source of truth) gets a
  moonlight-swirl badge in the art's top-right corner and a slight art fade
  (`setSummoningSick`), so a glance shows which creatures can't attack yet; the
  fade rides the art's own alpha, independent of the container-alpha enter/exit
  tweens and the highlight tint. Every non-land permanent that isn't an attached aura gets a tile —
  creatures in the main rows (depth 5), non-creature artifacts/enchantments in
  a 0.55-scale band row per player (depth 4) sharing the outer plate band with
  that side's mana strip. Deliberately NOT a `CardView`: rules text is
  unreadable at tile size; the full card is one hover or right-click away.
- **Lands have no board tiles** (2026-07-10 board feedback; the old
  `LandStackView` per-type stacks are deleted): each side's clickable mana-pip
  strip at the old land anchor is the lands readout — tapping it opens a
  `ZoneContentsModal` breakdown of that player's battlefield lands by type
  with an untapped count in the title (public info, both sides clickable).
  Per-basic saved-deck land styles render only for the human side; opponents
  and replay playback always use default land art.
- **`ZoneContentsModal`** (`src/ui/ZoneContentsModal.ts`) — reusable
  zone-contents grid on `modalShell` (cached thumbs, ×N badges, shared pager);
  serves both graveyards, YOUR deck (aggregated + sorted lands → mana value →
  color, never draw order — the foe's deck is never clickable), the lands
  breakdown, and the future exile zone.
- **`CommanderPortrait`** (`src/ui/CommanderPortrait.ts`) — the 1a "waifu on
  stage": a rounded-top frame with cover-cropped, face-biased card art behind a
  world-space geometry mask (the panel is pinned; the in-code comment documents
  the move-invalidates-mask limitation), a name plate, and two idempotent
  fire-and-forget reactions (`reactDamage` shake+flash, `reactCast` glow) that
  tolerate `tweens.timeScale = 20` and rapid re-triggering.
- **`PileView`** (`src/ui/PileView.ts`) — icon pile indicators (baked
  canvas icons from `src/ui/pileIcons.ts`: hand / tombstone / card-back /
  exile + count badge); `setCount` is cheap to call every sync, and an
  opt-in `onTap` (Zone-child input) powers the clickable graveyards/deck.
  Hidden exile slots on both columns sit behind `EXILE_ENABLED`.
- **`CardZoomPreview`** (`src/ui/CardZoomPreview.ts`) — reusable hover-zoom:
  dwelling on any card for 400 ms (or instantly while **Z** is held) shows an
  enlarged `CardView` docked to the screen side away from the pointer, at
  depth 105 — above the pick overlays (depth 100), so hover-reading works
  during mulligan/discard decisions, and below the inspect modal (110). Hosts
  suppress it while their own modals are open.
- **`HistoryPanel`** (`src/ui/HistoryPanel.ts`) — a right-edge move-history
  slide-out: a vertical "History" tab (plain interactive Text, inflated hit
  area — never `setInteractive` on the scaled container) toggles a translucent
  log panel (depth 70) in/out. `DuelScene.log()` mirrors every feed line into
  `push()` (newest first, last ~14). The tab joins `overlayGuardTargets()` so
  modal decisions deaden it.
- **`CombatFx`** (`src/ui/CombatFx.ts`) — the attack-animation renderer, driven
  off the event stream: `lunge()` on `attackersDeclared` (each attacker tile
  jabs toward the enemy side) and `strike()` on `combatDamage` (a themed impact
  flourish from source to target). At `animations: 'full'` the `combatDamage`
  batch is sequenced attacker-by-attacker (`src/ui/combatSequence.ts` +
  `playCombatSequence`); reduced/off fires them all at once. The theme is
  the attacking card's **attack archetype** — one of 12 (slash/cleave/pierce/
  arcane/fire/frost/shadow/venom/claw/radiance/aerial/impact) resolved by the
  pure `attackFxFor` (`src/data/attackFx.ts`, explicit per-creature map +
  keyword/subtype/color fallback), hue-tinted by card color. Every effect draws
  its core motion with a short-lived `Graphics` + tweens that self-dispose
  (guarding `.active`); particle bursts are optional enrichment gated on
  `fxPolicy(scene).particleScale` (0 → graphics-only). "Tasteful & quick"
  (~300–450 ms), pure decoration — never drives game logic.

**Input conventions.** Right-click on any card — hand, battlefield tile, or
land stack — opens the full inspect modal instantly (a live `CardView` with
full FX); right-click also cancels a pending targeted cast. Inspect-open keys
off the **initiating button** of the press (`p.button === 2` on `pointerdown`),
never the live `rightButtonDown()` bitmask (true for a chorded left press);
conversely every `pointerup` handler gates on `rightButtonReleased()` so the
release of a right-click never fires a left-click action (concede, the seam
button, closing the inspect it just opened). The browser context menu is
disabled **once per game lifetime** via a module flag — `disableContextMenu()`
adds an undeduped DOM listener and DuelScene restarts per gauntlet rung.

**The hand** is an **arced fan** (`fanLayout` in `src/ui/handFan.ts`, a pure
unit-tested module): spacing shrinks to fit the span first, and only when
cards would overlap past readability does the card scale drop (0.46 → 0.4 —
kept small so the fan's top edge clears the player land row rather than
burying it); on top of that flat-row math each card tilts up to ±10° and edge
cards drop parabolically below the center baseline (they may slightly overhang
the screen bottom — the 1a rising-fan look). The fan span widens on touch
(760 → 900) to keep adjacent tap-target centers ≥90px through 9-card hands.
The hand is **auto-organized** for readability — lands first, then ascending
mana value, then like colors clustered (WUBRG) — by the pure, unit-tested
`handDisplayOrder` (`src/ui/handSort.ts`). That function returns a *display*
permutation of hand slots only: the engine's hand array (and the `handIndex`
every click, cast, and pick addresses) is never reordered, so `syncHand`
carries both a visual `pos` and the true `handIdx`, and organizing is purely
cosmetic and determinism-safe. The mulligan / bottom-cards / discard pick
overlay (`buildPickOverlay`) shares the same ordering, and its `discardPicks`
still store true hand indices.
Hovering **straightens** the card upright, lifts and enlarges it; a gold dot
above a card means "castable right now", driven by the same engine
`legalActions` that will handle the click. Above the smart button, per-color
**WUBRG mana pips** show how many of your untapped sources can produce each
color (engine `manaSources` — public info, which is why the opponent's strip
carries the same row for their lands).

## The meta layer

`src/meta/` is Phaser-free so it can be unit-tested headless and reused
anywhere:

- **`Services`** (`services.ts`) — a plain module singleton wiring the meta
  layer. Scenes `import { Services }` directly rather than routing through a
  Phaser registry or event bus. It holds a single `SaveManager`. Tests construct
  their own `SaveManager` with a fake storage instead.
- **`SaveManager`** (`SaveManager.ts`) — one versioned JSON blob
  (`SaveData`, `version: 38`) in `localStorage` under the key `darlingblades.save.v1`.
  The key is a storage slot name, not the schema version — the version lives
  inside the blob, and the key deliberately never changes so older builds and
  newer builds read the same slot (the legacy `waifutcg.save.v1` key is still
  read once for save migration — see `src/meta/SaveManager.ts`). Writes are debounced (`touch()` → 250 ms →
  `flush()`). A missing save starts fresh. If the save was written by a newer
  build or access fails, startup stops and the manager refuses all writes.
  Unreadable saves can start fresh only after the original text is written
  to `darlingblades.save.unreadable` and read back unchanged. If that fails,
  the original stays in place and the player can download it or retry.
  Local loads and imported codes share `migrate()` and the structural check
  in `hasCompleteSaveShape()`. Imports that fail leave the current save
  untouched. Supported versions migrate
  **stepwise** so a v1 save walks the whole chain: v1 → v2 (gold / collection /
  decks / stats / settings preserved, `gauntlet` defaults spread in), then
  v2 → v3 (grows `settings.musicOn`, defaulting on), then v3 → v4 (seeds
  `collectionVariants` — every pre-variant copy becomes the plain `white|none`
  variant — and rebuilds `settings` as
  `{ volume, sfxOn, musicOn, animations, renderScale, autoSkip }`, dropping the
  dead `animSpeed` field), then v4 → v5 (coerces the removed
  `renderScale: 'auto'` — and any out-of-range value — to the hard-coded
  1080p default; explicit 720p/1080p/1440p choices pass through), then
  v5 → v6 (adds `heroCardId`, and seeds any in-progress gauntlet run a
  deterministic `seed`), then v6 → v7 (adds `settings.confirmDestructive`,
  default on), then v7 → v8 (adds `settings.keywordReminders`, default on),
  then v8 → v9 (adds the premium `heroPortraitId`, default `null`), then
  v9 → v10 (adds `tutorialDone`, deriving veteran saves from win/loss history),
  then v10 → v11 (adds `achievements: { unlocked, claimed }`), then v11 → v12
  (adds `gauntlet.clearStyles` counters for mono-/dual-color tower clears), then
  v12 → v13 (adds `daily` quests, rerolls, and win streaks), then v13 → v14
  (adds Limited active run/history/best records), then v14 → v15 (normalizes
  saved decks with a nullable per-deck `heroCardId` for deck-specific hero art),
  then v15 → v22 (draft persona, Premium Draft, replay, Full Art, tower-roster,
  and land-style fields), v22 → v23 (reserve formats and positional variant
  pins), v23 → v24 (empty-block confirmation), v24 → v25 (Warchest rename and
  collection display pins), v25 → v26 (external Darlings plus tutorial/claim
  state), and v26 → v27 (`deckRepairNoticeAck`, a canonical flagged-deck-id
  acknowledgement snapshot), v27 -> v28 retires classic into Warchest, and
  v28 -> v29 adds Limited Warchest assignments, v29 -> v30 adds the
  `settings.instantCast` preference, v30 -> v31 adds Trophy Hall pins, and
  v31 -> v32 adds account cosmetics. Steps v32 through v37 move styles to
  individual decks, add land confirmation, stats and accessibility settings,
  and update the Premium Draft note and Hooves and Fire grant. Step v37 to
  v38 adds open duels, Story Mode and sound style, v38 -> v39 counts
  Practice's Expert and Master wins and losses apart from Hard, and v39 -> v40
  gives the music its own level and adds `firstWinPack`. v40 -> v41 adds
  `deckWins` (wins by Darling and by set), Act 2 clears by heroine, owned
  card back finishes and each deck's `cardBackFinish`. v41 -> v42 gives owners
  of the four shop decks changed in 2.2 the cards those decks gained. Decks
  with rules or
  ownership problems and their `activeDeckId` stay available for the Deck
  Builder repair flow. Tests inject a plain storage object.
- **Saved duel** (`savedDuel.ts`): the one unfinished duel, in its own
  `localStorage` slot, `darlingblades.duel.v1`, so it never touches the save
  schema and never travels in a save code. The record holds the launch data, the
  deck the player brought, the action log (the `Replay.ts` shape), the AI's RNG
  streams (`AIPlayer.rngStates`) and a digest of the state, and is written after
  every action. Resuming replays the log into a fresh `Game` and compares the
  digest. A record that no longer rebuilds the same state, after a card or rules
  change, is called off with no loss (`SavedDuelSlot.openSession`), so an update
  never needs to migrate one. A run duel marked `openDuel` in the save with no
  usable slot (storage refused, or an older build) still counts as a loss, as it
  did in 2.0. Every scene that starts a duel goes through `startDuel`
  (`src/ui/startDuel.ts`), which asks about a saved one first; giving that up is
  a loss in the Gauntlet, Draft and Story. Any new randomness an AI brain keeps
  between decisions has to join `rngStates`, or a resumed opponent plays
  differently.
- **First-win pack** (`firstWinPack.ts`): `recordWin` is the one place a win is
  counted, so the first one in any mode unlocks a free Base Set pack that the Shop
  opens once.
- **Economy functions** (`Economy.ts`) — `applyMatchResult`, `spendGold`,
  `todayString`; all constants come from `ECONOMY` in `src/config/rules.ts`.
  Gauntlet completions can optionally record the completed deck's color style
  for themed achievements.
- **Daily quests** (`Quests.ts`) — a pure 25-objective bank, deterministic
  `rollDailyQuestIds(day)` selection, `applyDailyQuestProgress(save, db, events,
  today)` event folds, per-quest claim/reroll helpers, and `recordDailyWin()` for
  the first-win-only streak bonus. `DuelScene.processEvents()` forwards public
  `GameEvent[]` batches for progress; the result path records streaks only when
  the human wins. `MainMenuScene` renders the Daily Blades panel.
- **Deck codes** (`DeckCode.ts`) — a pure versioned deck codec for exact-order
  export/import. Since 1.9 it writes `DBD3-...`: a format header, then a
  Darlings deck's Darling and a Standard or Darlings deck's Warchest Reserves,
  then the list, so a shared code rebuilds the whole deck. It still reads
  `DBD2-...` and `DBD1-...` codes, which carry only a list (golden fixtures for
  every shape in `tests/meta/deckCode.test.ts`). `DeckBuilderScene` owns the
  styled copy/paste UI; `planDeckCodeImport` (`src/ui/deckBuilderHelpers.ts`)
  decides what an import writes and reports what the open format's
  validators find wrong with it. Those findings never refuse the import (cards
  the player does not own, say): the deck arrives unplayable, saves and edits
  like any other, and stays out of duels until repaired. A list-only code fills the open deck's list and keeps its format,
  Darling and Warchest; a full code replaces all four as unsaved edits. Import
  asks first when the open deck has unsaved changes.
- **`variants`** (`variants.ts`) — the multi-axis drop system: `FrameStyle` /
  `HoloFinish` / `CardVariant` (`variantKey` = `frame|holo`), the specialness
  ranking (frame primary, holo tiebreak), and the seeded cumulative-weight
  rolls (`rollTier` / `rollFrame` / `rollHolo`) over the `DROPS` tables in
  `src/config/rules.ts`.
- **`PackOpener`** (`PackOpener.ts`) — rolls a collection booster of
  `ECONOMY.boosterPackSize`
  independent slots (tier → card → frame → holo), dupe-protects the sr/ssr/ur
  slots and rolls unowned c/r cards first, falls back a tier when a pool is empty, and folds the results into
  the collection, sorted worst→best for the reveal.
- **`Collection`** (`Collection.ts`) — variant-aware `addCard`/`ownedCount`/
  `ownedVariants`/`bestOwnedVariant`. Aggregate counts live in `collection`;
  per-variant counts in `collectionVariants` (they always sum to the
  aggregate). Plain dupes past the `PLAYSET` melt to gold; special variants
  are always kept.
- **`Achievements`** (`Achievements.ts`) — pure achievement catalog/evaluator
  over durable save data plus `CARD_DB`: collection percentage, color
  completion, themed RoTK / Greek / Beastkin / Ragnarök goals, tower-clear
  goals, variant chase goals, mastery, and pack-opening economy goals.
  Unlocks are recomputed from the save, while claiming is explicit and
  idempotent. `collectionFilter.ts` owns the shared completion math used by
  both achievements and the Collection header.
- **Suggest a deck** (`src/meta/deckTutor/suggest.ts`, `partners.ts`) — a legal
  Standard or Darlings deck from owned cards, for the Deck Builder's sheet:
  deterministic, no test games and no saved state. How its card values were set
  and how strong its decks are:
  [plan-suggested-decks.md](plan-suggested-decks.md#what-shipped-in-21).
- **Cosmetics** (`src/meta/cosmetics.ts`) — pure account-style catalog for
  card backs and playmats. `CARD_BACKS` and `PLAYMATS` carry stable ids,
  player-facing names and blurbs, unlock metadata, and playmat recolor data.
  `SaveData.cosmetics` stores only the granted non-default ids (`owned`);
  defaults are always owned without being listed. Its two account-level
  equipped ids were superseded by the per-deck fields in v33 and removed in
  v35; the equipped back and playmat live on `SavedDeck`. `Achievements` can
  grant a known `cosmeticId` through the same idempotent claim path, which is
  the Courts unlock seam. Card backs bake once per id as `cardback-<id>` while
  the violet default retains the legacy `cardback` texture. The deck's Style
  picker owns the choice, PackOpening snapshots the active deck's back, and
  DuelScene snapshots the fielded deck's back and playmat. These choices never
  enter engine or replay data. An `unlock` names the achievement that grants a
  back or playmat; everything older than 2.2 is free. A playmat with a
  `picture` lays a Story background on the table (`src/ui/playmatPicture.ts`,
  loaded on demand, its colors showing until then). **Finishes**
  (`CARD_BACK_FINISHES`, prices in `ECONOMY.cardBackFinishGold`) are bought with
  gold for one card back at a time through `buyCardBackFinish`, and drawn by
  `src/ui/fx/cardBackFinish.ts`. A back with no picture yet is drawn from
  `src/ui/cardBackSigils.ts`. In a Duel both libraries, and the opponent's hand
  on desktop, are drawn as cards with their owner's back (`src/ui/PileView.ts`;
  the phone's library count uses it as its icon). An opponent's back comes from
  `src/meta/duelCardBacks.ts`: their own if they have one, else the one of the
  set their portrait card is in, or the deck's own when you duel one of yours. In the Gauntlet the rung adds a
  finish (`gauntletCardBackFinish`).
- **Deck wins** (`deckWins.ts`): counts a won duel for the deck's Darling and
  for every set the deck holds at least 20 cards of, and pays
  `ECONOMY.firstDarlingWinGold` on each Darling's first win. The goals that read
  those counts are in `moreGoals.ts`, built from the set list, so a new set gets
  its win goal by itself.
- **`deckColorIdentity`** (`deckColorIdentity.ts`) — pure nonland deck-color
  classifier used by tower-clear achievements. Mana-fixing lands are ignored so
  a mono-color spell suite remains mono-color even with dual lands.
- **`DeckStorage`** (`DeckStorage.ts`) — `validateDeck` (60 cards, ≤4 copies,
  owned, no tokens) and `saveDeck`, plus the multi-deck ops
  (`generateDeckId`, `copyDeck`, `renameDeck`, `deleteDeck`) behind the
  saved-deck picker. Saved constructed decks also carry a nullable
  `heroCardId`; DeckBuilder's sidebar star sets it, and DuelScene uses it as
  that deck's commander image before falling back to the account default.

## Determinism & RNG — two separate streams

There are two independent seeded PRNGs, deliberately kept apart:

- **Engine RNG** (`src/engine/rng.ts`, xoshiro128**) lives inside `GameState`
  and drives shuffles, the first-player roll, and random discards. It is part of
  the state, so it clones with the state and replays exactly.
- **Art RNG** (`SeededRandom`, `src/art/SeededRandom.ts`, FNV-1a → mulberry32)
  is seeded per card by its id. It drives placeholder-art decisions only and
  never touches gameplay. A card looks identical every session because its art
  seed is its id — nothing gameplay-random leaks into visuals or vice-versa.

## `CardView` composition

`src/ui/CardView.ts` is the one reusable card component. Key facts:

- **Canonical size 300×420** (`CARD_W`/`CARD_H`) with a **center origin**, so a
  tapped card can rotate 90° cleanly around its middle.
- **Consumers scale the container.** The view is built once at full size;
  callers `setScale(...)` per context (inspect overlays 1.35, the duel's
  hover-zoom preview 1.3, pick overlays / pack-reveal rest ≈0.54, duel hand
  fan 0.52–0.6). Battlefield permanents no longer use `CardView` at all — they
  render as compact `BoardCardView` tiles (see the duel-board subsection
  above).
- **Composition** = baked frame image + art image (windowed and cropped) + name
  / type / rules texts + P/T plate + bottom-left cost pips + a bottom-centered
  set symbol (MTG-style: shape = set, tint = rarity tier — `src/art/setIcons.ts`)
  + optional legendary crown + optional per-copy variant treatments
  (frame ring/wash + holo FX). Long names and type lines are measured after
  `setText()` and scale-to-fit inside their bars; the set symbol no longer sits
  in the type bar, so long creature subtype lines cannot bleed into it.
- **FX budget:** `setCard(card, { fx, variant? })` takes
  `'full' | 'static' | 'none'` plus an optional `CardVariant`. Holo renders
  ONLY from a passed variant (per-copy pull cosmetics — no variant, no holo),
  and only `'full'` attaches the (expensive) holo shader/particle layer — keep
  **≤ ~15 `fx:'full'` instances** alive at once. In the duel, hand cards and
  the hover-zoom preview use `fx:'none'` (battlefield tiles have no FX layer
  at all); the inspect modals and the Showcase use `fx:'full'`.

**Grid thumbnails are baked, not live.** The Collection and DeckBuilder grids
do **not** build a `CardView` per cell — `src/ui/CardThumbCache.ts` bakes each
card once (throwaway `CardView` → `DynamicTexture` → destroy) and hands the
grids single lightweight `Image`s (`makeCardThumb`); the duel's zone-contents
modal reuses the same baked thumbs. Textures live in the
game-global `TextureManager`, so they survive scene restarts; baking is lazy
per cell and the ~280-card pool bounds the cache. Thumbs are always `fx:'none'`
static snapshots — the inspect overlays keep constructing live `CardView`s with
full FX. Being plain Images (not Containers), thumbs can be `setInteractive()`'d
directly without the `CardView` Zone-child hit-area workaround.

The art window, crop math, and holo details are owned by
[docs/art-pipeline.md](art-pipeline.md).

## The audio layer

`src/audio/` is presentation-layer sound with no Phaser dependency — Phaser's
own sound system is switched off entirely (`audio: { noAudio: true }` in
`src/main.ts`, which stops Phaser creating a second, pre-gesture AudioContext).

- **`recipes.ts`** — pure-data SFX recipes: 18 named cues (`click`, `hover`,
  `cast`, `land`, `attack`, `hit`, `death`, `lifeLoss`, `win`, `loss`, `coin`,
  `seal`, `flip`, `shimmer`, `yourTurn`, `rungClear`, `shatter`, `warn`), each a handful of oscillator/noise "voices"
  as plain numbers. No browser APIs, so the recipes are lint-testable headless.
- **`AudioManager.ts`** — schedules recipes on one shared WebAudio
  `AudioContext`. The context is created only inside the first user gesture
  (pointerdown/keydown, capture phase), so browsers never log an autoplay
  warning; until then `play()` silently no-ops, and in headless/test
  environments with no `AudioContext` everything no-ops. Identical SFX within
  45 ms collapse to one play (event batches thump once, not clip). Effects and
  music each run through a bus of their own at its own saved level, and both
  buses run through one master gain, which only the session mute shuts. The
  `musicBus` getter hands the music layer the shared context and its bus (null
  until the gesture unlock), so the music level, mute, the unlock, and headless
  no-op behavior apply to it without any code of its own.
- **`sfx.ts`** — the `Sfx` singleton, mirroring how `Services` exposes the meta
  layer. Both levels read and write through the `SaveManager`
  (`settings.volume` for the effects, `settings.musicVolume` for the music), so
  they persist, and effects are gated on the persisted `settings.sfxOn` toggle;
  all of them are driven from the `SettingsScene` (gear button on the MainMenu).

Beside the SFX sits **generative ambient music** — same context, its own bus,
no assets:

- **`musicPatterns.ts`** — the pure pattern core (no browser APIs; unit-tested
  headless in `tests/audio/musicPatterns.test.ts`): a seeded Markov chord walk
  over diatonic triads that always excludes the previous **two** degrees (so
  period-1/period-2 cycles are impossible), classic nearest-neighbor voice
  leading, and sparse chord-tone plucks — parameterized by four `MOODS`
  presets: `menu` (C-major calm), `duel` (A-minor tenser), `gauntlet`
  (D-dorian mysterious), `shop` (light — also used by
  PackOpening/Collection/DeckBuilder).
- **`music.ts`** — `MusicDirector` and the `Music` singleton. A 300 ms
  scheduler with a 2.8 s lookahead queues chords ahead of background-tab timer
  throttling; each chord gets its own fade node, so `setMood()` crossfades
  (early-release the old chords while the new mood's long-attack first chord
  swells in). `setMood` is a no-op when the mood is unchanged — gauntlet
  rung-to-rung `DuelScene` restarts never stack oscillators — and
  `Music.duck()` briefly dips the bed under the win/loss stings. The music
  routes through a ~0.3 gain of its own (the toggle and the ducking) into
  `AudioManager.musicBus`, which carries the player's level. Scenes call
  `Music.setMood(...)` from `create()`; the Music toggle in `SettingsScene`
  drives it, persisted as `SaveData.settings.musicOn`.
