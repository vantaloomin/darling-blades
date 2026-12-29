import type { Permanent, PlayerId, Step, TargetRef } from './types';

/**
 * The event stream is the ONLY thing the presentation layer animates from.
 * Events carry full information; `viewFor` redacts *state* for AIs, and the
 * presenter is responsible for not displaying the opponent's hidden cards.
 */
export type GameEvent =
  | { e: 'coinFlipped'; winner: PlayerId }
  | { e: 'playDrawChosen'; player: PlayerId; play: boolean }
  | { e: 'firstPlayerChosen'; player: PlayerId }
  | { e: 'turnBegan'; player: PlayerId; turn: number }
  | { e: 'stepChanged'; step: Step }
  | { e: 'untapped'; iids: number[] }
  | { e: 'drew'; player: PlayerId; cardId: string }
  | { e: 'mulliganTaken'; player: PlayerId; count: number }
  | { e: 'handKept'; player: PlayerId }
  | { e: 'cardsBottomed'; player: PlayerId; count: number }
  | { e: 'landPlayed'; player: PlayerId; iid: number; cardId: string }
  | { e: 'manaTapped'; player: PlayerId; iids: number[] }
  | { e: 'darlingTaxPaidDown'; player: PlayerId; tax: number }
  | { e: 'darlingReturned'; player: PlayerId; cardId: string; tax: number; reason: 'died' | 'severed' | 'recalled' }
  | { e: 'skimmed'; player: PlayerId; cardId: string }
  | { e: 'whispered'; player: PlayerId; cardId: string }
  | {
      e: 'spellCast';
      sid: number;
      cardId: string;
      controller: PlayerId;
      targets: TargetRef[];
      /** Present only for the alternate Hauntlink cast; omitted means normal. */
      hauntlinked?: true;
      /** Present only for a normal-cost creature cast from a Darling zone. */
      fromDarlingZone?: true;
    }
  | { e: 'responseWindowOpened'; player: PlayerId; /** Revision-2 reopen only. */ reopened?: true }
  | { e: 'spellResolved'; sid: number }
  | { e: 'spellCountered'; sid: number }
  | { e: 'targetsFizzled'; sid: number }
  | { e: 'permanentEntered'; perm: Permanent }
  | { e: 'hauntlinkFormed'; linkIid: number; hostIid: number; cardId: string; controller: PlayerId }
  | {
      e: 'hauntlinkBroken';
      linkIid: number;
      hostIid: number;
      cardId: string;
      owner: PlayerId;
      /** Present when the link moved immediately instead of leaving play. */
      unlinked?: true;
    }
  /** A creature put a rig on, or it moved to another wearer (2.2). `cardId` is the printed card's. */
  | { e: 'rigAttached'; rigIid: number; hostIid: number; cardId: string; controller: PlayerId }
  /** A rig came off and is a creature again, without having left the battlefield. */
  | { e: 'rigReleased'; rigIid: number; hostIid: number; cardId: string; controller: PlayerId }
  /** A creature took another's place (Promote). The replaced card did not die: it lies underneath. */
  | { e: 'promoted'; iid: number; cardId: string; fromIid: number; fromCardId: string; controller: PlayerId }
  /** A card that lay under a Promoted creature went to its owner's graveyard as that creature left. */
  | { e: 'underReleased'; iid: number; cardId: string; owner: PlayerId }
  /** A creature with Downfall died, so its controller loses this much life. The `lifeChanged` comes next. */
  | { e: 'downfallPaid'; iid: number; cardId: string; player: PlayerId; life: number }
  | { e: 'chapterAdvanced'; iid: number; cardId: string; chapter: number }
  | { e: 'awakened'; iid: number; cardId: string }
  | { e: 'attackersDeclared'; iids: number[] }
  | { e: 'blockersDeclared'; blocks: { blocker: number; attacker: number }[] }
  | {
      e: 'combatDamage';
      hits: { source: number; target: TargetRef; amount: number }[];
      firstStrike: boolean;
    }
  | { e: 'damageMarked'; iid: number; amount: number }
  /** A Hunt's exchange, before its damage lands: each deals its Attack (0 when it has none). */
  | { e: 'hunted'; hunter: number; prey: number; hunterDamage: number; preyDamage: number }
  | { e: 'lifeChanged'; player: PlayerId; delta: number; now: number }
  | { e: 'died'; iid: number; cardId: string; owner: PlayerId }
  /** Battlefield to its owner's hand (a token ceases to exist instead). Not a
   *  death: no dies trigger fires and nothing counts it as one. */
  | { e: 'recalled'; iid: number; cardId: string; owner: PlayerId; token?: true }
  | { e: 'nineLivesReturned'; player: PlayerId; iid: number; cardId: string }
  | { e: 'discarded'; player: PlayerId; cardId: string }
  | { e: 'milled'; player: PlayerId; cardId: string }
  | {
      e: 'graveyardTriggerFired';
      cardId: string;
      owner: PlayerId;
      when: 'entersGraveyard';
      instanceId?: number;
    }
  | {
      e: 'severed';
      player: PlayerId;
      cardId: string;
      from: 'battlefield' | 'graveyard' | 'deck';
      iid?: number;
    }
  | { e: 'preserved'; player: PlayerId; cardId: string }
  | { e: 'activated'; player: PlayerId; iid: number; cardId: string; abilityIndex?: number; marksSpent?: number }
  /** A repeatable mana ability used several times as one action (A1.5), and the events of its ops follow. */
  | { e: 'manaActivated'; player: PlayerId; iid: number; cardId: string; abilityIndex: number; times: number }
  | {
      // Foresee resolution summary. Redaction mechanism (deliberate): per the
      // contract above, the event carries FULL identities and the presenter
      // redacts — DuelScene prints card names only when `player` is the local
      // human (they already saw these cards in the foresee overlay) and logs
      // bare counts for the opponent, so the CPU's foreseen identities never
      // reach player-visible text. Mirrors how `drew` carries the AI's cardId.
      e: 'foresaw';
      player: PlayerId;
      kept: string[]; // cardIds left on top, top-first
      bottomed: string[]; // cardIds moved to the bottom, former-top-first
    }
  | { e: 'triggerFired'; iid: number; when: string }
  | { e: 'triggerFizzled'; iid: number }
  | { e: 'effectApplied'; op: string; detail?: unknown }
  | { e: 'tokenCreated'; perm: Permanent }
  /** A token refused at the creature cap gave `iid`, a same-name token `player` controls, one Overcharge (`total` is its count now). */
  | { e: 'overcharged'; player: PlayerId; iid: number; cardId: string; tokenCardId: string; total: number }
  /** A token refused at the creature cap with no same-name token eligible for an Overcharge: nothing entered and nothing changed (1.9 A1.7). */
  | { e: 'tokenRefused'; player: PlayerId; tokenCardId: string }
  /** A Pearl made while its controller already controls that kind was sold for `life` instead of entering (2.1). The life gain follows. */
  | { e: 'pearlSold'; player: PlayerId; tokenCardId: string; life: number }
  /** The Mandate changed hands: claimed by an effect, or taken by combat damage to its holder. */
  | { e: 'mandateChanged'; from: PlayerId | null; to: PlayerId; reason: 'effect' | 'combat' }
  /** The Mandate's dawn draw for its holder, emitted just before that draw. */
  | { e: 'mandateDraw'; player: PlayerId }
  | { e: 'positionNote'; note: string } // debug/log line, never load-bearing
  | {
      e: 'gameEnded';
      winner: PlayerId | 'draw';
      reason: 'life' | 'deck' | 'concede' | 'turnLimit';
    };
