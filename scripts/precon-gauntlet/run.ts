/**
 * The precon gauntlet: every shop deck against every Gauntlet rival, on the
 * same seeds, so the shop decks can be ranked against each other.
 *
 * `--avatars-reserve` in balance-matrix.ts plays the same matchups but gives
 * every cell its own seeds. Here a game's seed depends only on the rival and
 * the game number, so at a given number every shop deck meets the same rival
 * drawing the same cards, and a difference between two decks carries less luck.
 * Each seed is played from both seats, so a cell plays an even number of games.
 *
 * Rivals pilot their own lists with their own brain and personality. The shop
 * deck is piloted by a neutral AI (`--pilot`, default medium, the stand-in for
 * a player that the rung gates use). Sets still behind their switch are
 * included. Measures only: nothing gates on it.
 *
 * USAGE
 *   npx tsx scripts/precon-gauntlet/run.ts --out <file.jsonl>
 *     --format warchest|darlings   default warchest (starters + theme decks);
 *                                  darlings plays the Darlings shop decks
 *     --pilot medium|hard|master   default medium; master is the strongest AI in
 *                                  the game (src/ai/ladder.ts)
 *     --games <n>                  games per pairing, even (default 200)
 *     --from <n>                   first game number, even (default 0), to add
 *                                  games to an earlier run
 *     --decks <id,...>             only these shop decks
 *     --rivals <id,...>            only these rivals
 *     --shard <k> --shards <n>     play slice k of n
 *   npx tsx scripts/precon-gauntlet/report.ts <dir> [--out report.md]
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import type { AIPlayer } from '../../src/ai/AIPlayer';
import { buildLadderAI } from '../../src/ai/ladder';
import { MediumAI } from '../../src/ai/MediumAI';
import { buildAI } from '../../src/ai/personality';
import { CARD_DB } from '../../src/data/catalog';
import { ALL_DARLINGS_PRECONS } from '../../src/data/darlingsPrecons';
import { ALL_AVATARS } from '../../src/data/opponents';
import { ALL_THEME_DECKS, STARTER_DECKS } from '../../src/data/starterDecks';
import { WARCHEST_HAND_SIZE } from '../../src/meta/warchest';
import { playOut } from '../balance-matrix';

export interface GauntletCell {
  format: 'warchest' | 'darlings';
  pilot: 'medium' | 'hard' | 'master';
  deck: string;
  deckName: string;
  rival: string;
  rivalName: string;
  rung: number;
  /** Number of the first game in `results`. */
  from: number;
  /** One letter per game from the shop deck's side: W, L or D. Even games seat it first. */
  results: string;
}

interface ShopDeck {
  id: string;
  name: string;
  cards: string[];
  landReserve: string[];
  darlingId: string | null;
}

function shopDecks(format: 'warchest' | 'darlings'): ShopDeck[] {
  if (format === 'darlings') return ALL_DARLINGS_PRECONS.map((deck) => ({ ...deck }));
  return [...STARTER_DECKS, ...ALL_THEME_DECKS].map((deck) => {
    if (!deck.reserveCards || !deck.landReserve) throw new Error(`Deck ${deck.id} has no reserve build`);
    return { id: deck.id, name: deck.name, cards: deck.reserveCards, landReserve: deck.landReserve, darlingId: null };
  });
}

/** Clear of every cell-index band in balance-matrix.ts's registry (they stop near 210_000 * 100_000). */
const SEED_BASE = 30_000_000_000;

/** Games of one pairing played in one go (even, so a seed's two games stay together). */
const STRETCH = 20;

function main(): void {
  const args = process.argv.slice(2);
  const opt = (name: string, fallback: string): string => {
    const at = args.indexOf(`--${name}`);
    return at < 0 ? fallback : args[at + 1];
  };
  const even = (name: string, fallback: string, min: number): number => {
    const n = Number(opt(name, fallback));
    if (!Number.isInteger(n) || n < min || n % 2 !== 0) throw new Error(`--${name} must be an even number, at least ${min}`);
    return n;
  };
  const format = opt('format', 'warchest');
  const pilot = opt('pilot', 'medium');
  const out = opt('out', '');
  if (format !== 'warchest' && format !== 'darlings') throw new Error('--format must be warchest or darlings');
  if (pilot !== 'medium' && pilot !== 'hard' && pilot !== 'master') throw new Error('--pilot must be medium, hard or master');
  if (!out) throw new Error('--out is required');
  const games = even('games', '200', 2);
  const from = even('from', '0', 0);
  const shard = Number(opt('shard', '0'));
  const shards = Number(opt('shards', '1'));

  const only = opt('decks', '').split(',').filter(Boolean);
  const all = shopDecks(format);
  const unknown = only.filter((id) => !all.some((deck) => deck.id === id));
  if (unknown.length > 0) throw new Error(`Unknown decks: ${unknown.join(', ')}`);
  const decks = all.filter((deck) => only.length === 0 || only.includes(deck.id));
  const onlyRivals = opt('rivals', '').split(',').filter(Boolean);
  const strangers = onlyRivals.filter((id) => !ALL_AVATARS.some((rival) => rival.id === id));
  if (strangers.length > 0) throw new Error(`Unknown rivals: ${strangers.join(', ')}`);
  const rivals = ALL_AVATARS.filter((rival) => onlyRivals.length === 0 || onlyRivals.includes(rival.id))
    .sort((a, b) => a.tier - b.tier);

  writeFileSync(out, '');
  // A few pairings run a hundred times longer than the rest, so each one is cut
  // into short stretches that land on different shards.
  const stretches = rivals.flatMap((rival) => decks.flatMap((deck) =>
    Array.from({ length: Math.ceil(games / STRETCH) }, (_, part) => ({ rival, deck, part }))));
  stretches.forEach(({ rival, deck, part }, index) => {
    if ((index + part) % shards !== shard) return;
    const first = from + part * STRETCH;
    const end = Math.min(first + STRETCH, from + games);
    const rivalCards = format === 'warchest' ? rival.reserveDeck : rival.darlingsDeck;
    let results = '';
    for (let game = first; game < end; game++) {
      const seed = SEED_BASE + rival.tier * 1_000_000 + Math.floor(game / 2);
      const deckSeat = game % 2;
      const seats = <T>(shop: T, foe: T): [T, T] => (deckSeat === 0 ? [shop, foe] : [foe, shop]);
      const winner = playOut(
        seed,
        ...seats<AIPlayer>(
          pilot === 'medium' ? new MediumAI(CARD_DB) : buildLadderAI(pilot, CARD_DB, deck.cards),
          buildAI(rival.difficulty, CARD_DB, seed * 7 + 1, rival.personality),
        ),
        seats(deck.cards, rivalCards),
        format,
        seats(deck.landReserve, rival.landReserve),
        undefined,
        format === 'darlings' ? seats(deck.darlingId, rival.darlingId) : undefined,
        undefined,
        undefined,
        WARCHEST_HAND_SIZE,
      );
      results += winner === 'draw' ? 'D' : winner === deckSeat ? 'W' : 'L';
    }
    const cell: GauntletCell = {
      format, pilot, deck: deck.id, deckName: deck.name,
      rival: rival.id, rivalName: rival.name, rung: rival.tier, from: first, results,
    };
    appendFileSync(out, JSON.stringify(cell) + '\n');
  });
}

main();
