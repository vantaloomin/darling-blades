import { CARD_DB } from '../../src/data/catalog';
import { standings, type CardCheck, type PairResult, type Standing } from './check';
import { copiesOf, deckNamed, type QuickDeck, type QuickField } from './field';
import type { PolishedDeck, Readings } from './polish';

/** A deck this far ahead of the whole field, or one nothing beats, is worth a look. */
export const DECK_FLAG = 0.7;
/** So is a card whose deck loses this many points when the best replacement takes its slots. */
export const CARD_FLAG = 10;

export interface QuickReport {
  focusSet: string | null;
  standings: (Standing & { colors: string; focusCards: number; polishedFrom?: number; polishedTo?: number })[];
  cards: (CardCheck & { worth: number })[];
  used: { card: string; decks: number; copies: number }[];
  highestReadings: { card: string; reading: number }[];
  flaggedDecks: string[];
  flaggedCards: string[];
}

export function buildReport(
  field: QuickField,
  polished: readonly PolishedDeck[],
  results: readonly PairResult[],
  checks: readonly CardCheck[],
  readings: Readings,
): QuickReport {
  const all: QuickDeck[] = [...field.decks, ...field.controls];
  const inFocus = (id: string): boolean => field.focusSet !== null && CARD_DB[id].set === field.focusSet;
  const rows = standings(results).map((standing) => {
    const deck = deckNamed(all, standing.name);
    const polish = polished.find(({ name }) => name === standing.name);
    return {
      ...standing,
      colors: deck.colors.join('/'),
      focusCards: deck.cards.filter(inFocus).length,
      ...(polish ? { polishedFrom: polish.hardBefore, polishedTo: polish.hardAfter } : {}),
    };
  });
  const used = new Map<string, { card: string; decks: number; copies: number }>();
  for (const deck of field.decks) {
    for (const [card, copies] of copiesOf(deck.cards)) {
      const entry = used.get(card) ?? { card, decks: 0, copies: 0 };
      used.set(card, { card, decks: entry.decks + 1, copies: entry.copies + copies });
    }
  }
  const cards = checks
    .map((check) => ({ ...check, worth: (check.asIs - check.replaced) * 100 }))
    .sort((a, b) => b.worth - a.worth);
  return {
    focusSet: field.focusSet,
    standings: rows,
    cards,
    used: [...used.values()].sort((a, b) => b.decks - a.decks || b.copies - a.copies || a.card.localeCompare(b.card)),
    highestReadings: Object.entries(readings)
      .map(([card, reading]) => ({ card, reading }))
      .sort((a, b) => b.reading - a.reading || a.card.localeCompare(b.card)),
    flaggedDecks: rows.filter((row) => row.score >= DECK_FLAG || row.worst.rate > 0.5).map((row) => row.name),
    flaggedCards: [...new Set(cards.filter((check) => check.worth >= CARD_FLAG).map((check) => check.card))],
  };
}

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;
const cardName = (id: string): string => CARD_DB[id].name;
const table = (head: readonly string[], rows: readonly (readonly (string | number)[])[]): string[] => [
  `| ${head.join(' | ')} |`,
  `| ${head.map(() => '---').join(' | ')} |`,
  ...rows.map((row) => `| ${row.join(' | ')} |`),
  '',
];

export function renderReport(report: QuickReport, title: string): string {
  const { flaggedDecks, flaggedCards } = report;
  return [
    `# ${title}`,
    '',
    flaggedDecks.length > 0
      ? `**Decks to look at:** ${flaggedDecks.join(', ')} (${percent(DECK_FLAG)} or more against the field, or beaten by nothing).`
      : `**Decks to look at:** none. No deck wins ${percent(DECK_FLAG)} against the field, and every deck loses to something.`,
    '',
    flaggedCards.length > 0
      ? `**Cards to look at:** ${flaggedCards.map(cardName).join(', ')} (${CARD_FLAG} points or more over the best replacement found).`
      : `**Cards to look at:** none. No checked card is worth ${CARD_FLAG} points over the best replacement found.`,
    '',
    '## Round robin',
    '',
    'Hard AI on both seats. The win rate is the average over every other deck.',
    '',
    ...table(
      ['Deck', 'Colors', 'Win rate', 'Beats', 'Worst matchup', 'Cards of the set', 'Before and after polish'],
      report.standings.map((row) => [
        row.name, row.colors, percent(row.score), `${row.beats} of ${report.standings.length - 1}`,
        `${row.worst.name}, ${percent(row.worst.rate)}`, report.focusSet === null ? '-' : row.focusCards,
        row.polishedFrom === undefined ? 'control' : `${percent(row.polishedFrom)}, ${percent(row.polishedTo!)}`,
      ]),
    ),
    '## What the top decks lean on',
    '',
    'Every copy of the card gives way to the best replacement found. A deck rebuilt from scratch without the card would lose less.',
    '',
    ...table(
      ['Card', 'Deck', 'Copies', 'As it is', 'Without it', 'Worth', 'Best replacement'],
      report.cards.map((check) => [
        cardName(check.card), check.deck, check.copies, percent(check.asIs), percent(check.replaced),
        `${check.worth.toFixed(1)} points`, cardName(check.replacement),
      ]),
    ),
    '## Most used cards',
    '',
    ...table(['Card', 'Decks', 'Copies'], report.used.slice(0, 20).map((entry) => [cardName(entry.card), entry.decks, entry.copies])),
    '## Highest readings in random decks',
    '',
    'Points a card adds over the average card when it is in reach. A hint only: Medium plays these games, and tribal cards read low.',
    '',
    ...table(['Card', 'Points'], report.highestReadings.slice(0, 20).map((entry) => [cardName(entry.card), entry.reading.toFixed(1)])),
  ].join('\n');
}
