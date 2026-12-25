import { describe, expect, it } from 'vitest';
import { desktopCompactMetrics } from '../../src/platform/compactScenes';
import { ANDROID_BARS_FIXTURE, SCREEN_FIXTURES, SHORT_SCREEN_FIXTURE } from '../../src/platform/screenFixtures';
import { resolveScreenMetrics } from '../../src/platform/screenMetrics';
import { STORY_EVENTS, STORY_SCENES } from '../../src/data/story/script';
import { storySceneById } from '../../src/meta/story/storyEvents';
import { generateStoryMap } from '../../src/meta/story/storyMap';
import { storyActByNumber } from '../../src/meta/story/storyState';
import { COMPACT } from '../../src/ui/compactLayout';
import { GAP_FLOORS, inactiveGap, type Rect } from '../../src/ui/layout';
import { resolveType, TEXT_SCALES } from '../../src/ui/accessibility';
import { STOP_LABEL_GAP, STORY_CHOICE_STEPS, STORY_COMPACT, storyBandLayout, storyBandWidths, storyCardRow, storyEndingLayout, storyFaceRow, storyMapColumn, storyMapPlan, storyScreenLayout, storyTiles, type StoryBandLayout } from '../../src/ui/storyCompact';
import { MOVE_ON_LABEL } from '../../src/ui/storyDialogue';

const landscape = [
  ...SCREEN_FIXTURES.filter((f) => f.viewportWidth > f.viewportHeight).map((f) => ({ name: f.name, content: resolveScreenMetrics(f).content })),
  { name: 'desktop', content: desktopCompactMetrics().content },
];

const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width - 1e-6 && b.x < a.x + a.width - 1e-6 && a.y < b.y + b.height - 1e-6 && b.y < a.y + a.height - 1e-6;
const inside = (r: Rect, box: Rect): boolean =>
  r.x >= box.x - 1e-6 && r.y >= box.y - 1e-6 && r.x + r.width <= box.x + box.width + 1e-6 && r.y + r.height <= box.y + box.height + 1e-6;

describe('the compact Story screens (frames N-31 to N-37)', () => {
  it('keeps three heroines or boons and an offered card row inside the main pane, the column clear', () => {
    for (const { name, content } of landscape) {
      const l = storyScreenLayout(content);
      const main = l.shell.main;
      const tiles = storyTiles(main, 3);
      for (const t of tiles) expect(inside(t, main), name).toBe(true);
      expect(overlap(tiles[0], tiles[1]) || overlap(tiles[1], tiles[2]), name).toBe(false);
      const row = storyCardRow(main, 3, l.k, true);
      for (const [i, t] of row.tiles.entries()) {
        expect(inside(t, main) && inside(row.captions[i], main), name).toBe(true);
        expect(t.width, name).toBeGreaterThanOrEqual(72);
      }
      expect(overlap(main, l.column.body) || overlap(l.column.body, l.column.foot) || overlap(l.column.secondary, l.column.primary), name).toBe(false);
    }
  });

  it('lays the act’s floors left to right inside the map pane, no two stops’ hit squares touching', () => {
    const act = storyActByNumber(1)!;
    for (const seed of [1, 7, 42]) {
      const map = generateStoryMap(act, seed);
      for (const { name, content } of landscape) {
        const l = storyScreenLayout(content);
        const labelH = Math.ceil(resolveType(Math.max(...TEXT_SCALES), 'compact').caption * 1.25);
        const plan = storyMapPlan(l.shell.main, map.floors, l.k, labelH);
        const hits = map.floors.flat().map((n) => {
          const s = plan.stops.get(n.id)!;
          return { floor: n.floor, x: s.x, medallion: { x: s.x - s.d / 2, y: s.y - s.d / 2, width: s.d, height: s.d }, rect: { x: s.x - plan.hit / 2, y: s.y - plan.hit / 2, width: plan.hit, height: plan.hit } };
        });
        for (const h of hits) expect(inside(h.medallion, l.shell.main), name).toBe(true);
        // You over the current stop and Next under an open one stay in the pane, at the largest text too.
        const wordH = STOP_LABEL_GAP + labelH;
        for (const { medallion: m } of hits) expect(inside({ x: m.x, y: m.y - wordH, width: m.width, height: m.height + 2 * wordH }, l.shell.main), `${name} seed ${seed}`).toBe(true);
        for (const a of hits) for (const b of hits) if (a !== b) expect(overlap(a.rect, b.rect), `${name} seed ${seed}`).toBe(false);
        for (const a of hits) for (const b of hits) if (a.floor < b.floor) expect(a.x, name).toBeLessThan(b.x);
      }
    }
  });

  it('keeps Abandon run a destructive gap clear of every other map button, and leaves the stop in view room for its words', () => {
    for (const { name, content } of landscape) {
      const col = storyScreenLayout(content).column;
      const { body, abandon, viewDeck, mapKey } = storyMapColumn(col);
      for (const other of [viewDeck, mapKey, col.foot]) {
        const gap = inactiveGap(abandon, other);
        expect(!gap.intersects && gap.gap >= GAP_FLOORS.destructive, name).toBe(true);
      }
      const all = [body, abandon, viewDeck, mapKey, col.foot];
      for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(overlap(a, b), name).toBe(false);
      // An eyebrow, the stop's name and two lines about it, at standard text.
      expect(body.height, name).toBeGreaterThanOrEqual(90);
    }
  });
});

