import { CARD_DB } from '../../src/data/catalog';
import { AVATARS } from '../../src/data/opponents';
import { STARTER_DECKS, THEME_DECKS, expand } from '../../src/data/starterDecks';
import { DARLINGS_PRECON_MATRIX_FLEET } from '../../src/data/darlingsPrecons';
import { Game } from '../../src/engine/Game';
import type { Action } from '../../src/engine/actions';
import type { PlayerId } from '../../src/engine/types';
import { WARCHEST_HAND_SIZE } from '../../src/meta/warchest';
import positions from './fixtures/usageAuditPositions.json';

/** The audit's actual seeded games, with recorded action prefixes: P1's team
 * combats at 4290e37, the P2-P4 main-phase positions at 30cbf0e8, P5's early
 * ramp decision at feb4218c, and wave 4's positions (blazeHorn, lostHunt,
 * emptyTrial, hardTrial) at e365cc0c. darlingAlone and hardTrial were
 * re-recorded at 4228aab9, whose wave-4 tunes changed their games.
 * Replay the history through the engine so earlier improvements cannot erase
 * the decision under test. No battlefield, hand or RNG state is fabricated.
 * Cell numbering and seats follow scripts/balance-matrix.ts's runCell. */
/** Hooves and Fire's reserve list as audited in wave 4 (blazeHorn, lostHunt).
 * 1.9.1 upgraded the shipped list (two SSR tyrants and Oru), which reshuffles
 * those games, so the replay keeps the list the positions were recorded on. */
const AUDITED_HOOVES_RESERVE = expand([
  ['fd-fern-crest-raptor', 3], ['fd-cinder-crest', 3], ['fd-horn-bearer', 3],
  ['fd-herd-caller-hornback', 2], ['fd-coal-thrower', 2], ['fd-ridge-raptor', 2],
  ['fd-fern-and-fire', 2], ['fd-fern-shadow-stalker', 2], ['fd-hot-blooded', 2],
  ['fd-horn-crest-charger', 2], ['fd-tusk-rage', 1], ['fd-blaze-crest', 1],
  ['fd-rage-kin-brawler', 1], ['fd-spear-and-fang', 2], ['fd-challenge-the-beast', 2],
  ['fd-hurled-firebrand', 2], ['fd-ember-flick', 4], ['fd-thunder-of-hooves', 1],
  ['fd-blaze-horn-charge', 3],
]);

/** Valhalla's Muster and Sunwell Ledger as audited (earlyRamp, darlingAlone, emptyTrial): 2.2
 * changed both shipped lists, so their replays keep the recorded ones too. */
