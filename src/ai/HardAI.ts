import { castCost, type Action } from '../engine/actions';
import { minimumBlockersForAttacker } from '../engine/combat/legality';
import type { Game } from '../engine/Game';
import type { CardDb, PlayerId } from '../engine/types';
import { manaValue, opponentOf } from '../engine/types';
import type { PlayerView } from '../engine/view';
import type { AIPlayer } from './AIPlayer';
import { precombatDutyEdge, scoredActivationCandidates, type ActivateAction } from './activatedPolicy';
import { rankedHauntlinkWindowCandidates } from './hauntlinkPolicy';
import { chooseAttackers, chooseBlocks } from './combatPlans';
import { determinize, simDb } from './determinize';
import { DEFAULT_EVAL_WEIGHTS, evaluate, type EvalWeights } from './evaluate';
import { MediumAI } from './MediumAI';
import { DEFAULT_PERSONALITY, type Personality } from './personality';
import { choosePlayDraw } from './playDraw';
import { preserveActionValue } from './preservePolicy';
import { chooseHardPump, withoutPumps } from './pumpPolicy';
import { applyPromotePolicy, isPromoteCast, promoteAdjust, promoteCardCost } from './promotePolicy';
import { applyRitePolicy, isRiteCast, riteSacrificeValue } from './ritePolicy';
import { applyTithePolicy, isTitheCast, titheManaSaved } from './tithePolicy';
import { applyWhispersPolicy } from './whispersPolicy';
import { applyVocabularyTargetPolicy, chooseTargetAction, isVocabularyCast } from './targeting';
import { chooseSacrifice } from './sacrificePolicy';
import { actionManaCost, cardValue, empowerValue, faceDamageForCast, hauntlinkCastValue, usefulMarkCast, whispersValue, type SpellMode } from './value';

type CreatureCast = Extract<Action, { type: 'castSpell' | 'castDarling' }>;

/**
 * How far and how wide Hard's searches look. Absent (every field unset) is
 * Hard as it ships. Duel any Deck's Expert and Master set them (src/ai/ladder.ts):
 * none of them reads hidden state.
 */
export interface HardSearchOptions {
  /** The brain's own deck list: its library is then its real remaining cards, shuffled per world. */
  ownDeck?: readonly string[];
  /** Determinization worlds averaged per line; Hard ships one. */
  worlds?: readonly number[];
  /**
   * Past the searched action: 'none' evaluates at once (Hard); 'turn' plays
   * the rest of my turn with the policy and stops at the opponent's next main
   * or attack decision; 'cycle' plays on through the opponent's turn to my
   * next main phase.
   */
  rollout?: 'none' | 'turn' | 'cycle';
  /** Turn cycles the attack search plays through; Hard ships one. */
  attackCycles?: number;
  /** Search every ordinary cast in the main phase, not only Medium's pick and the mechanic casts. */
  wideMain?: boolean;
  /** Search which land to play, from hand or the Warchest Reserves, as well. */
  wideLand?: boolean;
  /** Ordinary main-phase lines searched per decision; Hard ships 8. */
  mainSlots?: number;
  /** Evaluation weights; Hard ships DEFAULT_EVAL_WEIGHTS. */
  weights?: Readonly<EvalWeights>;
  /** Most actions one rollout may submit, so a decision's work is bounded by moves, not by the clock. */
  rolloutCap?: number;
}

/**
 * Hard: Medium's heuristics as candidate generators, then honest simulation
 * on determinized clones — the real engine plays each candidate line through
 * sampled hidden-card worlds (see determinize.ts; SIM_SEEDS ships with one
 * world, the aggregation machinery scales to more) and the averaged
 * evaluation picks the winner. No hidden information is ever read.
 */
export class HardAI implements AIPlayer {
  private medium: MediumAI;
  /** The opponent's side in lookahead is modeled NEUTRALLY — we don't know
   *  their personality, and evaluation must stay a fair referee. */
  private neutralMedium: MediumAI;
  private sdb: CardDb;
  private readonly seeds: readonly number[];
  private readonly weights: Readonly<EvalWeights>;

  constructor(
    private readonly db: CardDb,
    private readonly pers: Personality = DEFAULT_PERSONALITY,
    private readonly search: HardSearchOptions = {},
  ) {
    this.seeds = search.worlds ?? HardAI.SIM_SEEDS;
    this.weights = search.weights ?? DEFAULT_EVAL_WEIGHTS;
    // Both brains get the stand-in-augmented db: inside lookahead worlds they
    // are handed sim views full of __unknown_* ids, and a raw-db brain throws
    // on those, silently collapsing the whole world to -Infinity. simDb is a
    // strict superset of db, so real-view decisions are unaffected.
    this.sdb = simDb(db);
    this.medium = new MediumAI(this.sdb, pers);
    // The simulated opponent keeps paid Duties in its Afternoon: a Morning
    // forecast in every simulated turn multiplied the attack search's cost
    // on wide boards (1.8.1 review), and the neutral model is already a
    // simplification of the real opponent.
    this.neutralMedium = new MediumAI(this.sdb, DEFAULT_PERSONALITY, { morningDuties: false });
  }

