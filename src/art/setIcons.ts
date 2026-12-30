/**
 * Hand-authored SVG path strings for the per-set card symbols (MTG-style
 * expansion marks: shape identifies the SET, fill tint identifies the RARITY).
 * Same convention as iconPaths.ts / TribeEmblems.ts: each icon is designed in
 * a 100×100 box, centered at 50,50, absolute commands only, and consumers
 * MUST fill with the 'evenodd' rule — positive subpaths never overlap each
 * other, so every nested subpath is a punched hole.
 *
 * Motifs: base = a heart pierced by a downward blade ("Darling Blades");
 * ragnarok = a Mjölnir pendant; celtic-fae = a crescent moon with a
 * four-point star ("The Silver Veil"); arthurian-court = a five-point royal
 * crown. Tuned to read at ~21px on the card face and ~40px in the glossary.
 */
export type CardSetId = 'base' | 'ragnarok' | 'celtic-fae' | 'arthurian-court' | 'gothic-monsters' | 'dark-tales' | 'yokai-nights' | 'sands-of-the-duat' | 'starborne' | 'drowned-deep' | 'first-dawn' | 'core-set-2' | 'pearls-and-plunder' | 'brass-court' | 'broken-sky';

export const SET_ICON_PATHS: Record<CardSetId, string> = {
  // Heart pierced by a blade: grip + crossguard above the cleft, a tapered
  // blade stub entering it, and the tip emerging below the heart's point.
  // The heart body and the blade pieces never overlap (evenodd-safe).
  base:
    'M50 88 C27 68 10 52 10 37 C10 25 19 17 30 17 C39 17 46 22 50 30 ' +
    'C54 22 61 17 70 17 C81 17 90 25 90 37 C90 52 73 68 50 88 Z ' +
    'M45 0 L55 0 L55 8 L45 8 Z ' +
    'M32 8 L68 8 L68 15 L32 15 Z ' +
    'M47 15 L53 15 L50 27 Z ' +
    'M44 90 L56 90 L50 100 Z',
  // Mjölnir pendant: handle up, flared head down, punched ring in the head.
  ragnarok:
    'M44 4 L56 4 L56 50 L84 50 L90 90 L10 90 L16 50 L44 50 Z ' +
    'M43 70 A7 7 0 1 1 57 70 A7 7 0 1 1 43 70 Z',
  // Crescent moon (horns right) with a four-point star in the hollow.
  'celtic-fae':
    'M46 8 A42 42 0 1 0 46 92 A44.3 44.3 0 0 1 46 8 Z ' +
    'M66 32 L70 46 L84 50 L70 54 L66 68 L62 54 L48 50 L62 46 Z',
  // Five-point royal crown: deep valleys keep the crown silhouette legible at
  // card size, while three punched jewels separate its broad band from the
  // solid head of the Ragnarök hammer.
  'arthurian-court':
    'M8 30 L26 48 L34 19 L46 44 L50 8 L54 44 L66 19 L74 48 L92 30 L82 84 L18 84 Z ' +
    'M26 64 L32 58 L38 64 L32 70 Z ' +
    'M44 64 L50 58 L56 64 L50 70 Z ' +
    'M62 64 L68 58 L74 64 L68 70 Z',
  // Bat silhouette: broad angular wings fold into a pointed body and ears.
  'gothic-monsters':
    'M50 86 C42 78 34 70 28 61 L12 70 L20 52 L8 48 L31 39 L26 22 L43 33 L50 14 L57 33 L74 22 L69 39 L92 48 L80 52 L88 70 L72 61 C66 70 58 78 50 86 Z',
  // Open storybook with two broad pages and a central fold.
  'dark-tales':
    'M8 18 C23 12 38 14 50 23 L50 88 C38 78 23 77 8 84 Z ' +
    'M50 23 C62 14 77 12 92 18 L92 84 C77 77 62 78 50 88 Z',
  // Split kitsune mask with two punched eyes, crossed by one hooked signal cable.
  'yokai-nights':
    'M8 26 C20 14 37 12 50 22 L50 78 C37 88 20 86 8 74 Z ' +
    'M50 22 C63 12 80 14 92 26 L92 74 C80 86 63 88 50 78 Z ' +
    'M22 50 C22 45 24 40 27 36 C28 41 31 43 33 46 C34 51 31 56 27 58 C24 57 22 54 22 50 Z ' +
    'M68 38 L82 38 L82 52 L68 52 Z ' +
    'M48 6 L54 6 L54 16 L63 16 L63 22 L54 22 L54 58 C54 70 66 76 78 70 L88 64 L92 70 L80 78 C62 88 46 76 46 58 L46 22 L37 22 L37 16 L46 16 L46 6 Z',
  // Sealed pylon door: a tapered slab with a punched seal ring whose solid
  // core reads as the sun disc (evenodd: slab -> hole -> disc), and a punched
  // threshold band near the base echoing the blank banded registers.
  'sands-of-the-duat':
    'M28 4 L72 4 L82 96 L18 96 Z ' +
    'M33 42 A17 17 0 1 1 67 42 A17 17 0 1 1 33 42 Z ' +
    'M43 42 A7 7 0 1 1 57 42 A7 7 0 1 1 43 42 Z ' +
    'M30 76 L70 76 L70 83 L30 83 Z',
  // Seed of light (owner-picked 2026-08-30): a living-hull seed teardrop with
  // three punched motes of light rising through it — "the light that spreads".
  // Largest mote at the base (the source), smallest at the tip (spreading).
  starborne:
    'M50 6 C64 24 76 42 76 60 A26 26 0 1 1 24 60 C24 42 36 24 50 6 Z ' +
    'M44 64 A6 6 0 1 0 56 64 A6 6 0 1 0 44 64 Z ' +
    'M45.5 44 A4.5 4.5 0 1 0 54.5 44 A4.5 4.5 0 1 0 45.5 44 Z ' +
    'M47 28 A3 3 0 1 0 53 28 A3 3 0 1 0 47 28 Z',
  // The drowned bell (Drowned Deep, 2026-09-15): Dunmarrow's bell with the tide-line punched across it as one wave band, and the clapper hanging free below the lip.
  'drowned-deep':
    'M50 10 C34 10 27 34 25 60 L14 72 L86 72 L75 60 C73 34 66 10 50 10 Z ' +
    'M29 50 C34 45 39 45 44 50 C49 55 54 55 59 50 C64 45 69 45 71 50 L71 60 ' +
    'C66 55 61 55 56 60 C51 65 46 65 41 60 C36 55 31 55 29 60 Z ' +
    'M43 83 A7 7 0 1 1 57 83 A7 7 0 1 1 43 83 Z',
  // Horned skull before the sun (First Dawn, owner-picked 2026-10-01): the
  // scalloped frill doubles as the rising sun, crossed by two long brow horns
  // whose tips break its rim. Punched gaps set the horns in front of the frill;
  // round eye sockets; the face tapers to a centred beak. Mirror-symmetric.
  'first-dawn':
    'M8 62 C8 59.2 6.8 56.2 7.2 53.4 C7.6 50.5 9.7 48.2 10.5 45.6 C11.4 43 11.1 39.7 12.4 37.2 C13.6 34.7 16.3 ' +
    '33.3 17.8 31.1 C12 23 10 10 23 3 C18 14 20 21 29 20.4 C31.1 19 32.8 16.3 35.1 15.3 C37.5 14.3 40.3 15.2 ' +
    '42.7 14.7 C45.1 14.2 47.5 12.3 50 12.3 C52.5 12.3 54.9 14.2 57.3 14.7 C59.7 15.2 62.5 14.3 64.9 15.3 C67.2 ' +
    '16.3 68.9 19 71 20.4 C80 21 82 14 77 3 C90 10 88 23 82.2 31.1 C83.7 33.3 86.4 34.7 87.6 37.2 C88.9 39.7 ' +
    '88.6 43 89.5 45.6 C90.3 48.2 92.4 50.5 92.8 53.4 C93.2 56.2 92 59.2 92 62 L65 62 C65 76 58 88 50 98 ' +
    'C42 88 35 76 35 62 Z M25 23 C26 34 34 44 42 50 L45 46 C36 37 31 29 30 23 ' +
    'Z M75 23 C74 34 66 44 58 50 L55 46 C64 37 69 29 70 23 Z M36.5 60 A4.5 4.5 0 1 1 45.5 60 A4.5 4.5 0 1 1 ' +
    '36.5 60 Z M54.5 60 A4.5 4.5 0 1 1 63.5 60 A4.5 4.5 0 1 1 54.5 60 Z',
  // The fallen Mandate (Core Set II, owner-picked 2026-10-12): the Mandate's
  // jade bi disc, split top to bottom by one jagged crack. Ring with a punched
  // centre; the crack is two punched zigzags, one above and one below the
  // hole, each kept inside the ring so evenodd never re-fills.
  'core-set-2':
    'M10 54 A40 40 0 1 1 90 54 A40 40 0 1 1 10 54 Z ' +
    'M37 54 A13 13 0 1 1 63 54 A13 13 0 1 1 37 54 Z ' +
    'M44 15 L56 15 L52 25 L59 30 L55 40 L44 40 L47 30 L40 25 Z ' +
    'M46 68 L57 68 L54 78 L60 84 L56 93 L44 93 L48 84 L41 78 Z',
  // Crossed cutlasses behind a pearl (Pearls and Plunder, owner-picked
  // 2026-12-25): two blades, two hilts, the pearl and its punched highlight.
  // Each sword stops short of the pearl, so the pieces never overlap.
  'pearls-and-plunder':
    'M 32.3 39.4 L 39.4 32.3 C 32.3 19.6 23.1 11.8 2.6 9.7 C 14.6 17.5 22.4 29.5 32.3 39.4 Z ' +
    'M 67.7 39.4 L 60.6 32.3 C 67.7 19.6 76.9 11.8 97.4 9.7 C 85.4 17.5 77.6 29.5 67.7 39.4 Z ' +
    'M 55.7 72.6 L 72.6 55.7 L 77.6 60.6 L 72.3 65.9 L 82.9 76.5 L 85.4 74.0 L 91.7 80.4 L 80.4 91.7 L 74.0 85.4 L 76.5 82.9 L 65.9 72.3 L 60.6 77.6 Z ' +
    'M 27.4 55.7 L 44.3 72.6 L 39.4 77.6 L 34.1 72.3 L 23.5 82.9 L 26.0 85.4 L 19.6 91.7 L 8.3 80.4 L 14.6 74.0 L 17.1 76.5 L 27.7 65.9 L 22.4 60.6 Z ' +
    'M35 50 A15 15 0 1 1 65 50 A15 15 0 1 1 35 50 Z ' +
    'M40.1 50 A9.9 9.9 0 0 1 50 40.1 L50 44.3 A5.7 5.7 0 0 0 44.3 50 Z',
  // Butterfly winding key (The Brass Court, owner-picked 2026-12-26): the key
  // every Wind-Up and clockwork woman in the set wears on her back. Two equal
  // wings, each with one punched hole, on one straight shaft.
  'brass-court':
    'M50 24 C44 10 32 4 20 6 C8 8 3 19 5 30 C7 43 19 50 31 47 C38 45 42 43 43 44 L43 82 L38 82 L38 95 ' +
    'L62 95 L62 82 L57 82 L57 44 C58 43 62 45 69 47 C81 50 93 43 95 30 C97 19 92 8 80 6 C68 4 56 10 50 24 Z ' +
    'M14.5 27 A9.5 9.5 0 1 1 33.5 27 A9.5 9.5 0 1 1 14.5 27 Z ' +
    'M66.5 27 A9.5 9.5 0 1 1 85.5 27 A9.5 9.5 0 1 1 66.5 27 Z',
  // Palace roof split by the crack in the sky (The Broken Sky, owner-picked
  // 2026-12-30): two halves of one roof with upturned corners, then three
  // columns and a step. The halves stop short of each other and of the columns.
  'broken-sky':
    'M44 8 L46.8 8 L41.5 18 L52.5 31 L39.5 44 L45 56 L12 56 L4 49 L1 36 L12 41 L23 38 L34 29 L42 16 Z ' +
    'M55.2 8 L56 8 L58 16 L66 29 L77 38 L88 41 L99 36 L96 49 L88 56 L53.5 56 L48.5 44 L61.5 31 L50.5 18 Z ' +
    'M17 62 L29 62 L29 86 L17 86 Z ' +
    'M41 62 L59 62 L59 86 L41 86 Z ' +
    'M71 62 L83 62 L83 86 L71 86 Z ' +
    'M8 90 L92 90 L92 99 L8 99 Z',
};