const AUDITED_VALHALLA_RESERVE = expand([
  ['rg-corpse-taker', 4], ['rg-hels-handmaiden', 3], ['rg-verdant-seidr', 3],
  ['rg-worldroot-tender', 2], ['rg-plaguebearer-draugr', 3], ['rg-barrow-wight', 2],
  ['rg-draugr-jarl', 3], ['rg-jotun-earthshaker', 1], ['rg-thanatos', 2],
  ['rg-call-the-einherjar', 4], ['rg-verdant-seidr', 1], ['cf-badb-cathas-warning', 1],
  ['gk-artemis', 1], ['cf-blackthorn-duelist', 1], ['cf-cauldron-of-dagda', 1],
  ['cf-hounds-of-annwn', 1], ['cf-thornmaze-patrol', 1], ['gm-madame-macabre', 1],
  ['gm-ravenloft-heiress', 1], ['ac-ashwood-ranger', 1], ['ac-oathbroken-knight', 1],
  ['gm-batcloak-cutthroat', 1], ['cf-raven-torc-envoy', 1],
]);
const AUDITED_SUNWELL_CARDS = [
  'cf-thorn-sprite', 'cf-blackthorn-duelist', 'cf-cold-moon-archer', 'cf-hazelwand-mystic', 'cf-heatherblade-scout',
  'cf-moorland-guide', 'cf-mushroom-ring-guard', 'cf-sidhe-page', 'cf-torclight-envoy', 'cf-veil-touched-hart',
  'cf-fae-court-tokenmaker', 'cf-hounds-of-annwn', 'cf-otter-familiar', 'cf-sidhe-silver-lancer', 'cf-thornmaze-patrol',
  'cf-willow-wisp-guide', 'cf-green-knoll-champion', 'cf-moundlight-midwife', 'ac-novice-squire', 'ac-ashwood-ranger',
  'ac-borderland-huntress', 'ac-camelot-banneret', 'ac-chapel-mender', 'ac-chapel-questant', 'ac-court-archer',
  'ac-keep-watchwoman', 'ac-pennant-carrier', 'ac-riverford-guard', 'ac-white-horse', 'ac-galahad-silver-oath',
  'ac-grail-hermit', 'ac-questing-beast-maiden', 'ac-root-chapel-warden', 'dt-briar-sentinel', 'ac-percival-clear-heart',
  'dt-forest-grandmother', 'dt-princess-of-thorns', 'dt-rose-petal-knight', 'dt-thorn-castle-warden', 'dt-wind-painted-scout',
  'dt-casita-miracle-keeper', 'dt-forest-colors-diplomat', 'dt-bayou-star-proprietor', 'dt-beast-manor-belle', 'cf-apple-of-emain',
  'cf-dawn-torc', 'cf-oak-shield-vow', 'cf-thornsnare', 'dt-satin-slipper', 'cf-ash-and-mistletoe',
  'cf-cauldron-of-dagda', 'cf-cold-iron-taboo', 'cf-fade-beyond-veil', 'cf-hill-feast', 'cf-silver-thread',
  'cf-thorn-crown-geas', 'ac-questing-map', 'ac-squire-to-champion', 'ac-steel-prayer', 'dt-bookmark-charm',
  'dt-brass-lamp-charm', 'dt-ice-lace-gloves', 'dt-once-more-with-magic', 'dt-plaid-arrow', 'dt-ragged-ballgown',
  'dt-rose-petal-shield', 'ac-candlelit-vigil', 'ac-hunt-the-boar', 'ac-knights-breakfast', 'ac-lion-standard',
  'ac-quest-for-the-grail', 'ac-round-table-vow', 'ac-shieldwall-call', 'ac-sword-test-stone', 'cf-briar-veil-banishing',
  'cf-ogham-fate-stones', 'dt-apple-basket', 'dt-bayou-lantern', 'dt-candle-in-window',
];
const AUDITED_LISTS: Readonly<Record<string, string[]>> = {
  'theme-first-dawn': AUDITED_HOOVES_RESERVE,
  'theme-ragnarok': AUDITED_VALHALLA_RESERVE,
  'darlings-aine': AUDITED_SUNWELL_CARDS,
};

export function usageAuditGame(name: keyof typeof positions): Game {
  const position = positions[name];
  const avatar = AVATARS.find((entry) => entry.tier === position.rung)!;
  const deck = position.matrix === 'darlings'
    ? DARLINGS_PRECON_MATRIX_FLEET[position.column]
    : [...STARTER_DECKS, ...THEME_DECKS][position.column];
  const proxy = {
    cards: AUDITED_LISTS[deck.id] ?? ('reserveCards' in deck ? deck.reserveCards! : deck.cards),
    landReserve: deck.landReserve!, darlingId: 'darlingId' in deck ? deck.darlingId : null,
  };
  const seats = <T>(row: T, column: T): [T, T] => position.game % 2 === 0 ? [row, column] : [column, row];
  const game = new Game({
    seed: position.cell * 100_000 + position.game, db: CARD_DB,
    format: position.matrix === 'darlings' ? 'darlings' : 'warchest',
    decks: seats(position.matrix === 'darlings' ? avatar.darlingsDeck : avatar.reserveDeck, proxy.cards),
    landReserves: seats(avatar.landReserve, proxy.landReserve), startingHandSize: WARCHEST_HAND_SIZE,
    ...(position.matrix === 'darlings' ? { darlings: seats(avatar.darlingId, proxy.darlingId) } : {}),
  });
  for (const entry of position.prefix) game.submit(entry.player as PlayerId, entry.action as Action);
  if (game.state.turn !== position.turn || game.state.step !== position.step ||
    game.awaiting.kind !== ('awaiting' in position ? position.awaiting : 'main') ||
    game.awaiting.kind === 'gameOver' || game.awaiting.player !== position.player) {
    throw new Error(`Audit position ${name} did not reach its recorded decision`);
  }
  return game;
}
