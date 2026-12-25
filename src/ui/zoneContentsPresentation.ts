export type PileZone = 'hand' | 'graveyard' | 'deck' | 'severed' | 'warchest' | 'pearls';

/** A pile's hover tip: whose it is, how many cards, then what a click on it does now (null for nothing). */
export function pileTip(yours: boolean, zone: PileZone, count: number, click: string | null): string {
  const name = zone === 'severed' ? 'Severed cards' : zone === 'warchest' ? 'Warchest' : zone === 'pearls' ? 'Pearls' : zone;
  const tally = zone === 'warchest' ? `${count} ${count === 1 ? 'land' : 'lands'}` : `${count}`;
  return `${yours ? 'Your' : "Opponent's"} ${name}: ${tally}${click ? `. ${click}` : ''}`;
}