  chooseAction(view: PlayerView, legal: Action[]): Action {
    legal = legal.filter((action) => usefulMarkCast(view, this.db, action));
    legal = applyVocabularyTargetPolicy(view, this.db, legal, true);
    legal = applyTithePolicy(view, this.db, legal, this.pers, () =>
      view.step === 'main1' && view.activePlayer === view.myId
        ? chooseAttackers(view.battlefield, this.db, view.myId, view.opp.life,
          this.openManaBuff(view), view.you.life, this.pers)
        : []);
    legal = applyRitePolicy(view, this.db, legal);
    legal = applyPromotePolicy(view, this.db, legal);
    legal = applyWhispersPolicy(view, this.db, legal, (cast) => {
      const id = cast.type === 'castDarling' ? view.you.darlingZone! :
        (cast.retell || cast.whispers) && cast.graveIndex !== undefined ? view.you.graveyard[cast.graveIndex] : view.you.hand[cast.handIndex];
      const mode: SpellMode = cast.type === 'castSpell' ? cast : {};
      if (faceDamageForCast(view, this.db, id, mode) >= view.opp.life) return 1e6 -
        manaValue(castCost(this.db[id], !!mode.empowered, !!mode.retell, !!mode.hauntlinked, { whispers: mode.whispers })) -
        (cast.x ?? 0) + titheManaSaved(view, this.db, cast);
      return cardValue(this.db, id, view, mode) + (cast.type === 'castSpell' && cast.whispers
        ? whispersValue(this.db, id, view) - cardValue(this.db, id) :
        (cast.x ?? 0) + (cast.type === 'castSpell' && cast.empowered ? empowerValue(this.db, id, view, mode) : 0));
    });
    switch (view.awaiting.kind) {
      case 'choosePlayDraw':
        return choosePlayDraw(legal);
      case 'main':
        return this.searchMain(view, legal);
      case 'declareAttackers':
        return this.searchAttack(view, legal);
      case 'declareBlockers':
        return this.searchBlocks(view);
      case 'respond':
      case 'endStepWindow':
      case 'hauntlinkWindow':
        return this.searchResponse(view, legal);
      case 'chooseTarget':
        if (view.awaiting.decision === 'sacrifice') return chooseSacrifice(view, this.db, legal);
        return this.searchTarget(view, legal);
      default:
        // mulligans/bottoming/discard: Medium's bands are already solid
        return this.medium.chooseAction(view, legal);
    }
  }

  // -------------------------------------------------------------------
  /** Determinization seeds — one plausible hidden-card world each; scores
   * are averaged across worlds. At the shipped conservative model every
   * world is identical (see determinize.ts on why richer models measured
   * worse), so a single seed carries the full signal; add seeds here if the
   * hidden-card priors ever become probabilistic again. */
  private static readonly SIM_SEEDS = [1] as const;

  /** A line's consequences averaged over the determinization worlds. */
  private aggregateOutcome(
    view: PlayerView,
    actions: Action[],
  ): { score: number; wonAll: boolean; lostAny: boolean } | null {
    let total = 0;
    let wonAll = true;
    let lostAny = false;
    for (const seed of this.seeds) {
      const out = this.simulateOutcome(view, actions, seed);
      if (!out) return null; // my own line is illegal — same in every world
      total += out.score;
      wonAll &&= out.won;
      lostAny ||= out.lost;
    }
    return { score: total / this.seeds.length, wonAll, lostAny };
  }

  /** Play `actions` in one determinized world; evaluate at a stable point. */
  private simulateOutcome(
    view: PlayerView,
    actions: Action[],
    seed: number,
  ): { score: number; won: boolean; lost: boolean } | null {
    const me = view.myId;
    const opp = opponentOf(me);
    let game: Game;
    try {
      game = determinize(view, this.db, seed, this.search.ownDeck);
    } catch {
      return null;
    }

    for (const action of actions) {
      const a = game.instanceState.awaiting;
      if (a.kind === 'gameOver') break;
      if (!('player' in a) || a.player !== me) break;
      try {
        game.submit(me, action);
      } catch {
        return null;
      }
      this.autoplayOpponent(game, me);
    }
    // Settle any window chain the opponent's responses opened for us, so the
    // evaluation happens at a stable point (stack flushed, damage resolved)
    // instead of mid-stack.
    for (let guard = 0; guard < 20; guard++) {
      const a = game.instanceState.awaiting;
      if (a.kind !== 'respond' && a.kind !== 'endStepWindow' && a.kind !== 'hauntlinkWindow') break;
      if (a.player !== me) break;
      try {
        game.submit(me, this.medium.chooseAction(game.viewFor(me), game.legalActions(me)));
      } catch {
        return null;
      }
      this.autoplayOpponent(game, me);
    }
    // A targeted arrival can queue another mandatory choice while its first
    // choice is resolving. Keep the sim moving instead of evaluating a
    // mid-queue state or stalling on an unhandled awaiting kind.
    for (let guard = 0; guard < 20; guard++) {
      const a = game.instanceState.awaiting;
      const mayResumeNewQueue = a.kind === 'foresee' || a.kind === 'discardToHandSize' ||
        a.kind === 'respond' || a.kind === 'endStepWindow' || a.kind === 'hauntlinkWindow';
      const vocabularyQueue = mayResumeNewQueue && game.viewFor(me).pendingDecisions !== undefined;
      const resolvingChoice = a.kind === 'chooseTarget' || vocabularyQueue &&
        (a.kind === 'foresee' || a.kind === 'discardToHandSize' || a.kind === 'respond' ||
          a.kind === 'endStepWindow' || a.kind === 'hauntlinkWindow');
      if (!resolvingChoice || !('player' in a) || a.player !== me) break;
      try {
        game.submit(me, this.medium.chooseAction(game.viewFor(me), game.legalActions(me)));
      } catch {
        return null;
      }
      this.autoplayOpponent(game, me);
    }
    if (this.search.rollout && this.search.rollout !== 'none') this.rollout(game, me, this.search.rollout);
    return {
      score: evaluate(game.instanceState, this.sdb, me, this.weights),
      won: game.instanceState.winner === me,
      lost: game.instanceState.winner === opp,
    };
  }

