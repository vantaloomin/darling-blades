/**
 * Test cards for Promote and Downfall, the 2.3 experiment. Nothing here is in
 * the catalog: `lab.ts` adds one arm's cards to a copy of the card database.
 * Bodies sit on the pool's own plain rate (2/2 for two, 3/3 for three, 4/4
 * for four, 5/5 for five, 6/6 for six) or trade stats for a keyword.
 */
import type { AbilityDef, CardDef, Color, Keyword } from '../../src/engine/types';

interface Body {
  id: string;
  name: string;
  mana: number;
  attack: number;
  defense: number;
  copies: number;
  /** Which of the deck's two colors its pip is. */
  color: 0 | 1;
  keywords?: Keyword[];
  arrives?: AbilityDef['ops'];
  promote?: true;
}

/** The court: four plain Soldiers to build on, six officers who can be Promoted. */
export const COURT: Body[] = [
  { id: 'gate-recruit', name: 'Gate Recruit', mana: 1, attack: 2, defense: 1, copies: 3, color: 0 },
  { id: 'wall-sentry', name: 'Wall Sentry', mana: 2, attack: 2, defense: 2, copies: 3, color: 0 },
  { id: 'drill-spearman', name: 'Drill Spearman', mana: 2, attack: 3, defense: 1, copies: 3, color: 1 },
  { id: 'banner-guard', name: 'Banner Guard', mana: 3, attack: 3, defense: 3, copies: 2, color: 0 },
  { id: 'veteran-of-the-gate', name: 'Veteran of the Gate', mana: 4, attack: 4, defense: 4, copies: 2, color: 0, promote: true },
  { id: 'crane-rider', name: 'Crane Rider', mana: 4, attack: 3, defense: 3, copies: 2, color: 0, keywords: ['skyborne'], promote: true },
  { id: 'army-physician', name: 'Army Physician', mana: 4, attack: 3, defense: 4, copies: 1, color: 0, arrives: [{ op: 'gainLife', n: 3 }], promote: true },
  { id: 'captain-of-the-guard', name: 'Captain of the Palace Guard', mana: 5, attack: 5, defense: 5, copies: 2, color: 0, keywords: ['sentinel'], promote: true },
  { id: 'fire-arrow-captain', name: 'Fire-Arrow Captain', mana: 5, attack: 4, defense: 4, copies: 1, color: 1, arrives: [{ op: 'damage', n: 2, to: 'opponent' }], promote: true },
  { id: 'general-of-the-left', name: 'General of the Left', mana: 6, attack: 6, defense: 6, copies: 1, color: 1, promote: true },
];

/** The broken sky: ten bodies across the curve, two of each. */
export const SKY: Body[] = [
  { id: 'cinder-moth', name: 'Cinder Moth', mana: 1, attack: 2, defense: 1, copies: 2, color: 0 },
  { id: 'ash-hound', name: 'Ash Hound', mana: 2, attack: 2, defense: 2, copies: 2, color: 1 },
  { id: 'fallen-lantern', name: 'Fallen Lantern', mana: 2, attack: 3, defense: 1, copies: 2, color: 0 },
  { id: 'star-eater-whelp', name: 'Star-Eater Whelp', mana: 3, attack: 3, defense: 3, copies: 2, color: 1 },
  { id: 'rift-crow', name: 'Rift Crow', mana: 3, attack: 2, defense: 2, copies: 2, color: 0, keywords: ['skyborne'] },
  { id: 'sky-splinter', name: 'Sky Splinter', mana: 4, attack: 4, defense: 4, copies: 2, color: 1 },
  { id: 'hollow-comet', name: 'Hollow Comet', mana: 4, attack: 4, defense: 3, copies: 2, color: 0, keywords: ['overrun'] },
  { id: 'eclipse-warden', name: 'Eclipse Warden', mana: 5, attack: 5, defense: 5, copies: 2, color: 1 },
  { id: 'night-heron', name: 'Night Heron', mana: 5, attack: 4, defense: 4, copies: 2, color: 0, keywords: ['skyborne'] },
  { id: 'world-breaker', name: 'World Breaker', mana: 6, attack: 6, defense: 6, copies: 2, color: 1 },
];

/** What one arm of the experiment changes about its test cards. */
export interface Arm {
  cards: 'court' | 'sky' | 'both';
  /** Promote for this much less than the full cost; absent, no Promote. */
  promote?: number;
  /** Promoting also draws a card. */
  draw?: true;
  /** Officers cost this much less outright (the yardstick for Promote). */
  cheaper?: number;
  /** Broken-sky bodies get this much of each stat. */
  extra?: [number, number];
  /** ... and this much Downfall. */
  downfall?: number;
}

