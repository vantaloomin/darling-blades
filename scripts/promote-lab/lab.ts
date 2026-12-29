/**
 * Plays one arm's test deck against every shop deck, both seats, and prints
 * one JSON row per game. The same seeds are used for every arm, so arms can be
 * compared game by game (`summarize.ts`).
 *
 *   npx tsx scripts/promote-lab/lab.ts <arm> <medium|hard> <seeds> <shard>/<shards>
 *
 * The test deck is a shell (the spells of a shop deck, topped up with its own
 * creatures) and 20 test cards. Three shells are played.
 */
import { HardAI } from '../../src/ai/HardAI';
import { MediumAI } from '../../src/ai/MediumAI';
import { CARD_DB } from '../../src/data/catalog';
import { STARTER_DECKS, THEME_DECKS } from '../../src/data/starterDecks';
import type { GameEvent } from '../../src/engine/events';
import { Game } from '../../src/engine/Game';
import type { CardDb, Color, GameState } from '../../src/engine/types';
import { WARCHEST_HAND_SIZE } from '../../src/meta/warchest';
import { ARMS, labCards } from './cards';

const SHELLS: { deck: string; colors: [Color, Color] }[] = [
  { deck: 'Sworn of Olympus', colors: ['W', 'R'] },
  { deck: 'The Wei Court', colors: ['W', 'B'] },
  { deck: 'Bloodmoon Masquerade', colors: ['B', 'R'] },
];

const [armName, brain, seedsArg, shardArg] = process.argv.slice(2);
const arm = ARMS[armName];
if (!arm) throw new Error(`unknown arm ${armName}`);
const [shard, shards] = shardArg.split('/').map(Number);
const field = [...STARTER_DECKS, ...THEME_DECKS].filter((d) => d.reserveCards && d.landReserve);

let index = 0;
for (const shell of SHELLS) {
  const source = field.find((d) => d.name === shell.deck)!;
  const isBody = (id: string): boolean => CARD_DB[id].types.includes('creature');
  const kept = [...source.reserveCards!.filter((id) => !isBody(id)), ...source.reserveCards!.filter(isBody)].slice(0, 20);
  const lab = labCards(arm, shell.colors);
  const db: CardDb = { ...CARD_DB, ...Object.fromEntries(lab.cards.map((c) => [c.id, c])) };
  const mine = { cards: [...lab.list, ...kept], lands: source.landReserve! };
  if (mine.cards.length !== 40) throw new Error(`${shell.deck}: ${mine.cards.length} cards`);
  for (const foe of field) {
    for (let seed = 0; seed < Number(seedsArg); seed++) {
      for (const seat of [0, 1] as const) {
        if (index++ % shards !== shard) continue;
        const row = play(db, mine, { cards: foe.reserveCards!, lands: foe.landReserve! }, seat, 8_000_000 + index);
        console.log(JSON.stringify({ arm: armName, game: index, shell: shell.deck, foe: foe.name, ...row }));
      }
    }
  }
}

type Side = { cards: string[]; lands: string[] };

function play(db: CardDb, mine: Side, foe: Side, seat: 0 | 1, seed: number) {
  const sides = seat === 0 ? [mine, foe] : [foe, mine];
  let ownTurns = 0;
  /** Officers cast at full price and by Promote, and the turn of the first Promote. */
  const n = { full: 0, promoted: 0, lostBase: 0, firstPromote: 0, promotedDied: 0, downfallLife: 0, downfallDeaths: 0, downfallLoss: 0 };
  const promoted = new Set<number>();
  const observe = (e: GameEvent, st: GameState): void => {
    if (e.e === 'turnBegan' && e.player === seat) ownTurns++;
    else if (e.e === 'spellCast' && e.controller === seat && db[e.cardId].id.startsWith('lab-')) {
      const from = st.stack.find((item) => item.sid === e.sid)?.promoteFrom;
      if (from !== undefined) { n.promoted++; n.firstPromote ||= ownTurns; }
      else if (db[e.cardId].promote) n.full++;
    } else if (e.e === 'promoted') promoted.add(e.iid);
    else if (e.e === 'died') {
      if (promoted.has(e.iid)) n.promotedDied++;
      const fall = db[e.cardId].abilities?.find((ab) => ab.when === 'dies')?.ops?.[0];
      if (e.owner === seat && e.cardId.startsWith('lab-') && fall?.op === 'damage' && typeof fall.n === 'number') {
        n.downfallDeaths++;
        n.downfallLife += fall.n;
      }
    }
  };
  const game = new Game({
    decks: [sides[0].cards, sides[1].cards], landReserves: [sides[0].lands, sides[1].lands], seed, db,
    format: 'warchest', startingHandSize: WARCHEST_HAND_SIZE, eventObserver: observe,
  });
  const ais = [0, 1].map(() => brain === 'hard' ? new HardAI(db) : new MediumAI(db));
  for (let i = 0; i < 80_000; i++) {
    const awaiting = game.awaiting;
    if (awaiting.kind === 'gameOver') break;
    const p = awaiting.player;
    game.submit(p, ais[p].chooseAction(game.viewFor(p), game.legalActions(p)));
  }
  const end = game.instanceState;
  n.lostBase = n.promoted - promoted.size;
  if (end.winner !== seat && end.players[seat].life <= 0 && end.players[seat].life + n.downfallLife > 0) n.downfallLoss = 1;
  return { win: end.winner === seat ? 1 : end.winner === 'draw' ? 0.5 : 0, turns: ownTurns, ...n };
}