  /**
   * Play a searched line on with the policy on both sides (mine with my
   * personality, theirs neutral), to the end of my turn ('turn') or to my
   * next main phase ('cycle'), within the move cap. A line that breaks the
   * engine stops where it is and is judged there.
   */
  private rollout(game: Game, me: PlayerId, depth: 'turn' | 'cycle'): void {
    const opp = opponentOf(me);
    const cap = this.search.rolloutCap ?? 120;
    let theirTurn = game.instanceState.activePlayer === opp;
    for (let n = 0; n < cap; n++) {
      const st = game.instanceState;
      const a = st.awaiting;
      if (a.kind === 'gameOver' || !('player' in a)) return;
      if (st.activePlayer === opp) theirTurn = true;
      if (depth === 'turn' && a.player === opp && (a.kind === 'main' || a.kind === 'declareAttackers')) return;
      if (depth === 'cycle' && theirTurn && st.activePlayer === me && a.player === me && a.kind === 'main') return;
      const brain = a.player === me ? this.medium : this.neutralMedium;
      try {
        game.submit(a.player, brain.chooseAction(game.viewFor(a.player), game.legalActions(a.player)));
      } catch {
        return;
      }
    }
  }

  /** In simulation the opponent blocks with our shared heuristic and plays
   * response windows with the neutral Medium policy. (Under the shipped
   * inert hidden-card model it never holds a castable instant, so windows
   * still auto-skip — but the hook is live for any future model that deals
   * the opponent stand-in interaction.) */
  private autoplayOpponent(game: Game, me: PlayerId): void {
    const opp = opponentOf(me);
    for (let guard = 0; guard < 30; guard++) {
      const a = game.instanceState.awaiting;
      if (a.kind === 'gameOver' || !('player' in a) || a.player !== opp) return;
      if (a.kind === 'declareBlockers') {
        const st = game.state;
        const blocks = st.combat
          ? chooseBlocks(st.battlefield, this.sdb, opp, st.players[opp].life, st.combat, 0, DEFAULT_PERSONALITY, st.mandateHolder ?? null)
          : [];
        try {
          game.submit(opp, { type: 'declareBlockers', blocks });
        } catch {
          game.submit(opp, { type: 'declareBlockers', blocks: [] });
        }
      } else if (a.kind === 'respond' || a.kind === 'endStepWindow' || a.kind === 'hauntlinkWindow') {
        try {
          game.submit(opp, this.neutralMedium.chooseAction(game.viewFor(opp), game.legalActions(opp)));
        } catch {
          game.submit(opp, { type: 'passResponse' });
        }
      } else if (a.kind === 'discardToHandSize') {
        game.submit(opp, a.decision === 'discard'
          ? this.neutralMedium.chooseAction(game.viewFor(opp), game.legalActions(opp)) : {
          type: 'discard',
          handIndices: Array.from({ length: a.count }, (_, i) => i),
        });
      } else if (a.kind === 'foresee') {
        game.submit(opp, this.neutralMedium.chooseAction(game.viewFor(opp), game.legalActions(opp)));
      } else if (a.kind === 'chooseTarget') {
        try {
          game.submit(opp, this.neutralMedium.chooseAction(game.viewFor(opp), game.legalActions(opp)));
        } catch {
          return;
        }
      } else {
        return; // their main/attack decisions end our simulation horizon
      }
    }
  }

  /** Hard keeps its existing search architecture, but targeted arrivals get
   * the same one-world simulation pass as other searched choices. */
  private searchTarget(view: PlayerView, legal: Action[]): Action {
    const baseline = chooseTargetAction(view, this.db, legal);
    const choices = legal.filter((action) => action.type === 'chooseTarget');
    if (choices.length < 2) return baseline;
    const base = this.aggregateOutcome(view, [baseline]);
    if (!base) return baseline;
    let best = baseline;
    let bestScore = base.score;
    for (const candidate of choices) {
      const outcome = this.aggregateOutcome(view, [candidate]);
      if (outcome && outcome.score > bestScore) {
        best = candidate;
        bestScore = outcome.score;
      }
    }
    return best;
  }

