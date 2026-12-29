import type { CardDb, CardDef } from './cardTypes';
import { ARTIFACTS } from './cards/artifacts';
import { ARTHURIAN_COURT } from './cards/arthurian-court';
import { BEASTKIN } from './cards/beastkin';
import { CELTIC_FAE } from './cards/celtic-fae';
import { DUALS } from './cards/duals';
import { ENCHANTMENTS } from './cards/enchantments';
import { GOTHIC_MONSTERS } from './cards/gothic-monsters';
import { DARK_TALES } from './cards/dark-tales';
import { DARK_TALES_COMPANION } from './cards/dark-tales-companion';
import { YOKAI_NIGHTS } from './cards/yokai-nights';
import { GREEK } from './cards/greek';
import { INSTANTS } from './cards/instants';
import { LANDS } from './cards/lands';
import { RAGNAROK } from './cards/ragnarok';
import { SANDS_OF_THE_DUAT } from './cards/sands-of-the-duat';
import { STARBORNE } from './cards/starborne';
import { DROWNED_DEEP } from './cards/drowned-deep';
import { FIRST_DAWN } from './cards/first-dawn';
import { CORE_SET_2 } from './cards/core-set-2';
import { PEARLS } from './cards/pearls';
import { PEARLS_AND_PLUNDER } from './cards/pearls-and-plunder';
import { BRASS_COURT } from './cards/brass-court';
import { BROKEN_SKY } from './cards/broken-sky';
import { SORCERIES } from './cards/sorceries';
import { TK_JIN } from './cards/tk-jin';
import { TK_OTHER } from './cards/tk-other';
import { TK_SHU } from './cards/tk-shu';
import { TK_WEI } from './cards/tk-wei';
import { TK_WU } from './cards/tk-wu';
import { TOKENS } from './cards/tokens';
import { DUAT_SET, STARBORNE_SET, DROWNED_DEEP_SET, FIRST_DAWN_SET, CORE_SET_2_SET, PEARLS_AND_PLUNDER_SET, BRASS_COURT_SET, BROKEN_SKY_SET } from './liveness';

/**
 * Source arrays grouped by their expansion `set`. buildDb stamps every card
 * with its group's set (unless the card overrides it), so `set` is a single
 * source of truth here — no per-card boilerplate in the data files.
 */
const SET_GROUPS: readonly { set: NonNullable<CardDef['set']>; cards: readonly CardDef[] }[] = [
  { set: 'base', cards: TK_WEI },
  { set: 'base', cards: TK_WU },
  { set: 'base', cards: TK_SHU },
  { set: 'base', cards: TK_JIN },
  { set: 'base', cards: TK_OTHER },
  { set: 'base', cards: GREEK },
  { set: 'base', cards: BEASTKIN },
  { set: 'base', cards: INSTANTS },
  { set: 'base', cards: SORCERIES },
  { set: 'base', cards: ENCHANTMENTS },
  { set: 'base', cards: ARTIFACTS },
  { set: 'base', cards: DUALS },
  { set: 'base', cards: LANDS },
  { set: 'base', cards: TOKENS },
  { set: 'ragnarok', cards: RAGNAROK },
  { set: 'celtic-fae', cards: CELTIC_FAE },
  { set: 'arthurian-court', cards: ARTHURIAN_COURT },
  { set: 'gothic-monsters', cards: GOTHIC_MONSTERS },
  { set: 'dark-tales', cards: DARK_TALES },
  { set: 'dark-tales', cards: DARK_TALES_COMPANION },
  { set: 'yokai-nights', cards: YOKAI_NIGHTS },
  { set: DUAT_SET, cards: SANDS_OF_THE_DUAT },
  { set: STARBORNE_SET, cards: STARBORNE },
  { set: DROWNED_DEEP_SET, cards: DROWNED_DEEP },
  { set: FIRST_DAWN_SET, cards: FIRST_DAWN },
  { set: CORE_SET_2_SET, cards: CORE_SET_2 },
  { set: PEARLS_AND_PLUNDER_SET, cards: PEARLS_AND_PLUNDER },
  { set: PEARLS_AND_PLUNDER_SET, cards: PEARLS },
  { set: BRASS_COURT_SET, cards: BRASS_COURT },
  { set: BROKEN_SKY_SET, cards: BROKEN_SKY },
];

function buildDb(): CardDb {
  const db: Record<string, CardDef> = {};
  for (const group of SET_GROUPS) {
    for (const card of group.cards) {
      if (db[card.id]) throw new Error(`Duplicate card id: ${card.id}`);
      db[card.id] = { ...card, set: card.set ?? group.set };
    }
  }
  return Object.freeze(db);
}

/** The full card database. Injected into Game; scanned by scenes. */
export const CARD_DB: CardDb = buildDb();

export const ALL_CARDS: readonly CardDef[] = Object.values(CARD_DB);

export function byId(id: string): CardDef {
  const d = CARD_DB[id];
  if (!d) throw new Error(`Unknown card id: ${id}`);
  return d;
}