/** Every landscape stage the band and the endings meet, short ones with browser bars included. */
const stages = [
  ...[...SCREEN_FIXTURES.filter((f) => f.viewportWidth > f.viewportHeight), SHORT_SCREEN_FIXTURE, ANDROID_BARS_FIXTURE].map((f) => ({ name: f.name, desktop: false, metrics: resolveScreenMetrics(f) })),
  { name: 'desktop', desktop: true, metrics: desktopCompactMetrics() },
].map(({ metrics, ...rest }) => ({ ...rest, content: metrics.content, stage: metrics.design }));
const cells = stages.flatMap((s) => TEXT_SCALES.map((scale) => ({ ...s, where: `${s.name} at ${scale}`, type: resolveType(scale, 'compact') })));

/** Text height at a generous 0.6 em a character, as the Story dialogue tests measure it. */
const wrapped = (copy: string, size: number, width: number, line = 1.25): number =>
  Math.ceil(copy.length / Math.max(1, Math.floor(width / (size * 0.6)))) * Math.ceil(size * line);
const stageRect = (s: { width: number; height: number }): Rect => ({ x: 0, y: 0, ...s });
const expectApart = (rects: readonly (readonly [string, Rect])[], where: string): void => {
  for (const [i, [a, ra]] of rects.entries()) for (const [b, rb] of rects.slice(i + 1)) expect(overlap(ra, rb), `${where}: ${a} over ${b}`).toBe(false);
};
/** How far down a story portrait the lowest chin comes. */
const FACE_FOOT = 0.45;

describe('a Story scene’s band (frame N-34)', () => {
  const expectBand = (l: StoryBandLayout, cell: (typeof cells)[number], where: string): void => {
    const parts: [string, Rect][] = [['words', l.words], ...l.rows.map((r, i): [string, Rect] => [`choice ${i + 1}`, r]), ['the other controls', l.over], ['the gold action', l.primary]];
    expectApart(parts.filter(([, r]) => r.height > 0), where);
    for (const [part, r] of parts) expect(inside(r, cell.content) && inside(r, l.band), `${where}: ${part}`).toBe(true);
    expect(inside(l.band, stageRect(cell.stage)), where).toBe(true);
    if (l.portrait) {
      expect(inside(l.portrait, stageRect(cell.stage)), where).toBe(true);
      expect(l.portrait.y + l.portrait.height * FACE_FOOT, `${where}: her face`).toBeLessThanOrEqual(l.plate.y);
    }
  };
  const lineSize = (cell: (typeof cells)[number]): number => cell.type.body * (cell.desktop ? 1.45 : 1.15);
  const plateH = (cell: (typeof cells)[number]): number => cell.type.h2 * 1.4 + 8;

  it('holds every scene’s longest line under the painting, clear of Continue and the speaker’s face', () => {
    for (const cell of cells) {
      const width = storyBandWidths(cell.content, cell.desktop, 0).words;
      for (const scene of STORY_SCENES) {
        const where = `${cell.where}: ${scene.id}`;
        const l = storyBandLayout(cell.content, cell.stage, {
          desktop: cell.desktop,
          nameH: plateH(cell),
          wordsH: Math.max(...scene.lines.map((line) => wrapped(line.text, lineSize(cell), width, 1.55))),
          rowHs: [],
          overH: cell.type.body * 1.25,
        });
        expectBand(l, cell, where);
        expect(l.fits, where).toBe(true);
      }
    }
  });

  it('fits an event’s choices, all refused with their reasons and Move on under them, by the last of its steps', () => {
    // Above 100% on the 256 px stage the estimate runs a line over what the font sets; the rendered probe covers it.
    for (const cell of cells.filter((c) => c.name !== ANDROID_BARS_FIXTURE.name || c.type.body === resolveType(1, 'compact').body)) {
      for (const event of STORY_EVENTS) {
        const where = `${cell.where}: ${event.id}`;
        const line = storySceneById(event.id)!.lines.at(-1)!;
        const labels = [...event.choices.map((c) => c.label), MOVE_ON_LABEL];
        const width = storyBandWidths(cell.content, cell.desktop, labels.length);
        const plans = STORY_CHOICE_STEPS.map((step) => {
          const size = step.small ? cell.type.label : cell.desktop ? cell.type.body * 1.15 : cell.type.body;
          return storyBandLayout(cell.content, cell.stage, {
            desktop: cell.desktop,
            nameH: step.line ? plateH(cell) : 0,
            wordsH: step.line ? wrapped(line.text, lineSize(cell), width.words, 1.55) : 0,
            rowHs: labels.map((label, i) => Math.max(COMPACT.touch, wrapped(label, size, width.row - 24) + (i < 2 ? 2 + cell.type.label * 1.25 : 0) + 2 * step.padY)),
            overH: COMPACT.touch,
          });
        });
        const l = plans.find((p) => p.fits);
        expect(l, where).toBeDefined();
        expectBand(l!, cell, where);
      }
    }
  });
});

