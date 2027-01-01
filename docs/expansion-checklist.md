<!-- source-of-truth: src/data/setTitles.ts, src/data/liveness.ts, src/config/features.ts, src/meta/boosterSkus.ts, src/meta/Achievements.ts, src/data/starterDecks.ts, src/data/opponents.ts, src/art/setIcons.ts, src/scenes/ShopScene.ts, src/scenes/PackOpeningScene.ts, src/meta/draftPicker.ts, scripts/check-art-bible.ts, scripts/check-docs.ts · last-verified: 2026-12-30 · re-verify when a set ships or a new per-set surface is added -->

# Expansion checklist

Everything a card set needs, from the first idea to release day.

**How to use it.** Copy sections 1 to 8 into the set's brief before the owner approves it. Mark every line **in**, **out** or **later**. A line with no answer is an open question, not a no.

**Why it exists.** Set achievements were written down as a step in the 1.1 plan and in [adding-cards.md](adding-cards.md#expansion-achievement-pass). Starborne and Drowned Deep still shipped without them and got them in 1.8.1. Core Set II shipped without them, and the Pearls and Plunder brief left them out. Each of those plans had its own shorter list, and the step was not on it.

**Labels:**

- **(owner)**: the owner decides. Bring a recommendation.
- **(silent)**: nothing fails if this is forgotten. No test, typecheck or doc check will say so.

## 1. Decide in the brief

- [ ] **(owner)** Size and rarity counts. Small is about 150 cards, Large is 250 or more plus one engine feature ([cadence](plan-road-to-2.0.md#cadence)).
- [ ] **(owner)** Name, one-line shop blurb, world and tone. Check them against the Story act the set sits beside.
- [ ] **(owner)** New mechanics. Original names, simple enough for the AI to play well ([house rules](plan-expansion-slate.md#house-rules-for-every-new-mechanic)).
- [ ] Keywords and returning mechanics. Every set carries all 13 keywords, and 2 or 3 older named mechanics at low rarity. A Large set carries every named mechanic.
- [ ] Color pie, tribes, legends and tokens. Every token needs a card in the set that makes it.
- [ ] **(owner)** Theme decks: how many, which colors, which names.
- [ ] **(owner)** The set's Darlings deck for the shop: which legend leads it, and its name. Every set has one (owner, 2026-12-29).
- [ ] **(owner)** Gauntlet rungs: how many, which bosses.
- [ ] **(owner)** Set achievements: names and goals (section 6).
- [ ] **(owner)** Story Mode: whether the set's cards join the heroines' starter decks and reward pools, and whether a boss is held back for a later act.
- [ ] **(owner)** Extras, each a yes or no: card back, playmat, basic land style, new sweep personas.
- [ ] **(owner)** The locked card list, plus the good cards that were cut, kept in reserve.
- [ ] **(silent)** The approved brief and the locked list saved in `docs/expansions/drafts/`.

## 2. Rules and AI, if the set adds a mechanic

This lands before any card data.

- [ ] Engine rules and tests in `src/engine/`. Games between the existing shop decks must play move for move as before.
- [ ] **(silent)** Replay version: decide whether `REPLAY_LOG_VERSION` in `src/meta/Replay.ts` changes.
- [ ] **(silent)** The AI uses the mechanic, on Easy, Medium and Hard. Measure how often it does.
- [ ] **(silent)** The power scorer prices it: `src/power/scoreCore.ts`. The typecheck asks for a rate only for a new effect or trigger. Pearls, as tokens, were priced near zero until the balance lab.
- [ ] **(silent)** Draft bots value it: `src/meta/draftPicker.ts`. A card with no such role must read 0, so older sets' picks stay the same.
- [ ] **(silent)** The usage audit counts it: `scripts/mechanicUsage.ts` and `scripts/mechanicUsageCollector.ts`.
- [ ] Glossary entry, icon and generated card text ([steps](adding-cards.md#adding-a-keyword-or-a-named-mechanic)).
- [ ] **(silent)** The Duel shows it clearly on desktop and on the phone, at the largest text size and in high contrast.
- [ ] **(silent)** The Forge can build it: `src/forge/logic.ts`, `validate.ts` and `vocab.ts`. The typecheck covers new triggers only.
- [ ] **(silent)** Docs: [rules.md](rules.md), [keyword-map.md](keyword-map.md), [card-building-guide.md](card-building-guide.md) and [ai.md](ai.md).

## 3. Cards and the set itself

- [ ] **(silent)** An off switch first: a flag in `src/config/features.ts`, read by both `isLiveSet` and `livenessStamp` in `src/data/liveness.ts`. A set with no switch is live the moment it is merged.
- [ ] The set's id, title and blurb in `src/data/setTitles.ts`. Follow the typecheck errors from there: `CardDef.set` in `src/engine/types.ts` and the drop rates window in `src/ui/OddsModal.ts`.
- [ ] The card file in `src/data/cards/`, added to `src/data/catalog.ts`, with its own id prefix. Tokens go in `tokens.ts`.
- [ ] **(silent)** A test file for the set that pins the owner's card count and rarity counts, and that the switch hides everything.
- [ ] New tribes that a card's text names: `src/data/axes.ts`.
- [ ] Attack effects for every creature: `src/data/attackFx.ts`.
- [ ] **(silent)** The duplicate check against the whole pool, `npx tsx scripts/audit-overlap.ts all`, read against [the owner's rule](d8-near-duplicate-review.md#the-rule-approved-2026-09-28). It reads live cards only, so turn the set's switch on locally first. Also the local card database rebuilt with `terms --check` ([card-workbench](../.claude/skills/card-workbench/SKILL.md)).

## 4. Art

Art takes the longest. Start it the day the card list locks.

- [ ] **(owner)** The look, approved on a small first batch before the full run.
- [ ] Art bible entries for every creature and token, with the set added to `FILE_MAP` in `scripts/check-art-bible.ts`. `verify:docs` fails without them once the set is live.
- [ ] **(silent)** Prompts for every card that is not a creature: [spell-art.md](spell-art.md).
- [ ] **(silent)** A picture for every card and token in `public/assets/art/cards/`. A live card with no picture shows a drawn placeholder and nothing fails, so count them.
- [ ] **(silent)** A full-size check of every picture for hands, feet, weapons and stray figures, before the owner sees it.
- [ ] **(silent)** A look at every card's full-art face beside its regular one, and a hand setting where the text or the name hides what the picture is about: [art-pipeline.md](art-pipeline.md#full-art-framing).
- [ ] **(owner)** The owner's review, in the [art tracker](../scripts/art-tracker/README.md). Changed prompts go back into the art bible.
- [ ] **(owner) (silent)** The set icon: `src/art/setIcons.ts`. It must read at 21 px.
- [ ] **(owner)** The painted pack front, `pack-art-<set>.webp`, in the shared style, with its brief in [scene-art.md](scene-art.md#booster-pack-fronts-the-shared-style). `verify:docs` fails without it once the set is live.

## 5. The shop

- [ ] **(silent)** The booster, added at the end of `src/meta/boosterSkus.ts`. Price, the New chip and the drop to 450 gold for the fourth-newest set all follow from its place in that list.
- [ ] **(silent)** The pack front in `src/scenes/ShopScene.ts` (tint, art entry, `packTextureForSku` and the bake call) and in `src/scenes/PackOpeningScene.ts`. A missed step shows the Base Set pack.
- [ ] **(silent)** Theme decks in `src/data/starterDecks.ts`, at 500 gold, each with some SR or better cards, behind the set's switch.
- [ ] Shop text and featured cards for each deck: `src/data/deckInfo.ts`.
- [ ] **(silent)** A seeded pack test: only this set's cards, all of them reachable, at the shown rates.

## 6. Things to win and play against

- [ ] **(owner)** Set achievements in `src/meta/Achievements.ts`. A test fails when a live set has no goal for owning every card. Past sets have six to nine: own 25%, 50% and all of the set, own the headline legends or every UR, then one goal per new mechanic or main tribe. Rainbow and special versions are optional. The goal for winning with a deck of the set is built by itself (`src/meta/moreGoals.ts`). New legends need nothing: each one's first win pays 50 gold.
- [ ] **(silent)** Gauntlet bosses in `src/data/opponents.ts`: a Warchest deck, a Darlings deck, a portrait, a personality and a title each. Players also meet them in Practice.
- [ ] The set's Darlings deck, added at the end of `ALL_DARLINGS_PRECONS` in `src/data/darlingsPrecons.ts`, and hidden there until the set is live. Tests fail when a set has no deck, when a deck uses a card from a later set, and when a deck in the shop has no goal (`SHOP_DARLING_TITLES` in `src/meta/moreGoals.ts`). Measure it against the other Darlings decks with `npx tsx scripts/balance-matrix.ts --darlings-precons`.
- [ ] Gold for each new rung: `gauntletRungGold` in `src/config/rules.ts`.
- [ ] The highest rung in `worker/src/schema.ts`, so play stats accept it. The Worker then needs a redeploy (section 8).
- [ ] **(silent)** Story's endless run picks up new bosses by itself. Hold one back in `src/data/story/endless.ts`.
- [ ] **(silent)** Story starter decks and reward pools are fixed lists in `src/data/story/characters.ts`. New cards never join them by themselves. Run `npm run check-story` and the Story matrix after a change.
- [ ] **(silent)** The extras the owner said yes to: card backs and playmats in `src/meta/cosmetics.ts` (name the `set`, so the pickers hide them until it is live; a card back also needs a style in `src/ui/CardFrameFactory.ts` or `src/ui/cardBackSigils.ts` and a picture brief in [scene-art.md](scene-art.md), a playmat is colors only; `unlock` is `'default'` for a free one or the id of the achievement that grants it), land styles in [land-art.md](land-art.md). A set's card back also goes in `SET_CARD_BACKS` in `src/meta/duelCardBacks.ts`, so its opponents play with it.

## 7. Balance

- [ ] **(silent)** Every card scored at the current starting life, then a balance lab with the set mixed into the live pool. **(owner)** approves card changes.
- [ ] **(silent)** Each theme deck measured against the older shop decks.
- [ ] **(silent)** Each new boss measured at 200 seeds, with her own floor in `tests/ai/winrate.test.ts`. The top rung should be the hardest.
- [ ] **(silent)** The quick sweep with the set in the pool, run on the release branch, about two hours a pass. First add hand-built decks for the set to `scripts/quick-sweep/decks.json`. It includes every set that is still switched off ([metagame-sweep.md](metagame-sweep.md#the-quick-sweep)). Plan for two passes. **(owner)** approves card changes.
- [ ] **(silent)** The progression run at the new pool size (`scripts/progression-sim.ts`). It reads live cards only, so turn the set's switch on locally first. A bigger pool makes a full collection slower.

## 8. Release day

The general release steps are in [git-workflow.md](git-workflow.md#desktop-release-tags). These are the ones a set adds:

- [ ] **(silent)** Redeploy the play-stats Worker from the owner's PC before the release PR merges, if section 6 changed it.
- [ ] Turn the set's switch on.
- [ ] Update the tests that name the newest set, the rung count or the full-run gold. For The Brass Court these were `opponents`, `boosterSkus`, `meta`, `reserveMatrixDecks` and `shopRetail`, and the test that switches the set before it on and off (`pearls-and-plunder`).
- [ ] Run `npm run verify:docs`. It checks the pack front and the art bible only for live sets, so this is its first real run.
- [ ] **(silent)** Open the game with the switch on, on desktop and phone: shop, pack opening, Collection set filter, drop rates, glossary, the new decks and the new rungs.
- [ ] **(silent)** The set in the release notes, and the card count, set count and rung count in [README.md](../README.md).
- [ ] **(silent)** Status lines in [roadmap.md](roadmap.md), [plan-road-to-2.0.md](plan-road-to-2.0.md) and [plan-expansion-slate.md](plan-expansion-slate.md).
- [ ] **(silent)** Trailer, screenshots and store listings, if the owner wants them for this set.

## What earlier sets shipped with

Counted from the code on 2026-12-25, except the last two achievement counts, which come from [PR 757](https://github.com/vantaloomin/darling-blades/pull/757).

| Set | Cards | Theme decks | Rungs | Achievements | Extras |
| --- | --- | --- | --- | --- | --- |
| Ragnarök | 71 | 1 | 9-10 | 9 | Card back, playmat, lands |
| Silver Veil | 84 | 1 | 11-12 | 8 | Card back, playmat, lands |
| Grail Oath | 83 | 1 | 13-14 | 8 | |
| Nocturne Manor | 83 | 1 | 15-16 | 8 | |
| Dark Tales | 180 | 1 | 17-18 | 8 | Card back, playmat, lands |
| Yokai Nights | 120 | 1 | 19-20 | 8 | Card back, playmat |
| Sands of the Duat | 245 | 1 | 21-22 | 8 | |
| Starborne | 151 | 1 | 23-24 | 8, added in 1.8.1 | Card back |
| Drowned Deep | 252 | 1 | 25-26 | 8, added in 1.8.1 | |
| First Dawn | 166 | 1 | 27-28 | 6 | |
| Core Set II | 250 | 3 | none | 6, added in 2.1 | |
| Pearls and Plunder | 150 | 1 | 29-30 | 6 | Card back, playmat |
| The Brass Court | 264 | 3 | 31-32 | 8 | Card back, playmat |

## How the silent label was checked

Two trials on `release/2.1` on 2026-12-25, both thrown away afterwards:

- **A made-up set** was added with only what the typecheck asked for: an id, a title, a blurb and a drop rates entry. It had no icon, booster, pack front, deck, boss, achievement or switch. In the set, shop, pack and catalog tests, one failed: the set had no cards carrying the keywords.
- **Pearls and Plunder was switched on** with no achievements and no pictures. Eight tests failed, all on pinned names and numbers. (The AI and engine tests were not part of this trial.) `verify:docs` also failed on the pack front and the art bible. Nothing mentioned the achievements or the 150 missing pictures. The achievements have a test now.

The other silent labels come from reading the code and its tests. When a test starts to catch one, remove its label here.
