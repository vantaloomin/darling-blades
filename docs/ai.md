<!-- source-of-truth: src/ai/AIPlayer.ts, src/ai/EasyAI.ts, src/ai/MediumAI.ts, src/ai/HardAI.ts, src/ai/ScriptAI.ts, src/ai/determinize.ts, src/ai/evaluate.ts, src/ai/value.ts, src/ai/combatPlans.ts, src/ai/targeting.ts, src/ai/activatedPolicy.ts, src/ai/ritePolicy.ts, src/ai/tithePolicy.ts, src/ai/whispersPolicy.ts, src/ai/discardPolicy.ts, src/ai/sacrificePolicy.ts, src/ai/preservePolicy.ts, src/ai/hauntlinkPolicy.ts, src/ai/promotePolicy.ts, src/ai/landPolicy.ts, src/ai/darlingPolicy.ts, src/ai/foresee.ts, src/ai/huntPolicy.ts, src/ai/personality.ts, src/ai/NoisyAI.ts, src/ai/tiers.ts, src/data/opponents.ts, src/data/draftPersonas.ts, src/meta/draftPicker.ts, scripts/balance-matrix.ts, tests/ai/winrate.test.ts, tests/ai/rungSmokes.test.ts, tests/ai/documentedBehaviour.test.ts, tests/ai/huntProvoked.test.ts, tests/ai/huntPolicyA2b.test.ts, tests/ai/huntSpend.test.ts, tests/ai/creatureDutyMorning.test.ts, tests/ai/aiGaps191.test.ts, tests/meta/draftHuntProvoked.test.ts, docs/plan-ai-modernization.md · last-verified: 2026-10-23
     If you change those files, update this doc or re-verify the date. -->

# AI

Three difficulties, one interface, one hard guarantee: **no AI reads hidden
information.**

## The interface

```ts
// src/ai/AIPlayer.ts
export interface AIPlayer {
  chooseAction(view: PlayerView, legal: Action[]): Action;
}
```

Every difficulty implements this and receives **only** the redacted `PlayerView`
(from `Game.viewFor`) plus the legal action menu. The opponent's hand and both
libraries are counts, not cards (see [architecture.md](architecture.md) →
"Hidden information"). Honesty is by construction: there is no back door to the
raw state.

## Easy

`src/ai/EasyAI.ts` plays a coherent game — curves out, plays lands, swings — but
loses on tactics. Its deliberate-weakness list, quoted from the class header:

> Easy: plays lands, curves out roughly, and swings — but loses by tactics.
> Deliberate weaknesses (from the plan): all-in-or-nothing attacks, single
> blocks only, no chump blocking until life ≤ 5, never holds up reactive mana,
> passes 85% of response windows, keeps almost any opening hand, and picks a
> random legal action 20% of the time in main phases.

Concretely in the code:

- **Mulligan:** keeps almost anything — keeps with 1–6 lands, hard-keeps after 2
  mulligans. In reserve formats (Warchest/Darlings, where decks hold no lands and
  `landReserve` is set on the view) it keeps every hand — the land band would
  otherwise mulligan everything.
- **Main:** 20% of the time picks a random non-concede action; otherwise plays a
  land, else casts the biggest affordable spell, else passes.
- **Duty:** the shared policy without a combat forecast: a tap-only Duty in
  main one, a paid one only in main two. Easy was deliberately left on this
  simple timing when Medium and Hard learned to use a paid Duty before
  combat (1.8.1, see Duty timing below).
- **Attack:** all-in when its blocker demand (a Dreaded attacker demands two
  blockers) plus the `easyAllIn` margin meets or beats the opponent's untapped
  blockers, otherwise attacks with nothing — the signature Easy weakness. Rage
  bodies are compelled by the engine and attack regardless.
- **Block:** one blocker per attacker, prefers blocks that kill or survive,
  chump-blocks only when at life ≤ 5. Since phase C (2026-09-16) "kills" counts
  only hits the blocker lives to make (an attacker with firstBlade or
  twinBlades that kills it in the first sub-step gets no return hit) and
  "survives" counts a twinBlades attacker's two hits; nothing else about
  Easy's combat changed.
- **Respond:** passes 85% of windows; otherwise a random useful Charm, or a
  Skim when no Charm is castable. The Hauntlink window is a policy call, not
  a coin flip (phase B). Empower's extra mana is charged the develop score of
  the spell it displaces, so an affordable rider is no longer always paid.
- **Hand-size discard:** a uniformly random legal set (the loot discard uses
  the shared `discardPolicy` like every other brain).