export const ARMS: Record<string, Arm> = {
  'court-plain': { cards: 'court' },
  'court-promote-1': { cards: 'court', promote: 1 },
  'court-promote-2': { cards: 'court', promote: 2 },
  'court-promote-3': { cards: 'court', promote: 3 },
  'court-promote-1-draw': { cards: 'court', promote: 1, draw: true },
  'court-promote-2-draw': { cards: 'court', promote: 2, draw: true },
  'court-cheaper-1': { cards: 'court', cheaper: 1 },
  'sky-plain': { cards: 'sky' },
  'sky-plain-downfall-2': { cards: 'sky', downfall: 2 },
  'sky-11': { cards: 'sky', extra: [1, 1] },
  'sky-11-downfall-1': { cards: 'sky', extra: [1, 1], downfall: 1 },
  'sky-11-downfall-2': { cards: 'sky', extra: [1, 1], downfall: 2 },
  'sky-11-downfall-3': { cards: 'sky', extra: [1, 1], downfall: 3 },
  'sky-11-downfall-4': { cards: 'sky', extra: [1, 1], downfall: 4 },
  'sky-11-downfall-6': { cards: 'sky', extra: [1, 1], downfall: 6 },
  'sky-10': { cards: 'sky', extra: [1, 0] },
  'sky-10-downfall-2': { cards: 'sky', extra: [1, 0], downfall: 2 },
  'sky-10-downfall-3': { cards: 'sky', extra: [1, 0], downfall: 3 },
  'both-plain': { cards: 'both' },
  'both-promote-only': { cards: 'both', promote: 2 },
  'both-downfall-only': { cards: 'both', extra: [1, 1], downfall: 2 },
  'both-together': { cards: 'both', promote: 2, extra: [1, 1], downfall: 2 },
};

/** The pair in one deck: cheap Downfall Soldiers under the court's officers. */
const UNDER_OFFICERS = ['cinder-moth', 'ash-hound', 'fallen-lantern', 'star-eater-whelp'];

function bodiesOf(arm: Arm): (Body & { sky: boolean })[] {
  const court = COURT.map((b) => ({ ...b, sky: false }));
  const sky = SKY.map((b) => ({ ...b, sky: true }));
  if (arm.cards === 'court') return court;
  if (arm.cards === 'sky') return sky;
  return [
    ...sky.filter((b) => UNDER_OFFICERS.includes(b.id)).map((b, i) => ({ ...b, copies: i === 3 ? 2 : 3 })),
    ...court.filter((b) => b.promote),
  ];
}

/** One arm's cards in a deck's two colors, and the list of ids it plays (20 cards). */
export function labCards(arm: Arm, colors: [Color, Color]): { cards: CardDef[]; list: string[] } {
  const cards: CardDef[] = [];
  const list: string[] = [];
  for (const body of bodiesOf(arm)) {
    const color = colors[body.color];
    const mana = body.mana - (body.promote ? arm.cheaper ?? 0 : 0);
    const [p, t] = body.sky ? arm.extra ?? [0, 0] : [0, 0];
    const downfall = body.sky ? arm.downfall ?? 0 : 0;
    const abilities: AbilityDef[] = [
      ...(body.arrives ? [{ when: 'arrives' as const, ops: body.arrives }] : []),
      ...(downfall > 0 ? [{ when: 'dies' as const, ops: [{ op: 'damage' as const, n: downfall, to: 'controller' as const }] }] : []),
    ];
    const id = `lab-${body.id}`;
    cards.push({
      id, name: body.name, types: ['creature'], subtypes: ['Soldier'], colors: [color], rarity: 'c',
      cost: { generic: mana - 1, pips: { [color]: 1 } },
      attack: body.attack + p, defense: body.defense + t,
      ...(body.keywords ? { keywords: body.keywords } : {}),
      ...(abilities.length > 0 ? { abilities } : {}),
      ...(body.promote && arm.promote !== undefined
        ? { promote: { cost: { generic: mana - 1 - arm.promote, pips: { [color]: 1 } }, subtype: 'Soldier', ...(arm.draw ? { draw: true as const } : {}) } } : {}),
    });
    list.push(...Array<string>(body.copies).fill(id));
  }
  return { cards, list };
}
