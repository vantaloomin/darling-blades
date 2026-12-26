import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { getMeasureCacheStats, resetMeasureCache, runCli } from '../../scripts/personas/craft';
import { playMeasureGame, type MeasureGameJob } from '../../scripts/personas/measure-worker';
import { differingSlots, divergesAt, playTracedGame, type GameTrace } from '../../scripts/personas/replay';
import { buildLandReserve } from '../../scripts/reserveMatrixDecks';
import { CARD_DB } from '../../src/data/catalog';
import type { Action } from '../../src/engine/actions';
import { Game } from '../../src/engine/Game';

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const fours = (...ids: string[]): string[] => ids.flatMap((id) => [id, id, id, id]);

// Lists that move cards out of a library in every way a Warchest game can:
// the turn's draw, extra draws, Foresee (keeping and bottoming), cards put
// into the graveyard and Severed from the top.
const row = fours(
  'yn-network-sprite', 'sb-star-reader', 'dt-lost-in-library', 'rg-norn-seeress', 'gm-midnight-bite',
  'tk-other-dongbai', 'dd-harbour-looter', 'cf-gold-ring-bargain', 'fd-bone-picker', 'gm-black-veil-matron',
);
const col = fours(
  'dd-wreck-runner', 'tk-wu-sunce', 'bk-harpy-skirmisher', 'sd-burn-the-rope', 'yn-sirens-and-sparks',
  'sb-starfall-barrage', 'fd-wild-raptors', 'tk-wei-xiahoudun', 'sb-chrome-meteorist', 'bk-dragonmaid',
);

const job = (rowDeck: readonly string[], gameIndex: number, difficulty: 'hard' | 'medium'): MeasureGameJob => ({
  resultIndex: 0,
  matchupIndex: 0,
  gameIndex,
  gameSeed: 9_100_000 + gameIndex,
  rowIsP0: gameIndex % 2 === 0,
  rowDeck,
  colDeck: col,
  rowReserve: buildLandReserve(['U', 'B']),
  colReserve: buildLandReserve(['R']),
  difficulty,
});

/** A card in neither list, so a game that holds it holds one copy. */
const INCOMING = 'cf-bog-banshee';

/** The first decision of a finished game at which the one INCOMING card is not hidden in the library. */
function firstSight(rowDeck: readonly string[], gameIndex: number, played: GameTrace): number {
  const { gameSeed, rowIsP0, colDeck, rowReserve, colReserve } = job(rowDeck, gameIndex, 'medium');
  const seat = rowIsP0 ? 0 : 1;
  const game = new Game({
    decks: rowIsP0 ? [[...rowDeck], [...colDeck]] : [[...colDeck], [...rowDeck]],
    landReserves: rowIsP0 ? [[...rowReserve], [...colReserve]] : [[...colReserve], [...rowReserve]],
    seed: gameSeed,
    db: CARD_DB,
    format: 'warchest',
  });
  const inSight = (): boolean => {
    const { awaiting, players } = game.state;
    return !players[seat].deck.includes(INCOMING) || (awaiting.kind === 'foresee' && awaiting.cards.includes(INCOMING));
  };
  const actions = JSON.parse(played.actions) as Action[];
  for (const [decision, action] of actions.entries()) {
    if (inSight()) return decision;
    const { awaiting } = game.state;
    if (awaiting.kind === 'gameOver') throw new Error('The game ended before its actions did');
    game.submit(awaiting.player, action);
  }
  return inSight() ? actions.length : -1;
}

describe('reusing a game after a one-card swap', () => {
  it.each([['medium', 24], ['hard', 6]] as const)('gives the %s game a full play gives, action for action', (difficulty, games) => {
    let reused = 0;
    let resumedLate = 0;
    for (let index = 0; index < games; index++) {
      const incumbent = playTracedGame(job(row, index, difficulty));
      expect(incumbent.code).toBe(playMeasureGame(job(row, index, difficulty)));
      for (const slot of [index % 40, (index * 7 + 13) % 40]) {
        const candidate = row.map((card, at) => at === slot ? INCOMING : card);
        const full = playTracedGame(job(candidate, index, difficulty));
        const from = divergesAt(incumbent, differingSlots(row, candidate));
        expect(from).toBe(firstSight(candidate, index, full));
        if (from < 0) {
          reused++;
          expect(incumbent).toEqual(full);
        } else {
          if (from > 5) resumedLate++;
          expect(playTracedGame(job(candidate, index, difficulty), { actions: incumbent.actions, from })).toEqual(full);
        }
      }
    }
    // Both shortcuts must have been taken, or the sample proves nothing.
    expect(reused).toBeGreaterThan(0);
    expect(resumedLate).toBeGreaterThan(0);
  }, 120_000);

  it('takes the earliest of several swapped slots, and none when no swapped card was seen', () => {
    const trace: GameTrace = { code: 0, seen: [4, -1, 9, 0], actions: '[]' };
    expect(divergesAt(trace, [2, 0])).toBe(4);
    expect(divergesAt(trace, [1])).toBe(-1);
    expect(divergesAt(trace, [1, 3])).toBe(0);
  });
});

describe('a craft that reuses games', () => {
  it('writes the bytes of a craft that plays every game, at any worker count', () => {
    const temp = (name: string): string => {
      const dir = mkdtempSync(join(tmpdir(), `darling-replay-${name}-`));
      tempDirs.push(dir);
      return dir;
    };
    const args = [
      '--metagame-craft', 'warband', '--round', '0', '--personas', 'warband,burn', '--rounds', '1',
      '--field', 'starters', '--pool', 'all', '--seeds', '3', '--iterations', '4', '--seed', '13003',
      '--race', '--race-batch', '1',
    ];
    const craft = (name: string, ...more: string[]): string => {
      resetMeasureCache();
      const out = temp(name);
      expect(runCli([...args, ...more, '--out', out], { log: () => undefined })).toBe(0);
      return readFileSync(join(out, 'craft-warband-r0.json'), 'utf8');
    };
    const every = craft('every', '--no-memo', '--workers', '2');
    expect(getMeasureCacheStats().reusedGames).toBe(0);
    expect(craft('one', '--workers', '1')).toBe(every);
    expect(getMeasureCacheStats().reusedGames).toBeGreaterThan(0);
    expect(craft('two', '--workers', '2')).toBe(every);
  }, 600_000);
});
