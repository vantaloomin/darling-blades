import { describe, expect, it } from 'vitest';
import { desktopCompactMetrics } from '../../src/platform/compactScenes';
import { SCREEN_FIXTURES } from '../../src/platform/screenFixtures';
import { resolveScreenMetrics } from '../../src/platform/screenMetrics';
import { generateStoryMap } from '../../src/meta/story/storyMap';
import { storyActByNumber } from '../../src/meta/story/storyState';
import { GAP_FLOORS, inactiveGap, type Rect } from '../../src/ui/layout';
import { resolveType, TEXT_SCALES } from '../../src/ui/accessibility';
import { STOP_LABEL_GAP, storyCardRow, storyFaceRow, storyMapColumn, storyMapPlan, storySceneLayout, storyScreenLayout, storyTiles } from '../../src/ui/storyCompact';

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

  it('puts a line’s portrait, text, hint and Continue side by side without overlap', () => {
    for (const { name, content } of landscape) {
      const s = storySceneLayout(content, true, false, 18);
      expect(overlap(s.portrait!, s.text) || overlap(s.text, s.column.foot) || overlap(s.hint, s.column.foot), name).toBe(false);
      const c = storySceneLayout(content, true, true, 18);
      expect(overlap(c.text, c.column.body) || overlap(c.portrait!, c.text), name).toBe(false);
    }
  });
});

const expectApart = (rects: readonly (readonly [string, Rect])[], where: string): void => {
  for (const [i, [a, ra]] of rects.entries()) for (const [b, rb] of rects.slice(i + 1)) expect(overlap(ra, rb), `${where}: ${a} over ${b}`).toBe(false);
};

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
