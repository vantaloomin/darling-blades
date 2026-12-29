<!-- source-of-truth: src/engine/types.ts, src/data/glossary.ts, src/ui/rulesText.ts, docs/rules.md · last-verified: 2026-09-29 · reference/mapping doc — shipped rows track the code; "Planned" rows record decided names for not-yet-built mechanics, not code · re-verify shipped rows when the referenced code changes -->

# MTG keyword map — Darling Blades terms (shipped + future)

The single reference for every Magic **evergreen** keyword and how it maps to
Darling Blades. Scope is evergreen only (the terms that appear in nearly every
Magic set); source list:
[en.wikipedia.org/wiki/List_of_Magic:_The_Gathering_keywords](https://en.wikipedia.org/wiki/List_of_Magic:_The_Gathering_keywords).

**Tap is deliberately out of scope** — it (and mana, the W/U/B/R/G colors, and
the `creature`/`enchantment`/`artifact`/`land` types) is generic gaming
vocabulary we kept unchanged when we de-MTG'd the rest (see
[plan-de-mtg-rethemes.md](plan-de-mtg-rethemes.md) scope table).

## How this game speaks

The de-MTG re-theme is a **full engine-id rename that already shipped**
(Tier-3, PR #14/#16, 2026-07-07). Unlike Hearthstone's display-only Taunt/Charge,
our engine's `Keyword` union *is* the Darling Blades vocabulary — the code says
`skyborne`, not `flying`. So a "mapping" here is historical (what the Magic term
was) plus the live id.

Read each row's **Status** as:

- **Shipped** — a value in the `Keyword` union (`src/engine/types.ts`) or an
  `EffectOp` (same file); the engine and reminder text speak the themed term.
  Reminders below are quoted from `KEYWORD_REMINDER` in `src/data/glossary.ts`
  (re-exported by `src/ui/rulesText.ts` for card-face callers).
- **Planned** — *not in the engine yet.* The name is **decided** — a themed label,
  or a kept Magic term where that word is generic enough (Equip, Sacrifice).
  **Adding one is a new engine feature, not a rename:** it touches
  `combat/legality.ts`, `combat/damage.ts`, `sba.ts`, the AI value heuristics, and
  the win-rate-floor tests — never a text swap. Do not ship the label without the
  mechanic behind it.
- **Kept** — generic vocab we intentionally did not re-theme.

Voice guide (for naming future keywords): one or two words from the
honor / blade / myth register (Three Kingdoms honor, Greek myth, Beastkin
instinct), non-colliding with existing labels, reading as *battlefield doctrine*
rather than mechanics.

## Evergreen keyword abilities

| Magic keyword | Darling Blades | Engine id | Status | Rule (reminder text) |
| --- | --- | --- | --- | --- |
| Flying | **Skyborne** | `skyborne` | Shipped | Can only be blocked by creatures with Skyborne or Warding Gaze. |
| Reach | **Warding Gaze** | `wardingGaze` | Shipped | Can block creatures with Skyborne. |
| First strike | **First Blade** | `firstBlade` | Shipped | Deals combat damage before creatures without First Blade. |
| Double strike | **Twin Blades** | `twinBlades` | Shipped | Deals combat damage both before and alongside other creatures. |
| Haste | **Warcry** | `warcry` | Shipped | Can attack and tap the turn it arrives. |
| Trample | **Overrun** | `overrun` | Shipped | Excess combat damage past its blockers is dealt to the player. |
| Vigilance | **Sentinel** | `sentinel` | Shipped | Attacking does not cause it to tap. |
| Defender | **Bulwark** | `bulwark` | Shipped | Cannot attack. |
| Deathtouch | **Deathblade** | `deathblade` | Shipped | Any amount of damage it deals to a creature is lethal. |
| Lifelink | **Blood Oath** | `bloodoath` | Shipped | Damage it deals also gains you that much life. |
| Hexproof | **Untouchable** | `untouchable` | Shipped | Cannot be targeted by spells or abilities your opponents control. *(one-sided — your own spells still reach it)* |
| Enchant | *(the aura system)* | — | Kept | Not a named keyword: represented by the `enchantment` card type + `scope:'attached'` statics ("Enchanted creature gets …"). "Enchantment" is kept generic vocab. |
| Equip | **Equip** *(kept)* | — | Planned | "Equip" kept as-is (generic enough). Needs an equipment / artifact-attach subsystem first — none exists today. |
| Flash | **Sudden** | — | Planned | "Play any time you could play a Charm." (Charm = our instant; today only whole card *types* are instant-speed, not a per-card keyword.) |
| Indestructible | **Unbreakable** | — | Planned | "Can't be destroyed by damage or by 'destroy' effects." |
| Menace | **Dreaded** | `dreaded` | Shipped | Cannot be blocked except by two or more creatures. *(1.3, with Gothic Monsters)* |
| *"Attacks each combat if able"* | **Rage** | `rage` | Shipped | Attacks every turn if it is able to. Not one of Magic's named evergreen keywords (Wizards prints the clause as reminder-style text on Juggernaut-class cards); named here because it is a real, reusable combat property. *(1.7, with the balance pass)* |
| Protection | **Aegis** | — | Planned | Quality-scoped (can't be blocked/targeted/damaged/enchanted by a quality) — the heaviest feature here. |
| Prowess | **Momentum** | — | Planned | "Whenever you cast a noncreature spell, this gets +1/+1 until end of turn." |

**Shipped: 13 of 19** (Rage is ours, not one of the 18 Magic evergreens). Enchant is present as a system (auras), not a keyword.
Missing as keyword abilities: Equip, Flash, Indestructible, Protection,
Prowess.

## Evergreen keyword actions

Magic's evergreen keyword *actions* are verbs an effect performs. We render them
as effect text, not as a named keyword a player collects — so the mapping is to
an `EffectOp` (`src/engine/types.ts`) or an engine mechanism.

| Magic action | Darling Blades | Engine op / mechanism | Status | Notes |
| --- | --- | --- | --- | --- |
| Scry | **Foresee** | `foresee` | Shipped | "Foresee N" — look at top N, bottom any subset. Themed Tier-3 (#66); a named Mechanic in the Glossary. |
| Mill | *(grind)* | `grind` | Shipped | "Put the top N cards of your deck into your graveyard." Internal op id `grind`; oracle text says the effect, never the word "mill". |
| Exile | **Sever** | `sever` / `severGrave` / `severTop` | Shipped | Creature→severed, top-N grave→severed, top-N deck→severed. Themed Tier-3 (#66) — the zone is `severed` ("severed cards never return"); a named Mechanic in the Glossary. |
| Counter (a spell) | *(cancel)* | `cancel` | Shipped | "Cancel target spell." |
| +1/+1 counter | **Mark** | `addCounters` | Shipped | "Put N +1/+1 marks on target creature." Player copy only (rulesText, glossary, rules.md); the engine op id and state field are unchanged. A named Mechanic in the Glossary. |
| Sacrifice | Sacrifice *(kept)* | — | Planned | "Sacrifice" kept as-is (generic enough). "Put a permanent you control into its owner's graveyard." Sacrifice **as an additional cast cost** shipped inside Rite (1.6); the standalone `sacrifice` op (as an effect) still does not exist. |
| Fight | **Hunt** | `hunt` | Shipped | *(1.9, First Dawn)* A bare verb keyword like Mark: "When this arrives, Hunt."; the spell form "Target creature you control Hunts." Glossary: "Your creature and its prey each deal damage equal to their Attack to the other, at the same time. First Blade and Twin Blades don't apply to a Hunt. The prey is a creature an opponent controls, unless the card says otherwise. A creature with Bulwark cannot hunt. A creature that hunts when it arrives can't be cast unless it has prey." Supersedes the kept name "Fight" (owner, 2026-09-28). A named Mechanic in the Glossary; rules in [rules.md](rules.md), Hunt. |
| Attach | *(aura attach)* | `scope:'attached'` statics | Kept | Internal — auras attach to a creature; not a player-facing keyword. |
| Tap / Untap | Tap / Untap | (core action) | **Kept — out of scope** | Generic action vocab, intentionally not re-themed (per user + de-MTG scope table). Listed here only for completeness. |

## Planned keywords — implementation notes

Names are **decided**; the mechanics are not built yet. Kept here so each ships in
a consistent voice with Magic-accurate semantics. The **How this game speaks**
rule applies: each is a new engine feature gated by the win-rate floors, never a
text swap.

| Name | For (Magic) | Reminder (draft) | Engine work it implies |
| --- | --- | --- | --- |
| **Equip** | Equip | "{cost}: attach to a creature you control. Equip only during your main phase." | An Equipment subsystem (artifact-attach, re-attach, falls off on death). Large. |
| **Sudden** | Flash | "You may play this any time you could play a Charm." | A per-card instant-speed flag on non-Charm cards + cast-timing legality. |
| **Unbreakable** | Indestructible | "Can't be destroyed by damage or by 'destroy' effects." | SBA + `destroy`/`massDestroy` op guards; AI value/removal heuristics. |
| **Aegis** | Protection | "Can't be blocked, targeted, damaged, or enchanted by [quality]." | Quality-parameterized guard across targeting, combat, damage, auras. Heaviest. |
| **Momentum** | Prowess | "Whenever you cast a noncreature spell, this gets +1/+1 until end of turn." | A cast-trigger + until-end-of-turn buff plumbing; AI sequencing value. |
| **Hunt** | Fight | "Your creature and its prey each deal damage equal to their Attack to the other." (full glossary text in the actions table above) | **SHIPPED (1.9, engine PR #498, A1.1b #500):** the `hunt` op in two forms (`hunter: 'self'` on an arrival, attack, Dawn, Duty or Empower; `hunter: 'target'` on a Charm or Ritual, hunter then prey), its damage on the shared creature-damage path combat uses (`applyCreatureDamage`), a default prey of an opponent's creature with `any` and `yours` overrides, Bulwark hunters refused, and an arrival Hunt's prey chosen at cast. blades-db translates it to "fight". |
| **Provoked** | Enrage *(approx.; ours needs the creature to survive and fires once each turn)* | "Provoked: [effect]." Glossary: "when this creature is dealt damage and survives, it does the listed effect; this triggers only once each turn" | **SHIPPED (1.9, engine PR #498):** the `provoked` `TriggerWhen`, fired in the state-based check after that check's deaths and dies triggers, once each turn by rule, creatures only, at most one per card; an untargeted effect resolves ahead of a dies trigger held for a Hauntlink window (the ruled exception). Not evergreen; recorded like Empower. blades-db translates it to "enrage". |
| **Sacrifice** | Sacrifice | "Put a permanent you control into its owner's graveyard." | A `sacrifice` `EffectOp` (as cost and as effect); death triggers already exist. |
| **Hauntlink** | Reconfigure *(approx.)* | "Hauntlink {cost}: At Charm speed, link this to a creature you control or move it to another. This dies with its host." | **REVISED (1.6):** Charm-speed, stack-free battlefield action on Artifacts/Enchantments, one host pointer, immediate repeatable movement, state-driven linked battlefield underlays, and linked-carrier death when the host leaves play. The former alternate-cast mode remains only for old replay revisions. |
| **Skim** | Cycling | "Skim {cost}: Discard this card, then draw a card." | **SHIPPED (1.4, engine PR #108 + UI PR #112):** `CardDef.skim {cost}` — the engine's first non-cast mana-paying action, full instant speed, off-stack by design (S1), opens response windows via `hasCastableInstant`; AI smoothing gates with a deck-out guard at all difficulties; Cast/Skim chooser in DuelScene. Kept in this table although Cycling is not evergreen. |
| **Retell** | Flashback | "Retell {cost}: You may cast this from your graveyard, then sever it." | **SHIPPED (1.4, engine PR #108 + UI PR #112):** `CardDef.retell {cost, ops?}` — the first alternative cost, Rituals/Charms from your own graveyard only, severed on every exit incl. the cancel op; the optional `ops` override powers dual-mode cards (The Sleeping Curse). Graveyard-modal Retell chips in DuelScene. Not evergreen; recorded like Empower. |
| **Empower** | Kicker | "You may pay an additional {cost} as you cast this. If you do, [the empowered effect]." | **SHIPPED (1.3, engine + duel-UI chooser):** `CardDef.empower {cost, ops}`, empowered flag on the cast action, combined-cost pricing in `validateAction`/the mana solver, trigger-safe riders in `resolve.ts`, AI pricing at every difficulty, and a cast-time chooser shown only when the extra cost is payable (user decision 2026-07-17). Kept in this table because Kicker is not evergreen; listed as shipped for the record. |
| **Rite** | Emerge / sacrifice-additional-cost family *(approx.; the truer analog is Yugioh tribute summoning)* | "Rite N: As an additional cost to cast this, sacrifice N creatures." | **SHIPPED (1.6, engine PR #223, Sands of the Duat):** `CardDef.rite {n}` + `castSpell.sacrifices` (additive field, no replay bump), sacrifice paid before the spell reaches the stack with the fodder's dies triggers batched in battlefield order (no observer-dies trigger exists by design), canonical-set enumeration with permissive validation, `ritePolicy` AI (protect the best body, feed the cheapest). Sacrifice-picker UI owed with the first Rite card data. |
| **Nine Lives** | Undying *(approx.)* | "When this dies with no marks on it, return it to the battlefield with a mark on it." | **SHIPPED (1.6, engine PR #224, Sands of the Duat):** `CardDef.nineLives`, one shared post-dies hook behind `fireTriggers` covering every death path incl. Rite sacrifice; returns once via the mark, in battlefield order after batched deaths; instance-identity graveyard lookup; full board leaves the card buried (raise precedent). Flat AI value bonus while unmarked. |
| **Preserve** | Embalm *(approx.)* | "Pay {cost} and Sever this card from your graveyard: create a token copy of it. Use only during your main phase." | **SHIPPED (1.6, engine PR #225, Sands of the Duat):** `CardDef.preserve {cost}` + the stack-free main-phase `preserveCard` action (replay log v9; rules revision unchanged), one-way Sever, token copy via the new permanent-level `isToken` flag (evaporates on destroy/sever/recall, never re-buried), `preservePolicy` AI across all brains. Graveyard chip UI owed with the first Preserve card data. |
| **Duty** | Activated ability with {T} in its cost *(the "tap ability"; not a keyword in Magic, but the shape every set since Alpha has printed)* | "Tap this permanent, and pay any listed cost, during your Morning or Afternoon to perform its Duty. A permanent cannot tap the turn it arrives unless it has Warcry." | **SHIPPED (1.8, engine PR #355; AI and duel UI PR #359):** `CardDef.activated {cost:{tap, mana?}, ops, targets?}` + the stack-free main-phase `activate` action with inline targets (replay log v12; rules revision unchanged), `activatedBlockers`/`canActivate` legality, off-stack resolution followed by a state-based check, Foresee continuation under the activator's context, creature/artifact/enchantment carriers only (never lands, never beside Hauntlink or `manaAbility`), `activatedPolicy` AI at every difficulty (non-creatures use free abilities early, creatures only after combat). The card face shows the tap pip, never the word; the glossary teaches the name Duty and blades-db translates it to "activated ability". Tap itself stays out of scope above; this row is the ability shape, not the verb. |
| **Whispers** | Madness *(the cast-from-discard shape; timing differs)* | "Whispers {N}: while this card is fresh in your graveyard (it came from a hand or a deck, and your opponent's next Dawn has not come), you may cast it for {N}." | **SHIPPED (1.8, engine PR #367):** `CardDef.whispers {cost}` + `castSpell.whispers` on the existing action (replay log v13, rules revision unchanged); the `whispersUntilDawnOf` marker written only for hand and deck origins and cleared at that player's Dawn; Retell's graveyard source model; window rules of the card's own type; never beside Retell, Rite, Hauntlink or X, no Empower. AI and duel UI in PR #368. blades-db translates it to "madness". |
| **Tithe** | Emerge *(approx.; the discount-by-sacrifice shape, any number of bodies)* | "Tithe: as an additional cost to cast this, you may sacrifice any number of creatures; each two Defense among them pays one generic mana." | **SHIPPED (1.8, engine PR #367):** `CardDef.tithe {per: 2}` + `castSpell.tithe` with the fodder in Rite's `sacrifices` field; `castCost` takes floor(Defense / 2) off the generic part only; canonical-set enumeration with permissive validation; Rite's payment order and creature-cap rule; never beside X, Retell, Hauntlink, Whispers or Rite. Horror-only is a per-set catalog test, not the validator. `tithePolicy` AI and the sacrifice picker in PR #368. blades-db translates it to "emerge". |
| **The Mandate** | The Monarch *(approx.)* | "A seal no one holds until a card claims it; at your Dawn, if you hold it, draw a card; when your creatures deal combat damage to the player who holds it, you claim it." | **SHIPPED (2.0, Core Set II):** a holder on the game state, claimed by a card's effect or by combat damage to the holder; cards read it with the `youHoldMandate` and `youDontHoldMandate` conditions. |
| **Sworn** | *(no close match; an ability word on a board condition)* | "Sworn: [effect]." Glossary: "active while you control a legend creature; a Sworn ability works only while it is active." | **SHIPPED (2.0, Core Set II):** `condition: 'swornActive'` on an ability or a static. |
| **Pearl** | Treasure / Clue *(approx.; the one-use artifact token)* | "Artifact tokens with one use each; you control at most one of each kind, and a second one is sold for 1 life." | **SHIPPED in the engine (2.1, PR #745), live with 2.1.0:** five tokens in `src/data/cards/pearls.ts` made by the ordinary `createToken` op, each a `{2}, tap` Duty that severs itself; kind and limit in `src/engine/pearls.ts`. Rules in [rules.md](rules.md). |
| **Plunder** | Raid / "whenever this deals combat damage to a player, create a Treasure" *(approx.)* | "Plunder a Tide Pearl." Glossary: "when this deals combat damage to a player, create the named Pearl." | **SHIPPED in the engine (2.1), live with 2.1.0:** no field of its own. It is a `combatDamageToPlayer` trigger whose op makes a Pearl (`isPlunder`), and the card text prints the word. |
| **Hoard** | Ferocious / Metalcraft *(approx.; an ability word on a board condition)* | "Hoard: [effect]." Glossary: "active while you control a Pearl of any kind; a Hoard ability works only while it is active." | **SHIPPED in the engine (2.1), live with 2.1.0:** `condition: 'hoard'` on an ability or a static; the Festival Dragon alone reads one kind, `{ kind: 'controlsPearl', pearl }`. |
| **Full Steam** | Metalcraft | "Full Steam: [effect]." Glossary: "active while you control 3 or more artifacts; Pearls don't count; a Full Steam ability works only while it is active." | **BUILT in the engine (2.2), waiting for The Brass Court:** `condition: 'fullSteam'` on an ability or a static; the count is in `src/engine/fullSteam.ts`. |
| **Salvage** | Modular | "Salvage 2." Glossary: "arrives with this many Marks; when it dies, its Marks move to another artifact creature you control." | **BUILT in the engine (2.2), waiting for The Brass Court:** `CardDef.salvage`, artifact creatures only, never beside Nine Lives or Rig. The move is an ordinary trigger target choice. |
| **Rig** | Equip / Reconfigure *(approx.)* | "Rig {2}: the creature wearing this gets +2/+2." Glossary: "pay the listed cost during your Morning or Afternoon to attach this to another creature you control; that creature gets the listed bonus; if it leaves, this stays behind as a creature." | **BUILT in the engine (2.2), waiting for The Brass Court:** `CardDef.rig {cost, linked}` and the `attachRig` action. A worn rig reads a second definition of its card (`wornRigId`), an artifact with one attached static, so nothing that asks for a creature finds it. Unlike Hauntlink it is a creature, moves only on your own turn and outlives its wearer. |
| **Promote** | Mutate / level up from a named type *(approx.)* | "Promote {2}{W} from a Human." Glossary: "cast this for the listed cost on top of a creature you control of the named type; everything on that creature stays, including damage; this can attack this turn if that creature could; when this leaves, each card underneath goes to its owner's graveyard." | **BUILT in the engine (2.3), waiting for The Broken Sky:** `CardDef.promote {cost, subtype}` and `castSpell.promoteFrom`. The replaced card is kept in `Permanent.under`. Unlike Mutate, the new card's text replaces the old one's. |
| **Downfall** | *(no close match; a death price, as "When this dies, you lose N life")* | "Downfall 3." Glossary: "when this dies, you lose the listed amount of life." | **BUILT in the engine (2.3), waiting for The Broken Sky:** `CardDef.downfall`, creatures only, paid at once on death. |

## Shipped format terms

| Term | Status | Rule |
| --- | --- | --- |
| **Standard** | Shipped | The constructed format's player-facing name (owner, 2026-08-18): a 40-card all-spell deck with a 10-land Warchest and a 5-card opening hand. The engine format id stays `warchest`. |
| **Warchest** | Shipped | The land system every deck carries: 10 lands beside the deck, up to 5 of them duals. "Warchest" names the system, never the format (that is Standard). |
| **Warchest Reserves** | Shipped | The lands in your Warchest that are not yet in play. Each turn, move one of them into your Active Warchest. |
| **Active Warchest** | Shipped | Your deployed Warchest lands. Dual lands arrive tapped; destroyed basic lands return to your Reserves. |
| **Darlings** | Shipped | An 80-card singleton deck in its Darling's colors with a 10-land Warchest. |

## Naming rules (collision guard)

- **Skyborne / Warding Gaze** pair by name (flier + the sentinel that watches the
  sky). **Warded** is therefore banned as a label — it shadows Warding Gaze — so
  Protection took **Aegis**, not Warded.
- **Sentinel** (vigilance) and **Bulwark** (defender) are both defensive and are
  kept lexically distinct on purpose — players confuse similarly-named defensive
  keywords.
- The **blade** motif (First Blade, Twin Blades, Deathblade) is intentional — the
  world is *Darling Blades* — but each stays otherwise unambiguous.
- **Untouchable is one-sided** — the reminder must say *your opponents* can't
  target it; never shorten to "can't be targeted" (`rules.md` Keywords table).
- New themed labels were collision-checked against the shipped set: **Aegis**,
  **Sudden**, **Unbreakable**, **Dreaded**, **Momentum**, and **Empower**
  don't shadow any existing label. (Equip and Sacrifice keep their generic
  Magic names; Fight shipped as Hunt, below.)
- **Empower** (Kicker, decided 2026-07-17) was chosen over Tribute/Invoke:
  it describes the mechanic rather than the set, and unlike Surge, Escalate,
  Overload, or Entwine it is not a Magic keyword (the distinctiveness rule
  that retired "saga").
- **Skim** (Cycling) and **Retell** (Flashback), decided 2026-07-23 for Dark
  Tales: both replace Magic-distinctive keywords under the same rule.
  Rejected for collision: Encore, Echo, and Rebound are all real Magic
  keywords; Skim/Retell shadow nothing in the shipped label set.
- **Hauntlink** (approximately Reconfigure), confirmed 2026-07-28 for Yokai Nights: not a Magic
  keyword (Bestow/Reconfigure are the nearest analogs and neither word is
  reused), and it shadows nothing in the shipped label set.
- **Rite / Nine Lives / Preserve**, ratified 2026-08-17 for Sands of the Duat:
  the real keywords in each analog family were deliberately avoided — Tribute
  is a Theros keyword, Embalm and Eternalize are Amonkhet keywords, Ascend is a
  Rivals keyword. "Nine Lives" IS a printed MTG card name; the owner
  acknowledged the collision and kept the mechanic name, with the standing
  consequence that no CARD in the set may be named "Nine Lives"
  (plan-duat-creative.md, resolved ruling 5). Preserve was picked over Mummify
  so the mechanic survives outside Egypt.
- **Hunt / Provoked**, ruled 2026-09-28 for First Dawn: Fight and Enrage are
  both Magic keywords, so neither is reused. Hunt is a verb keyword that
  follows Mark ("When this arrives, Hunt."), and its default prey lives in
  the glossary, never on the card. Ten shipped card names contain the
  letters "hunt" (four the whole word: Alpha of the Wild Hunt, Rune of the
  Hunt, Wild Hunt Matriarch, Hunt the Boar); the glossary detects the
  mechanic from the `hunt` op, never from a name, so none of them teaches
  it. Provoked has no reserved art tell.
- **Pearl / Plunder / Hoard**, ruled 2026-12-24 for Pearls and Plunder. "Hoard"
  and "Plunder" appear in Magic card names but are not Magic keywords.
- **Full Steam / Salvage / Rig**, ruled 2026-12-26 for The Brass Court. July's
  draft called the first one Contraption, which is a card type in Magic.
- **Promote / Downfall**, chosen 2026-12-27 for The Broken Sky. Neither is a
  Magic keyword. "Ascend" was the first idea for Promote and is one.

## Cross-references

- **Shipped semantics of record:** [rules.md](rules.md) → *Keywords* table (the
  exact implemented behavior of the 11).
- **How the labels/reminders are generated:** `KEYWORD_NAMES` / `KEYWORD_REMINDER`
  in `src/data/glossary.ts`, which also owns `MECHANIC_NAMES` /
  `MECHANIC_DEFINITIONS` and the Glossary scene's sections. It lives in the
  pure data layer because Collection search reads it too, and the layer-purity
  lint forbids `src/meta` from importing `src/ui`. Authoring note in
  [adding-cards.md](adding-cards.md).
- **Why the engine ids are themed (the rename that shipped):**
  [plan-de-mtg-rethemes.md](plan-de-mtg-rethemes.md); the superseded display-only
  proposal is [plan-keyword-rethemes.md](plan-keyword-rethemes.md).