  // -------------------------------------------------------------------
  /** Main phase: compare bounded alternatives, including passing, against
   * Medium. Main search has always required a strict improvement, with no
   * additional margin; the positive combat margins belong to those searches. */
  private searchMain(view: PlayerView, legal: Action[]): Action {
    legal = this.medium.constrainMainMana(view, legal);
    const baseline = this.medium.chooseAction(view, legal);
    if (baseline.type === 'linkHaunt' || baseline.type === 'attachRig') return baseline;
    // Medium's own planner inputs, so both brains price a Morning Duty alike.
    const morning = legal.some((action) => action.type === 'activate')
      ? this.medium.morningContext(view, legal) : undefined;
    // A Morning Duty whose forecast attack is lethal is taken before any
    // search: the shallow sim stops short of the combat that wins.
    if (baseline.type === 'activate' && morning && precombatDutyEdge(view, this.db, baseline, morning)?.lethal) {
      return baseline;
    }
    const pass = legal.find((action) => action.type === 'passStep');
    const activations = new Map(scoredActivationCandidates(view, this.db, legal, morning)
      .map(({ action, value }) => [action, value]));
    // Keep the existing narrow cast set. Pass and at most one deferred
    // creature line reserve ordinary slots below. Skim must not be offered
    // as a lookahead line when its draw would deck out the player.
    const candidates = legal
      .filter(
        (a) =>
          (a.type === 'skim' && view.you.deckCount > 0) ||
          (a.type === 'castSpell' && this.search.wideMain === true && a.hauntlinked !== true) ||
          (a.type === 'playLand' && this.search.wideLand === true) ||
          (a.type === 'castSpell' &&
            (a.empowered === true || a.retell === true || a.whispers === true || a.promoteFrom !== undefined ||
              isRiteCast(view, this.db, a) || isTitheCast(view, this.db, a) || isVocabularyCast(view, this.db, a))) ||
          a.type === 'preserveCard' ||
          (a.type === 'activate' && activations.has(a)) ||
          a.type === 'castDarling',
      )
      // evaluate() deliberately strips until-EOT mods. When positive target
      // variants therefore tie, keep the deterministic tie-break on our side.
      // This ordering is what rankedCandidates below preserves as the
      // "pre-existing order" for every non-Hauntlink candidate.
      .sort(
        (a, b) =>
          Number(this.ownPositiveTargetBoost(view, b)) -
          Number(this.ownPositiveTargetBoost(view, a)),
      )
      .concat(legal.filter((a) => a.type === 'castSpell' && a.hauntlinked === true));
    // If passing is already the only policy line, a duplicate simulation
    // cannot improve it. Keep idle decisions as cheap as the old search.
    if (candidates.length === 0 && (!pass || baseline.type === 'passStep')) return baseline;

    const base = this.aggregateOutcome(view, [baseline]);
    if (!base) return baseline; // own line illegal in the sim; trust Medium
    let best: Action = baseline;
    // One turn of search sees the mana a Promote saves and the attack it keeps,
    // not the second body it gives up later: without this charge Hard Promoted
    // 1.7 times a game and lost 8 points of win rate by it.
    let bestScore = base.score - promoteCardCost(view, this.db, baseline);
    const candidateScore = (candidate: Action): number => {
      if (candidate.type === 'castDarling') {
        return view.you.darlingZone === null || view.you.darlingZone === undefined
          ? -Infinity
          : cardValue(this.db, view.you.darlingZone, view) + titheManaSaved(view, this.db, candidate);
      }
      if (candidate.type === 'preserveCard') {
        return preserveActionValue(view, this.db, candidate);
      }
      if (candidate.type === 'activate') {
        return activations.get(candidate) ?? -Infinity;
      }
      if (candidate.type !== 'castSpell') return -Infinity;
      const cardId = (candidate.retell || candidate.whispers) && candidate.graveIndex !== undefined
        ? view.you.graveyard[candidate.graveIndex]
        : view.you.hand[candidate.handIndex];
      if (candidate.hauntlinked) {
        const host = candidate.targets?.[0];
        return host?.kind === 'permanent'
          ? hauntlinkCastValue(view.battlefield, this.db, cardId, host.iid)
          : -Infinity;
      }
      return cardValue(this.db, cardId, view, candidate) +
        (candidate.whispers ? whispersValue(this.db, cardId, view) - cardValue(this.db, cardId) : 0) +
        (candidate.empowered ? 0.01 : 0) + titheManaSaved(view, this.db, candidate) -
        riteSacrificeValue(view, this.db, candidate) + promoteAdjust(view, this.db, candidate);
    };
    // Cap the sim fanout: variants scale with target count, so rank Hauntlink
    // hosts and Preserve bodies by public value before truncating the menu.
    // Rite and Tithe stay ahead of the cap, and the single best Preserve action is
    // always searched.
    const rankedCandidates = candidates
      .map((candidate, index) => ({ candidate, index }))
      .sort((a, b) => {
        const aLinked = a.candidate.type === 'castSpell' && a.candidate.hauntlinked === true;
        const bLinked = b.candidate.type === 'castSpell' && b.candidate.hauntlinked === true;
        if (aLinked !== bLinked) return aLinked ? -1 : 1;
        if (aLinked && bLinked) return candidateScore(b.candidate) - candidateScore(a.candidate) || a.index - b.index;
        const aPreserve = a.candidate.type === 'preserveCard';
        const bPreserve = b.candidate.type === 'preserveCard';
        if (aPreserve !== bPreserve) return aPreserve ? -1 : 1;
        if (aPreserve && bPreserve) {
          return candidateScore(b.candidate) - candidateScore(a.candidate) || a.index - b.index;
        }
        return a.index - b.index;
      })
      .map(({ candidate }) => candidate);
    const riteCandidates = rankedCandidates.filter((candidate) =>
      isPromoteCast(candidate) || isRiteCast(view, this.db, candidate) || isTitheCast(view, this.db, candidate) || isVocabularyCast(view, this.db, candidate),
    );
    const preserveCandidates = rankedCandidates.filter(
      (candidate) => candidate.type === 'preserveCard',
    ).slice(0, 1);
    // Keep the best target for each source/ability, then search the best two
    // Duties. Alternate targets of one tap cannot crowd the second Duty out.
    const seenDuties = new Set<string>();
    const activateCandidates = rankedCandidates.filter(
      (candidate) => candidate.type === 'activate',
    ).sort((a, b) => candidateScore(b) - candidateScore(a)).filter((candidate) => {
      const key = `${candidate.iid}:${candidate.abilityIndex ?? 0}`;
      if (seenDuties.has(key)) return false;
      seenDuties.add(key);
      return true;
    }).slice(0, 2);
    const canHold = pass !== undefined && view.step === 'main1' && view.activePlayer === view.myId &&
      [baseline, ...rankedCandidates].some((candidate) => this.isCreatureCast(view, candidate)) &&
      chooseAttackers(view.battlefield, this.db, view.myId, view.opp.life,
        this.openManaBuff(view), view.you.life, this.pers).length > 0;
    // Pass must survive a large target menu. Reserve both new lines inside
    // the existing eight ordinary slots; protected mechanic candidates keep
    // their existing allowances above that cap.
    const ordinarySlots = (this.search.mainSlots ?? 8) - Number(pass !== undefined) - Number(canHold);
    const cappedCandidates = [
      ...riteCandidates,
      ...preserveCandidates,
      ...activateCandidates,
      ...(pass ? [pass] : []),
      ...rankedCandidates
        .filter(
          (candidate) =>
            !isPromoteCast(candidate) && !isRiteCast(view, this.db, candidate) && !isTitheCast(view, this.db, candidate) && !isVocabularyCast(view, this.db, candidate) &&
            candidate.type !== 'preserveCard' &&
            candidate.type !== 'activate',
        )
        .slice(0, ordinarySlots),
    ];
    for (const candidate of cappedCandidates) {
      const outcome = this.aggregateOutcome(view, [candidate]);
      // Phase A lets Hard decline a cast. Duty timing is phase B: its
      // existing policy must not lose a free activation to the evaluator's
      // temporary tapped-body discount. Other action baselines stay intact.
      if (candidate.type === 'passStep' && baseline.type !== 'castSpell' &&
        baseline.type !== 'castDarling' && baseline.type !== 'passStep') continue;
      const score = outcome && outcome.score - promoteCardCost(view, this.db, candidate);
      if (score !== null && score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    if (canHold && pass && this.isCreatureCast(view, best)) {
      // Compare this same creature on both sides of combat. Comparing a
      // deferred cast plus an attack with an immediate cast's shallow score
      // would reward the longer horizon rather than the timing decision.
      const comparison = this.holdComparison(view, best);
      if (comparison && comparison.held > comparison.now) return pass;
    }
    // A paid Duty reaches the Morning only because the attack forecast says it
    // buys something, and the shallow sim stops before combat. So the attack
    // search's referee checks the claim: this Duty now against a pass to
    // combat (Medium then uses it in the Afternoon if it still pays), each
    // played through the opponent's counterattack. When holding wins by the
    // attack search's +0.75 the Duty is struck from the menu and Medium picks
    // again, so whatever it was crowding out (a develop cast, another Duty)
    // still happens; a second Morning Duty gets the same check.
    const morningDuty = (action: Action): action is ActivateAction => action.type === 'activate' &&
      view.step === 'main1' && view.activePlayer === view.myId &&
      manaValue(actionManaCost(view, this.db, action) ?? { generic: 0, pips: {} }) > 0;
    const dutyKey = (action: ActivateAction): string => `${action.iid}:${action.abilityIndex ?? 0}`;
    const struck = new Set<string>();
    let held: number | undefined;
    while (pass && morningDuty(best) && !struck.has(dutyKey(best))) {
      held ??= this.lookahead(view, pass);
      if (!(held > this.lookahead(view, best) + 0.75)) break;
      struck.add(dutyKey(best));
      best = this.medium.chooseAction(view, legal.filter((action) =>
        action.type !== 'activate' || !struck.has(dutyKey(action))));
    }
    return best;
  }

  private isCreatureCast(view: PlayerView, action: Action): action is CreatureCast {
    if (action.type !== 'castSpell' && action.type !== 'castDarling') return false;
    const cardId = action.type === 'castDarling' ? view.you.darlingZone :
      (action.retell || action.whispers) && action.graveIndex !== undefined
        ? view.you.graveyard[action.graveIndex] : view.you.hand[action.handIndex];
    if (!cardId || !this.db[cardId]?.types.includes('creature')) return false;
    // A creature's replacement Retell body resolves as a spell, not a body.
    return action.type !== 'castSpell' || !action.retell || this.db[cardId].retell?.ops === undefined;
  }

  /** Average matched, same-turn horizons. No held action survives this call:
   * the live brain will reconsider its actual legal menu in main two. */
  private holdComparison(view: PlayerView, cast: CreatureCast): { now: number; held: number } | null {
    let now = 0;
    let held = 0;
    for (const seed of this.seeds) {
      const immediate = this.mainTwoOutcome(view, cast, false, seed);
      const deferred = this.mainTwoOutcome(view, cast, true, seed);
      if (immediate === null || deferred === null) return null;
      now += immediate;
      held += deferred;
    }
    return { now: now / this.seeds.length, held: held / this.seeds.length };
  }

  /** Physical identity here belongs only to the determinized clone. It keeps
   * a draw, discard, or graveyard change from silently switching held cards. */
  private castInstance(game: Game, cast: CreatureCast): number | undefined {
    const player = game.instanceState.players[game.instanceState.activePlayer];
    const entry = cast.type === 'castDarling' ? player.darlingZone :
      (cast.retell || cast.whispers) && cast.graveIndex !== undefined
        ? player.graveyard[cast.graveIndex] : player.hand[cast.handIndex];
    return entry && typeof entry !== 'string' ? entry.instanceId : undefined;
  }

  /** Cast before or after our policy's attack, then stop at settled main two.
   * The 120-action guard matches the existing lookahead bound, but never
   * crosses into an opponent turn or evaluates an unfinished combat. */
  private mainTwoOutcome(view: PlayerView, cast: CreatureCast, deferred: boolean, seed: number): number | null {
    if (view.step !== 'main1' || view.activePlayer !== view.myId) return null;
    const me = view.myId;
    let game: Game;
    let instanceId: number | undefined;
    try {
      game = determinize(view, this.db, seed, this.search.ownDeck);
      instanceId = this.castInstance(game, cast);
      if (instanceId === undefined) return null;
      game.submit(me, deferred ? { type: 'passStep' } : cast);
    } catch {
      return null;
    }
    const turn = view.turn;
    let pendingCast = deferred;
    for (let guard = 0; guard < 120; guard++) {
      this.autoplayOpponent(game, me);
      const awaiting = game.instanceState.awaiting;
      if (awaiting.kind === 'gameOver') return evaluate(game.instanceState, this.sdb, me, this.weights);
      if (game.instanceState.turn !== turn || game.instanceState.activePlayer !== me ||
        !('player' in awaiting) || awaiting.player !== me) return null;
      let action: Action;
      if (awaiting.kind === 'main') {
        if (game.instanceState.step === 'main2') {
          if (!pendingCast) return evaluate(game.instanceState, this.sdb, me, this.weights);
          const current = game.viewFor(me);
          const legal = applyRitePolicy(current, this.sdb,
            applyTithePolicy(current, this.sdb,
              applyVocabularyTargetPolicy(current, this.sdb, game.legalActions(me), true), this.pers));
          const refreshed = legal.find((candidate) => {
            if (candidate.type !== cast.type ||
              (candidate.type !== 'castSpell' && candidate.type !== 'castDarling') ||
              this.castInstance(game, candidate) !== instanceId) return false;
            if (JSON.stringify(candidate.targets ?? []) !== JSON.stringify(cast.targets ?? [])) return false;
            if (Boolean(candidate.tithe) !== Boolean(cast.tithe)) return false;
            return candidate.type !== 'castSpell' || cast.type !== 'castSpell' ||
              (Boolean(candidate.retell) === Boolean(cast.retell) &&
                Boolean(candidate.whispers) === Boolean(cast.whispers) &&
                Boolean(candidate.empowered) === Boolean(cast.empowered) &&
                Boolean(candidate.tithe) === Boolean(cast.tithe) &&
                candidate.promoteFrom === cast.promoteFrom &&
                Boolean(candidate.hauntlinked) === Boolean(cast.hauntlinked) &&
                (candidate.x ?? 0) === (cast.x ?? 0));
          });
          if (!refreshed) return null;
          action = refreshed;
          pendingCast = false;
        } else if (game.instanceState.step === 'main1') {
          action = { type: 'passStep' };
        } else return null;
      } else {
        // A creature that also permits an instant-speed cast must stay held
        // through combat. Mandatory discards can still make the line fail.
        const legal = game.legalActions(me).filter((candidate) => !pendingCast ||
          (candidate.type !== 'castSpell' && candidate.type !== 'castDarling') ||
          this.castInstance(game, candidate) !== instanceId);
        action = this.medium.chooseAction(game.viewFor(me), legal);
      }
      try {
        game.submit(me, action);
      } catch {
        return null;
      }
    }
    return null;
  }

  private ownPositiveTargetBoost(view: PlayerView, action: Action): boolean {
    if (action.type !== 'castSpell') return false;
    const targetRef = action.targets?.[0];
    if (!targetRef || targetRef.kind !== 'permanent') return false;
    const target = view.battlefield.find((p) => p.iid === targetRef.iid);
    if (!target || target.controller !== view.myId) return false;
    const cardId = (action.retell || action.whispers) && action.graveIndex !== undefined
      ? view.you.graveyard[action.graveIndex]
      : view.you.hand[action.handIndex];
    return (this.db[cardId]?.abilities ?? []).some((ab) =>
      ab.when === 'spell' &&
      (ab.ops ?? []).some(
        (op) => op.op === 'boost' && op.scope === 'target' && op.p + op.t > 0,
      ),
    );
  }

  // -------------------------------------------------------------------
  /**
   * Attacks: Medium's plan is the baseline. Deviate only when a candidate
   * set clears the baseline by a real margin in the averaged full-turn
   * lookahead (or the baseline already wins outright) — small deltas are
   * opponent-model noise.
   */
  private searchAttack(view: PlayerView, legal: Action[]): Action {
    const bf = view.battlefield;
    const mediumSet = chooseAttackers(
      bf,
      this.db,
      view.myId,
      view.opp.life,
      this.openManaBuff(view),
      view.you.life,
      this.pers,
      bf,
      view.mandateHolder ?? null,
    );
    const allIn = legal
      .filter((l): l is Extract<Action, { type: 'declareAttackers' }> => l.type === 'declareAttackers')
      .reduce((a, b) => (a.attackers.length >= b.attackers.length ? a : b)).attackers;

    // Full-turn lookahead: each candidate plays through the opponent's whole
    // counterattack turn before evaluation, so the race is visible.
    const baseScore = this.lookahead(view, { type: 'declareAttackers', attackers: mediumSet });
    if (baseScore >= 1e5) return { type: 'declareAttackers', attackers: mediumSet };

    const candidates: number[][] = [allIn, []];
    for (const drop of mediumSet.slice(0, 6)) {
      candidates.push(mediumSet.filter((iid) => iid !== drop));
    }
    // drop-two variants — over-extension often hides behind any single drop
    for (let i = 0; i < Math.min(mediumSet.length, 5); i++) {
      for (let j = i + 1; j < Math.min(mediumSet.length, 5); j++) {
        candidates.push(mediumSet.filter((iid) => iid !== mediumSet[i] && iid !== mediumSet[j]));
      }
    }
    // add-one variants: Medium may be too shy — let the lookahead judge
    const mediumKey = new Set(mediumSet);
    for (const extra of allIn.filter((iid) => !mediumKey.has(iid)).slice(0, 4)) {
      candidates.push([...mediumSet, extra]);
    }

    let best = mediumSet;
    let bestScore = baseScore + 0.75; // small margin over the baseline
    const seen = new Set<string>([[...mediumSet].sort((a, b) => a - b).join(',')]);
    for (const set of candidates) {
      const key = [...set].sort((a, b) => a - b).join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      const score = this.lookahead(view, { type: 'declareAttackers', attackers: set });
      if (score > bestScore) {
        bestScore = score;
        best = set;
        if (score >= 1e5) break;
      }
    }
    return { type: 'declareAttackers', attackers: best };
  }

  /** Take this action, then play BOTH sides with the shared policy until our
   * next main phase; evaluate there. Captures counterattack races. Averaged
   * over the determinization worlds. */
  private lookahead(view: PlayerView, first: Action): number {
    let total = 0;
    for (const seed of this.seeds) {
      total += this.lookaheadWorld(view, first, seed);
    }
    return total / this.seeds.length;
  }

  private lookaheadWorld(view: PlayerView, first: Action, seed: number): number {
    const me = view.myId;
    let game: Game;
    try {
      game = determinize(view, this.db, seed, this.search.ownDeck);
      game.submit(me, first);
    } catch {
      return -Infinity;
    }
    const startTurn = game.instanceState.turn;
    // Hard: one full turn cycle — deeper horizons amplified opponent-model error
    // in its measurements. Master may look further (HardSearchOptions).
    const cycles = this.search.attackCycles ?? 1;
    for (let guard = 0; guard < 120 * cycles; guard++) {
      const a = game.instanceState.awaiting;
      if (a.kind === 'gameOver') break;
      if (!('player' in a)) break;
      if (a.player === me && a.kind === 'main' && game.instanceState.turn > startTurn + 2 * (cycles - 1)) break;
      try {
        const p = a.player;
        // My side plays with my personality; the opponent stays neutral.
        const brain = p === me ? this.medium : this.neutralMedium;
        game.submit(p, brain.chooseAction(game.viewFor(p), game.legalActions(p)));
      } catch {
        return -Infinity;
      }
    }
    return evaluate(game.instanceState, this.sdb, me, this.weights);
  }

  /**
   * Blocks: Medium's plan is the baseline, then the engine plays each
   * candidate assignment through combat damage — blocks resolve THIS turn on
   * public information, so the sim's exact first-strike/trample/deathtouch
   * math is at its most trustworthy here. Deviate on a real margin (or to
   * dodge a simulated loss).
   */
  private searchBlocks(view: PlayerView): Action {
    if (!view.combat) return { type: 'declareBlockers', blocks: [] };
    const me = view.myId;
    const mediumBlocks = chooseBlocks(
      view.battlefield,
      this.db,
      me,
      view.you.life,
      view.combat,
      this.openManaBuff(view),
      this.pers,
      view.mandateHolder ?? null,
    );
    // The climb revisits plans (undoing the last add rebuilds the plan it came
    // from), and a simulation is a pure function of the view and the action,
    // so each distinct assignment, order included, is simulated once.
    const outcomes = new Map<string, ReturnType<HardAI['aggregateOutcome']>>();
    const outcomeOf = (blocks: { blocker: number; attacker: number }[]) => {
      const key = JSON.stringify(blocks);
      let out = outcomes.get(key);
      if (out === undefined) {
        out = this.aggregateOutcome(view, [{ type: 'declareBlockers', blocks }]);
        outcomes.set(key, out);
      }
      return out;
    };
    const base = outcomeOf(mediumBlocks);
    if (!base) return { type: 'declareBlockers', blocks: mediumBlocks };

    // Greedy hill-climb from Medium's plan: at each round try every single
    // modification — unblock one, add a free blocker to any attacker (gang
    // blocks included), or move an assigned blocker to a different attacker.
    const myCreatures = view.battlefield.filter(
      (p) => p.controller === me && !p.tapped && this.db[p.cardId]?.types.includes('creature'),
    );
    const attackers = view.combat.attackers;
    const neighborhood = (
      plan: { blocker: number; attacker: number }[],
    ): { blocker: number; attacker: number }[][] => {
      const out: { blocker: number; attacker: number }[][] = [];
      const used = new Set(plan.map((b) => b.blocker));
      for (const b of plan) out.push(plan.filter((x) => x !== b)); // unblock one
      for (const attacker of attackers) {
        // An attacker can die to a response before blocks — no stats to read.
        if (!view.battlefield.some((p) => p.iid === attacker)) continue;
        const gang = plan.filter((b) => b.attacker === attacker).length;
        if (gang >= 3) continue;
        const free = myCreatures.filter((c) => !used.has(c.iid));
        if (gang === 0 && minimumBlockersForAttacker(view, this.db, attacker) === 2) {
          // A single add to an unblocked Dreaded attacker is illegal, so the
          // climb could never reach a gang block: mutate by whole pairs.
          for (let i = 0; i < free.length; i++) {
            for (let j = i + 1; j < free.length; j++) {
              out.push([
                ...plan,
                { blocker: free[i].iid, attacker },
                { blocker: free[j].iid, attacker },
              ]);
            }
          }
          continue;
        }
        for (const c of free) {
          out.push([...plan, { blocker: c.iid, attacker }]); // add / gang up
        }
      }
      for (const b of plan) {
        const left = plan.filter((x) => x.attacker === b.attacker).length - 1;
        if (left > 0 && minimumBlockersForAttacker(view, this.db, b.attacker) > left) continue;
        for (const attacker of attackers) {
          if (attacker === b.attacker) continue;
          if (!view.battlefield.some((p) => p.iid === attacker)) continue;
          const gang = plan.filter((x) => x.attacker === attacker).length;
          if (gang >= 3 || gang + 1 < minimumBlockersForAttacker(view, this.db, attacker)) continue;
          out.push(plan.map((x) => (x === b ? { blocker: b.blocker, attacker } : x))); // move
        }
      }
      return out.slice(0, 24);
    };

    let best = mediumBlocks;
    // A real margin over the baseline — small eval deltas are model noise.
    let bestScore = base.lostAny ? base.score : base.score + 1.5;
    let current = mediumBlocks;
    let currentScore = base.score;
    for (let round = 0; round < 4; round++) {
      let improved = false;
      for (const blocks of neighborhood(current)) {
        const out = outcomeOf(blocks);
        if (!out) continue; // illegal assignment (e.g. flying) — skip
        if (out.score > currentScore + 1e-9) {
          currentScore = out.score;
          current = blocks;
          improved = true;
        }
        if (out.score > bestScore) {
          bestScore = out.score;
          best = blocks;
        }
      }
      if (!improved) break;
    }
    return { type: 'declareBlockers', blocks: best };
  }

  /** Responses: Medium's rule list, upgraded when a cast simulates to a
   * clearly better position (terminal discoveries included for free — a win
   * or a dodged loss clears any margin). */
  private searchResponse(view: PlayerView, legal: Action[]): Action {
    // The mana pump is Hard's own read; Medium's simpler rule never decides it.
    const pump = chooseHardPump(view, this.db, legal);
    if (pump) return pump;
    legal = withoutPumps(legal);
    const mediumChoice = this.medium.chooseAction(view, legal);
    // Graveyard casts come after hand variants in the engine menu. Keep live
    // Whispers Charms reachable even when ten hand variants fill the cap.
    const whispered = legal.filter((action) => action.type === 'castSpell' && action.whispers);
    const vocabulary = legal.filter((action) => action.type === 'castSpell' && !action.whispers &&
      isVocabularyCast(view, this.db, action));
    const candidates = [
      ...rankedHauntlinkWindowCandidates(view, this.db, legal),
      ...(view.awaiting.kind === 'hauntlinkWindow'
        ? legal.filter((action) => action.type === 'passResponse') : []),
      ...whispered,
      ...vocabulary,
      ...legal.filter((action) => action.type === 'skim' ||
        (action.type === 'castSpell' && !action.whispers && !isVocabularyCast(view, this.db, action))).slice(0, 10),
    ];
    if (candidates.length === 0) return mediumChoice;
    const base = this.aggregateOutcome(view, [mediumChoice]);
    if (!base || base.wonAll) return mediumChoice;
    let best = mediumChoice;
    let bestScore = base.lostAny ? base.score : base.score + 1.5;
    for (const candidate of candidates) {
      if (JSON.stringify(candidate) === JSON.stringify(mediumChoice)) continue;
      const out = this.aggregateOutcome(view, [candidate]);
      if (out && out.score > bestScore) {
        bestScore = out.score;
        best = candidate;
      }
    }
    return best;
  }

  private openManaBuff(view: PlayerView): number {
    const opp = opponentOf(view.myId);
    const open = view.battlefield.filter(
      (p) => p.controller === opp && !p.tapped && (this.db[p.cardId]?.manaAbility?.length ?? 0) > 0,
    ).length;
    if (open < 2 || view.opp.handCount < 1) return 0;
    // Same evidence gate as MediumAI.trickBuff (see the measurement history
    // there): open mana is only a trick threat once the opponent has shown an
    // instant this game. Kept personality-neutral — combat baselines stay a
    // fair referee.
    const shownInstant = view.opp.graveyard.some((c) =>
      this.db[c]?.types.includes('charm'),
    );
    return shownInstant ? 2 : 0;
  }
}
