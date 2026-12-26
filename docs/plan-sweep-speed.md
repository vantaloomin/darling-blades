<!-- source-of-truth: scripts/personas/craft.ts, scripts/personas/lever.ts, scripts/personas/measure-worker.ts, scripts/personas/replay.ts, scripts/run-sweep.ps1, docs/plan-battle-box.md · last-verified: 2026-12-25 · levers 1 and 4 shipped, 2 and 3 built behind flags · local-only reference: memory sweep-running-do-not-disturb -->

# Making the metagame sweep fit in a night

**Status 2026-09-25: levers 1 and 4 shipped in 1.8 (fan-out on
GitHub-hosted runners, #418, #421, #422); levers 2 and 3 APPROVED for 1.9**
(owner ruling 2026-09-25, lane F of [plan-1.9.md](plan-1.9.md)), with the
one-persona comparison below as their acceptance gate.
**Status 2026-09-28: levers 2 and 3 BUILT behind flags, off by default**
(1.9 wave 1): `craft.ts --race` and `--screen medium`, and the hosted
workflow's `race` and `screen` inputs. How they work, what they journal and
how to run them: [metagame-sweep.md](metagame-sweep.md), "Racing and
screening the swaps". The race is a one-sided group sequential futility test
on paired games (a constant, Pocock-type boundary computed for the look
schedule, alpha 0.01 across all looks); the screen is the five-point Medium
threshold below, as a flag. The acceptance comparison has NOT run yet; it is
wave 2, on the hosted runners, as FOUR arms on one persona and one seed
(plain, race only, race + screen, and race + a 50-seed screen), because the
screen may cost more than it saves: at the review's measured Medium/Hard
speed of about 3.4x (not the 5.8x in the table below; the ratio moves with
the machine, 5.9x to 6.0x on the owner's), a full-seeds screen costs about
0.29 of a Hard measurement on every proposal, and the swaps it drops are ones
the race stops at its first look anyway. The procedure, the exact dispatches
and the side-by-side comparison script (`scripts/personas/compare-crafts.ts`)
are in [metagame-sweep.md](metagame-sweep.md), "The acceptance run". A local smoke (midrange, round 0, prefab
field, 30 seeds, 12 iterations, race batch 10, six workers, 2026-09-28)
proved the plumbing only: the raced and screened craft, whole or in two
chunks, was byte-identical to the unraced craft apart from the lever keys (9
of 12 swaps accepted, 51.7% final). It raced out 1 swap and screened out
none, so it played 5,320 Hard + 5,460 Medium games against 5,460 Hard
unraced, and took 305 s against 297 s. That size says nothing about the
saving: with 30 seeds the looks are tiny, and early in a climb most swaps
win.
**Status 2026-10-05: the acceptance run's result, read at wave 5.** The
three arms ran on the hosted runners on 2026-09-28 and 09-29 (midrange,
seed 13003, rounds 0 and 1; runs 36483336577 plain, 36483371516 race,
36519766681 race + screen; the optional 50-seed screen arm was not run), and
`compare-crafts.ts` over the `sweep-data` crafts reads:

| Arm | Round 0 | Round 1 | Hard games vs plain | Medium games | Chunk-0 wall clock, r0 / r1 |
| --- | --- | --- | --- | --- | --- |
| plain | 79.8%, 30 accepted | 77.7%, 37 accepted | 100% | 0 | 95 / 155 min |
| race | identical | identical | 87.4% / 87.7% (17 and 20 swaps raced out) | 0 | 167 / 106 min |
| race + screen | identical | identical | 87.4% / 87.7% (0 screened out) | 170,100 per round | 99 / 223 min |

Both levered arms are byte-identical to the plain arm once the lever keys
are stripped: the same accepted swaps at every iteration and the same 40
cards. The race plays about 12% fewer Hard games and changes nothing; the
hosted runners' own variance (the same plain work took 95 and 155 minutes)
hides that saving in wall clock. The full-seeds screen dropped nothing and
added a Medium measurement to every proposal, so it costs more than it
saves. Reading: **race passes on identity and game count and is used for the
1.9 sweep; the screen fails and stays off.** The 1.9 sweep was dispatched
with `race=true` (run 37372207714, 2026-10-05). Making `race` the workflow
default is a one-line follow-up.

**Status 2026-12-25: two lossless speed-ups built.** The 2.0 sweep took 6.6 days of wall clock and 527 runner hours for 8.4 million Hard games, attrition and weenie 280 of those hours. Two causes changed nothing in the answer and are fixed: cores sat idle because each worker had a fixed quarter of the games, and about half of a swap's games were replays of the incumbent's. A small raced burn craft (starters field, 40 seeds, 8 iterations, 4 workers) wrote the same bytes in 43 s instead of 97 s. How both work: [metagame-sweep.md](metagame-sweep.md), "How a swap's games are played".

**Status 2026-12-25, later: a quick sweep, built and used for Pearls and Plunder** (the owner chose it over finishing the full 2.1 sweep). Hand-built decks, a short Medium search that Hard confirms, and a check of the cards the best decks lean on. It takes about two hours. How it works and how it compares: [metagame-sweep.md](metagame-sweep.md#the-quick-sweep).

Originally:
**proposal, 2026-09-22. Nothing here is authorized.** Owner ask:
the sweep takes three to five days on a 9950X3D, which is too long for the
one step that has to run last before every cut. This is the measured
account of where the days go and four levers, in the order I would pull
them, with what each is expected to buy and what it changes about the
answer.

## Where the time goes, measured

The sweep (`scripts/personas/craft.ts`, run by `scripts/run-sweep.ps1`)
crafts a deck for each persona (six when this was measured; eight since
ruling D12 added stompy and warband) against a reference field, then
re-crafts each against the field the others produced, for up to four
rounds. One craft is a hill climb: 80 proposed card swaps, each measured
by playing the candidate list against every deck in the field.

| Quantity | Value | Where it comes from |
| --- | --- | --- |
| Field | 14 reference decks | `--field prefabs` (personas mode grows it) |
| Games per measurement | 14 x 150 seeds = 2,100 | `DEFAULT_SEEDS = 150` |
| Measurements per craft | up to 81 (initial + 80 swaps; memoised by list) | `DEFAULT_ITERATIONS = 80` |
| Games per craft, worst case | 170,100 | product |
| Crafts per sweep | 6 personas x (1 + up to 4 rounds) = 30 | `DEFAULT_METAGAME_ROUNDS = 4` |
| Games per sweep, worst case | 5.1 million | product |
| Hard-vs-Hard throughput, one process | 7.4 games/s | measured 2026-09-22, starter mirror |
| Medium-vs-Medium, one process | 43 games/s | same probe; the Hard search is the cost |
| Workers used | 8 | `run-sweep.ps1` default; measured 34 percent CPU at 8 |
| Swaps accepted per craft | 16 to 31 of 80 | the 2026-08-31 journal, all 18 crafts |

At 8 workers x 7.4 games/s the worst case is 24 hours of pure simulation;
control-heavy personas run longer games than the starter mirror, and the
observed craft times (Burn 94 min, Draw-Go 183 min, Attrition 3 h 43 min)
put a four-round sweep at three to five days. Two facts in that table are
the whole story: **the machine is three-quarters idle** (8 workers on 32
threads, by the CPU policy), and **two thirds of every craft's games measure
a swap that loses**, at the full 2,100-game precision a swap only needs if
it is close.

## The levers

### 1. Use the cores the policy allows (no change to the answer)

The CPU cap is 65 percent under load. Eight workers measured 34 percent, so
sixteen fit inside the cap with the machine otherwise idle. `run-sweep.ps1
-Workers 16`. Expected: about 2x. Cost: nothing. Caveat: not while a suite
or a matrix runs beside it.

### 2. Race the swaps (changes how much precision a losing swap gets)

Measure a candidate in batches (say 30 seeds per reference deck, 420 games)
and stop early when the candidate's win rate is already outside the
incumbent's by more than the noise at that sample size. A swap that loses
by ten points is settled after one batch; only a close swap runs the full
150 seeds. The accepted swap keeps its full-precision measurement, so the
recorded artifact is as precise as today; only the rejections get cheaper.
Expected: 2 to 3x on the two thirds of games that measure losers. This is
the standard sequential-test idea; the implementation is a loop around
`runParallelGames` with a confidence-interval test, in the one measurement
function the hill climb already calls.

### 3. Screen with Medium, confirm with Hard (changes the proposer, not the gate)

A Medium-vs-Medium game is six times cheaper. Use it as a screen: measure
every proposed swap under Medium first, and only send to the Hard
measurement the ones that are not clearly worse than the incumbent under
Medium. The Hard measurement stays the only thing that accepts a swap, so
the artifact's meaning is unchanged. The risk is a swap Medium undervalues
and Hard would have taken; the AI audit found the opposite case (decks
propped by opponent misplay) more often, and a screen threshold of "not
worse by five points under Medium" keeps the false-reject rate small.
Expected: 2x on top of racing. Worth measuring on one persona before
trusting it.

### 4. Fan out across machines (the wall-clock lever)

The personas in a round are independent; only rounds are sequential.
The repository is public, and public repositories get GitHub-hosted Linux
runners at no cost. A `workflow_dispatch` workflow with one job per persona
per round (one job per persona in parallel, each `craft.ts --persona <id> --round n`
against the previous round's uploaded artifacts, with the journal as an
artifact between rounds and `--resume` for a rerun) runs a whole round in
the time of the slowest craft on a 4-vCPU runner, and the owner's machine
does nothing. With levers 2 and 3 a craft fits well inside a runner's
six-hour job limit; without them, Attrition does not.

## What I recommend

For 1.8, where the field is nearly final and the question is "does anything
degenerate exist", levers 1 and 4 need no change to what the sweep
measures: run the existing sweep with sixteen workers if it runs locally,
or fan it out on Actions. Either turns three to five days into one night.

For 1.9, build levers 2 and 3 into `craft.ts` behind flags (`--race`,
`--screen medium`) with a measured comparison on one persona: same seed,
raced and unraced, the accepted lists and their final win rates side by
side. If the accepted lists agree within noise, the flags become the
default and a four-round sweep on the owner's machine is a few hours.

## Owner decisions

1. Lever 1 now, for 1.8? (Sixteen workers, nothing else running beside it.)
2. Lever 4 now, for 1.8? (A workflow file and a small `--round` plumbing
   change; the sweep leaves the owner's machine.)
3. Levers 2 and 3 for 1.9, behind flags, with the one-persona comparison as
   the acceptance gate?
