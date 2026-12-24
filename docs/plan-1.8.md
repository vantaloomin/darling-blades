<!-- source-of-truth: docs/plan-road-to-2.0.md, docs/plan-expansion-slate.md, docs/rollout-telemetry-and-accounts.md, docs/plan-1.6.md, docs/plan-tribal-pass.md, docs/release-notes/v1.7.2.md, src/engine/types.ts, src/meta/warchest.ts, src/meta/SaveManager.ts · last-verified: 2026-09-24 · program doc — the 1.8 train proposal; re-verify when the owner rules on the open decisions or a lane lands -->

# Darling Blades 1.8 — program plan (proposal)

**Status 2026-09-24: 1.8.0 CUT.** Everything on the train shipped; the
release-candidate review of 2026-09-23 landed ten fix PRs (#423 to #432)
including the Salt Gate and Lamp-Lit Vigil redesign (#429). Two departures
from the plan, both owner rulings of 2026-09-23: the metagame sweep runs
AFTER launch rather than last-before-it (it runs on GitHub-hosted runners,
[metagame-sweep.md](metagame-sweep.md), several days of wall clock, and any
egregious finding ships as a 1.8.x hotfix the way 1.7.1 and 1.7.2 did), and
it runs on five personas, weenie excluded, because a weenie game costs the
Hard brain about ten times a midrange game and no chunk of the hosted job
fits it (a 1.9 item on the roadmap). The seventeen art regenerations of
[plan-art-regen-2026-09-22.md](plan-art-regen-2026-09-22.md) ship in 1.8.1.

**Status 2026-09-11: every owner decision D1-D10 is RULED (see the list at
the end); the tap-ability engine core is on the train (#355); the Drowned
Deep engine spec is ruled and awaits implementation.** Originally drafted
2026-09-07 as the proposal that opened the train. This is the "work out the plan" pass that opens a
train: what the spine already committed 1.8 to, what 1.7.x left on the table,
what the docs say each piece needs, and the decisions only the owner can make.
It follows the "Add to the list != build it" rule: plan doc plus roadmap entry,
then stop.

The release spine is [plan-road-to-2.0.md](plan-road-to-2.0.md). Its 1.8 row,
agreed 2026-08-24 and never re-opened:

| Set | Mechanics | Engine feature | Non-card headline |
| --- | --- | --- | --- |
| **Drowned Deep** (cosmic horror), Large 250+ | Whispers | **Activated abilities with tap costs** | Land economy treatment |

Plus one feature the spine placed at 1.8 after the fact: **anonymous
telemetry** (ruled 2026-08-28, all eight decisions locked, no code). The
cadence rule that shapes everything else: *a Large release carries the set,
the engine feature, and little else.* Duat was 245 cards and consumed the whole
1.6 train including its art run.

## Where 1.8 starts from

- `main` is v1.7.2 (merge commit `085a17d`, 2026-09-05). Three 1.7 releases
  shipped in three days: 1.7.0 on 09-03, 1.7.1 (card fixes, Hauntlink windows,
  the extra-land floor, Clone Deck) on 09-04, 1.7.2 (the Hauntlink pass
  hardlock) on 09-05. No open issues; one open PR (#342, the Node 24 proposal).
- Pool: 1,235 collectible cards (1,259 with tokens) across nine sets, 24-rung
  tower, 28 authored decks, README figures 1,973 tests in 188 files, suite
  about 11 minutes.
- The 1.7 metagame sweep ran to completion for the first time on the
  reserve-native harness. Two readings carry into 1.8 design: the archetype
  order has inverted since 1.3 (control and midrange lead, go-wide trails), and
  the prefab columns split sharply (Duat and Crimson Muster hold the personas
  to 70-74%, Celtic Fae, Starborne and Ragnarok concede 92-95%). A "coastal
  control" set with a discard payoff leans into the side that already leads.
- The engine already has four activation-shaped seams to build on, all in
  `src/engine/types.ts`: Empower (optional additional cast cost), Skim (hand
  activation, no stack), Preserve (main-phase graveyard activation), Hauntlink
  (Charm-speed battlefield action with its own window since rules revision 4),
  plus `manaAbility` on lands and mana creatures. Tap-cost abilities are the
  fifth seam, not the first.

## What the 1.8 spine item needs, lane by lane

Lanes are ordered by dependency, not by size. A, B and D are the engine and
rules work that must exist before card data; C is the set; E is the parallel
telemetry lane; F is the debt block; G is measurement and release mechanics.

### Lane A — the engine feature: activated abilities with tap costs

Set-agnostic by ruling (2026-08-24): a capability every later set draws on,
which Brass Court's Union rigs and contraptions wait on. It also unlocks the
artifact design space the slate records as blocked (Fogbell Chime sat parked
for months because artifacts carry no targeted or activated abilities).

**The spec is drafted: [plan-tap-abilities.md](plan-tap-abilities.md)
(2026-09-07, awaiting rulings D2a-D2f).** Fable-authored, owner-ruled,
Codex-implemented, the same shape as the Starborne engine wave. Its load-
bearing choice: targets are chosen inline in the action and the ability
resolves off-stack, so the wave adds no new `Awaiting` kind and stays out of
the DuelScene switch trap. What the spec settles:

1. **Timing.** Recommendation: v1 is main-phase, own turn, empty stack, the
   Preserve precedent. Charm-speed activation is a per-ability flag for later;
   it would ride the existing response windows (a new `legalActions` kind, not
   a new `Awaiting` kind), so it does not need to block v1.
2. **Which permanents.** Recommendation: stage 1 is **artifacts and
   enchantments only**, stage 2 adds creatures. On a non-creature there is no
   attack-versus-activate trade-off, which is precisely the tempo decision the
   slate's AI-pilotable rule warns about (the reason Pilot/Crew was tabled).
   Creatures then arrive with a summoning-sickness rule (no tap ability the
   turn it arrives; Warcry lifts it, the haste precedent) and a greedy
   heuristic: activate when the creature would not attack profitably.
   **Lands are excluded by construction**: the reserve accepts only basics and
   duals (`isAllowedReserveLand` in `src/meta/warchest.ts`, owner ruling
   2026-08-25), so a land with a tap ability can never be played. See lane D.
3. **Cost shapes.** `{T}` alone, `{T}` plus mana, `{T}` plus a Rite-style
   sacrifice. Recommendation: tap and tap-plus-mana in v1; sacrifice riders
   only if a Drowned Deep card needs one.
4. **Costing.** Per the owner rule that every new mechanic is costed from a
   comparative before it ships, the MEP rate comes from MTG tap-ability
   precedent in the local corpus (pingers, tappers, tap-to-draw, tap-to-mark),
   sanity-checked at both ends of the plausible range. Lands in the corpus are
   excluded from the anchor set because ours cannot carry the ability.
5. **Blast radius**, the same list the Starborne wave paid: the AI at all three
   difficulties (activation is a new action class in `legalActions`), the
   converter's target-supply walk, `PlayerView` exposure of activation legality,
   the replay log version, and the DuelScene click path, which already routes a
   permanent click to Hauntlink linking. The playbook trap from 1.7.2 applies:
   any new `Awaiting` kind is not done until every DuelScene `switch` knows it.

### Lane B — the set mechanics: Whispers, and Tithe if kept

**The spec is drafted: [plan-drowned-deep-engine.md](plan-drowned-deep-engine.md)
(2026-09-10, awaiting rulings DB1-DB6).** Two findings changed the shape
described below. First, discard in this engine is per-card Skim (cycling:
discard *this* card, draw), with no generic outlet, so a post-discard window
would be a new `Awaiting` kind across about 120 switch sites; the spec makes
Whispers a rider on the Skim action instead (one composite action, no
window) and Tithe a fixed-discount sibling of Rite. Second, the
"retro-synergy with Skim" premise holds only for a card carrying both: the
76 shipped Skim cards gain nothing, and every v1 Whispers card is its own
enabler, which is what the costing prices.

**Whispers** (the slate's madness analog): a card with Whispers that is
discarded from hand may be cast immediately for its Whispers cost. It closes an
existing loop: Dark Tales shipped a discard engine (Skim) with no discard
payoff. The original engine sketch (a discard event with an owner decision,
a new `Awaiting` kind) is superseded by the spec; the AI is a greedy cost
comparison either way. The overplan's own risk list applies: a
cast-versus-Whispers affordability audit and a deck-out guard review before
card data commits.

**Tithe** (the emerge analog): sacrifice a creature as you cast a
Horror, reduce its cost by the sacrificed creature's cost. Rite already shipped
the additional-sacrifice-cost plumbing, so this is an optional Rite variant
with a discount, a small lift. The overplan marks it deliberately sparse so the
set still works as a control set without the Horror package assembled.

**Decision for the owner (D4):** the slate table says Whispers only; the
overplan carries both. A Large set has room for two, and Tithe is cheap, but
each is a costed mechanic, an AI heuristic, and a glossary entry.

### Lane C — the set: Drowned Deep, 250+ cards, authored fresh

**Owner decision 2026-09-07: the Drowned Deep overplan is retired and the set
is authored fresh.** The draft (`docs/expansions/drafts/drowned-deep-overplan.md`,
deleted on this branch; history keeps it) was not Fable-authored, which is
the owner's rule for card text, names, flavor and design docs. It was also
wrong for the job on its own terms: 200 candidates for a 120-card Small cut,
written 2026-07-28 before the Large ruling, the Warchest reserve and the 1.7
rules, with zero tap-ability cards beyond five unplayable rare lands, 20
common single-colour taplands, an arrival-only artifact, and a retired
fetchLand ritual. What survives of it is only what the spine and the slate
already fixed: the name, cosmic horror, and Whispers as the headline mechanic.

The fresh authoring pass is Fable's, in the order the Starborne concretion
used, and it cannot start until lanes A and B have a spec, because the set
must print the engine feature it ships:

1. **Set identity brief** (owner-approved before any rows): setting, colour
   pie, what each colour does with Whispers and with tap abilities, the
   Horror package, the go-wide answer to the sweep's control-leaning field.
2. **Overplan of ~320 candidates** for a 250+ cut, every row costed by the
   power formula at authoring time and run through the overlap comparator
   against the live pool (`scripts/audit-overlap.ts`), so the design-health
   duplicate rate is a constraint from the first row and not an audit at the
   end. Per-set rarity histogram chosen here and locked; Starborne's shares
   scaled to 250 give **124 C / 75 R / 23 SR / 16 SSR / 12 UR** as the default.
3. **Cut list**, with the protect-first list, cut priorities, enabler density
   as a cut constraint (the Starborne lesson), and the AI-watch family named.
4. **Concretion** to the engine's vocabulary, then Codex transcribes.

The rules the rows are written against, all post-dating the old draft: the
reserve accepts only basics and duals; no non-creature permanent is a one-time
effect; `extraLandDrop` with the mv-2 floor; creature-scoped marks; the Empower
ceiling; one printing per set, stricter for tempo effects; every token minted
in the shipped cut.

What the set carries besides cards, every one of which Starborne needed:

- Six proposed tokens; the minterless-token lesson from 2026-09-03 means every
  token in the shipped cut has a minter in the shipped cut, checked by test.
- The precon **Lanterns Below** (U/B midrange-control) and a summit pair at
  **rungs 25-26** (the overplan says 17-18; the tower is at 24). Floors set
  from the final post-everything band, and the CI 900s per-test budget already
  forced the summit gate to split at 24 avatars, so a 26-avatar matrix needs
  its own gate shape decided up front.
- Converter-owned Darlings decks for both bosses, regenerated on every pool
  change (the gen-then-sync order from 1.7.1).
- Art register section in the art bible, set icon, booster blurb, land style,
  glossary entries for both mechanics, `terms --check` for the blades-db
  dictionary, and the AI watch list for any threshold-shaped payoff.
- **Art is the long pole.** 250+ card arts plus tokens plus the summit pair's
  portraits. Starborne's 151 took the pipeline from 2026-08-25 to 08-28 with
  the traps now written down; Duat's 245 filled its train. The art run starts
  the moment the cut list locks, and it must start *after* decision D8 below.

### Lane D — the non-card headline: land economy treatment

This is the one 1.8 item with **no spec and no decision brief**. It is the
last open decision `plan-1.6.md` still carries: "land cards' economy/collection
treatment post-migration." After Warchest, a collectible land is playable only
if it is a basic or a dual; the pool holds **27 utility taplands** (measured
2026-09-07 with `isUtilityTapland` over the live catalog: Celtic Fae 3, Grail
Oath 5, Nocturne Manor 5, Dark Tales 8, Starborne 6; Duat printed none) that
open from packs, count toward collection, shard, and cannot be put in any
deck. Starborne printed six of them *after* the reserve ruling, which is the
clearest sign the question needs an answer before another set. The owner ruled
them OUT of reserves (2026-08-25), and the Anubis repair recorded the tapland
tax as the largest single lever against her, so re-admitting them is not the
answer.

Recommendation: a short decision brief (`plan-land-economy.md`) with the
measured count per set and three costed options: (a) retire them from packs
and drops, keep owned copies as shard-only; (b) convert each into the
non-land shape its effect implies, most naturally a tap-cost artifact once lane
A exists, which is the strongest argument for treating this as a 1.8 item; (c)
leave them collectible and mark them in the binder as reserve-ineligible. Any
option that changes the collectible pool touches drop tables, collectionPct,
draft packs (`packPool` already excludes them), and the Assay.

**BUILT 2026-09-18.** Option (b) was ruled 2026-09-11, the slate approved
2026-09-17 with seven heavier rows, and the 27 cards transcribed the next day.
What the build found and how the owner ruled is in
[plan-land-economy.md](plan-land-economy.md).

### Lane E — anonymous telemetry (T0 to T3), parallel

The execution plan is written: [rollout-telemetry-and-accounts.md](rollout-telemetry-and-accounts.md).
It is independent of the set and can run alongside it. What it needs from
1.8, in order:

- **Wave 0a**, the `telemetry.ts` to `balanceTelemetry.ts` rename (3 import
  sites). Can land any time.
- **Wave 0b, the v35 save bump.** Adds `settings.shareAnonStats` and
  `statsNoticeVersion` (a number, not a boolean, so later allowlist changes
  can re-arm the notice the privacy policy promises; ruled 2026-09-10) and
  finally carries the `CosmeticsSave.cardBack`/`playmat`
  removal parked since v33. The three traps are written on the type in
  `SaveManager.ts`. This is the only save bump 1.8 is known to need, so
  anything else that wants a schema change (a deck field for lane D, a
  replay-related field) rides it, and it lands once.
- **T0 spike** is blocked on owner-only prerequisites: a Cloudflare account and
  the Worker hostname. **T2** is blocked on the privacy page being live before
  the first event. These want doing a week before their waves open.
- T2 also owes the two pre-existing disclosures a privacy page has never
  covered: the `src/version.ts` update check calls `api.github.com`, and Pages
  logs request IPs. **Drafts exist** as of 2026-09-10 in `docs/legal/`
  (privacy policy, terms, notices, written as of 1.8), with a reviewed
  findings list in `docs/legal/README.md` that adds T0-T2 tasks.
- The harness trap is structural: the emit call lives in the scene layer only,
  with a test that a headless duel emits nothing, or one sweep burns the daily
  quota.

### Lane F — carried debts and small fixes

Small items 1.7.x left behind, with a recommended slot each:

| Item | Source | Recommendation |
| --- | --- | --- |
| **Node 24 for the toolchain and CI** | PR #342, docs only, verify green | **Land before the train opens.** GitHub removes Node 20 from the runner on 2026-09-23; the next `v*` tag exercises `release.yml`. Three owner decisions sit in the doc |
| Card frame geometry (taller window, "Art Window Fit") | tabled 2026-09-03, 77 `CARD_W/H` refs across 12 files, 19 files of 5:7 literals, six card backs | **Decide before the Drowned Deep art run** (D8). Doing it after means re-cropping 250 new arts |
| Editable Limited Warchest after auto-fill | ruled 2026-08-19, reconfirmed 08-28, not scoped | 1.8 candidate if the train has slack; otherwise 1.9 with the other scene sweeps |
| Converter checks target supply but not mana castability | flagged 2026-08-31, not fixed | 1.8, alongside the converter's tap-ability walk (lane A touches the same code) |
| R19/R20 floor margins 4.5/2.5pp, under the 6.5pp noise band; Abyssal Songstress at 81% vs a 0.795 floor | 1.7 balance lane | Re-baseline with fresh 200-seed numbers when the 1.8 pool is final; floors only ratchet up |
| `run-sweep.ps1` never syncs its hardcoded worktree | 1.7 review | Small PR before the 1.8 sweep |
| Reserve summary line needs one in-game look | 1.7 review | QC day |
| Apotheosis faces small at card scale; Lancer banner emblem | 1.7 visual pass | Art QC alongside the DD run |
| Nine Lives x Propagate: a Propagate deck disables all 30 Nine Lives creatures | open question, by-design pins exist | Owner call: tension to keep, or a rule |
| `scripts/audit-overlap.ts` is untracked on `main` | `git status` today | Commit it; the set audit depends on it |
| Roadmap drift | the Planned ladder still says "1.8 = mobile overhaul + cloud sync"; 1.7.1 and 1.7.2 have no Recently-shipped block; dated 2026-08-25, review monthly | Docs sweep in wave 0 |

Explicitly **not** in 1.8, per the spine: the mobile overhaul and accessibility
(1.9), Story Mode (2.0), cloud accounts (then 2.1, dropped 2026-12-24), UGC and replay coaching (2.1), the
tribal E1/E2 engine tiers (unscheduled; a Large release carries little else),
and multiplayer (cancelled).

### Lane G — measurement and release mechanics

- Every new mechanic gets its MEP rate before card data (owner rule); the
  the Assay rescore and the persona audit are SKIPPED for 1.8 (owner ruling
  2026-09-15; the Drowned Deep rows carry their overplan balance-pass scores); the balance matrices re-run when
  the AI or decks move; **the metagame sweep runs last** against the final
  field, never as a mid-train gate.
- The suite is at 11 minutes and the win-rate gates dominate it. Two more
  rungs and 250 more cards push CI toward its per-test budget; decide the
  summit gate shape (split, sampled, or a separate job) before the rungs land.
- Release cut follows the checklist that works: three version surfaces,
  `cargo update --workspace`, `app:build` before tagging, `docs/release-notes/v1.8.0.md`
  as the release body (`check-release-notes` fails the PR without it), README
  figures re-measured, the two manual balance matrices (`--floors --seeds 80`
  and `--avatars --seeds 200`, added to the checklist on the 1.8 QC day), a
  two-parent merge into `main`.

## Sequencing

Waves are dependency-ordered. Within a wave, lanes run in parallel in separate
worktrees, by file set.

| Wave | Contents | Gate |
| ---: | --- | --- |
| **0** | Node 24 (#342 implemented), roadmap sync, telemetry 0a rename, `audit-overlap.ts` committed, `run-sweep.ps1` sync fix | ladder rungs 1-6; the next tag proves `release.yml` |
| **1** | Specs, Fable-authored: `plan-tap-abilities.md`, the Drowned Deep engine-wave spec (Whispers, Tithe), `plan-land-economy.md`, then the fresh Drowned Deep identity brief and ~320-candidate overplan once the engine specs are approved. Owner rulings D1-D8. Frame geometry decided | owner approval of each spec |
| **2** | Engine, Codex under contract: tap abilities stage 1 (artifacts, enchantments), then stage 2 (creatures), then Whispers, then Tithe. Each with rates, AI at three difficulties, converter, replay bump, DuelScene switch audit, tests. v35 save bump (0b) lands here so lane D's schema needs ride it | full ladder, win-rate gates unchanged, replay goldens |
| **3** | Set concretion: the 250+ cut locked, transcription, tokens, glossary, terms. **Art run starts the day the cut locks** and runs the length of the wave | check-art-bible green, every token minted, dup audit filed |
| **4** | Metagame content: Lanterns Below, rungs 25-26 with Darlings decks, floors from the final band; land-economy implementation per D3; Assay rescore; balance pass | matrices, precon and boss floors, Assay fair-rate |
| **5** | Telemetry T1-T3 (parallel from wave 2 once T0's owner prerequisites exist); Settings layout pass; privacy page live before T2 ships | probe: toggle off shows zero requests |
| **6** | QC day, the metagame sweep last, release notes, the 1.8.0 cut | the cut checklist |

For scale: the 1.6 train (245 cards plus the Warchest migration) ran
2026-08-06 to 08-23; the 1.7 train (151 cards plus an engine wave) ran
2026-08-24 to 09-03. 1.8 is the larger of the two shapes.

## Decisions for the owner

Numbered so rulings can cite them. Recommendations are the first option.

1. **D1 Set size. RULED 2026-09-11: a Large set of 250, overplanned to
   320.** (The old overplan is retired; the fresh one is authored after the
   engine specs, which are now both ruled.)
2. **D2 Tap abilities v1 shape. RULED 2026-09-07** (D2a-D2f in
   [plan-tap-abilities.md](plan-tap-abilities.md); taught as Duty, the tap
   icon on the card). Engine core shipped to the train as #355.
3. **D3 Land economy. RULED 2026-09-11: convert the 27 utility taplands
   into Duty artifacts with a tap ability.** Fable authors the conversion
   slate (name, cost, ability per card) after the tap-ability rules text and
   glossary land; owner approves; Codex transcribes. **Slate authored
   2026-09-10: [plan-land-economy.md](plan-land-economy.md) (27 rows,
   costed, awaiting approval).** Drop tables,
   collectionPct and the Assay follow the pool change.
4. **D4 Tithe (renamed from Dread 2026-09-11, the Dreaded collision). RULED 2026-09-11: in**, as an any-number
   sacrifice with a discount of one generic mana per two points of combined
   Defense, rounded down; Horror-only as a per-set data policy; a new
   sacrifice picker that Rite gets too. With Whispers as a fresh-graveyard
   cast (origins hand and deck, expiry at the opponent's next Dawn). Both in
   [plan-drowned-deep-engine.md](plan-drowned-deep-engine.md) section 8.
5. **D5 Telemetry prerequisites.** ~~Create the Cloudflare account and pick
   the Worker hostname~~ **DONE 2026-09-10: `db-signals.loominvanta.workers.dev`**
   (placeholder Worker deployed, subdomain registered). **T0 RAN 2026-09-10**
   with an owner-issued deploy token in the user environment; finding in
   [telemetry-t0-finding.md](telemetry-t0-finding.md), which raises three
   decisions of its own (D-T0.1 card rows, D-T0.2 the salt, D-T0.3 where the
   Worker lives), all three ruled 2026-09-17. **The privacy page goes live
   alongside 1.8 (owner ruling 2026-09-17)**, inside the same Pages deploy as
   the first client that can send.
6. **D6 Node 24 now.** Implement #342's one-PR change before 2026-09-23 and
   before the train opens, per the doc's three choices (smallest action majors,
   `engines` as a warning, timing).
7. **D7 Editable Limited Warchest. RULED 2026-09-11: deferred to 1.9**, with
   the other scene sweeps.
8. **D8 Frame geometry. RULED 2026-09-11: deferred to 2.0.** The Drowned
   Deep art run proceeds on the current geometry; the change, if it ever
   comes, is priced with Core Set II's art run.
9. **D9 Floors. RULED 2026-09-11: hold.** No re-baseline yet; revisit when
   the 1.8 pool is final.
10. **D10 Nine Lives x Propagate. RULED 2026-09-11: designed tension.
    Closed.**

## Non-goals

- No relitigating the spine: Drowned Deep is the Large, Brass Court stays 2.1,
  accessibility precedes Story Mode, multiplayer is cancelled.
- No tap abilities on lands while the reserve rule stands.
- No Sanity track and no double-faced cards (tabled in the slate for cause).
- No mid-train sweep. No floors lowered.
- No cloud accounts code, even though the spec is written; that was 2.1 at the time, and was dropped on 2026-12-24.