describe('offered cards as full faces on desktop', () => {
  it('sets three to five faces in one row with their heading and prices, inside the pane and apart, three of them large enough to read', () => {
    const { shell } = storyScreenLayout(desktopCompactMetrics().content);
    const aspect = 1.4;
    for (const scale of TEXT_SCALES) {
      const headH = resolveType(scale, 'compact').h2 * 1.3;
      for (const captions of [false, true]) {
        for (const count of [3, 4, 5]) {
          const where = `${count} faces at ${scale}, prices ${captions}`;
          const row = storyFaceRow(shell.main, count, aspect, headH, captions);
          const heading = { x: shell.main.x, y: row.headY, width: shell.main.width, height: headH };
          const parts: [string, Rect][] = [['heading', heading], ...row.cards.map((r, i): [string, Rect] => [`card ${i}`, r]), ...(captions ? row.captions.map((r, i): [string, Rect] => [`price ${i}`, r]) : [])];
          expectApart(parts, where);
          for (const [part, r] of parts) expect(inside(r, shell.main), `${where}: ${part}`).toBe(true);
          for (const c of row.cards) expect(c.height / c.width, where).toBeCloseTo(aspect, 1);
          if (count === 3) expect(row.cards[0].width, where).toBeGreaterThanOrEqual(200);
        }
      }
    }
  });
});

describe('how a run ends: one screen for a cleared act or loop, a defeat and an abandoned run', () => {
  it('keeps the title, the kept card, the numbers and the column apart and inside the frame, and both faces clear of the card', () => {
    for (const cell of cells) {
      for (const cardAspect of [null, cell.desktop ? 1.4 : STORY_COMPACT.tileAspect]) {
        for (const rival of ['figure', 'framed', null] as const) {
          const where = `${cell.where}, ${rival} rival, ${cardAspect ? 'a' : 'no'} kept card`;
          const { type } = cell;
          const l = storyEndingLayout(cell.content, cell.stage, {
            cardAspect,
            rival,
            titleH: type.displayXL * 1.3 + type.body * 1.15 * 1.3,
            captionH: type.label * 1.25 + 8,
            statH: type.h1 * 1.3 + 2 * type.label * 1.25 + 4,
            stats: 3,
          });
          const back = { x: cell.content.x, y: cell.content.y, width: COMPACT.touch, height: COMPACT.touch };
          const parts: [string, Rect][] = [
            ['Back', back], ['the title', l.title], ...(l.card ? [['the kept card', l.card] as [string, Rect]] : []), ['its line', l.caption],
            ...l.stats.map((r, i): [string, Rect] => [`number ${i + 1}`, r]), ['the notes', l.column.body], ['the last action', l.column.foot],
          ];
          expectApart(parts, where);
          for (const [part, r] of parts) expect(inside(r, cell.content), `${where}: ${part}`).toBe(true);
          // Only the shortest stage has no room for the card.
          if (cardAspect && cell.name !== ANDROID_BARS_FIXTURE.name) expect(l.card, where).not.toBeNull();
          if (l.card) {
            expect(l.card.width, where).toBeGreaterThanOrEqual(STORY_COMPACT.tileMinW);
            // A face spans the middle of a portrait: 0.345 to 0.7 across.
            expect(l.heroine.x + l.heroine.width * 0.7, `${where}: the heroine's face`).toBeLessThanOrEqual(l.card.x);
            if (rival === 'figure') expect(l.rival!.x + l.rival!.width * 0.345, `${where}: the rival's face`).toBeGreaterThanOrEqual(l.card.x + l.card.width);
          }
          if (rival === 'framed') {
            expectApart([['the framed rival', l.rival!], ['the title', l.title], ...l.stats.map((r): [string, Rect] => ['a number', r]), ['the notes', l.column.body]], where);
          }
        }
      }
    }
  });
});
