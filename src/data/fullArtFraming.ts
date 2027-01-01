import type { FullArtFraming } from '../config/cardFaceGeometry';

/**
 * Hand-set full-art framings, by art file name (a card's `artRef`, or its id;
 * a styled basic land is `<id>--<style>`). A card that is not here gets
 * `autoFullArtFraming`, which is right for most of them. Each entry replaces
 * the automatic framing: `shift` is how far the picture moves up as a fraction
 * of the full-art window's height, `zoom` 1 fills the height and
 * `FULL_ART_MIN_ZOOM` (0.877) shows the picture's full width.
 *
 * Set one when the automatic framing hides something that matters, behind the
 * text or behind the name. docs/art-pipeline.md, "Full art framing", says how
 * to check it on the card proof sheet.
 */
export const FULL_ART_FRAMINGS: Readonly<Record<string, FullArtFraming>> = {
  'bc-branding-iron': { shift: 0.17, zoom: 1 },
  'bc-chess-automaton': { shift: 0, zoom: 0.88 },
  'bc-heron-of-alexandria': { shift: 0.09, zoom: 0.88 },
  'bc-opening-day-of-the-exposition': { shift: 0.13, zoom: 0.92 },
  'bc-professor-moriarty': { shift: 0.05, zoom: 0.88 },
  'bc-trial-by-exhibition': { shift: 0.14, zoom: 1 },
  'bc-victoria-frankenstein': { shift: 0.09, zoom: 0.9 },
  'bc-wind-up-factory': { shift: 0.15, zoom: 1 },
  'bc-yan-shi': { shift: 0.09, zoom: 0.88 },
  'bs-a-star-falls-on-the-camp': { shift: 0.254, zoom: 1 },
  'bs-cavalry-charge': { shift: 0.012, zoom: 0.896 },
  'bs-eighth-month-raft': { shift: 0.12, zoom: 1 },
  'bs-kua-fus-peach-grove': { shift: 0.13, zoom: 1 },
  'bs-lu-ji': { shift: 0.13, zoom: 1 },
  'bs-magpies-over-the-capital': { shift: 0.1, zoom: 0.9 },
  'bs-peach-harvest': { shift: 0.1, zoom: 0.9 },
  'bs-sima-ying': { shift: 0.123, zoom: 1 },
  'bs-ten-suns-at-once': { shift: 0.075, zoom: 1 },
  'bs-three-legged-sun-crow': { shift: 0.059, zoom: 1 },
  'bs-war-of-the-eight-princes': { shift: 0.079, zoom: 0.9 },
  'cs2-ariadne': { shift: 0.1, zoom: 0.9 },
  'cs2-nemesis': { shift: 0.1, zoom: 0.88 },
  'cs2-peach-garden-oath': { shift: 0.11, zoom: 0.92 },
  'dd-agathe-vane': { shift: 0.155, zoom: 1 },
  'dd-drowned-lighthouse-keeper': { shift: 0.13, zoom: 0.95 },
  'dd-lamp-oil-saint': { shift: 0.1, zoom: 0.88 },
  'dt-beast-manor-belle': { shift: 0.17, zoom: 0.92 },
  'dt-briar-rose-lullaby': { shift: 0.13, zoom: 1 },
  'dt-cursed-ball-invite': { shift: 0.17, zoom: 1 },
  'dt-haunted-storybook': { shift: 0.17, zoom: 1 },
  'dt-mirror-shard': { shift: 0.14, zoom: 1 },
  'dt-poisoned-comb': { shift: 0.1, zoom: 0.95 },
  'dt-riverboat-kitchen': { shift: 0.15, zoom: 1 },
  'dt-seven-shadow-miners': { shift: 0.14, zoom: 1 },
  'dt-storybook-of-ashes': { shift: 0.13, zoom: 1 },
  'dt-thirteenth-spindle': { shift: 0.15, zoom: 1 },
  'dt-tower-braid-escape': { shift: 0.12, zoom: 1 },
  'fd-clan-hearth': { shift: 0.12, zoom: 0.95 },
  'fd-fire-pit': { shift: 0.12, zoom: 0.92 },
  'fd-fossil-dreamer': { shift: 0.11, zoom: 0.95 },
  'fd-great-drum': { shift: 0.115, zoom: 0.9 },
  'fd-ice-and-tar': { shift: 0.1, zoom: 0.88 },
  'fd-kree-wind-crest': { shift: 0.1, zoom: 0.9 },
  'fd-trial-by-ember': { shift: 0.1, zoom: 0.9 },
  'gm-midnight-autopsy': { shift: 0.13, zoom: 1 },
  'pp-rocket-smuggler': { shift: 0.09, zoom: 0.9 },
  'sb-umbral-antenna': { shift: 0.13, zoom: 1 },
  'sd-ammit-under-the-scale': { shift: 0.06, zoom: 0.88 },
  'sd-anubis-who-holds-the-scale': { shift: 0.08, zoom: 0.9 },
  'sd-bring-two-leave-one': { shift: 0.1, zoom: 0.9 },
  'sd-heart-scale-reliquary': { shift: 0.09, zoom: 0.88 },
  'sd-land-the-weighing-hall': { shift: 0.14, zoom: 1 },
  'sd-toll-of-the-heavier-jar': { shift: 0.1, zoom: 0.9 },
  'sd-warden-of-the-heavy-jar': { shift: 0.1, zoom: 0.9 },
  'yn-ember-link-chain': { shift: 0.17, zoom: 0.9 },
  'yn-ember-mask': { shift: 0.17, zoom: 1 },
  'yn-ghostwire-charm': { shift: 0.2, zoom: 1 },
  'yn-parasite-mask': { shift: 0.2, zoom: 1 },
  'yn-street-shrine-compact': { shift: 0.1, zoom: 1 },
};

/** The hand-set framing for a card's picture, or undefined for the automatic one. */
export function fullArtFramingFor(card: { id: string; artRef?: string }, landStyle?: string): FullArtFraming | undefined {
  const artKey = card.artRef ?? card.id;
  return FULL_ART_FRAMINGS[landStyle ? `${artKey}--${landStyle}` : artKey];
}
