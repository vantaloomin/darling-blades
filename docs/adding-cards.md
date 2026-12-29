<!-- source-of-truth: src/config/rules.ts, src/engine/types.ts, src/data/cardTypes.ts, src/data/catalog.ts, src/data/cards/, src/engine/effects/EffectInterpreter.ts, src/engine/effects/targeting.ts, src/engine/statics.ts, src/engine/resolve.ts, src/data/glossary.ts, src/ui/rulesText.ts, src/ui/fx/HoloEffects.ts, src/ui/CardView.ts, src/meta/PackOpener.ts, src/meta/boosterSkus.ts, src/meta/Achievements.ts, tests/data/catalog.test.ts, tests/data/gender.test.ts · last-verified: 2026-09-28
     If you change those files, update this doc or re-verify the date. -->

# Adding cards

Cards are pure data. A `CardDef` object describes a card; the engine interprets
it; the UI generates its rules text and art. You never write imperative card
code and you never hand-write oracle text — you fill in fields and the rest is
derived.

## Where cards live

Card definitions live in per-set files under `src/data/cards/`:

| File              | Set                                    | ID prefix   |
| ----------------- | -------------------------------------- | ----------- |
| `tk-wei.ts`       | Three Kingdoms — Wei                    | `tk-wei-`   |
| `tk-wu.ts`        | Three Kingdoms — Wu                     | `tk-wu-`    |
| `tk-shu.ts`       | Three Kingdoms — Shu                    | `tk-shu-`   |
| `tk-jin.ts`       | Three Kingdoms — Jin                    | `tk-jin-`   |
| `tk-other.ts`     | Three Kingdoms — "Other" officers       | `tk-other-` |
| `greek.ts`        | Greek pantheon / Olympus                | `gk-`       |
| `beastkin.ts`     | Beastkin                                | `bk-`       |
| `instants.ts`     | Charms (`charm` type; `in-` legacy id) | `in-`       |
| `sorceries.ts`    | Rituals (`ritual` type; `so-` legacy) | `so-`       |
| `enchantments.ts` | Auras + banners                         | `en-`       |
| `artifacts.ts`    | Artifacts / constructs                  | `ar-`       |
| `duals.ts`        | Dual taplands                           | `ld-`       |
| `lands.ts`        | Basic lands                             | `land-`     |
| `tokens.ts`       | Tokens (non-collectible)                | `tok-`      |
| `ragnarok.ts`     | Ragnarök expansion                      | `rg-`       |
| `celtic-fae.ts`   | Celtic Fae expansion                    | `cf-`       |
| `arthurian-court.ts` | Arthurian Court expansion            | `ac-`       |
| `gothic-monsters.ts` | Gothic Monsters expansion            | `gm-`       |
| `dark-tales.ts`   | Dark Tales expansion                    | `dt-`       |
| `yokai-nights.ts` | Yokai Nights expansion                  | `yn-`       |
| `core-set-2.ts`   | Core Set II (2.0)                       | `cs2-`      |
| `pearls-and-plunder.ts` | Pearls and Plunder (2.1) | `pp-` |
| `brass-court.ts`  | The Brass Court (2.2, not live until the cut) | `bc-` |
| `broken-sky.ts`   | The Broken Sky (2.3, not live until the cut) | `bs-` |
| `pearls.ts`       | The five Pearl tokens (2.1)             | `tok-`      |

Each file exports a `const` array typed
`... as const satisfies readonly CardDef[]` and imports the `cost()` shorthand
from `../cardTypes`.

### Catalog assembly and the duplicate guard

`src/data/catalog.ts` imports every set, concatenates them (`SETS`), and folds
them into `CARD_DB` in `buildDb()`. **`buildDb` throws on any duplicate id** —
`if (db[card.id]) throw new Error(\`Duplicate card id: ${card.id}\`)` — so id
collisions fail loudly at startup and in tests. The frozen `CARD_DB` is what the
game injects into `Game`; `ALL_CARDS` and `byId()` are the scan/lookup helpers
the scenes use.

The **id prefix conventions above are enforced by a test**
(`tests/data/catalog.test.ts` — "ids follow the per-set prefix conventions"),
which also asserts every catalog card belongs to exactly one set.

## The `CardDef` schema, field by field

From `CardDef` in `src/engine/types.ts` (re-exported through
`src/data/cardTypes.ts`):

