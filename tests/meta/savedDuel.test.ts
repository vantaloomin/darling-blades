/**
 * Resume a Duel (2.1): a duel is saved after every action and picked up where
 * it was left. What must hold: the resumed duel is the same game with the same
 * future, a run's duel can't be dodged by closing the game, and an update that
 * breaks a saved duel never costs the player a loss.
 */
import { describe, expect, it } from 'vitest';
import type { AIPlayer } from '../../src/ai/AIPlayer';
import { buildAI, DEFAULT_PERSONALITY } from '../../src/ai/personality';
import { buildTierAI } from '../../src/ai/tiers';
import { CARD_DB } from '../../src/data/catalog';
import { AVATARS } from '../../src/data/opponents';
import type { Action } from '../../src/engine/actions';
import { Game } from '../../src/engine/Game';
import type { PlayerId } from '../../src/engine/types';
import { avatarReserveSide } from '../../src/meta/duelSetup';
import { markDuelOpen } from '../../src/meta/Economy';
import { rungSeed } from '../../src/meta/gauntletSeed';
import { recordReplayAction, replayDbStamp, startReplayDraft, undoReplayAction, type ReplayDraft } from '../../src/meta/Replay';
import {
  duelCheck, rebuildSavedDuel, restoreAiStreams, saveDuelRecord, SAVED_DUEL_KEY, SavedDuelSlot, type SavedDuel, type SavedDuelLaunch,
} from '../../src/meta/savedDuel';
import { SaveManager } from '../../src/meta/SaveManager';

const TODAY = '2026-12-25';
const RUNG = 7;
const RUN_SEED = 4242;

interface Table { game: Game; log: ReplayDraft; ai: AIPlayer; launch: SavedDuelLaunch }

/** A Warchest duel opened the way the duel screen opens it, coin flip included. */
function deal(brain: () => AIPlayer, seed: number, launch: SavedDuelLaunch = {}): Table {
  const [mine, theirs] = [AVATARS[2], AVATARS[5]].map((avatar) => avatarReserveSide(avatar, 'warchest', [], null, CARD_DB)!);
  const setup = {
    decks: [mine.deck, theirs.deck] as [string[], string[]], seed, startingHandSize: 5,
    format: 'warchest' as const, landReserves: [mine.reserve, theirs.reserve] as [string[], string[]],
  };
  return {
    game: new Game({ ...setup, db: CARD_DB, playDrawChoice: true }),
    log: startReplayDraft({
      ...setup, dbStamp: replayDbStamp(CARD_DB),
      context: {
        mode: launch.gauntletRung === undefined ? 'practice' : 'gauntlet', difficulty: 'easy', opponentId: AVATARS[5].id,
        opponentName: AVATARS[5].name, gauntletRung: launch.gauntletRung ?? null,
      },
    }),
    ai: brain(),
    launch,
  };
}

const record = ({ game, log, ai, launch }: Table): SavedDuel =>
  saveDuelRecord({ launch, deck: null, log, ai, game, told: { history: [{ text: 'Turn 1' }], claims: [], lifeGained: [0, 0] } });

/** Through storage and back, as closing the game puts it. */
const stored = (table: Table): SavedDuel => JSON.parse(JSON.stringify(record(table))) as SavedDuel;

const human = buildAI('medium', CARD_DB, 1, DEFAULT_PERSONALITY);

function play(table: Table, count: number): Action[] {
  const played: Action[] = [];
  while (played.length < count && table.game.awaiting.kind !== 'gameOver') {
    const { player } = table.game.awaiting as { player: PlayerId };
    const action = (player === 0 ? human : table.ai).chooseAction(table.game.viewFor(player), table.game.legalActions(player));
    table.game.submit(player, action);
    recordReplayAction(table.log, player, action);
    played.push(action);
  }
  return played;
}