- **Hunt and Provoked (1.9):** never hunts its own creature, or aims damage
  at its own Provoked creature, when it could avoid it (see "Hunt and
  Provoked: Medium, Easy and the draft" below).

Easy has its own seeded RNG (`createRngState`) so its randomness is reproducible.

## Medium

`src/ai/MediumAI.ts` is rule-based priorities with **one-step trade math** and no
lookahead. From its header: "Plays a fair game of attrition — lethal checks,
profitable trades, removal on the biggest threat, trick-risk respect — but no
lookahead." Its rules:

- **Mulligan bands** are tighter than Easy's: on a fresh hand keep with 2–5
  lands; after a mulligan keep with 1–5; hard-keep at 2 mulligans. In reserve
  formats the land bands would mulligan every landless hand, so it judges curve
  instead: keep a fresh hand with ≥ 2 spells castable by turn 3 (mana value ≤ 3),
  ≥ 1 after a mulligan; `mulliganShift` moves those thresholds the same way.
- **Main phase priority order** (`main`):
  1. **Lethal to the face** — if a spell's own ops deal the opponent's life or
     more (targeted burn, targetless face damage, life loss, drain, and their
     combinations, at the spell's real cost including its Whispers or Retell
     mode), cast it (phase A, 2026-09-15).
  2. **Removal on the opponent's best creature** — only when it actually kills
     the target (`removalKills`) and the target is worth it (value ≥ 0.8× the
     spell's cost and ≥ 2.5).
  3. **Burn as reach** — once the opponent is at ≤ 8 life, throw burn at the
     face.
  4. **Develop** — cast the highest-value permanent or Ritual; a spell's body
     is valued through the same op valuator the triggers use, so Rituals are
     ordered by what they do rather than by mana value (phase A). Creature
     wraths and symmetric damage sweeps are removal under the asymmetry gate:
     cast when behind on board, held when ahead. Charms are held for windows;
     buff auras go on its own creatures and debuff auras on enemies.
- **Combat** is delegated to the shared planners (`chooseAttackers`,
  `chooseBlocks` in `combatPlans.ts`). Since phase C every planner decision
  runs through one sub-step exchange model (`combatExchange`) that matches
  the engine's damage code: firstBlade and twinBlades strike in the first
  sub-step, twinBlades strikes again in the normal one (firstBlade plus
  twinBlades is two hits, not three), casualties leave between sub-steps, and
  a body killed before it strikes deals nothing. An unblocked twinBlades
  attacker connects for twice its attack in the attack score, the lethal
  check, the overrun spill and the defender's incoming-damage pressure. A
  sentinel attacker is not charged the holdback penalty, because attacking
  does not tap it.
- **Trick-risk** (`trickBuff`) is **evidence-gated**: defenders are inflated by
  +2 only when the opponent has **≥ 2 open mana sources AND ≥ 1 card in hand
  AND has shown ≥ 1 Charm this game** (checked against the public graveyard —
  honest information only). The gate was added after the 2026-07-02
  difficulty-gap investigation: paying a phantom +2/+2 tax on *every* combat
  against anyone with untapped lands measurably loses more than the occasional
  trick blowout it prevents — vs Easy on the creature-only starter pair the
  gate moved Medium 61.0% → 75.5%, and the gated Medium beats the ungated one
  head-to-head (54–59%) even on trick-heavy deck pairs. The full measurement
  history lives at the change site in `src/ai/MediumAI.ts`.
  **`HardAI.openManaBuff` applies the same gate** to Hard's combat baselines,
  so neither brain pays the tax on unbacked open mana.
- **Removal rules** (`removalKills`): a `destroy` always kills; a `damage` spell
  kills only if `n ≥ toughness − marked damage`.
- **Responses / end step:** counter a big enemy spell (mv ≥ 4), a spell hitting
  its best creature, or a `massDestroy`; remove a dangerous attacker; pump a
  creature to win or survive a fight; after blocks, spend a targetless team
  pump when the combat forecast saves a friendly fighter or kills another
  enemy, adds lethal, or adds damage at least equal to the cast's mana cost.
  The fight rule works on attack and defence, reads granted keywords such as
  Overrun, and respects combat-damage prevention. Spend spare removal and free card-draw at
  the opponent's end step. Since phase A (2026-09-15) the ladder also reads the
  shapes it used to leave in hand: **fog** when the incoming damage is lethal or
  drops it under the life curve's knee, or saves a blocked body worth more than
  the cast; **precombat taps** (offensive when the attack becomes lethal or
  clearly profitable by the combat forecast, defensive when the blocks improve;
  `tapAll` only for lethal); **debuffs** as removal when they kill and as a
  fight flip otherwise; **mark placement and transfer** by survival and
  thresholds, with enemy mark removal treated as removal; and **bounce-to-save**
  for an owned creature under lethal targeted removal or a losing block. Every
  rule reads the redacted view and the legal menu only.
- **Hunt and Provoked (1.9):** a self-Hunt or a friendly Provoked source
  only when it beats the plain choice by a card; an arrival hunter ranked by
  its Hunt; a Hunt spent from hand (a Hunt spell, an Empower Hunt) only when
  it kills and nets a card, and a Hunt Charm held for the opponent's turn
  (wave 4; see "Hunt and Provoked: Medium, Easy and the draft" below).
- **Duty:** a tap-only Duty in main one unless its body could attack (since
  wave 4 such a body's Duty goes first when the forecast, planning the attack
  without that body, says it buys more); a
  paid Duty in main one only when it buys the attack something (a lethal one
  ahead of a Hauntlink link, Preserve and every cast unless a spell in hand
  wins on its own), otherwise in main two after developing (1.8.1, Duty
  timing below).

Medium **deliberately does not model face-down information** beyond "open mana
plus a demonstrated Charm = maybe a trick," and it never knowingly holds back
a beneficial play.

## Hard

`src/ai/HardAI.ts` uses **Medium as a baseline and candidate generator**, then
runs **honest simulation** on a determinized clone of the real engine. From its
header: "the real engine plays each candidate line through several sampled
hidden-card worlds (see determinize.ts) and the averaged evaluation picks the
winner. No hidden information is ever read."

One construction detail is load-bearing: HardAI's **internal Medium brains are
built on `simDb(db)`**, the stand-in-augmented card db. Inside lookahead worlds
those brains are handed sim views full of `__unknown_*` ids; a raw-db brain
throws on them, which used to **silently collapse every lookahead world to
`-Infinity`** from about turn 3 on. Fixing that was worth +15pp of win rate on
its own (see the history below).

### Determinize (the honest substitute for seeing hidden cards)

`src/ai/determinize.ts` builds a simulatable `Game` from a `PlayerView` — a
**public-information opponent model**:

- **Your own hand is exact**; your deck, and the opponent's hand + deck,
  are hidden and get filled with **stand-ins**.
- The stand-in pool has six categories (land, removal, trick, 2/3/4-drop
  creatures — all colorless with generic costs, so the model never suffers
  imaginary color screw), and the mix comes from **deck-shape priors minus
  what's already public** (battlefield + graveyard). Nothing ever reads real
  hidden state; the fill depends only on `(view, seed)`.
- **The shipped priors are deliberately conservative — effectively inert**:
  land/interaction fractions at zero, curve weight all on the 3-drop, so every
  hidden card is the middling **3-mana 2/2** stand-in. Simulated opponents
  develop at a plausible "average topdeck" rate, hold no castable instants, and
  so **auto-pass response windows** — which matches the information Hard
  actually has.
- Multi-world machinery exists: each seed deals one plausible hidden-card
  world, and Hard averages scores across `SIM_SEEDS`. At the shipped inert
  priors every world is identical, so a single seed carries the full signal;
  the seed list is the hook for probabilistic priors.
- `simDb(db)` registers the stand-ins so the sim (and Hard's internal brains —
  see above) can look them up.

**Richer opponent models were built and measured — and all lost.** On the
200-game Hard-vs-Medium gate: guaranteed land/cost-curve development 49%
(the simulated counterattack outgrows reality and drowns the candidate margins
that drive attack holdback); always-held removal/tricks 50% (every line looks
equally doomed, so the search stops deviating from Medium); seed-sampled
interaction over 3 worlds 49.5% (sim tricks fire against Hard's own blocks in
the counterattack half, taxing exactly the holdback candidates that win games);
trick-only / curve-only variants 49.5% / 60.5% vs a 61.5% same-code baseline.
The numbers live in the `determinize.ts` module header. Hard's edge lives in
**engine-exact combat math on the public battlefield**; an inert hidden-card
model keeps that signal clean. The category/prior machinery stays as the tuning
surface for future pools where real decks punish attacks more often.

### What Hard actually searches

Hard defers to Medium where the sim adds nothing, and searches where the
engine's exact firstBlade/overrun/deathblade math beats any heuristic:

- **Main phase** (`searchMain`): Medium's choice is the baseline; Hard then
  simulates a whitelist of alternatives against it: Skim, Empower, Retell,
  Whispers, Rite and Tithe casts, the vocabulary casts (qualified targets,
  pairs, creature Retell), one Preserve, one Duty, and Darling casts, capped at
  eight ordinary candidates beyond the always-searched Rite, Tithe and
  vocabulary ones. Since phase A (2026-09-15) **`passStep` is a candidate**
  (it must strictly outscore Medium's cast in the sim) and a creature cast in
  main one is compared against holding it for main two at the same settled
  endpoint; across the gate games the pass won 2,643 main decisions and the
  hold 305, out of about 109,000. The ordinary candidate cap is seven plus the
  pass slot. Since 1.8.1 a Morning Duty whose forecast attack is lethal is
  taken before the search, and any other paid Duty chosen in main one is
  checked the way the attack search checks an attack: the Duty now against a
  pass to combat, each played through the opponent's counterattack; when
  holding wins by +0.75 the Duty is struck and Medium picks again (Duty
  timing below).
- **Attacks** (`searchAttack`): Medium's attack set is the baseline. Hard runs
  a **full-turn attack lookahead** — each candidate set plays through the
  opponent's whole counterattack turn (`lookahead`) before evaluation, so the
  race is visible. Candidates: all-in, no-attack, drop-one, **drop-two**
  (over-extension often hides behind any single drop), and add-one variants.
  It keeps Medium's plan unless the baseline already wins outright (score
  ≥ 1e5) or a candidate clears it by a real margin (+0.75).
- **Blocks** (`searchBlocks`): a **greedy hill-climb from Medium's
  assignment**. Each round tries every single modification — unblock one, add
  a free blocker to any attacker (gang blocks up to 3), or move an assigned
  blocker (never onto a full gang of three, never leaving a Dreaded attacker
  singly blocked; phase C) — and the engine plays each assignment through combat damage. Up to
  4 rounds; a deviation must clear Medium's plan by **+1.5 sim score** (any
  margin if Medium's plan simulates into a loss). Blocks resolve this turn on
  public information, so this is where the sim is most trustworthy.
- **Responses** (`searchResponse`): Medium's rule-list choice is the baseline;
  candidate casts are **scored by the same simulation** and upgraded on the
  same +1.5 margin — terminal discoveries (a cast that wins, or dodges a loss
  Medium's choice would suffer) clear any margin for free.

The margins exist because the inert opponent model makes small eval deltas
noisy — deviations must earn their keep.

**Cost (1.9 lane F, 2026-09-28).** A go-wide game cost the Hard brain about
ten times a midrange one, which kept the weenie persona out of the 1.8
sweep. A CPU profile of greedy weenie against the prefab field put 54% of
the time in the attack lookahead, 22% in block simulations and 9% in the
main search; underneath, 42% was the engine deep-copying the whole legacy
state on every submit, and 17% the combat planner recomputing each
creature's effective stats for every blocker and attacker pair. Two
decision-preserving changes cut it: a per-call board memo in
`combatPlans.ts` (stats, `permValue`, `canBlock` and duel results, keyed by
instance id in nested maps) plus a per-decision cache of simulated block
plans in `searchBlocks`, and an engine `legacyState` that copies only the
fields it keeps. Weenie games went from 1,441 to 681 ms (2.1x) and midrange
from 177 to 100 ms (1.8x). The proof that no decision changed is
`scripts/action-log.ts`: seeded games recorded action for action and
compared, with 0 divergences over the warchest, Darlings and classic sets
(about 25,000 actions each) and an old-versus-new engine differential over
11,000 games; lane A reuses the same harness for its Hard reads. Capping
the attack search (8 candidates: 1.8% of attack choices change for about
12% of weenie time) was measured and not taken, because it changes play.

### The evaluation function

`src/ai/evaluate.ts` scores a position for the player to move. Inputs:

- **Life differential, convex per side** — `14 * tanh(life / 9)`. Life is nearly
  worthless at 20 and precious near 0, so chip damage at high life never outbids
  real board material.
- **Board material** via `permValue` (`src/ai/value.ts`), with **until-EOT buffs
  stripped** (a pumped creature is not lasting value), a **0.85× tapped discount**
  and a **0.92× summoning-sick discount**.
- **Card advantage** — 1.2 per card, placeholder cards counted (they represent
  real cards).
- **Mana development** — 0.4 per land differential.
- **Clock** — rewards your power beyond half the opponent's life; penalizes their
  power beyond your life (`0.6 * max(0, myPower − their.life*0.5)` and
  `−1.5 * max(0, theirPower − my.life)`).
- **Marks beyond the bodies** (`markedBoardValue`, 2026-09-03) — each
  mark-gated ability in play (`controlMarked`, `markedThreshold`) earns its ops'
  worth times progress squared toward its need, paying 1.5× once the gate is
  met, because the one-turn lookahead ends before any dawn trigger fires; the
  same abilities still in the AI's own hand count at half weight so the board
  is built before the payoff is cast; and every Propagate source in hand (up
  to two) adds 0.3 per marked creature on board. The opponent's term reads the
  board only.
- **Terminal states dominate** — win `+1e6`, loss `−1e6`, draw `−500`.

`permValue`/`cardValue` (`value.ts`) score a card by mana value + (P+T)/2 +
keyword bonuses + a lord/legendary and triggered-ability premium. Since 1.8.5
the combat keywords with a measured attack shape (Skyborne, Twin Blades, First
Blade, Blood Oath, Warcry, Bulwark, Deathblade) scale with the carrier's
attack: printed on a hand card, effective on the battlefield, after the rider
for an awakening or Hauntlink grant. A 3-attack creature keeps its old value;
Deathblade shrinks as attack grows (plan-1.8.5 lane 4). On the
battlefield a marked creature carries a further **0.5 premium plus 0.15 per
extra mark** (`markedBodyValue`): a mark is what Propagate compounds and what
thresholds count, so it tips even trades in combat and block math without
turning the body into an untouchable. Two more board-shaped corrections came
from the 2026-09-03 seeded pass on Starborne's threshold cards, where the hard
AI was casting Propagate bodies and mark-all spells into empty boards and
marking whichever creature came first: `markBoardAdjust` shifts a cast's
score by the marked creatures (Propagate) or creatures (mark-all) it will
actually touch, negative on a board that cannot use it yet, and mark
targeting prefers the body that keeps the mark alive (toughness, evasion, no
damage) and spreads over unmarked bodies when a threshold payoff is in play
or in hand.

## Duty timing (1.8.1)

Until 1.8.1 the shared policy dropped every Duty that costs mana in main one,
so a paid Duty ran only in main two, after combat. A Duty that taps a
blocker, damages a creature or pumps an attacker was spent after the attack
it exists to enable (review finding G9). The rule now:

- **When a paid Duty moves into main one.** Medium and Hard pass the policy a
  `PrecombatContext` (Medium's trick buff and the personality; Hard takes
  its Medium's through `morningContext`, so both brains price a Duty alike).
  `precombatDutyEdge` performs the Duty with the real engine on a
  determinized copy of the public position, so taps, lethal damage, pumps,
  Marks, a mana creature the action's payment taps and life loss land
  exactly as they will; then the brain's own attack planner and the defender's block
  model price the attack on both boards. The Duty goes before combat when the
  attack becomes lethal only with it, or when its attack score rises by more
  than `PRECOMBAT_DUTY_MARGIN` (0.75 in `scoreAttack` units: two damage
  through at high life, one at twelve or below). It is ranked by its impact
  plus that gain, or plus `PRECOMBAT_LETHAL` (100, what `scoreAttack` pays a
  lethal connection). Other useful Duties wait for main two as before.
- **An enemy tap must still matter.** Since wave 3 (U3), tapping an enemy
  in our main two is worth zero: that creature untaps before another
  attack. This live price applies to artifact and creature sources alike.
  The same tap before combat remains valuable, and the tapper's board
  premium persists while its only target is already tapped; future uses
  remain available. The approved `activated.test.ts` and
  `landEconomy.test.ts` re-pins assert these behaviours.
- **The gain is the fight's, not the weights'.** `scoreAttack` weighs damage
  0.45 a point above twelve life and 0.9 at or below, 0.2 more with two
  creatures to spare, and its holdback reads the defender's power. A ping
  that crosses twelve, or a kill of a creature that would never block, moves
  those weights with the combat unchanged, and the first version read that as
  gain (a ping at 13 life beat casting a bear). Both boards are now planned
  and scored at the life totals, creature counts and opposing power of the
  board before the Duty (the optional `weightBoard` of `scoreAttack` and
  `chooseAttackers`); the new life totals answer only whether the real plan
  is now lethal.
- **Cost.** One full forecast per source and ability, on its best target
  by impact among the targets that reach the fight (a blocker for one of our
  attackers, one of those attackers, or a player). Its other targets are
  only screened for lethal, so a kill of their 0/4 wall that lets our
  Overrun rhino spill for the game is found even when their bear is the
  bigger removal target: first two bounds (every attacker unblocked, and the
  all-in forecast before the Duty plus the biggest attacker, Overrun spill
  and the Duty's own damage or pump) must reach the opponent's life; then
  the Duty is performed on the copy and every eligible attacker is sent,
  and the damage must reach their life against the greedy block model and
  against a cautious defender (`cautiousThrough`: biggest attackers answered
  first, a chump where one exists, only unblocked damage and Overrun spill
  through). Only then does the full forecast run, and decide. The cautious
  bar is what keeps the search honest: these are the targets a greedy
  defender mishandles. On the review's 1,500 removal-in-hand boards played
  against Hard's blocks, the greedy test alone changed 28 of Medium's
  choices for 4 better and 23 worse games (13 new losses, 1 new win); with
  the cautious bar it changes 2 (1 new win, no new losses). On 3,000 random
  low-life boards it rejects 49 targets that are lethal only against the
  greedy model, 47 of which do not win against Hard's blocks when forced,
  and of the reviewer's eight hidden targets that do, both brains now find
  and win seven. None of
  this runs for a Duty whose ops cannot touch a fight (draw, life gain,
  Foresee, tokens), when no creature of ours can attack, or while `main`
  would first play a land, a reserve land or a Darling paydown. Hard's
  simulated opponent (`morningDuties: false`) keeps paid Duties in its main
  two, so the attack search's lookahead never forecasts. Results are cached
  per view and keyed on the mana creatures a payment taps (lands do not
  matter), so the reserves, the ladder and Hard's candidate map share one
  forecast and a payment rewritten onto an attacker is forecast afresh. What
  remains is two attack plans when a paid combat Duty is live, which scales
  with board width like the planner itself (the table below).
- **The mana, and the ladder.** `MediumAI.constrainMainMana` already reserved
  the best develop cast's mana against a paid Duty in main two, and a live
  Charm's mana in every step. In main one a qualifying Duty is compared with
  that develop cast: when its worth (impact plus gain) beats the cast's
  `castScore` it spends first, otherwise it may use only mana the cast does
  not need. A lethal Duty is exempt from both reserves, and Medium's ladder
  takes it right after the land, reserve-land and paydown steps, ahead of a
  Hauntlink link, Preserve and every cast, unless a spell in hand is lethal
  on its own (face damage cannot be blocked). With the opponent at 4,
  tapping the only blocker wins; removal on their bigger tapped creature, a
  Preserve with an empty hand and linking an unlinked carrier all spent the
  same mana first until the review caught them.
- **Hard** takes a lethal Morning Duty from Medium's baseline before any
  search. Otherwise it searches the qualifying Duty as a main-one candidate;
  its shallow sim stops before combat, so when the chosen action is a paid
  Duty in main one Hard checks the forecast with the attack search's
  referee: `lookahead` from the Duty against `lookahead` from a pass to
  combat (where Medium uses the Duty in main two if it still pays), each
  played through the opponent's counterattack. When holding wins by the
  attack search's +0.75 the Duty is struck from the menu and Medium picks
  again, so a develop cast the Duty was crowding out still happens (a second
  Morning Duty gets the same check). The documented pair: a tap that lets our
  giant race is kept; at 8 life, with their second giant waiting to swing
  back, the same tap is declined because the backswing is lethal, and a bear
  in hand is cast instead.
- **The evaluation fix it needed.** A tapper's board value
  (`activatedAbilityValue`, part of `permValue`) priced a tap on a currently
  tapped target at zero, so a lookahead that ended after the opponent
  attacked (their attackers still tapped) marked our tapper down by about six
  points, and Hard read every tap-then-attack race as a loss. The potential
  now treats a target as untapped by the next use; scoring the action on the
  live board still sees the tap state.
- **Timing kept from 1.8.1.** Easy and ScriptAI keep the simple timing (they pass no
  context). Without a forecast (Easy, ScriptAI, Hard's simulated opponent) a creature Duty source that can attack still attacks first. In
  main two an until-end-of-turn pump can still fire on leftover mana after
  combat. U3 removes the useless enemy tap from this case;
  `tests/data/landEconomy.test.ts` now asserts the declined tap separately
  from useful Afternoon Duties.
- **A body that could attack (wave 4).** A creature's Duty in main one used
  to wait while the body could attack, so after U3 a creature that taps
  another creature had no live turn: Ice-Speaker ({2}, tap: tap target
  creature) was cast 52 times in Titania's 500 Darlings games and never used.
  Medium and Hard now send such a Duty, paid or not, through the same
  forecast as a paid one. The engine performs the Duty, so the source is
  tapped and the attack is planned without it; the Duty goes first only when
  the attack becomes lethal or gains more than the margin, net of the body's
  own attack. Otherwise the body attacks first and a main-two tap of an enemy
  stays worth nothing (U3). Pinned in `tests/ai/creatureDutyMorning.test.ts`.
- **Known limits, logged for 1.9.** A kill of a creature that would die in
  combat anyway (a chump blocker) reads as worth nothing before combat, as
  it did in 1.8.0. Lethal on the best target is judged against the greedy
  block model, not the defender's best blocks (only the screened targets
  must also beat the cautious defender). Medium's replacement pick after
  Hard vetoes a Duty is Medium's alone and skips Hard's search.
- **As built (1.9.1): the lost blocker.** A creature tapped for its Duty on
  our turn stays tapped through the opponent's, and nothing priced that.
  `lostBlockCost` (`activatedPolicy.ts`) is the usage audit's "safe block
  lost on the next opposing attack" as a forecast: on the board after
  cleanup, with their creatures untapped, their attack by the shared planner
  and our blocks without the source, it takes the most damage one more block
  by the source would prevent on an unblocked attacker, when that block is
  legal and the source lives. That damage at 0.9 a point (the value layer's
  rate for damage to us) comes off the Duty's value, and a Duty left at zero
  or less is not used. It applies to a Duty that does not compete with the
  body's attack (main two, or main one when the body cannot attack) and only
  for a brain that passes a `PrecombatContext`: Medium, and Hard in main one.
  Easy, ScriptAI and Hard's simulated opponent are unchanged, and Hard's own
  main-two search still scores the Duty without it. Pinned in
  `tests/ai/aiGaps191.test.ts` (Salvage Diver against Lu Lingqi).

**Cost, 2026-09-25.** The 1.8.1 review's probe (bears and giants N a side,
four lands each, one Duty artifact; mean ms per decision on a shared
machine, so read the scale rather than the digits):

| Decision | N | Pre-G9 | First G9 cut | Now |
| --- | --- | --- | --- | --- |
| Medium main one, our tapper | 8 | 0.2 | 26 | 6-7 |
| | 12 | 0.3 | 132 | 20-23 |
| | 16 | 0.6 | 664 | 55-86 |
| Hard attack, their tapper | 12 | 118 | 868 | 81-86 |
| | 16 | 606 | 2,925 | 465-576 |
| Medium main one, land in hand, our tapper | 12 | 1.5 | 129 | 0.6 |

"Now" spans the runs after the review fixes, with and without the lethal
screen; on this probe the bounds skip every screen. Hard's attack with their
tapper is back to its no-Duty cost (507-589 ms at N=16 in the same runs), and
the no-Duty rows did not move. Medium's main one with our tapper still pays
the two attack plans. On a synthetic Warchest list (Crimson Muster with four
Tide-Gate, four Festival Rocket and two Nebula Beacon), ten games, back to
back twice, where low-life boards do run screens: Medium 33-34 ms a game
before G9, 46-47 without the screen, 57-61 with it; Hard 146-147, 165-173
and 184-193.

**Cost, 1.9.1 (the lost blocker).** Medium's main-two decision with four
Salvage Divers (tap Duty) against four of their creatures, mean of 400
decisions on a shared machine: 0.12 ms before 1.9.1 and 1.1-1.2 ms with
`lostBlockCost` against 2/2s, which each Diver blocks safely, so their
attack is planned once per Diver. The screens run first and skip the
planners when no creature of theirs could swing (0/4 walls: 0.08 to 0.09
ms) or none could be blocked safely by that Diver alone (5/5s: 0.05 to
0.14 ms). It runs in Hard's rollouts through its Medium too.

**Exposure, 2026-09-25 (usage counts, not win rates).** No starter reserve
build and no gauntlet `reserveDeck` carries a paid Duty or any tapper Duty,
and the two brain gates play the TEST_DB decks, so every gate in
`tests/ai/winrate.test.ts` should read exactly as before; the next gate run
confirms it. The Darlings lists carry one to three singleton paid Duties,
mostly life gain, tokens and Foresee; the combat-relevant ones are Wrecker of
the Reach (rung 5), Ember-Lane Flare (rung 23) and Cellar Jar (rungs 24 to
26). Deepfield Array (rungs 24 and 25) also appears there, but its Duty costs
only the tap, so it is not a paid Duty. Ten Darlings games each for rungs 5 and
23-26 used the new branch zero times. On the synthetic list above, over ten
games, Medium used 14 paid Duties in main one and 12 in main two (0 and 15
before G9), Hard 6 and 4 (0 and 9).

## Hunt and Provoked (1.9, A1.2)

First Dawn's two mechanics (the ruled rules are in
[plan-first-dawn-engine.md](plan-first-dawn-engine.md), Parts 1 and 2) are
read in the shared value layer and combat planner, so every brain sees them;
Hard's search already plays them through the real engine. Every read is
zero unless a Hunt op or a Provoked ability is on the board or in the card,
and on today's pool the games are identical (below). Medium's and Easy's own
Hunt policy (never hunting their own creature by choice, the self-provoke
margin) is in the next section. Each claim is pinned in
`tests/ai/huntProvoked.test.ts`.

- **A Hunt is valued as the exchange it is** (`huntExchangeValue`,
  `value.ts`). Both creatures deal their Attack at once on the public board:
  marked damage counts, Deathblade on either side makes any damage lethal, a
  hunter with Bulwark does nothing. The prey's removal value counts if it
  dies (a gain when an opponent controls it, a cost when you do), the
  hunter's value is lost if it dies, Blood Oath's life counts at the
  `gainLife` rate, damage a survivor takes counts at targeted damage's
  residual (0.45 a point: a gain on theirs, a cost on yours, so a self-hunt
  is priced as a friendly ping is), and each survivor's unspent Provoked
  counts (plus for yours, minus for theirs). So killing and surviving beats a
  kill that costs the hunter, and a Hunt that only provokes an opposing
  creature scores below doing nothing whenever its Provoked outweighs the
  residual.
  Every Hunt target decision reads it: an attack or Dawn Hunt's choice, a
  hunting Duty (used only on prey that pays), a Hunt spell's hunter and prey
  pair (after a pump the same spell gave the hunter), an Empower Hunt, and an
  arrival Hunt's prey.
- **An arrival hunter is cast at its best prey.** Its prey is the cast's
  target (A1.1b), and the shared cast-target policy keeps one target per
  cast, so it now values each prey from the arrival ability with the
  arriving creature as the hunter. Before, every prey scored 0 and every
  brain cast at the first opposing creature in battlefield order. Easy,
  Medium and Hard all read this policy.
- **An `any` Hunt takes your own creature only when that pays:** when it
  sets off an unspent Provoked worth more than the best alternative. A
  Provoked already spent this turn earns nothing.
- **A friendly source earns an unspent Provoked.** Damage aimed at your own
  creature is still a cost, but a creature that survives it with an unspent
  Provoked earns that effect's value, and "damage each creature you
  control" (`eachYourCreature`) sums it over your side, so such a Duty is
  used when its Provoked survivors pay for it and not otherwise. Damage that
  provokes an opponent's creature subtracts its effect's value.
- **What a Provoked effect is worth** (`provokedValue`): its best legal
  targets on the board after the damage, scored from its controller's side
  the way a Duty's use is; a targeted effect with no legal target, or one
  whose condition is unmet on that board, is worth 0; a Provoked effect's own
  provoking is not followed further.
- **Provoked in combat** (`combatPlans.ts`). In the heuristic exchange a
  combatant dealt damage that survives adds its unspent Provoked (plus for
  the planner's side, minus for the other's). The attack planner stops
  feeding an opposing Provoked wall a blow it survives, and the block planner
  prefers the block that provokes its own creature when blocks are otherwise
  even. The double-block search does not read it.
- **Casting and Duties.** `opImpactValue` and `empowerValue` price a Hunt
  card-shaped at 1.5, half of Empower's destroy (provisional; the board
  value above is what target decisions use), a Hunt Duty can shape the
  attack (`shapesCombat`), and every card with a Hunt joins Hard's protected
  cast candidates (`isVocabularyCast`).

**The proof on today's pool (2026-09-29).** `scripts/action-log.ts`, four
workers: the weenie preset, 112 games, and the broad preset, 210 games, each
with 0 action-log divergences and 0 event-digest divergences, against the
unchanged base f2c25228 and again, after the review's fixes, against
066f1dc7. As a control, an ungated 0.3 swing in the combat
planner's Provoked term diverged 55 of the 112 weenie games, so the harness
sees this planner.

## Pearls, Plunder and Hoard (2.1)

The terms live in `src/ai/pearls.ts` and are zero unless a Pearl or a card that
makes or reads one is involved, so games between other decks play move for move
as before. Pinned in `tests/ai/pearls.test.ts`.

- **Making a Pearl** is worth 1.5 (drawing a card is 1.25). One of a kind you
  already hold is worth the 1 life it sells for, 0.35.
- **Plunder in combat.** An attacker that would connect adds the value of its
  Pearl, for the side attacking and for the side choosing blocks, so a Plunder
  creature is worth blocking.
- **Spending one.** A Pearl's effect is weighed against at least 1, so it is not
  spent on a scratch that heals, and against 1.5 times whatever Hoard it alone
  was keeping on. With another Pearl held, that second cost is 0. Any artifact
  that is only a one-use Duty follows the same rule (`isOneUse`).
- **Hoard** is read off the board. A Hoard card not yet in play is priced as on
  half the time (0.35 for a card that names one kind).
- **Drafting.** `pearlPickScore` in `src/meta/draftPicker.ts` gives a maker the
  worth of its Pearls (Plunder at half, because it has to connect), a Hoard card
  0.75 for each maker already drafted, and a maker 0.75 for each Hoard card, up
  to four of each. Deck building uses the same term over the whole pool. The
  weights are untuned, like Provoked's. Pinned in `tests/meta/draftPearls.test.ts`.

## Full Steam, Salvage and rigs (2.2)

The terms for the first two live in `src/ai/machines.ts` and the third in
`src/ai/rigPolicy.ts`. All of them are zero unless a card with one of the three is
involved, so games between other decks play move for move as before. Pinned in
`tests/ai/brassCourt.test.ts`.

- **Full Steam.** Casting the artifact that reaches three is worth every Full
  Steam line it turns on. The ones before it are worth 0.3 of that, shared out. A
  Full Steam card is worth its line only if it will be on. Removal aims at the
  artifact that keeps the other side at exactly three.
- **Salvage.** Killing a creature with Marks and Salvage takes away 0.8 less for
  each Mark while its controller has another artifact creature. Combat, removal,
  Rite, Tithe and sacrifice choices all read that. Severing and recalling don't.
- **Putting rigs on.** `scoredRigs` prices each attachment on three boards: what
  the player's permanents are worth, this turn's attack and the opponent's attack
  after it. Moving a worn rig also has to repay its mana. An attachment that makes
  the attack lethal goes first; any other waits until nothing is worth casting.
  Every brain uses it, and Hard takes the answer as it is, as it does for
  Hauntlink.
- **Drafting.** `machinePickScore` in `src/meta/draftPicker.ts` gives a card that
  wants artifacts 0.4 for each artifact already drafted, and an artifact 0.4 for
  each such card, up to ten. Untuned. Pinned in
  `tests/meta/brassCourtDrafting.test.ts`.

Measured on 2026-12-26 with the 262 locked cards in random two-color decks, both
seats and the same seeds, one side's term switched off:

| Term | Brain | Games | Wins for the side using it |
| --- | --- | --- | --- |
| Rigs, against never attaching | Medium | 560 | 52.7% ±4.1 |
| Rigs, against attaching whenever it can pay | Medium | 560 | 57.3% ±4.1 |
| Rigs, against never attaching | Easy | 560 | 50.4% ±4.1 |
| Rigs, against never attaching | Hard | 96 | 51.0% ±10 |
| Full Steam | Medium | 560 | 51.6% ±4.1 |
| Salvage | Medium | 560 | 52.0% ±4.1 |

Only the second row is clear of chance. Changing the policy's weights (attack,
defence, the margin, a worn rig's body) moved Medium by less than the noise.

**Balance lab, 2026-12-26.** 67,000 Medium games between random two-color decks
put the set level with the live pool (a win-rate regression on the first 18
cards of each deck: 0.5 points a card above it). In random decks of the set, Full
Steam was on for 29% of turns, and for 48% when machines were four times as
likely. The most Marks on one creature was 2 in the median game and passed 16 in
80 of the 67,000. Medium undervalues card draw, as in the Pearls lab, so low
readings on draw cards are not a reason to change them. The owner approved nine
card changes from it. The rates the lab gave
the scorer are in `src/power/scoreCore.ts`.

## Promote and Downfall (2.3)

`src/ai/promotePolicy.ts` and the Downfall terms in `src/ai/value.ts`. They are
zero unless a card with one of the two is involved, so games between other decks
play move for move as before. Pinned in `tests/engine/promote.test.ts`.

- **Promoting.** A Promote is worth the card it plays, plus the mana it saves and
  a share (0.35) of its Attack when the creature under it is ready to attack, less
  that creature's body and 4.5 for the second card it uses up. The brain sees at
  most one creature to promote for each card, the one it gives up least by
  covering, and only when the sum is above zero. It never covers a creature whose
  damage would kill the new one. The 4.5 was tuned on Medium with stand-in cards
  (2,280 games each, win rate against the same deck without Promote): 0 read -0.8
  points, 3 read +1.2, 6 read +1.6 and 9 read +0.3.
- **Downfall.** A creature is worth a little less to cast for each life it would
  cost, and losing it in combat costs that life at 0.5 each. No brain blocks with
  one when its death would lose the game, and Medium counts a Downfall as damage
  when it looks for a kill.
- **Drafting.** `promotePickScore` in `src/meta/draftPicker.ts` gives a Promote
  card 0.25 for each creature of its type already drafted, and such a creature 0.25
  for each Promote card, up to ten. Each life of Downfall takes 0.4 off a pick.
  Untuned. Pinned in `tests/meta/brokenSkyDrafting.test.ts`.

## The Broken Sky's balance lab (2.3)

Run 2026-12-29 on Medium, with random two-color decks. Each card's number is
how many points it adds to a game's win chance when it is among the first 18
cards of the deck, from a regression over 26,000 games that mix the set with
every older card, and 16,000 games with the set alone. The set's commons and
rares read level with the older ones.

The owner approved seven changes. "After" is from 12,000 new games, about 2 to 3
points either way, and the place is among older cards of the same rarity.

| Card | Change | Before | After | Place after |
| --- | --- | --- | --- | --- |
| Chang'e | 4/4 to 3/4 | +16.4 | +13.7 | the top |
| The Jade Emperor | 5/6 to 4/4 | +15.5 | +7.2 | 78th percentile |
| Kua Fu | 8/7 to 7/5 | +14.0 | +3.8 | 75th |
| Sima Ying | 5/4 to 4/4 | +11.3 | +6.9 | 92nd |
| Nongyu | 4/4 to 3/3 | +10.2 | +5.4 | 82nd |
| Lead Rider of the Princess of Ye | 4/3 to 4/2 | +8.0 | +4.0 | 90th |
| Magpies over the Capital | also makes a Magpie on arrival | -4.3 | -1.6 | 29th |

- **Downfall** cards read a little above the set's average and need no change.
  The commons with Promote read a little below it, partly because a random deck
  rarely holds the right creature (0.37 Promotes a game in the set alone).
- **Foresee reads as nothing.** `chooseForesee` only puts back lands and, up to
  two mana sources, cards that cost too much. A deck with a land reserve holds no
  lands, so from three sources on every brain keeps what it sees. Chang'e with
  and without her Foresee played 800 games to the same results. Card draw is
  undervalued too, as in earlier labs. Don't raise a Foresee or draw card on
  these readings.

## Hunt and Provoked: Medium, Easy and the draft (1.9, A2.b)

The shared reads above take a self-Hunt (an `any` or `yours` Hunt on your
own creature) or a friendly Provoked source (damage aimed at your own
creature that has Provoked, or "damage each creature you control" with one
there) whenever the value says it pays. Hard plays that read as it is.
Medium and Easy filter their menus first (`src/ai/huntPolicy.ts`), before
the shared cast-target policy keeps one target per cast. A Hunt spell's
hunter is always yours and is not such a choice, nor is a sweep of every
creature. Each claim is pinned in `tests/ai/huntPolicyA2b.test.ts` and
`tests/meta/draftHuntProvoked.test.ts`.

- **Easy never hunts its own creature by choice, and skips friendly
  sources** (the owner's B5). It never casts an `any` or `yours` Hunt spell
  at its own creature, never uses an `any` or `yours` Hunt Duty on its own
  creature or a Duty that damages its own Provoked creature, and aims a
  damage Duty or trigger at another creature when there is one. Casting a
  creature is a choice too: an arrival hunter (or a Darling) whose only prey
  is its own creature stays in hand. Only what is mandatory still happens:
  a trigger's target must be chosen, so an attack or Dawn Hunt whose only
  prey is its own creature hunts it.
- **Medium's margin: one card** (`SELF_PROVOKE_MARGIN`, 1.25, the value
  layer's price for drawing a card). Medium takes a friendly choice only
  when its value beats the best plain choice of the same decision by that
  much; when the decision can be declined (a spell, a Duty, an empowered
  mode) the plain choice includes not acting, worth 0. So a Hunt spell on its
  own creature is cast only when the Provoked it sets off nets a card, and a
  hunter takes its own Provoked creature over the opponent's only when that
  is better by a card. The margin is untuned: no lab arm measures Medium.
  **As built (1.9.1):** the margin is judged on the target-bound value alone.
  A rider that names no target (Ember-Flick's Foresee) comes with every
  target, so it never pays for the friendly choice: the Provoked must net
  the card by itself (Hot-Blooded's 1 to the face does not, even with no
  other target). Medium casts a kept friendly source at the
  opponent's end step (Ember-Flick on its own Rage-Kin Brawler for the Pack
  Raptor). In an end step, damage a creature survives is worth nothing on
  either side, since it wears off at cleanup, and so is an until-Sunset
  Provoked pump (Cinder-Crest). Before, Medium never aimed Ember-Flick at
  its own creature.
- **Medium ranks an arrival hunter by its Hunt.** Its cast score adds the
  arrival Hunt's value on the cast's prey (`arrivalHuntCastValue`), so a
  hunter with prey it kills and survives outranks a slightly better vanilla,
  and one whose every prey kills it ranks below. It still casts the hunter
  when nothing else is castable, and a creature cast whose only prey is its
  own still clears the margin against nothing (the body is the point).
  Holding an arrival hunter that every prey would kill is a scheduled
  wave-3 rule (owner-approved, 2026-09-29).
- **A Darling with an arrival Hunt is cast at its best prey**, for Medium
  and Easy (`applyDarlingPreyPolicy`); the shared cast-target policy keys on
  `castSpell` only, so before this they took the first prey in battlefield
  order. Since wave 3 (U1), Easy includes the Darling in its deliberate
  useful-cast choices as well as its noise roll.
- **Medium's counter forecast knows the Hunt pair rule.** A counter that
  also has a creature of yours hunt is held only when you control a hunter
  without Bulwark and there is a different creature to hunt, so a
  Bulwark-only board does not read as castable.
- **The draft picker** (`scorePick`, `src/meta/draftPicker.ts`). A Provoked
  payoff (a creature with Provoked) gains 0.75 times `mechanicWeight` for each
  source already drafted, up to four; a source (damage aimed at a creature
  you control, damage each creature you control, or an `any` or `yours`
  Hunt) gains the same for each payoff; a Hunt spell counts as removal
  (`removalWeight`) pro rata to the creatures drafted, in full from six, and
  a Hunt bound to the card itself (arrival, attack, Dawn, Duty, Empower)
  counts as full removal, as an arrival damage effect does. A `yours` Hunt
  is a source, not removal. The weights are untuned. The Limited deck
  builder scores with `scoreBasePick`, which does not read them.
- **Medium spends a Hunt from hand only when it pays (wave 4, M3).** The
  printed value gave every Hunt spell and Empower Hunt the same card-shaped
  1.5, so Medium cast a Hunt at its best pair even when that pair lost the
  hunter: on Hooves and Fire 11.7% of its Hunts lost the hunter without the
  kill on the public board (Hard 3-4%; Spear and Fang 21% against Hard's
  1%). Its cast score now carries the pair's own value (`spellTargetsValue`:
  the pump or damage the spell's earlier ops give, then the exchange) in
  place of what the printed value counts for those ops (the floor, an "If it
  survived" draw: `spellTargetedBodyImpact`), and a
  Hunt is cast or its Empower paid only when the prey dies, the hunter is not
  lost without the kill (`castHuntOutcome`), and the value clears one card
  (`HUNT_SPEND_MARGIN`, the same 1.25 as the self-provoke margin). The
  exchange already charges a lost hunter, so a kill the hunter survives
  clears it and a trade clears it only when the prey is worth a card more. A
  friendly choice is the one Hunt that need not kill: its point is the
  Provoked, and the margin above already judged it. Opposing responses are
  not read; Hard's search still plays them.
- **A spell whose first effect damages its own creature is cast (wave 4,
  M1).** Blaze-Horn Charge (1 damage to your creature, then it Hunts) and
  Test of the Hearth (1 damage to your creature, Mark your creature) read as
  targeted-damage removal to the cast-aware classifier (`removalKind`), so
  Medium held them out of development and its removal rules found no enemy
  to remove: 0 casts on 1,964 legal turns. Damage a card aims only at a
  creature of yours is now a cost or a Provoked source, never removal. A
  Hunt's exchange is fought with that damage marked, for every brain. The
  engine checks state only after the whole effect, so a hunter the damage
  makes lethal still deals its full Attack and then dies: the Charge on a
  3/1 is a trade into their 4/3, not a Hunt that fights nothing. Test of the
  Hearth is a Mark Charm, and Medium develops those in its own main phase
  (the rule Mark casts already had), or casts it at the opponent's end step
  with its Mark rule if it is still in hand. Its damage counts against the
  creature's toughness plus the Mark the same Charm then gives it, and the
  Provoked that damage sets off counts toward the cast. A pump that first
  damages its creature (Ember-Tongue, Thick Hide) counts that damage in the
  fight it is cast for.
- **A Hunt Charm is instant-speed removal (wave 4, M2).** Medium held a Hunt
  Charm out of its main phase like every Charm, and cast it only as a
  combat pump (Duel on the Ridge: 3 of 101 legal turns). It now casts one in
  the opponent's turn when its pair kills, under the bar its other
  instant-speed removal clears (3.5 plus `removalBias`), judged on the
  exchange alone: the until-Sunset pump is spent by the fight. It hunts an
  attacker during their combat, or at their end step, and its live-Charm
  reserve holds the mana for it. After blocks, the damage the hunter's own
  fight will still deal it (from the creature it blocks or is blocked by,
  when that is not the prey) is marked on it first, so a blocker that
  survives its block is not spent on a Hunt that leaves it to die there. In
  Medium's own main phase it stays held.
- **Measured, 2026-10-04** (the usage read's own cells and seeds, against
  the unchanged base e365cc0c). Hooves and Fire as the Medium column, 1,120
  games: Blaze-Horn Charge 0 to 560 casts (0% to 49% cast when seen); Hunts
  that lose the hunter without the kill 315 of 2,697 (11.7%) to 123 of 3,036
  (4.1%), every one of them now an arrival hunter's (the known limit below;
  Spear and Fang 103 to 0, Ridge-Raptor's Empower 66 to 0, Challenge the
  Beast 69 to 0); the deck's share 31.0% to 36.8%. In the Darlings lists,
  500 games a boss: Duel on the Ridge 12 to 44 casts for Zhurong;
  Ice-Speaker's Duty 0 to 25 uses for Titania; Trial by Ember cast with no
  creature of her own 14 of 71 to 0 of 63 (Hera), 7 of 47 to 0 of 39 (Cao
  Cao) and 9 of 49 to 0 of 43 (the Shepherdess), Easy's Hestia unchanged at
  25 of 86; Test of the Hearth for Hera 0 of 48 to 44 of 48 cast when seen
  (200 games). Every win-rate gate reads the same rate before and after.
- **Known limits.** Hard builds its Medium on the same code, so Hard's
  Medium baseline candidate and its rollouts follow Medium's margin and the
  wave-4 Hunt rules; Hard's own decision is its search. Medium's main-phase
  removal ladder still does not treat a Hunt spell as removal: it is cast as
  a develop spell, now priced by its pair. A Hunt Charm aimed at an attacker
  needs the best pair's prey to be attacking (the shared target policy keeps
  one pair per cast). Medium still casts an arrival hunter whose every prey
  kills it when nothing else develops (the wave-3 rule above).

**On today's pool the policy is inert.** It reads nothing unless a card in
the pool prints a Hunt or a Provoked ability, and no shipped card does (a
census of all 1,515 cards, 2026-09-29: no Hunt, no Provoked, no damage aimed
at "a creature you control", no "damage each creature you control"), so
every shipped game is unchanged; the draft terms read zero for a card with
no Hunt or Provoked role, and every shipped card has none.

## Win-rate gates

`tests/ai/winrate.test.ts` plays hundreds of seeded AI-vs-AI games with sides
alternated (so neither AI owns the better deck) and asserts:

| Matchup            | Gate                 | Current (2026-09-17)    |
| ------------------ | -------------------- | ----------------------- |
| Medium vs Easy     | **≥ 80%**            | **81.5%** (163/200)     |
| Hard vs Medium     | CI floor **≥ 0.70**  | **76.5%** (153/200)     |

The same file gates the tower's summit across five tests so no single
matrix blows CI's 900 s per-test budget: rungs 14-18 and rungs 19-22 hold
per-avatar floors and ordering relations, and rungs 23-24 and 25-26 each hold
per-avatar floors plus a termination check (five complete 40-seed cells, zero
draws).
First Dawn rungs 27-28 have their own complete-matrix and termination gate;
their tier-6 mapping is provisional until wave 4 sets the measured band.
Rungs 29-32 (Pearls and Plunder, and The Brass Court, which waits behind its set's switch) hold floors in both formats and
allow no draws in Warchest.
Every rung from 14 to 26 has carried a real floor since the 2026-09-17
re-baseline described under Tower rungs below.

The original plan gate for Hard was **60% — met and exceeded**. The honest
history: **53%** (full-turn attack lookahead + terminal-outcome detection only)
→ **62.5%** (block hill-climb + response search) → **77.5%** (the `simDb` fix
for Hard's internal Medium brains — the raw-db brains had been silently
collapsing lookahead worlds to `-Infinity`) → **78.0%** (evidence-gating the
trick model in `MediumAI.trickBuff` / `HardAI.openManaBuff` — see the Medium
section). Richer hidden-card opponent models were measured and all lost win
rate — see the Determinize section above. The floor ships at **0.70** to leave
CI-variance margin (±3.5pp at 200 games) under the measured ~0.78.

The win-rate file is the suite's long pole: the five gates plus the mini-fuzz
took about **350 s** locally on 2026-09-15 and **962 s** on 2026-09-17, the
second reading taken while another test run shared the machine, so re-measure
idle before treating it as the new figure. Inside it the single rungs 14-22
gate used 559 s of its 900 s per-test budget that day and **692.6 s on CI
hardware on 2026-09-19**, and the two tuning passes that day lengthened it
again (394 s to 507 s locally, about 800 s at CI's measured 1.57x), because a
boss who survives her early turns plays longer games. It was split the same
day into rungs 14-18 and rungs 19-22: same ids, same seeding, same floors, and
the order rules divide cleanly, since all but rung 20 against rung 19 sit
inside 14-18. **A tuning pass that makes a slow boss stronger makes her gate
slower; check the gate's wall time, not only its result.** The next summit
rung goes in a gate of its own. The full suite takes about 15 minutes
(3,817 tests, 908 s measured idle on 2026-09-19); run it on an idle machine.

## Tuning surface

If you want to move the numbers, these are the levers:

| File                   | What it controls                                                             |
| ---------------------- | ---------------------------------------------------------------------------- |
| `src/ai/value.ts`      | Per-card and per-permanent worth (keyword bonuses, lord/trigger premiums).    |
| `src/ai/evaluate.ts`   | Position scoring — life curve, material discounts, card/mana/clock weights.   |
| `src/ai/combatPlans.ts`| Shared attack/block heuristics (damage weights, trick-risk, double-blocks, holdback). |
| `src/ai/foresee.ts`    | Shared deterministic foresee (scry) policy (all brains + ScriptAI): keep lands while developing, then bottom excess lands and uncastably expensive cards. |
| `src/ai/whispersPolicy.ts` | Whispers (1.8): keeps a whispered cast only while its graveyard index is in the public `whispersLive` list and `whispersValue` (the cast at its Whispers cost, +0.75 when the marker dies at the next Dawn, -0.25 when it survives into the owner's next turn) beats the best hand cast; every brain applies it before its cast ladder, Hard's whitelists admit whispered casts in main and response. |
| `src/ai/tithePolicy.ts` | Tithe (1.8): rewrites the engine's canonical fodder set or drops the flag. Candidates sorted by `permValue` per point of effective Defense; pairs preferred so odd totals waste nothing; never the single best body, never a planned attacker, never the cast's own target. Since phase B (2026-09-15, owner ruling D5) a fodder-class body (a token, Defense 2 or less, or summoning-sick and unable to attack) may be sold undamaged at a fifth of its board value, but only when the generic mana saved is two or more, or the saving turns an unaffordable spell into a legal cast this turn; any other body is sold only when the mana saved beats its full board value. Applied beside `applyRitePolicy` in all three brains and the rollouts. |
| `src/ai/discardPolicy.ts` | Loot (1.8): the shared deterministic discard choice for every brain and ScriptAI: the highest-cost spell current mana cannot pay first, then a land beyond four projected sources, then the lowest-value card; the last affordable spell is protected unless the count forces it. |
| `src/ai/sacrificePolicy.ts` | Edicts (1.8): the shared mandatory sacrifice choice: the lowest `permValue` body, battlefield order on ties; Rite and Tithe fodder policies protect a chosen target from being sold. |
| `src/ai/activatedPolicy.ts` | Duty (1.8): when and which tap ability to use, including `abilityIndex` on multi-Duty carriers; tap-only Duties in the Morning, paid ones in the Afternoon unless the brain passes a `PrecombatContext` and `precombatDutyEdge` says the Duty makes the attack lethal or improves it, at fixed attack weights, by more than `PRECOMBAT_DUTY_MARGIN` (1.8.1, Medium and Hard only, one forecast per source on its best target; see Duty timing), never a Rage body, never a self-harming ability; targets by public impact. Since phase B Medium's `constrainMainMana` reserves development mana against a paid Afternoon Duty (develop first, the Duty runs on what remains) and `liveCharm` holds mana, colours preserved, for a Charm whose rule is live against the public board (removal, counter, fog, trick, global removal, tap, bounce); Hard searches the two best distinct Duty choices. |
| `src/ai/ritePolicy.ts` | Rite: the fodder set (cheapest bodies, never the best body or a planned attacker or the cast's own target) and the decline rule when the fodder outvalues the cast. |
| `src/ai/preservePolicy.ts` | Preserve: fires when mana is idle or the brain is behind on bodies; picks the bigger affordable body by public `cardValue`. |
| `src/ai/hauntlinkPolicy.ts` | Hauntlink (rules rev 4, phase B 2026-09-15): `hauntlinkHostFit` scores what the rider grants each host (keywords it lacks, fights the stats change, marks it can use), ties to the larger body; a main-phase move must beat the link's mana cost times 0.65 plus 0.25 (no churn); `chooseHauntlinkWindow` moves the link in the combat-damage window to save a blocked attacker or blocker, and in the trigger window when the trigger about to resolve threatens the current host. Easy and Medium decline a move whose forecast meets an op it cannot project; Hard searches every legal link in the window with its response margin. |
| `src/ai/targeting.ts` | The greedy target picker for deferred trigger targets and the vocabulary target policy (`maxCost`, `minAttack`, `exactly` pairs, `opponentCreature`, per-op `targetIndex`, creature Retell) that keeps one best assignment per cast mode. |
| `src/ai/landPolicy.ts`, `src/ai/darlingPolicy.ts` | Reserve-format land choice (fix missing colours, keep basics when mana is idle) and the conservative Darling tax paydown. |

`determinize.ts` is the opponent-modeling knob: the deck-shape priors
(`LAND_FRACTION`, `INTERACTION_FRACTION`, `CURVE_WEIGHTS`) and the
`SIM_SEEDS` world count in `HardAI.ts`. Before reaching for it, read the
measured negative results in the `determinize.ts` header — the shipped
inert priors beat every richer model tried so far, and any new model should
be judged on the same 200-game gate.

## The Avatar personality system

An **avatar/personality system** (shipped 2026-07-02) layers tunable knobs over these
three brains — themed opponents with their own aggression/greed dials, without
rewriting the cores. The knobs live in `src/ai/personality.ts` (frozen `DEFAULT_PERSONALITY` reproduces the base brains bit-for-bit — enforced by lockstep tests in `tests/ai/personality.test.ts`); the avatars with decks and tunings live in `src/data/opponents.ts` (the base
8, twenty expansion gauntlet bosses through the First Dawn summit pair at rungs 27-28, and the Pearls and Plunder pair at 29-30, and The Brass Court pair at 31-32, which joins the climb when that set goes live).

Balance is measured, not guessed: `scripts/balance-matrix.ts`
(`npm run balance-matrix`) runs deterministic avatar-vs-starter, starter-mirror,
and difficulty round-robin matrices, and the dated baseline (all guidance bands
green as of 2026-07-02) lives in a comment block in `src/data/opponents.ts` —
re-measure and refresh it after any change to decks, personalities, starters,
or brains.

The Yokai Nights summit pair sits at rungs 19-20 (Queen of the Lanterned Roof,
Kitsune Neon Tyrant); their shipped floors are the reserve-native re-centre
below (0.545 and 0.805), not the pre-re-centre numbers.

The Sands of the Duat summit pair is present at rungs 21-22: Anubis, Who Holds
the Scale at rung 21 and Bastet, Mistress of the Ninth Return as the final rung
22 (the owner swapped the order on 2026-08-21 so the climb ends on the stronger
boss).

**The avatar matrix went reserve-native on 2026-08-23, and every rung number
below it changed.** Until then `runAvatarMatrix` played each avatar's classic
`deck` against the classic starter lists, so `tests/ai/winrate.test.ts` - the
tower's only public win-rate gate - priced a format that retired on 2026-08-10.
The floor matrix and the tier dial rows were both migrated the day classic
retired; this one was missed. It now fields each avatar's designed
`reserveDeck` + `landReserve` against the shipped starter reserve builds, which
is what `DuelScene` seats for a real gauntlet duel. Numbers from before that
date are not comparable to numbers after it.

Measured 2026-08-23, `--avatars --seeds 200` over rungs 14-22 (9,000 games),
after the two summit tunes below: R14 63 · R15 71 · R16 69 · R17 75 · R18 86 ·
R19 61 · R20 87 · R21 57 · R22 75, FLAGS none. Floors are each average less the
documented 6.5pp 40-seed noise band, rounded down to the half point, since CI
runs the matrix at 40 seeds.

Two rungs were hand-tuned in the same pass, and they failed for **different**
converter reasons, which is why both are recorded rather than summarised:

- **Rung 21 Anubis, 33% to 57%.** Her build retained four copies of a charm
  that targets artifacts or enchantments into a format whose five starter
  columns contain neither, so a tenth of her deck was blank in every game.
  Body quality at equal mana and a `firstBlade` answer to Grave Harvest's
  thirteen `deathblade` creatures followed. The largest single lever was
  cheapening her curve: four of her ten lands enter tapped while Crimson
  Muster's ten are all basics, and `landReserve` is pinned to the converter, so
  tempo has to be bought with cheaper spells rather than better ones.
- **Rung 16 The Bride, 54% to 69%.** She had dropped below rung 14 on the
  reserve field with no deck change of her own - she lost that ground to the
  format on 2026-08-10, and it was invisible while this gate priced classic.
  Here the curve cap **was** binding: she is mv6 and `CURVE_CAP` allows two, so
  the build shipped two copies of the legend her classic list runs four of. She
  was also a reanimator with nothing worth reanimating, the archetype blindness
  [plan-1.6.md](plan-1.6.md) says needs Hel's exemption.

Both exemptions are registered in `tests/data/avatarReserveDecks.test.ts` and
hold only while they keep measuring better than the builder. Every rejected
draft is retained in the avatars' `src/data/opponents.ts` entries, including
two that look like obvious improvements and measured as losses.

The ladder still dips at R19 (61) and R21 (57) relative to R18 and R20. That is
the accepted non-monotonic summit shape, not a regression.

**Rungs 21-26 were re-baselined on 2026-09-17**, after the AI modernization
(phases E, A, B, C and D) and the tuning passes that followed had all landed
on release/1.8. One command, `--avatars --seeds 200 --only` the six summit
ids (6,000 games, FLAGS none, zero draws in the whole run): R21 Anubis 65
(71/79/67/61/46) · R22 Bastet 74 (54/85/61/84/85) · R23 Chrome Broodmother
60 (42/85/55/59/63) · R24 Violet Signal Queen 71 (51/88/64/62/91) · R25
Drowned Deacon 66 (38/72/65/83/75) · R26 Marsh-Mother 75 (64/77/66/81/87).
Same minus-6.5pp convention, and the ratchet: Anubis rose 0.505 to 0.585 and
the Violet Signal Queen 0.615 to 0.645; Bastet (candidate 67.5) and Chrome
Broodmother (candidate 53.5) kept their standing floors, because a candidate
under the current value is recorded, never applied; the Deacon and the
Marsh-Mother took their first real floors at 0.595 and 0.685, retiring the
tier-6 provisional termination-only gate. Rungs 14-20 were not re-measured
in that pass; they were on 2026-09-19, below. Every new floor cleared at CI's 40 seeds the
same day (R21 70.0 · R22 75.0 · R23 60.5 · R24 69.5 · R25 63.5 · R26 71.0).
Two findings: Chrome Broodmother has fallen 68 to 60 since 2026-08-30, mostly
out of Muster (46 to 42), which leaves 1.5pp between her 200-seed mean and
her own floor, the narrowest margin on the ladder and the next deck owed a
measured tuning pass; and Anubis is the AI pass's big winner, 57 to 61 to 65,
with Harvest (46) still her only losing column.

**Rungs 14-20 re-baselined, 2026-09-19,** on the final 1.8 pool, same harness
and seeding as the gate, 200 seeds per cell, FLAGS none: R14 Artoria 65.6
(27/91/66/75/71) · R15 Carmilla 72.3 (61/78/52/85/86) · R16 The Bride 68.6
(57/73/51/79/83) · R17 Glass-Coffin Queen 77.3 (70/76/62/94/85) · R18 Abyssal
Songstress 88.5 (88/93/73/95/95) · R19 Queen of the Lanterned Roof 58.6
(40/75/49/59/71, one draw in 1,000 games) · R20 Kitsune Neon Tyrant 81.6
(74/70/82/91/92). The ratchet: Carmilla 0.645 to 0.655, the Glass-Coffin Queen
0.685 to 0.705, the Songstress 0.795 to 0.82 (her margin had shrunk to 1.5pp
and is 6.5 again); The Bride (candidate 62.0), the Queen of the Lanterned Roof
(52.0) and Kitsune (75.0) kept their standing floors. All seven cleared at
CI's 40 seeds the same day (65.0 · 74.5 · 69.5 · 79.5 · 84.5 · 56.0 · 84.0),
zero draws, every order rule holding. **The finding: Kitsune has fallen 87 to
84 to 81.6 across the AI passes and now sits 1.1pp over her own floor, the
narrowest margin on the ladder,** with Muster (74) and Communion (70) her soft
columns; the Queen of the Lanterned Roof sits 4.1pp over hers. Both were
tuned the same day, in the paragraphs that follow. The gate runs
fixed seeds, so a thin margin is not a random failure; it is fragility to the
next change to the engine, the AI or a card either deck runs. Kitsune is the
next deck owed a measured tuning pass. `RUNG_BANDS` in
`scripts/balance-matrix.ts` was synced to the gate the same day: it had kept
rung 21's pre-ratchet value and carried no band for rungs 23-26.

**The Queen of the Lanterned Roof's tuning pass, 2026-09-19,** closing the
other thin margin. Her converter cut had no creature below three mana, and
her three-drop (Neon-Gate Warden) has Bulwark and cannot attack, so she did
nothing on turns one and two while Crimson Muster (40) and Burning Tides (49)
ran her over. Four Circuit Foretelling became four Lantern Fixer, a 2/2
Kitsune for two that her three lords make a 3/3 or better: 71.7 on the
committed list (53/86/61/82/78, 0 draws), her floor ratchets 0.545 to 0.65, and
CI's 40 seeds read 68.0. On the 14-deck reserve matrix: 62.5 to 74.2. Sea-Glass
Knife and Neon-Gate Warden measured load-bearing (60.0 and 56.1 without them).

**The converter-defect check, 2026-09-19, and what it was worth.** The
converter caps expensive cards at two copies and fills the forty by inflating
cheap packages to four. `balance/converter-audit.ts` (local) compares every
boss's Warchest forty with her authored list; it flagged five untuned bosses
whose namesake or core package was cut. Measured with the authored cards
restored, on the five starters: the Queen of the Lanterned Roof 58.6 to 63.9,
Yohime 76.1 to 80.2, Titania 58.6 to 58.3, Carmilla 72.3 to 71.9, and the
Marsh-Mother 74.8 to 69.0, where restoring her own legend HURTS. Then the
Queen's +5.3 went to the 14-deck matrix and read +1.0, which is noise. **So of
five suspects, none was a real converter defect; Kitsune's four dropped
Queenpins remain the one genuine case. A dropped namesake is a suspect, not a
defect, and a starters-only gain is a suspect too.** The check still paid for
itself: it put her list in front of a reader, and the missing two-drop was
plain to see.

**Kitsune's tuning pass, 2026-09-19,** closing that finding the same day. She
had never been tuned: her list was the converter's first cut, and it had
DROPPED the four Redline Queenpins her authored list runs (5/4 Warcry, 4
damage on arrival) and DOUBLED her Hauntlink package to eight three-mana
copies, the same shape of converter defect that once hobbled The Bride.
Restoring the authored 4/2/2 (two Burning Mask and two Ember-Link Chain become
four Queenpin) reads 88.3 on the committed list (79/84/87/97/95), her floor
ratchets 0.805 to 0.815, and CI's 40 seeds read 90.5. Confirmed on the 14-deck
reserve matrix first: baseline 86.8, this list 92.3. The lever is smooth (two
Queenpin 86.9, three 88.7, four 89.0), which leaves her strength an owner dial.

**What that pass measured before it cut anything, and the method worth
keeping.** The first theory was that the brains do not use Hauntlink. It was
stale (phase B wrote `hauntlinkPolicy.ts`) and it was also checkable, so it
was checked: a read-only wrapper on her brain over 500 of her own matrix games
counted, per Hauntlink card, casts, links and copies stranded in the final
hand. Once a Hauntlink card is on the battlefield the policy uses it (Burning
Mask linked 0.82 times per cast, Ember-Link Chain 1.21), so the brain was
cleared. The list was the problem: each Mask and Chain she saw was cast about
half the time (52% and 51%), because eight is more than her curve can spend.
**A behaviour test proves a brain CAN make a play and a win-rate gate proves
the boss wins enough; neither says how often she USES a mechanic when she
could. Count that before tuning, or a tune can hide a policy bug by swapping
the unused cards out.** A general per-mechanic usage audit on the balance
telemetry is proposed for 1.9. The same count found Hauntlink Apex cast in 7%
of her games (13% when seen), and the first version of this paragraph called
that a card defect wanting a ruling. The Hauntlink recost proposal that
followed the same day recommended no recost; **the owner ruled a recost for
1.8.1 anyway (D7, option A, on its own branch): Apex costs {3}{U} and its
Dawn draw becomes "During your Dawn, Foresee 1", with the {3}{U} link and
its +3/+3 Skyborne Untouchable rider unchanged.** The "7% of her games" was
her pre-tune list; on the tuned list a same-code control reads 5%. What the
follow-up measured, with the 1.8.1 re-measure beside Kitsune's rows (same
probe, 500 of her games on the release tip; the control with the old Apex
swapped back in reproduces the old figures exactly, so the change is the
recost alone):

| Boss, shape | Card | Cast + link | Cast when seen | Links per cast |
| --- | --- | --- | --- | --- |
| Queen of the Lanterned Roof, control, about 10 turns each | Hauntlink Signal Lure | 1 + 1 | 76% | 0.96 |
| | Sanctum of Many Masks | 3 + 4 | 70% | 1.58 |
| Kitsune, aggro, about 7 turns each | Burning Mask of the Void | 3 + 3 | 40% → 33% | 0.84 → 0.79 |
| | Ember-Link Chain | 3 + 1 | 41% → 33% | 1.32 → 1.20 |
| | Hauntlink Apex (recost in 1.8.1) | 8 + 4 → 4 + 4 | 10% → 37% | 0.75 → 0.93 |

After the recost Apex is a live card: cast in 20% of her games (5% before),
110 casts and 102 links over the 500 against 28 and 21. It takes curve slots
from the other two, whose casts fall from 111 and 109 to 90 and 86. Kitsune's
record did not move (445 of 500 against 449, inside the noise, and not a gate
measurement).

A four-mana link is used MORE per cast than a one-mana link where games run
long, so dear links are not going unused. Land drops are guaranteed in this
format, so eight mana is reliable on turn eight; the eight-mana Apex was dead
in Kitsune's deck because her games end on turn seven, a deck-fit fact. The
workbench rated that card fair at eight (+0.46) and 3.7 too strong at four,
because its Dawn draw alone was worth about five mana; the 1.8.1 recost
trades the draw for Foresee 1 so the card is fair at four (the workbench
reads it -0.01).
**One real thing the exercise did find, recorded and not acted on:** the power
formula prices a link at the face value of its rider and ignores the link's
own cost (the one-cast floor, owner ruling 2026-08-28, binds for all sixteen
carriers). So link cost is a balancing lever the formula cannot see, in both
directions: Unanswered Signal reads +1.74, outside the fair band, with its
four-mana link unpriced, and Burning Mask of the Void reads -1.83 with a
three-mana link. Neither measured as a problem in play. If a later set leans
on Hauntlink, the floor wants a second look with this table in hand.

**Chrome Broodmother's tuning pass, 2026-09-19.** The 60 reproduced exactly
first. The cause was structural, and it is the same lesson the combat-model
work taught elsewhere: she fielded no Skyborne and no Warding Gaze, so she
could not block a flier at all, and Crimson Muster fields twelve. While her
opponents misplayed combat that hole cost little; once they stopped, it cost
eight points. One lever closed it: two Burning Hull Runner and two Comet-Kick
Marauder became four Ashwood Ranger (3/3 Warding Gaze that Marks itself, so
it blocks fliers and is a Marked body for her Brawlers and Propagate). The
committed list reads 72 (63/82/64/70/84, 0 draws), Muster 42 to 63, and her
floor ratchets 0.585 to 0.655; CI's 40 seeds read 70.5 the same day. A second
lever (two Lance of Two Suns to two more Red-Solar Lash) read 77.5 on the
five starters and was NOT taken: on the independent 14-deck reserve matrix
the three lists read 61.2, 74.8 and 75.6, so its gain was fitting the starter
columns. **Confirm a tune on the wide matrix before stacking a second
lever.** Two Duty artifacts from the land-economy slate were measured in her
list and rejected: four Festival Rocket read 56.8 and two Overcanopy Trellis
59.8, so in AI hands the repeatable two-damage Duty is too slow and the
repeatable Mark source is not an engine on its own. Both were measured
before 1.8.1 let Medium and Hard spend a paid Duty before combat (Duty
timing), when a Rocket could only fire after the attack.

The Starborne pair (Chrome Broodmother 23, The Violet Signal Queen 24; floors
0.655 and 0.645) and the Drowned Deep pair (The Drowned Deacon 25, The
Marsh-Mother 26; floors 0.595 and 0.685) each carry their
own gate with the termination check. First Dawn adds The Shepherdess of
Giants at 27 and The Tyrant Queen as the final rung at 28, with a separate
termination gate and provisional tier-6 mapping pending wave 4.
Measured untuned 2026-09-15 at 200 seeds: Deacon 33% (35.5% after phase A,
35.9% after B), Marsh-Mother 77% (77.9% after A, 74.8% after B: the Tithe
fodder rule costs her, see the next section). The Deacon's plan is fog, tap and cheap counter
Charms on a schedule; phase A taught the ladder those shapes and moved her
only a little, so her deck got a measured tuning pass on 2026-09-16: three
authored reserve surgeries (bodies for the Bells, Thing in the Cistern for
two Cold Currents, Mother Hydra and a third Hierophant for her top) took her
from 35.9 to 66.4 at 200 seeds with every cell up, and her 40-seed gate from
40.0 to 63.5. The full record, every single and combination with its cells,
is the comment above her reserve list in `src/data/opponents.ts`. The
Marsh-Mother got the same pass the same day and kept her list: four authored
reserve surgeries (the Mark spells out for Horrors, a bigger top, early
pressure, drain bodies) all measured below her frozen 74.8, the Mark cut
worst at 67.3, so the Reef Blooms are doing work on her board and the
rejections are recorded beside her list.

## What the AI provably does, and the known gaps (2026-09-15)

[plan-ai-modernization.md](plan-ai-modernization.md) is the audit: legally
every card plays; as intended, not yet. Two test files are the scoreboard:

- `tests/ai/rungSmokes.test.ts` plays every gauntlet rung in both reserve
  formats (Warchest and Darlings) with its own brain and personality, and
  every Darlings precon, one seed each, under one 900 s file budget. No
  crashes, no illegal actions, every game to `gameOver`.
- `tests/ai/documentedBehaviour.test.ts` pins the claims in this document.
  All seventy pass: forty from modernization, thirteen Duty timing
  entries from 1.8.1, thirteen usage-audit entries from wave 3 and four
  from wave 4.
  A fixture or legality error fails the file independently of any expected
  failure, so a marker can never hide a broken brain. Phase A's rules are pinned in
  `tests/ai/castLadder.test.ts`, `castLadderReview.test.ts` and
  `hardTiming.test.ts`.

Phase D (2026-09-17) closed the last gap, the draft picker, and every one of
the forty documented behaviours now passes (1.8.1 added thirteen more, the
Duty timing entries: Medium's pre-combat tap and its attack, the Duty left
for main two when the attack needs no help, the better spell keeping the
mana, the lethal Duty outranking it and outranking removal, a lethal Duty
on its lower-value target, a lethal Duty with an empty hand ahead of
Preserve and a Hauntlink link, a ping and a kill that change nothing in the
fight left for main two, Hard's kept and declined taps and the cast a
declined tap frees, and Easy's unchanged timing; fifty-three pass). Its measurement is the second
lesson of the plan: a scorer that knows the mechanics does not draft
stronger decks in Medium's hands. Seat-one decks drafted by the new scorer
against decks drafted by the old one from the same seeds, Medium on both
sides, 1,500 games per set: with the weights as first built (mechanic 2,
buff 1) the new decks won 47.7 percent on base and 45.4 on Yokai Nights;
with both weights at zero and only the classifier fixes kept, 49.8 and 52.9;
with the shipped mechanic 1 and buff 0, 49.2 and 52.1, and 48.2 on Drowned Deep. The
classifier fixes are neutral to positive; stacked weights that promote
riders over bodies are a cost, so the shipped defaults keep the mechanics
visible without paying for them. The same measurement found the trigger
loop that #381 closed. Phase C (2026-09-16) closed the combat gap
with the shared exchange model above, and its measurement is the lesson of
the phase: modelling twinBlades on both seats moved the two twinBlades-heavy
avatars down, not up (Bastet 69 to 62.4 at 1,000 games, Brunhild 75 to
69.7), because their opponents had been blocking a 2/1 double-striker with
a 2/2 that died without striking. Reverting only the defender's incoming
damage term recovered 6.5 of Bastet's 6.6 points; her own attack math
recovered nothing. So the model stayed and Bastet's reserve deck, an untuned
converter cut of sixteen x/1 bodies and no removal, got the measured tuning
pass instead: burn for the four Claw-Prow Signalers and Kesi for two of the
four Bakhets took her 62.4 to 73.6 with every cell up, and her 40-seed gate
reads 75.0 against the 68.5 floor, which was not moved. Brunhild, the other
heavy twinBlades carrier (rung 10, no floor), had fallen 75 to 70 the same
way and got the same shape of pass on 2026-09-17: burn for her four Ember
Valkyries took her to 79 with every cell up; the three other authored
surgeries and the pair are recorded beside her list. Phase B closed the mechanic gaps (Tithe fodder,
Hauntlink fit, moves and windows, Duty ordering and mana holding, Empower
cost) with the gates unchanged and rungs 15, 16, 18 and 20 up one to two
points; Kitsune, the Hauntlink spine, moved 82.9 to 84.5. The Tithe boss
(the Marsh-Mother) measured 77.9 to 74.8 after the fodder rule, so the fodder
rate was the first knob the tuning pass looked at (2026-09-16): rates 0.5
and 1.0 and an unlock-only rule all read 75.4 on her and moved nothing else,
inside the band, so the rule stands as ruled and the movement came from the
decks instead. That pass also caught a 1.8-only legality bug: Medium's
respond step rewrote the first counter's stack target to the top spell
without checking a `maxCost` target spec (Still Harbour, cost 2 or less),
and an illegal cast from the AI hard-locks the duel. The rewrite is now
returned only when the legal menu carries the same card and target list;
otherwise the brain falls through. Regression in `tests/ai/aiFixes.test.ts`.
Phase A closed the cast-ladder gap (spell bodies, wraths, lethal, the five
Charm rules, Hard's pass and hold, Quest-gated pricing) with the two brain
gates unchanged at 83.0 and 78.5 and every rung above its floor; rungs 17 and
18 measure a few points lower because the neutral Medium proxy they face
improved too. The untuned Deacon moved 33 to 35.5 and Lanterns Below 18.9 to
20.1, so those two decks got a tuning pass of their own on 2026-09-16
(Lanterns Below 14.6 to 31.3 on its reserve-native row, the Deacon 35.9 to
66.4; the surgery records sit beside each list). Everything the tests
do prove is listed beside the claim it proves, in the file.

**Usage-audit behaviour proofs (wave 3, 2026-10-02).** The named cells are
seeded engine games with their recorded action prefixes replayed at
`30cbf0e8` (P2-P4) or `feb4218c` (P5, ramp); earlier improved decisions
cannot erase the position under test.
The keyword sites have code evidence, and Apotheosis appears in no audit
list, so those entries use constructed positions as section 4 permits.

| Claim | Proof in `tests/ai/documentedBehaviour.test.ts` |
| --- | --- |
| Easy deliberately calls her affordable Darling (U1) | P4, Darlings cell 210102 game 3 turn 22: with no other cast, she calls Gaia |
| A main-two enemy tap that expires before it matters is worth zero, for every source (U3) | P3, Darlings cell 211401 game 19 turn 18: Hard leaves the Abbess untapped; `landEconomy.test.ts` covers the artifact on all three brains, and `activated.test.ts` keeps the positive main-one tap and persistent board premium |
| Medium and Hard hold a Mark payoff without recipients (D13) | P2, Warchest cell 202312 game 2 turn 3 and avatars cell 2300 game 7 turn 6: hold Brood Communion; hold Apotheosis without Marks, cast it with a live payoff, still cast the creature body; Medium still spends Reef Bloom for its independent Foresee |
| A granted keyword uses the printed-keyword valuation on its recipient (U2) | Targeted grants prefer the body that benefits, skip redundant keywords, and price Deathblade versus Skyborne by attack for spell boosts and Empower; removal sees the recipient's size and controller on static grants; a later boost sees tokens created earlier in its spell |
| Medium casts a spell whose first effect damages its own creature (wave 4, M1) | Hooves and Fire, Warchest cell 200114 game 0 turn 14: cast Blaze-Horn Charge with the Hornback, which survives the Charge's 1 and the Hoarder's blow and kills it. `huntSpend.test.ts` covers the pair read with the damage marked (a lethally damaged 3/1 still trades into a 4/3), Test of the Hearth in the main phase and at the end step, its own Mark keeping a damaged creature alive, its Provoked, and Ember-Tongue's own damage |
| Medium spends a Hunt only when it kills and does not lose the hunter (wave 4, M3) | Warchest cell 200514 game 3 turn 22: hold Spear and Fang when every pair loses the 2/3 to Zhurong without the kill. `huntSpend.test.ts` covers the kill, a damage-only Hunt and Ridge-Raptor's Empower |
| Medium and Hard hold Trial by Ember with no creature of their own (wave 4) | Hera's (Medium) Darlings cell 210402 game 4 turn 4 and the Shepherdess's (Hard) cell 212702 game 3 turn 4: hold it on an empty board; `huntSpend.test.ts` casts it once a creature can take the Mark |
| Medium spends ramp while it still accelerates later turns (U4) | P5, Warchest cell 201405 game 3 turn 3: cast Verdant Seiðr-Weaver on her second turn and play the extra land; with zero or one reserve land, value it as its body alone. `rampValue.test.ts` covers the live schedule, pending drops, stacking, Dawn, Empower and Retell |

All four former flat `0.5` grant sites in `value.ts` use the existing
`keywordScore` / `keywordBonus` valuation: targeted boosts, generic boost
ops, non-creature static grants and Empower boosts. The receiving body's
attack includes the boost; static grants use effective stats. A duplicate
keyword adds nothing. A card-only estimate with no known recipient retains
the existing `KEYWORD_REFERENCE_ATTACK` (3), not a new price.

**Gaps the 1.8.5 labs found, logged for 1.9** (`docs/plan-1.8.5.md`; the lab
write-ups sit in the local `balance/study/lab/`):

- **Fixed in wave 3: ramp valued by cast turn (D13 / U4).** `opImpactValue`,
  Empower and Medium's Retell use the scorer's §4v shape. From the live
  `PlayerView`, compare two schedules starting with the same battlefield
  lands and remaining reserve, consume existing land permissions in both,
  then count the proposed ramp's extra untapped mana after each future
  normal land drop. The scorer supplies the 0.89 turn decay, 0.58 stacking
  discount, 0.62 Dawn realization and unchanged turn-two 1.9 anchor.
  A new Dawn engine starts at the next Dawn and earns only its productive
  firings before the reserve runs out. A pure ramp trigger gets this value
  instead of the generic trigger premium: with zero or one land left, its
  creature is worth its body alone. Mixed triggers keep their other value.
  Card-only estimates and classic games do not assume a guaranteed reserve.
  The mana-value-2 card floor stays. The historical lab mean was 6.9; the
  matched branch measurements and unchanged gates are recorded in
  [the U4 usage read](usage-audit-2026-09.md#9-ramp-by-cast-turn-u4-2026-10-02).
- **Fixed in wave 3: Starborne Apotheosis and Brood Communion without
  recipients (D13).** The labs read 72% of Apotheosis casts without Marks
  and 32-39% of Communion casts without creatures. The live Mark payoff now
  contributes zero without recipients, and Medium and Hard hold the
  non-creature payoff, including Apotheosis's incidental life gain. A
  creature is still cast for its body, and independent spell effects remain
  useful. This replaces the old positive remainder after the empty-board
  adjustment; it does not add another penalty to it.
- **Fixed in wave 3: granted keywords priced by the receiving body (U2).**
  The four sites and their existing valuation are listed in the proof table
  above; lane 4's printed-keyword attack shape now covers these grants too.

**AI gaps logged in 1.9, as built (1.9.1).** Pinned in
`tests/ai/aiGaps191.test.ts`.

- **Ember-Flick on Medium's own Provoked creature: fixed.** See "Hunt and
  Provoked: Medium, Easy and the draft".
- **Foresee worth 0 to Medium: fixed.** Medium priced a removal cast by what
  it kills alone. Its removal worth now adds the ops that name no target, at
  the printed rates `cardValue` already uses (Foresee 0.5 a card, draw
  1.25). An Ember-Flick that kills a 3/1 worth 3.0 now clears the 3.5
  instant-speed bar; the same Charm without its Foresee does not.
- **A creature Duty in main two leaves a blocker tapped: fixed.** See Duty
  timing, "As built (1.9.1): the lost blocker".
- **Festival Rocket activations net-negative in Medium's hands: not
  reproduced, so not changed.** A focused probe, Medium on both seats in
  Warchest, the same seeds for every arm. Activations against a copy whose
  Rocket is cast but never activated:
  - Chrome Broodmother's reserve list with four Rockets for the four Ashwood
    Rangers, against the five starters: 52.0 against 44.5, 200 games.
  - The warband persona's round-0 deck with four Rockets for the four Barge
    Fire Braziers, against the fifteen columns: 82.9 against 79.9, 1,500
    games.

  Dropping the 40% of activations that kill nothing (82.4) or the main-one
  activations (82.0) moves nothing measurable. The slate's losses were the
  card's slot (it replaced Rangers in a Hard boss's list), not its use.
  A U3-style zero for a ping that kills nothing would only drop those
  activations, which measured neutral, so it was not made.

## Tower strength tiers (the decision-noise dial)

The Tower decouples AI strength from the avatar (1.3 Pillar 1): the FLOOR
sets the brain, the avatar brings its deck and personality. `src/ai/tiers.ts`
defines six tiers as (brain, noise) pairs, where `NoisyAI`
(`src/ai/NoisyAI.ts`) is a seeded decorator that with probability `noise`
replaces the inner brain's action with a uniformly random legal action
(never concede; the inner brain always advances first so its rng stream is
unaffected). The measured ladder (2026-07-20, 80 seeds/cell, starter
mirrors vs a neutral Medium proxy — `npx tsx scripts/balance-matrix.ts
--tiers --seeds 80`) is date-stamped in `tiers.ts`; T4 medium/0 is
byte-identical to the plain Medium brain. The dial is
TOWER-ONLY: Practice, prefabs, Limited, and replay playback stay on
`buildAI`. Measurement note: use 80 seeds for tier gates — a 4pp adjacent
boundary flip-flops inside 40-seed sampling noise.

The 2.0 retune at 25 life (2026-10-23, plan-2.0 P14) moved one dial: T5
hard/0.12 -> hard/0.06, because at the new life total T5 read under T4 on the
floors (56.7 vs 58.3). A tier may also carry Hard search options
(`TierDial.search`, the Duel any Deck Expert and Master searches in
`src/ai/ladder.ts`): T6 now plays the hard brain with the Expert search
(79.9 on the floors, up from plain Hard's 71.2), after the owner's own runs
found the top floors too easy. T6 is therefore no longer byte-identical to
plain Hard.

Since 2.2 (owner, 2026-12-29) Easy, Medium and Hard hold six floors each and
Expert the rest: Easy 1-6, Medium 7-12, Hard 13-18, Expert 19 to the top. No
floor uses the Master search. Floors 16-18 moved from T6 to T5, which takes
them from 79.2 to 64.8 on average on the same seeds, level with 13-15.

## Draft personas (Limited Bot Draft)

The Bot Draft's seven bot seats are **draft personas** (shipped 2026-07-14) —
20 grounded drafters in `src/data/draftPersonas.ts` (Tiffany the Rare-Chaser,
Kevin the Wall Architect, Cody the Chaos Drafter, …), each a pure-data pairing
of:

- a **`PickerProfile`** (`src/meta/draftPicker.ts`) — tunable knobs over one
  parameterized pick scorer (`scorePick`/`scoreBasePick`): rarity/color-loyalty/
  curve/removal/keyword/subtype/legend weights, forced colors, big-stuff and
  bargain biases, and a `chaos` dial whose noise is a **pure hash** of
  `(draft seed, seat, pack, pick, cardId)` — no RNG state, fully deterministic.
  Since phase D (2026-09-17) the base scorer reads the whole card: Empower,
  Preserve, Duty, Quest chapter and Hauntlink text feed the same removal,
  card-advantage, token, life-gain and graveyard classifiers as plain
  ability text; every mechanic (Empower, Retell, Whispers, Tithe, Skim at
  half, Preserve, Duty, Quest, Hauntlink, Nine Lives; not Rite, not
  Awakening) earns `mechanicWeight` once; Mark and boost effects earn
  `buffWeight`; Bulwark and Rage are restrictions and earn no generic
  keyword bonus (a persona's `keywordPrefs` still counts them); a
  self-damage rider is not removal. The shipped defaults are
  `mechanicWeight` 1 and `buffWeight` 0 by owner ruling after measurement
  (see the proof section). `DEFAULT_PICKER` is therefore no longer the
  pre-persona heuristic bit-for-bit: the lockstep specs in
  `tests/meta/limited.test.ts` were re-baselined deliberately against an
  independent reference of the phase-D arithmetic (525 of 1,482 collectible
  base scores moved; 3,783 of 6,300 picks across the 20 pinned drafts),
  and they still guard the shared limited auto-build path. Chris stays
  exactly lockstep with the default; Cody stays chaotic; Tiffany still
  takes the rarest card; every persona differentiation row isolates its
  own knob.
- a **`Personality`** spread — the persona you drafted against pilots your
  post-draft matches: `limitedDuelData` carries the seat's persona id, and
  DuelScene skins its name/portrait onto the duel and passes its Personality
  into `buildAI` (deck comes from the seat's actual drafted pool; difficulty
  stays the match ladder easy→medium→hard).

Seat assignment is a seeded shuffle (`assignDraftPersonas`) stored in
`DraftState.personaIds` (SaveData v16), so a run's table is reproducible from
its seed. Persona identities are **familiarity-gated** (SaveData v17):
`limited.personaSeen` counts completed drafts per seated persona, and
`personaRevealTier` unlocks the identity card in four steps — name+portrait,
color habits (`DraftPersona.colorHint`), theme (title), full profile — so
players learn the table by drafting against it rather than reading it. Roster edits are guarded: unknown persona ids fall back to
`DEFAULT_PICKER`, and the roster must never shrink below 7 unique ids (the
save-migration path would otherwise throw and reset saves — tests pin the
floor). Personas are draft-table opponents, not gauntlet avatars: they carry no
decks and no balance bands of their own, and pick *style* is deliberately not
pick *strength* — the Rare-Chaser drafts worse decks than the Curve
Perfectionist by design.