| Field         | Type                                   | Notes                                                                 |
| ------------- | -------------------------------------- | --------------------------------------------------------------------- |
| `id`          | `string`                               | Unique; must carry its set prefix.                                    |
| `name`        | `string`                               | Display name.                                                         |
| `types`       | `CardType[]`                           | `creature`/`charm`/`ritual`/`enchantment`/`artifact`/`land`. Multi-type allowed (e.g. artifact + creature). |
| `subtypes`    | `string[]`                             | Free strings — tribe/role (e.g. `['Beastkin', 'Kitsune']`, `['Aura']`). Lords filter on these. |
| `supertypes`  | `('legendary' \| 'basic')[]?`          | `legendary` enables the crown + legend rule; `basic` marks basic lands. |
| `cost`        | `ManaCost?`                            | Absent on lands. Use the `cost()` shorthand (below).                  |
| `colors`      | `Color[]`                              | `W`/`U`/`B`/`R`/`G`. Drives the frame. **Multicolor nonland cards must be legendary** (enforced by a catalog test). |
| `attack`       | `number?`                              | Creatures only.                                                       |
| `defense`   | `number?`                              | Creatures only.                                                       |
| `keywords`    | `Keyword[]?`                           | The twelve keywords (see [rules.md](rules.md)).                       |
| `x`           | `{ min: number }?`                     | Marks an X spell; `min` is the smallest legal X. X cards cannot also carry `empower`. |
| `empower`     | `{ cost: ManaCost; targets?: TargetSpec[]; ops: EffectOp[] }?` | Optional Empower cast cost + rider ops (run after normal resolution). Only `moveMark` riders may carry two cast-time targets; a `reclaim` rider carries exactly one `yourGraveCreature` target (Renenutet, 2026-09-04). |
| `abilities`   | `AbilityDef[]?`                        | Triggered/static/spell abilities (below).                            |
| `manaAbility` | `(Color \| 'C')[]?`             | Lands and mana creatures. `C` pays generic cost only.                  |
| `entersTapped`| `boolean?`                             | Taplands enter tapped; either/or duals print "Arrives tapped."       |
| `rarity`      | `Rarity`                               | `c`/`r`/`sr`/`ssr`/`ur` (displayed as C / R / SR / SSR / UR; best-first sort order `ur < ssr < sr < r < c`). |
| `artRef`      | `string?`                              | Share another card's art key (both placeholder and real art).         |
| `token`       | `boolean?`                             | Non-collectible; evaporates on leaving the battlefield.               |
| `chapters`    | `EffectOp[][]?`                        | Quest chapters — the source of truth for Quest identity and activation. Arrival enters Chapter I; each later controller dawn advances. |
| `awakening`   | `{ p?, t?, keywords? }?`               | One-way champion upgrade applied when an `awaken` op flips the permanent's `awakened` state. Computed on read, never cached. |
| `skim`        | `{ cost: ManaCost }?`                  | Instant-speed **hand** action: pay the cost, discard this card, draw one. Type-agnostic; never touches the battlefield. |
| `retell`      | `{ cost: ManaCost; ops?: EffectOp[] }?`| Alternative-cost cast from your graveyard; the card is severed after resolving. With `ops` the override resolves instead of the body (target-free); **without `ops` Retell recasts the printed body** — prefer that unless the override is a genuinely different mode. |
| `hauntlink`   | `HauntlinkDef?`                        | Charm-speed, stack-free battlefield link action with its own cost. Noncreature Artifact/Enchantment only (validated); the linked rider is an attached-static layer, the cost may be paid again to move it immediately, and a linked carrier dies when its host leaves play. |
| `activated`   | `ActivatedDef?`                        | **Duty** (1.8): a repeatable tap-cost ability, `{ cost: { tap: true, mana? }, ops, targets? }`. Creatures, artifacts and enchantments only, never lands; never beside `hauntlink` or `manaAbility`. Own Morning or Afternoon, empty stack, off-stack resolution; the carrier cannot tap the turn it arrives unless it has Warcry. Targets are chosen inline under the spell target rules. **Mark costs** (2.0, Nüwa's stones): `{ cost: { removeMarks: n, mana? }, ... }` removes `n` of the creature's own marks instead of tapping, so it works while tapped or on the turn it arrives, as often as marks and mana last; same timing and targets. Validator rules below; the rules line is generated, never written. |
| `whispers`    | `WhispersDef?`                         | **Whispers** (1.8): a fresh-graveyard alternative cost, `{ cost }`. Castable from your graveyard only while the entry carries the `whispersUntilDawnOf` marker (hand and deck origins, cleared at the named player's Dawn), at the window rules of the card's own type; the Whispers cost replaces the printed cost with no Empower and no X. Never beside `retell`, `rite`, `hauntlink` or an X cost. The rules line is generated. |
| `tithe`       | `TitheDef?`                            | **Tithe** (1.8): an any-number sacrifice discount, `{ per: 2, marks? }`. Creatures only in Drowned Deep (Horrors, a catalog rule); each two combined Defense among the sacrificed creatures pays one generic mana. Never beside `retell`, `rite`, `hauntlink`, `whispers` or an X cost. A Tithe Darling may Tithe from the Darling zone (2.0): the discount comes off the printed generic and the Darling tax is paid in full. `marks` (2.0, Nüwa): the creature arrives with a mark per {1} the Tithe saved, at most `marks`. The rules line is the bare keyword, plus the marks sentence when `marks` is set. |
| `modal`       | `ModalDef?`                            | **Modal** (2.0): "Choose up to N:", `{ upTo, modes: [{ ops, targets? }] }`. A Ritual or Charm whose modes are its whole text (no `spell` abilities), never beside X, `empower`, `retell`, `whispers`, `tithe`, `rite` or `hauntlink`. 2 to 5 modes; each has at most one plain target of its own and no Hunt, `moveMark`, X or target after Foresee. The caster picks 1 to `upTo` different modes as it is cast; they resolve in printed order, a mode whose target is gone does nothing, and the spell fizzles only when every chosen mode lost its target. Rules text: "Choose one:", "Choose up to two:", "Choose one or both:" or "Choose one or more:", then a bullet per mode. |

### `activated` (Duty) validator rules

`validateActivatedDef` (`src/engine/types.ts`) runs on every card in the
catalog test and refuses:

- a carrier that is a land, or anything other than a creature, artifact or
  enchantment;
- a carrier that also has `hauntlink` or `manaAbility`;
- a cost that is not `{ tap: true }`, `{ tap: true, mana }`, `{ removeMarks }`
  or `{ removeMarks, mana }`, a `removeMarks` below 1 or not a whole number, a
  mark cost on anything but a creature, or a mana cost with a negative or
  non-integer part;
- an empty `ops` list, or any op with `n: 'X'`;
- an op that uses a target while `targets` is empty, or an op that needs an
  inline target after a `foresee` (the tail resumes after the look-and-bottom
  decision, when no target can be chosen any more);
- a target kind outside `creature`, `player`, `any`, `yourCreature`,
  `opponentCreature`, `yourPermanent`, `yourGraveCreature`, `artifact`,
  `enchantment` and `artifactOrEnchantment`; a `player` target with `marked` or `tapped`;
  `upTo` on anything but a single spec with `upTo: 2`; and `moveMark` without
  exactly two single-target permanent specs.

The rules line is rendered by `activatedText` in `src/ui/rulesText.ts`: the
mana cost if any, then the tap pip (`{2}, {T}:`, mana first since 2026-09-18)
or the mark cost (`{R}, remove a mark from this:`), a colon, then the ops in
the spell template.
The glossary entry (`duty` in `src/data/glossary.ts`) carries the taught
definition and the arrival rule; card text never repeats it.

### `whispers` validator rules

`validateWhispersDef` (`src/engine/types.ts`) runs on every card in the
catalog test and refuses:

- a cost that is not a well-formed mana cost (negative or non-integer parts);
- a card that also has `retell`, `rite`, `hauntlink` or `tithe`, or an X
  cost (the Rite and Hauntlink validators refuse the pairing from their side
  too; Retell has no validator of its own, its eligibility lives in
  `actions.ts`);
- nothing about Empower: a card may carry both, and Empower simply never
  applies to the Whispers cast.

### `tithe` validator rules

`validateTitheDef` (`src/engine/types.ts`) refuses:

- a carrier that is not a creature;
- a `per` other than 2 (the only rate this revision prints);
- a carrier that also has `retell`, `rite`, `hauntlink` or `whispers`, or an
  X cost;
- a `marks` cap below 1 or not a whole number.

The Horror-only rule of Drowned Deep is a set test in `tests/data`, not a
validator rule, so a later set can print Tithe elsewhere.

### `cost()` shorthand

Starborne mana sources may also produce `C`. The engine treats `C` as
colorless mana that can pay generic cost only, and the auto-tap solver spends
it before colored sources on generic cost.

`cost(generic, pips)` builds a `ManaCost` (`src/data/cardTypes.ts`):

```ts
cost(2, 'RR')  // {2}{R}{R}
cost(1, 'G')   // {1}{G}
cost(0, 'W')   // {W}
cost(3)        // {3}  (colorless artifacts)
```

## Rarity, holo, and card-text conventions

### Holo finishes are per-copy, not per-card

A card definition carries **no holo field**. Holo is Axis C of a card copy's
**variant** (`HoloFinish` in `src/meta/variants.ts`), rolled per booster slot
alongside the frame style — a pull cosmetic on the specific owned copy, never
part of the card's identity. The six finishes:

| Finish        | Renders as                                                     |
| ------------- | -------------------------------------------------------------- |
| `none`        | nothing (the plain default).                                    |
| `shiny`       | diagonal white sheen sweep.                                     |
| `rainbow`     | prismatic pointer-reactive rainbow foil.                        |
| `pearlescent` | pink/green oil-slick interference bands.                        |
| `fractal`     | drifting geometric crystal-facet overlay + sparkle glints.      |
| `void`        | dark-matter vignette with motes pulled into the center.         |

Rendering lives in `applyHolo` (`src/ui/fx/HoloEffects.ts`, shader modes in
`src/ui/fx/IridescencePostFX.ts`, canvas/lite fallbacks included) and is
attached by `CardView.setCard(card, { fx: 'full', variant })`. A card rendered
**without** a variant gets no holo — a solid per-tier metallic ring + the tinted set symbol
alone mark its tier (duels and the deck builder render variant-less cards). The
animated iridescent ring is reserved for the `rainbow` frame. Nothing to author per
card.

### No flavor text

Cards carry **no flavor text** (owner ruling R13, 2026-09-25): `CardDef` has no
`flavor` field, and the rules text owns the whole text box under the 264 × 216
art window. The box holds about four lines at the full 13 px; longer rules text
shrinks to fit, so write rules text short. A card's mood lives in its name, its
subtypes and its art.

### Every card subject (and avatar boss) is a woman

Card subjects and the gauntlet avatars are all women, so their own prose must
never misgender them. A **masculine pronoun** (`he` / `him` / `his` / `himself`)
referring to the subject is a bug — write `she` / `her`. Male **third parties**
are fine (a heroine can have a father, a husband, a male foe, or duel a male
god); this is a pronouns-only rule, not a purge of every masculine noun.

`tests/data/gender.test.ts` enforces it: it scans every avatar `title`/`blurb`
for those pronouns and fails the suite (a CI gate) on any
hit. Names are not scanned (real surnames like *Zhang He* collide with the
pronoun list). If a card ever needs a masculine pronoun for a genuine male third
party ("She dared *him* to try."), register its id in that test's `ALLOW` map
with the reason.

## Creature stats run a modern curve — a declared policy, not drift

**Declared by the owner 2026-07-30** after the corpus audit measured the gap
precisely: our common creature p+t runs **+0.24 / +0.53 / +0.91 / +1.57** over
the 8ED/9ED/10E line at mv1-4, and the mechanism is specific — vanilla commons
sit at +0.24 (the base body rate matches the era), while french-vanilla commons
run +0.87 and text-bearing uncommons +1.06. In other words, **we deliberately do
not discount the body for the text** the way 2004-2009 Magic did. Our mv2
common average lands on the 2018+ Magic row almost exactly.

What this means when authoring:

- **Calibrate new creature stats against our own measured rows** (the local
  card workbench's `curve` detector), not against the 8ED-10E line. A 2/2 with
  a keyword at `{1}{C}` common is on-curve here; in 2005 it would have been a
  2/1.
- **The MTG-era corpus stays the anchor for spell rates and effect pricing** —
  burn, draw, removal, auras, upkeep engines. The modern declaration covers
  creature bodies only; spell costing still follows the era precedent the
  reference workbench encodes.
- Same-cost body-plus-text pairs beating vanilla bodies are **expected
  background** under this policy, not automatically bugs. Dominance triage
  should ask for axis differentiation (different effect, different role), not
  body discounts.
- Concentrated outliers stay individually reviewable — but as balance calls
  through the matrix gates, never as blanket "curve corrections" applied from a
  corpus reading.

## Abilities and the trigger model

An `AbilityDef` (`src/engine/types.ts`) is one of: a **triggered/spell** ability
(`when` + `ops`) or a **static** ability (`when: 'static'` + `static`).

`TriggerWhen` values:

| `when`                   | Fires…                                                     |
| ------------------------ | --------------------------------------------------------- |
| `spell`                  | as the body of a charm/ritual, on resolution.             |
| `arrives`                | when the permanent arrives (enters play).                 |
| `dies`                   | when the permanent dies.                                  |
| `dawn`                   | during the controller's Dawn.                             |
| `combatDamageToPlayer`   | when it deals combat damage to a player.                  |
| `attacks`                | when it is declared as an attacker.                       |
| `gainsMark`              | when this creature gets a Mark.                           |
| `yourPermanentMarked`    | whenever a creature you control becomes Marked; legacy name retained for replay compatibility. |
| `youAddMark`              | whenever you add a Mark to a creature.                    |
| `otherCreatureMarked`    | whenever another creature gets a Mark.                    |
| `propagated`             | whenever you Propagate.                                   |
| `static`                 | continuous — handled by `statics.ts`, not the interpreter.| 
| `allyDies`               | whenever a creature you control dies (1.8); `filter: { other?, subtype?, sacrifice? }` narrows it to another creature, a subtype, or deaths paid as a sacrifice. Fires in battlefield order after the batched deaths, like `dies`. |
| `youGainLife`            | whenever you gain life (1.8), including combat gains.      |
| `youCastCharm`           | whenever you cast a Charm (1.8), at announcement.          |
| `allyAttacks`            | whenever a creature you control is declared as an attacker (1.8); `markedAllyAttacks` is the Marked-only form. |
| `sunset`                 | at the controller's Sunset (1.8); pair with the `creatureDiedThisTurn` condition for "if a creature died this turn". |

- **A non-creature permanent must do something after it arrives.** One-time effects belong on Rituals or Charms; an Artifact or Enchantment whose only battlefield text is an arrival trigger is a spell that leaves a blank object behind (Chrome Medallion shipped that way in 1.7.0 and was reworked in 1.7.1). Ongoing text means a non-arrival trigger, a mana ability, Quest chapters, Hauntlink, a Duty (`activated`), or a static keyword, and `tests/data/inertPermanents.test.ts` enforces it pool-wide. A creature's body counts as ongoing; Skim does not, because it is a hand ability that never reaches the battlefield. Foresee 1 alone still may not be a card's only functional line: when a common wants a small arrival effect, vary it across a life point, a token, a graveyard clause, or a self-grind so no single line becomes a set's texture.

**The v1 laws** (stated at the top of `types.ts` and enforced throughout):

- **Arrival, attack and Dawn triggers may target** (arrivals since 1.7, `attacks` and `dawn` since 1.8). The mandatory choice is deferred through
  `pendingDecisions` under the controller; a trigger with no legal target fizzles silently. Every other trigger kind is target-free.
- **Spell targets are single-target unless `upTo: 2` or `exactly: 2` is declared**. The
  interpreter applies target effects once to each independently chosen target; `exactly` demands
  the full pair and enumerates only complete pairs. A spell with two independent targets binds
  each op to its slot with `targetIndex` (1.8); ops without it use slot 0.

Cast-time target specs come from the first non-static ability with `targets`
(`targetSpecsOf` in `EffectInterpreter.ts`), except **auras**, which implicitly
target a creature to enchant (`castTargetSpecs` in `src/engine/resolve.ts`).

## The EffectOps

Every `ops` entry is an `EffectOp` (`src/engine/types.ts`), executed by `runOp`
in `src/engine/effects/EffectInterpreter.ts`. Each op emits
`{ e: 'effectApplied', op }` first. Exact semantics:

<!-- BEGIN GENERATED: EffectOp table (ops from src/engine/types.ts + EffectInterpreter.ts · run: npm run gen-docs-tables · semantics prose is hand-maintained) -->

| Op                                           | Shape                                                                                                                                           | Semantics                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Notable events                 |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `damage`                                     | `{ n: number\|'X'; to: 'target'\|'opponent'\|'controller'; targetIndex?: number }`                                                              | `n` (or `ctx.x` if `'X'`) damage. `target` → `targets[0]` (player = life loss, creature = marked damage); `opponent`/`controller` → that player's face; `eachYourCreature` → each creature the controller controls (`other` spares the source).                                                                                                                                                                                                                 | `lifeChanged` / `damageMarked` |
| `damage`                                     | `{ n: number\|'X'; to: 'eachCreature'\|'eachOpponentCreature'; severOnDeath?: true }`                                                           | `n` (or `ctx.x` if `'X'`) damage. `target` → `targets[0]` (player = life loss, creature = marked damage); `opponent`/`controller` → that player's face; `eachYourCreature` → each creature the controller controls (`other` spares the source).                                                                                                                                                                                                                 | `lifeChanged` / `damageMarked` |
| `damage`                                     | `{ n: number\|'X'; to: 'eachYourCreature'; other?: true }`                                                                                      | `n` (or `ctx.x` if `'X'`) damage. `target` → `targets[0]` (player = life loss, creature = marked damage); `opponent`/`controller` → that player's face; `eachYourCreature` → each creature the controller controls (`other` spares the source).                                                                                                                                                                                                                 | `lifeChanged` / `damageMarked` |
| `gainLife`                                   | `{ n: number }`                                                                                                                                 | Controller gains `n` life.                                                                                                                                                                                                                                                                                                                                                                                                                                      | `lifeChanged`                  |
| `loseLife`                                   | `{ n: number; who: 'opponent' }`                                                                                                                | **Opponent-only.** Opponent loses `n` life.                                                                                                                                                                                                                                                                                                                                                                                                                     | `lifeChanged`                  |
| `draw`                                       | `{ n: number }`                                                                                                                                 | Controller draws `n` (can deck them out → loss).                                                                                                                                                                                                                                                                                                                                                                                                                | `drew`                         |
| `discard`                                    | `{ n: number; who: 'self' }`                                                                                                                    | **Loot (1.8).** The controller chooses `n` cards from their own hand to discard, through a `discard` pending decision (the `discardToHandSize` input with `decision: 'discard'`); the following ops resume in order once chosen. Cards discarded this way came from a hand, so a Whispers card is tagged.                                                                                                                                                       | —                              |
| `sacrifice`                                  | `{ who: 'opponent'\|'each'; n: 1 }`                                                                                                             | **Edict (1.8).** The sacrificing player chooses one of their creatures through a `sacrifice` pending decision (the `chooseTarget` input with `decision: 'sacrifice'`); for `each`, the caster chooses first, then the opponent. The death fires `dies` and `allyDies` like any other.                                                                                                                                                                           | —                              |
| `tapAll`                                     | `{ who: 'opponent' }`                                                                                                                           | **Mass tap (1.8).** Taps every creature the opponent controls; target-free.                                                                                                                                                                                                                                                                                                                                                                                     | —                              |
| `preventCombatTo`                            | `{ to: 'target'; targetIndex?: number }`                                                                                                        | **Targeted fog (1.8).** Combat damage to `targets[0]` is prevented for the rest of the turn; cleared at cleanup.                                                                                                                                                                                                                                                                                                                                                | —                              |
| `reclaimSelf`                                | `{}`                                                                                                                                            | **Self-return (1.8).** In a `dies` trigger, returns the dead source's own card from the graveyard to its owner's hand, bound by instance so a same-name card is never taken instead.                                                                                                                                                                                                                                                                            | —                              |
| `discardRandom`                              | `{ n: number; who: 'opponent' }`                                                                                                                | **Opponent-only.** Discards `n` random cards from the opponent's hand.                                                                                                                                                                                                                                                                                                                                                                                          | `discarded`                    |
| `destroy`                                    | `{ to: 'target'; targetIndex?: number }`                                                                                                        | Destroys `targets[0]` (a creature); fires its `dies` triggers.                                                                                                                                                                                                                                                                                                                                                                                                  | `died`                         |
| `sever`                                      | `{ to: 'target'; targetIndex?: number }`                                                                                                        | Sever target creature: remove it from the game into its owner's public severed pile (one-way; no dies-triggers fire, and severed cards are unreachable by `raise`/`reclaim`)                                                                                                                                                                                                                                                                                    | —                              |
| `severGrave`                                 | `{ n: number; who: 'self'\|'opponent' }`                                                                                                        | Sever the top `n` cards of a graveyard (graveyard hate; `who` picks whose)                                                                                                                                                                                                                                                                                                                                                                                      | —                              |
| `severTop`                                   | `{ n: number; who: 'self' }`                                                                                                                    | Sever the top `n` cards of your own deck (self-cost/tempo rider)                                                                                                                                                                                                                                                                                                                                                                                                | —                              |
| `recall`                                     | `{ to: 'target'; targetIndex?: number }`                                                                                                        | Returns `targets[0]` to its owner's hand (tokens evaporate). Emits `died` + a `cardsBottomed(0)` resync nudge.                                                                                                                                                                                                                                                                                                                                                  | `died`                         |
| `destroyArtifactOrSeverEnchantment`          | `{ to: 'target'; targetIndex?: number; }`                                                                                                       | Branch on the target: an artifact is destroyed (graveyard); an enchantment is severed (artifact checked first for multi-typed permanents). Targets `artifactOrEnchantment`.                                                                                                                                                                                                                                                                                     | —                              |
| `cancel`                                     | `{ to: 'target'; targetIndex?: number }`                                                                                                        | **Targets a stack item** (`targets[0]` is a `stackItem`); removes it to its controller's graveyard.                                                                                                                                                                                                                                                                                                                                                             | `spellCountered`               |
| `boost`                                      | `{ p: number; t: number; keywords?: Keyword[]; scope: 'target'\|'self'\|'allYours'\|'all'\|'yourMarked'\|'theirMarked'; targetIndex?: number }` | Until-end-of-turn `+p/+t` (+ keywords). `target` → `targets[0]`; `allYours` → every creature you control.                                                                                                                                                                                                                                                                                                                                                       | (via stat recompute)           |
| `addCounters`                                | `{ n: number; to: 'target'\|'self'; targetIndex?: number }`                                                                                     | Puts `n` `+1/+1` Marks on the target creature (`target`) or source creature (`self`, via `ctx.sourceIid`). Noncreature targets are ignored by the creature-scoped mark system.                                                                                                                                                                                                                                                                                  | (via stat recompute)           |
| `propagate`                                  | `{}`                                                                                                                                            | Puts exactly ONE `+1/+1` Mark on every Marked creature `ctx.controller` controls. Creates nothing: a creature at 0 Marks is skipped, so it can only compound a Marked board. Takes no target and is target-free (legal as a Foresee continuation).                                                                                                                                                                                                              | (via stat recompute)           |
| `moveMark`                                   | `{}`                                                                                                                                            | Moves one Mark from the first chosen creature you control to a different second creature you control. The destination can receive its first Mark.                                                                                                                                                                                                                                                                                                               | (via mark triggers)            |
| `removeMarks`                                | `{ to: 'target'; targetIndex?: number }`                                                                                                        | Removes every mark from the target creature.                                                                                                                                                                                                                                                                                                                                                                                                                    | (via stat recompute)           |
| `markAll`                                    | `{ scope: 'yourCreatures'; other?: true }`                                                                                                      | Adds one mark to each creature you control, firing mark observers per creature.                                                                                                                                                                                                                                                                                                                                                                                 | (via mark triggers)            |
| `loseLifePerTheirMarked`                     | `{ who: 'opponent' }`                                                                                                                           | Your opponent loses 1 life for each marked creature they control.                                                                                                                                                                                                                                                                                                                                                                                               | lifeChanged                    |
| `fetchLand`                                  | `{}`                                                                                                                                            | Scans your deck from the top down, puts the first land found onto the battlefield tapped, and preserves the order of every other card.                                                                                                                                                                                                                                                                                                                          | permanentEntered               |
| `ifTargetMarked`                             | `{ then: EffectOp[]; else?: EffectOp[]; targetIndex?: number }`                                                                                 | Runs the then branch when the target creature has a Mark, otherwise the optional else branch.                                                                                                                                                                                                                                                                                                                                                                   | (nested ops)                   |
| `ifTargetSurvives`                           | `{ then: EffectOp[]; else?: EffectOp[]; targetIndex?: number }`                                                                                 | Runs the then branch when the target creature is still on the battlefield and would survive the next state-based check (not lethally damaged, no Deathblade damage); otherwise the optional else branch.                                                                                                                                                                                                                                                        | (nested ops)                   |
| `severSelf`                                  | `{}`                                                                                                                                            | (describe me)                                                                                                                                                                                                                                                                                                                                                                                                                                                   | —                              |
| `tap`                                        | `{ to: 'target'; targetIndex?: number }`                                                                                                        | Taps `targets[0]`.                                                                                                                                                                                                                                                                                                                                                                                                                                              | —                              |
| `extraLandDrop`                              | `{ n?: number }`                                                                                                                                | Grants the controller `n` additional land drops this turn. In Warchest and Darlings, each drop beyond the first enters tapped by the normal land-drop rule.                                                                                                                                                                                                                                                                                                     | â€”                            |
| `createToken`                                | `{ token: string; count: number; marks?: number; for?: 'targetController' }`                                                                    | Creates `count` copies of `token`; **a creature token stops at the 8-creature cap**, a duplicate Pearl is sold for 1 life (2.1); each fires `arrives`. With `for: 'targetController'`, the first target's controller, captured before the effect moved it, creates them instead (2.0, Circe's Pig).                                                                                                                                                             | `tokenCreated`, `pearlSold`    |
| `destroyNewestOpponentArtifactOrEnchantment` | `{}`                                                                                                                                            | Target-free creature-stapled removal: destroys the opponent's most recently entered artifact or enchantment; no-op when none exists. No targeting, seeded-deterministic.                                                                                                                                                                                                                                                                                        | —                              |
| `massDestroy`                                | `{ filter: 'allCreatures'\|'allFliers'\|'allEnchantments' }`                                                                                    | Destroys all creatures (or all with Skyborne); each fires `dies`.                                                                                                                                                                                                                                                                                                                                                                                               | `died`                         |
| `preventCombat`                              | `{}`                                                                                                                                            | Sets `fogThisTurn` — all combat damage this turn is prevented.                                                                                                                                                                                                                                                                                                                                                                                                  | —                              |
| `reclaim`                                    | `{ targetIndex?: number }`                                                                                                                      | Returns a creature card from **your own graveyard** (`targets[0]` is a `grave` ref) to hand.                                                                                                                                                                                                                                                                                                                                                                    | —                              |
| `grind`                                      | `{ n: number; who: 'self'\|'opponent' }`                                                                                                        | Puts the top `n` cards of that player's deck into their graveyard. Deck-out stays a draw-step check, so milling to empty is not itself a loss.                                                                                                                                                                                                                                                                                                                  | `milled`                       |
| `foresee`                                    | `{ n: number; who?: 'targetOwner'; targetIndex?: number }`                                                                                      | Foresee `n`: look at the top `n` cards of your deck, bottom any subset, keep the rest in order (a deferred decision via `pendingDecisions`; revealed cards are redacted from the opponent's view)                                                                                                                                                                                                                                                               | —                              |
| `awaken`                                     | `{ scope: 'self'\|'allYours' }`                                                                                                                 | Champion Awakening: flips the one-way `awakened` state on the source (`self`) or every friendly creature (`allYours`) that has a `CardDef.awakening` block and is not yet awakened; `getEffectiveStats` then applies the block's stats/keywords. Target-free; creatures without a block are untouched (no event).                                                                                                                                               | `awakened`                     |
| `raise`                                      | `{ to?: 'target'; grantKeywords?: Keyword[]; targetIndex?: number }`                                                                            | Returns a creature card from **your** graveyard to the **battlefield** (summoning-sick, re-fires `arrives`, respects the 8-creature cap). `target` uses a `yourGraveCreature` target; `top` (automatic) returns the most-recently-buried creature, printed as "the top creature card of your graveyard" so the face names which card comes back. A `dies`-triggered raise never returns its own source, and prints "the top **other** creature card" to say so. | `permanentEntered`             |
| `raise`                                      | `{ to: 'top'; withMarks?: number; grantKeywords?: Keyword[] }`                                                                                  | Returns a creature card from **your** graveyard to the **battlefield** (summoning-sick, re-fires `arrives`, respects the 8-creature cap). `target` uses a `yourGraveCreature` target; `top` (automatic) returns the most-recently-buried creature, printed as "the top creature card of your graveyard" so the face names which card comes back. A `dies`-triggered raise never returns its own source, and prints "the top **other** creature card" to say so. | `permanentEntered`             |
| `hunt`                                       | `{ hunter: 'self'\|'target'; prey?: HuntPrey }`                                                                                                 | The hunter and its prey each deal damage equal to their Attack to the other (`self`: the source hunts `targets[0]`; `target`: `targets[0]` hunts `targets[1]`); nothing if either is gone or the hunter has Bulwark. `prey` declares a card's own prey (`any`: any other creature; `yours`: another creature you control); absent, the prey is a creature an opponent controls.                                                                                 | `hunted` / `damageMarked`      |
| `claimMandate`                               | `{}`                                                                                                                                            | The effect's controller claims the Mandate (2.0). Claiming the Mandate you already hold does nothing. Trigger-safe, no target, consumes no RNG.                                                                                                                                                                                                                                                                                                                 | `mandateChanged`               |

<!-- END GENERATED -->

### Fizzle behavior

If a spell has target specs and **every** target is illegal at resolution
(`resolveStackItem` in `src/engine/resolve.ts`), the spell **fizzles**: it goes
to the graveyard doing nothing and emits `targetsFizzled`. Partial legality
(at least one legal target) resolves normally.

## Targeting kinds and untouchable

`TargetSpec.what` (`src/engine/types.ts`) with legality in
`src/engine/effects/targeting.ts`:

| `what`               | Legal target                                                        |
| -------------------- | ------------------------------------------------------------------- |
| `creature`           | any creature (untouchable-restricted — see below).                  |
| `yourCreature`       | a creature **you** control.                                         |
| `player`             | either player.                                                      |
| `any`                | either player **or** any creature (untouchable-restricted).         |
| `spell`              | a stack item (for `cancel`).                                        |
| `yourGraveCreature`  | a creature card in **your** graveyard (for `reclaim`; deduped).     |
| `opponentCreature`   | a creature the **opponent** controls (1.8; untouchable-restricted).   |

**Qualifiers (1.8):** `maxCost: n` keeps only targets whose mana value is `n` or
less (battlefield, stack and graveyard targets alike), `minAttack: n` only creatures
whose effective attack is `n` or more; both render into the target phrase
("target creature with cost 2 or less"). `exactly: 2` is the mandatory pair.

**Untouchable** rejects a creature target only when
`perm.controller !== caster` (`creatureTargetable`) — your own untouchable
creature is still a legal target for your own spells.

## Statics

`filter.token: true` (1.8) restricts a static to tokens, so "Your Plant tokens get +1/+1"
never buffs a Plant creature. Ability conditions gained `creatureDiedThisTurn` (a
per-turn flag set on any creature death, cleared at Dawn) and `controlsOther { subtype }`
(another creature of that subtype under your control) beside the Quest and Mark checks.
2.1 adds `hoard` (you control a Pearl of any kind) and `controlsPearl { pearl }` (you control
that kind of Pearl); **Plunder** is a `combatDamageToPlayer` trigger that creates a Pearl. The
five Pearls live in `src/data/cards/pearls.ts`. The rules text writes "Plunder a Night Pearl"
and "create a Tide Pearl" from the ops, and the Keyword Guide says what each named Pearl does.
`CardDef.activated` may be a list of Duties (1.8): the `activate` action names the
`abilityIndex`, a single-object definition normalises to a one-element list, and the
rules text prints each Duty on its own line.

Static abilities (`when: 'static'` + `StaticDef`) are applied on read by
`getEffectiveStats` (`src/engine/statics.ts`), never cached:

- **`scope: 'attached'`** — an aura buff/debuff; applies to the permanent the
  source is attached to (`src.attachedTo === iid`).
- **`scope: 'filter'`** — a lord/banner; applies to the source controller's
  creatures matching `filter.subtype`, with `filter.other: true` excluding the
  source itself.
- Static P/T (`p`/`t`) and `grantKeywords` stack on top of base stats, `+1/+1`
  counters, and until-EOT mods. Because effective stats are computed every read,
  statics can never desync.

## Rules text is generated — never hand-write it

`rulesText(card)` (`src/ui/rulesText.ts`) turns keywords, mana abilities, and
each `AbilityDef` into oracle-style prose. **Do not put rules text in a card
definition** — there is no such field. Author the *behavior* (keywords + ops +
statics) and check the generated wording by opening the **Card Showcase** scene
(`src/scenes/CardShowcaseScene.ts`) or dropping the id into it.

### Adding a keyword or a named mechanic

The player-facing vocabulary lives in ONE file: `src/data/glossary.ts`. It is in
the pure data layer, not in `src/ui`, because Collection and Deck Builder search
read it and the layer-purity lint forbids `src/meta` from importing `src/ui`.

A new keyword needs its `Keyword` union member (`src/engine/types.ts`), then in
`glossary.ts`: `KEYWORD_NAMES` and `KEYWORD_REMINDER`. Both are
`Record<Keyword, string>`, so the typecheck fails until you fill them in, and
the Combat Traits glossary section, the card-inspect Keyword Guide, and search
all pick it up with no further edit. It also needs an icon in `KEYWORD_ICON_KEY`
/ `KEYWORD_ICON_PATH` (`src/ui/KeywordIcons.ts`, also a total record).

A new non-keyword mechanic needs its `MechanicId` union member plus
`MECHANIC_NAMES`, `MECHANIC_DEFINITIONS`, and `MECHANIC_ORDER` in the same file,
a glyph in `MECHANIC_ICON_KEY` / `MECHANIC_ICON_PATH`, and a branch in
`cardMechanics()` that detects it from the card's structured fields. A new
`TriggerWhen` also needs its row in `TRIGGER_MECHANIC` (same file), naming the
mechanic its wording prints, or `null`; the typecheck refuses a trigger without
one, and the catalog test in `tests/data/glossary.test.ts` fails any card that
prints a mechanic its Keyword Guide does not explain (1.8.1, G22). `cardMechanics` is the single detector: the glossary, the inspect guide,
and search all read it, so a mechanic can never be on a card yet unfindable.
`tests/data/glossary.test.ts` pins that every keyword and every mechanic has a
row, a definition, and no em-dash in its copy;
`tests/ui/mechanicIcons.test.ts` pins that no glossary row falls back to a blank
icon gutter.

**Drawing the glyph.** All three icon families (`KEYWORD_ICON_PATH`,
`MECHANIC_ICON_PATH`, `CARD_TYPE_ICON_PATH`) share one 44x44 canvas, one dark
rounded chip, and a single gold `evenodd` fill, so nested subpaths punch holes
and a third nesting level fills again (Champion Awakening's old pupil and the
Warchest clasp both relied on that). Two constraints decide whether a glyph is
finished: it has to survive the 16px card-chip size, and its silhouette has to
stay distinct from every glyph already in the set. That second one is the hard
part in practice. Foresee is a lifted deck rather than a fourth eye because
Warding Gaze, Sentinel and Champion Awakening already owned that motif; Rite is
a chalice rather than a blade or a droplet for the same reason; and Champion
Awakening became a double chevron in 2026-08-24 precisely because its eye read
as a duplicate of Warding Gaze. Bake a sheet of all of them at once and look at
them together before calling a glyph done.

## Worked examples (verbatim from the data files)

**Vanilla creature** — stats only (`bk-bearkin-guardian`, `beastkin.ts`):

```ts
{
  id: 'bk-bearkin-guardian',
  name: 'Wildwood Bearkin',
  types: ['creature'],
  subtypes: ['Beastkin'],
  cost: cost(1, 'G'),
  colors: ['G'],
  attack: 2,
  defense: 2,
  rarity: 'c',
},
```

**French-vanilla creature** — stats + a keyword (`bk-harpy-skirmisher`,
`beastkin.ts`):

```ts
{
  id: 'bk-harpy-skirmisher',
  name: 'Harpy Skirmisher',
  types: ['creature'],
  subtypes: ['Beastkin', 'Avian'],
  cost: cost(1, 'R'),
  colors: ['R'],
  attack: 2,
  defense: 2,
  keywords: ['flying'],
  rarity: 'r',
},
```

**Arrival creature** — a trigger on entry (`bk-deerkin-grovekeeper`, `beastkin.ts`):

```ts
{
  id: 'bk-deerkin-grovekeeper',
  name: 'Deerkin Grovekeeper',
  types: ['creature'],
  subtypes: ['Beastkin', 'Deerkin'],
  cost: cost(2, 'G'),
  colors: ['G'],
  attack: 2,
  defense: 2,
  abilities: [{ when: 'arrives', ops: [{ op: 'extraLandDrop' }] }],
  rarity: 'r',
},
```

**Lord** — a filtered static that pumps a tribe, excluding itself
(`bk-packmother`, `beastkin.ts`):

```ts
{
  id: 'bk-packmother',
  name: 'Beastkin Packmother',
  types: ['creature'],
  subtypes: ['Beastkin', 'Wolfkin'],
  cost: cost(1, 'GG'),
  colors: ['G'],
  attack: 2,
  defense: 2,
  abilities: [
    {
      when: 'static',
      static: { scope: 'filter', filter: { subtype: 'Beastkin', other: true }, p: 1, t: 1 },
    },
  ],
  rarity: 'r',
},
```

**Dies trigger** — makes a token on death (`fox_mother` in `TEST_DB`, mirrors
`bk-kitsune-*`; production equivalent `tk-other-dongzhuo` drains life on death):

```ts
{
  id: 'tk-other-dongzhuo',
  name: 'Dong Zhuo, Tyrant of Luoyang',
  types: ['creature'],
  subtypes: ['Other', 'Warlord'],
  supertypes: ['legendary'],
  cost: cost(2, 'B'),
  colors: ['B'],
  attack: 3,
  defense: 2,
  abilities: [{ when: 'dies', ops: [{ op: 'loseLife', n: 2, who: 'opponent' }] }],
  rarity: 'r',
},
```

**Removal Charm** — destroys target creature (`in-doom-bolt`, `instants.ts`):

```ts
{
  id: 'in-doom-bolt',
  name: 'Doom Bolt',
  types: ['charm'],
  subtypes: [],
  cost: cost(1, 'BB'),
  colors: ['B'],
  abilities: [
    { when: 'spell', targets: [{ what: 'creature' }], ops: [{ op: 'destroy', to: 'target' }] },
  ],
  rarity: 'r',
},
```

**X spell** — scalable damage to any target (`in-comet-blast`, `instants.ts`):

```ts
{
  id: 'in-comet-blast',
  name: 'Comet Blast',
  types: ['charm'],
  subtypes: [],
  cost: cost(0, 'R'),
  colors: ['R'],
  x: { min: 1 },
  abilities: [
    { when: 'spell', targets: [{ what: 'any' }], ops: [{ op: 'damage', n: 'X', to: 'target' }] },
  ],
  rarity: 'sr',
},
```

**Aura** — attaches to a creature; `subtypes: ['Aura']` drives the implicit
target (`en-wings-of-dawn`, `enchantments.ts`):

```ts
{
  id: 'en-wings-of-dawn',
  name: 'Wings of Dawn',
  types: ['enchantment'],
  subtypes: ['Aura'],
  cost: cost(1, 'W'),
  colors: ['W'],
  abilities: [
    { when: 'static', static: { scope: 'attached', p: 1, t: 1, grantKeywords: ['skyborne'] } },
  ],
  rarity: 'r',
},
```

**Token maker** — a ritual that makes tokens (`so-muster-militia`,
`sorceries.ts`); the token itself is defined in `tokens.ts`:

```ts
{
  id: 'so-muster-militia',
  name: 'Muster the Militia',
  types: ['ritual'],
  subtypes: [],
  cost: cost(1, 'W'),
  colors: ['W'],
  abilities: [{ when: 'spell', ops: [{ op: 'createToken', token: 'tok-militia', count: 2 }] }],
  rarity: 'c',
},
```

## Pack-pool inclusion

`packPool` (`src/meta/PackOpener.ts`) decides what can appear in boosters:
**cards of the requested rarity tier that are not tokens and not basic lands**
(dual taplands are allowed, basics are not). So a new collectible card is
automatically pack-eligible; **tokens and basics are excluded** by construction.

Collection boosters are **9 card rolls**. Base and back-catalog expansions cost
**450g**; the **three newest live expansions cost 525g**. `packPriceForSku`
(`src/meta/boosterSkus.ts`) derives the tier from `BOOSTER_SKUS` release order,
excluding Base and hidden sets before taking the newest three. Append a new
expansion there and the oldest premium set steps down automatically. The prices
and premium-set count live in `ECONOMY` (`src/config/rules.ts`).

Every card in the pack is produced by **three independent seeded rolls**:

- **Axis A — rarity tier**: `c` 50% / `r` 30% / `sr` 14% / `ssr` 5% / `ur` 1%.
- **Axis B — frame**: `white` 50 / `blue` 30 / `red` 15 / `gold` 3.55 /
  `rainbow` 1 / `black` 0.45.
- **Axis C — holo finish**: `none` 60 / `shiny` 20 / `rainbow` 10 /
  `pearlescent` 8 / `fractal` 1.55 / `void` 0.45.

The frame + holo pair is the card copy's **variant**
(`CardVariant` in `src/meta/variants.ts`). Card picks in the `sr`, `ssr`, and
`ur` tiers are **dupe-protected within their tier** — the roll avoids cards
already owned at a full playset while the tier's pool allows it — and `c`/`r`
picks roll **unowned cards first** (1.9.x, `dupeProtectedPool`). This is why the
catalog test requires every tier's booster-eligible pool to be non-empty and
the `ur` pool to hold at least 4 cards.

## Returning named mechanics — every set reprises a few

**Owner policy (2026-07-31):** every future set carries **2-3 returning named
mechanics at low rarity** (c/r), the way real expansions reprint returning
keywords. A named mechanic that lives in exactly one set reads as a gimmick;
a couple of low-rarity carriers in later sets keep it circulating in draft
pools and collections without diluting the new set's identity.

The **1.6 returning-mechanics sprinkle** (2026-08-18) applied this
retroactively as a one-time data-only wave: ten low-rarity cards spread
Empower, twinBlades, Skim, Retell, Quests, and Champion Awakening into sets
beyond their home set (base, Ragnarök, Silver Veil, Grail Oath, Nocturne
Manor). Yokai Nights was left out (newest set, and its spec-row grammar has
no field syntax for the visiting mechanics); Dark Tales was left out because
its ~60-card companion wave is the designated retrofit pilot.

When adding a returning-mechanic card, cost it against the mechanic's home-set
band (see the shipped carriers), and check `blades-db dupes`/`dominated`
against same-effect cards in other sets — the sprinkle deliberately prices
base effects a notch above the shipped efficient version so no shipped card
is dominated; the mechanic is the payoff.

## Expansion achievement pass

When a new expansion launches, it should also ship with achievements sized to
the expansion's collectible-card count. A small mini-set can get a few headline
or completion goals; a large set should get percentage-completion tiers plus
headliner and sub-archetype goals, with special/rainbow variant chase tiers where
the cast is important enough. Prefer deriving progress from existing
`collection` / `collectionVariants` data in `src/meta/Achievements.ts`; only bump
`SaveData.version` if the achievement needs new durable counters that cannot be
recomputed from the save.

## New-card checklist

1. **Pick the set file** and give the card an id with that set's prefix.
2. **Fill the `CardDef`** — types, subtypes, cost (via `cost()`), colors,
   P/T for creatures, keywords, abilities. Multicolor nonland ⇒ `legendary`.
3. **Behavior only** — encode triggers/statics/ops; **do not** write rules text.
   - **A non-creature permanent must do something after it arrives.** One-time effects belong on Rituals or Charms; an Artifact or Enchantment whose only battlefield text is an arrival trigger is a spell that leaves a blank object behind (Chrome Medallion shipped that way in 1.7.0 and was reworked in 1.7.1). Ongoing text means a non-arrival trigger, a mana ability, Quest chapters, Hauntlink, a Duty (`activated`), or a static keyword, and `tests/data/inertPermanents.test.ts` enforces it pool-wide. A creature's body counts as ongoing; Skim does not, because it is a hand ability that never reaches the battlefield. Foresee 1 alone still may not be a card's only functional line: when a common wants a small arrival effect, vary it across a life point, a token, a graveyard clause, or a self-grind so no single line becomes a set's texture.
4. **Tokens** referenced by `createToken` must exist in `tokens.ts` with
   `token: true` (a catalog test enforces this).
5. **Holo/frame** — nothing to author: variants are rolled per pulled copy,
   never defined on the card.
6. **A whole new set** — follow [expansion-checklist.md](expansion-checklist.md), which
   covers everything besides the cards, achievements included.
7. **Run `npm test`** — the catalog integrity tests check duplicate ids, prefix
   conventions, mana-value bounds (1–8), P/T bounds (0–10), token references,
   the rarity mix, and the multicolor-legendary rule.
8. **Eyeball the wording** in the Card Showcase scene.