describe('a resumed duel is the duel that was left', () => {
  // The two brains that draw their own random numbers, and the noise wrapper around one that doesn't.
  for (const [name, brain] of [
    ['Easy', () => buildAI('easy', CARD_DB, 9, DEFAULT_PERSONALITY)],
    ['Tower tier 2', () => buildTierAI(2, CARD_DB, 9)],
    ['Tower tier 3', () => buildTierAI(3, CARD_DB, 9)],
  ] as const) {
    it(`goes on exactly as it would have against ${name}`, () => {
      const left = deal(brain, 31);
      play(left, 60);
      const saved = stored(left);
      const back = rebuildSavedDuel(saved, CARD_DB)!;
      const ai = brain();
      restoreAiStreams(ai, saved.ai);
      const resumed: Table = { ...back, ai, launch: {} };
      expect(duelCheck(resumed.game)).toBe(duelCheck(left.game));
      expect(play(resumed, 60)).toEqual(play(left, 60));
      expect(duelCheck(resumed.game)).toBe(duelCheck(left.game));
    });
  }

  it('resumes before anyone has acted, at the coin flip', () => {
    const left = deal(() => human, 32);
    const back = rebuildSavedDuel(stored(left), CARD_DB)!;
    expect(back.game.awaiting.kind).toBe('choosePlayDraw');
    expect(duelCheck(back.game)).toBe(duelCheck(left.game));
  });

  it('resumes after an undone action', () => {
    const left = deal(() => human, 33);
    do play(left, 1); while (!(left.game.awaiting.kind === 'main' && left.game.awaiting.player === 0));
    const before = left.game.clone();
    const action = left.game.legalActions(0).find((a) => a.type !== 'concede')!;
    left.game.submit(0, action);
    recordReplayAction(left.log, 0, action);
    left.game = before;
    undoReplayAction(left.log, 0);
    expect(rebuildSavedDuel(stored(left), CARD_DB)).not.toBeNull();
  });

  it('survives a change to a card neither deck holds, and not one that changes the game', () => {
    const left = deal(() => human, 34);
    play(left, 60);
    const saved = stored(left);
    const dealt = new Set([...saved.log.decks.flat(), ...saved.log.landReserves!.flat()]);
    const outsider = Object.keys(CARD_DB).find((id) => !dealt.has(id) && CARD_DB[id].types.includes('creature'))!;
    const retuned = { ...CARD_DB, [outsider]: { ...CARD_DB[outsider], power: 9 } };
    const back = rebuildSavedDuel(saved, retuned)!;
    expect(back).not.toBeNull();
    expect(back.log.dbStamp).toBe(replayDbStamp(retuned));

    const played = saved.log.actions.find(({ a }) => a.type === 'castSpell');
    expect(played).toBeDefined();
    const costly = Object.fromEntries(Object.entries(CARD_DB).map(([id, card]) =>
      [id, card.cost ? { ...card, cost: { ...card.cost, generic: (card.cost.generic ?? 0) + 9 } } : card]));
    expect(rebuildSavedDuel(saved, costly)).toBeNull();
  });
});

describe('what the next launch does with a duel that was left', () => {
  /** A profile on a rung, its duel under way, and the storage both live in. */
  function onARung(): { raw: Map<string, string>; table: Table; slot: SavedDuelSlot; relaunch: () => { save: SaveManager; slot: SavedDuelSlot; left: ReturnType<SavedDuelSlot['openSession']> } } {
    const raw = new Map<string, string>();
    const storage = {
      getItem: (k: string) => raw.get(k) ?? null,
      setItem: (k: string, v: string) => void raw.set(k, v),
      removeItem: (k: string) => void raw.delete(k),
    };
    const save = new SaveManager(storage, 0);
    save.data.gauntlet.run = { rung: RUNG, startedAt: 1, seed: RUN_SEED };
    markDuelOpen(save.data, { mode: 'gauntlet', rung: RUNG, difficulty: 'medium' });
    save.flush();
    const table = deal(() => human, rungSeed(RUN_SEED, RUNG), { gauntletRung: RUNG, opponentId: AVATARS[5].id });
    play(table, 30);
    const slot = new SavedDuelSlot(storage, save);
    return {
      raw, table, slot,
      relaunch: () => {
        const next = new SaveManager(storage, 0);
        const nextSlot = new SavedDuelSlot(storage, next);
        return { save: next, slot: nextSlot, left: nextSlot.openSession(TODAY) };
      },
    };
  }

  it('offers the saved duel back, with the run untouched', () => {
    const { table, slot, relaunch } = onARung();
    expect(slot.write(record(table))).toBe(true);
    const { save, slot: next, left } = relaunch();
    expect(left).toBeNull();
    expect(save.data.gauntlet.run?.rung).toBe(RUNG);
    expect(save.data.stats.losses).toBe(0);
    expect(rebuildSavedDuel(next.current!, CARD_DB)).not.toBeNull();
  });

  it("counts a run's duel that was never saved as a loss", () => {
    const { save, left } = onARung().relaunch();
    expect(left).toEqual({ kind: 'loss', mode: 'gauntlet' });
    expect(save.data.stats.losses).toBe(1);
    expect(save.data.gauntlet.run).toBeNull();
  });

  it('calls off a saved duel it cannot read, with no loss', () => {
    const { raw, relaunch } = onARung();
    raw.set(SAVED_DUEL_KEY, '{"v":99}');
    const { save, slot, left } = relaunch();
    expect(left).toEqual({ kind: 'calledOff' });
    expect(slot.current).toBeNull();
    expect(save.data.stats.losses).toBe(0);
    expect(save.data.gauntlet.run?.rung).toBe(RUNG);
    expect(save.data.openDuel).toBeUndefined();
  });

  it('charges a loss for giving up a run duel, and nothing for a Practice one', () => {
    const run = onARung();
    run.slot.write(record(run.table));
    const { save, slot } = run.relaunch();
    slot.giveUp(TODAY);
    expect(save.data.stats.losses).toBe(1);
    expect(save.data.gauntlet.run).toBeNull();

    slot.write(record(deal(() => human, 35)));
    expect(slot.current).not.toBeNull();
    slot.giveUp(TODAY);
    expect(slot.current).toBeNull();
    expect(save.data.stats.losses).toBe(1);
  });

  it('never resumes a duel into another run, even one on the same rung', () => {
    const { table, slot, relaunch } = onARung();
    slot.write(record(table));
    const { save, slot: next } = relaunch();
    save.data.gauntlet.run = { rung: RUNG, startedAt: 2, seed: RUN_SEED + 1 };
    expect(next.current).toBeNull();
  });
});
