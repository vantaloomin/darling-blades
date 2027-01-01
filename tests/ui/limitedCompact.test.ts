import { describe, expect, it } from 'vitest';
import { COMPACT } from '../../src/ui/compactLayout';
import { draftHubLayout, draftRecordColumns, LIMITED_COMPACT } from '../../src/ui/limitedCompact';
import { limitedBuilderLayout, limitedLandsLayout, limitedTileGrid } from '../../src/ui/limitedBuilderCompact';
import { draftColumn, draftPackGrid, draftPicksGrid, LIMITED_DRAFT_COMPACT, limitedDraftLayout } from '../../src/ui/limitedDraftCompact';
import { desktopCompactMetrics } from '../../src/platform/compactScenes';
import { resolveScreenMetrics } from '../../src/platform/screenMetrics';
import { ANDROID_BARS_FIXTURE, SCREEN_FIXTURES, SHORT_SCREEN_FIXTURE } from '../../src/platform/screenFixtures';
import { GAP_FLOORS, type Rect } from '../../src/ui/layout';

const landscape = [
  ...SCREEN_FIXTURES.filter((f) => f.viewportWidth > f.viewportHeight).map((f) => ({ name: f.name, content: resolveScreenMetrics(f).content })),
  { name: 'desktop', content: desktopCompactMetrics().content },
];

/** Phones with their browser's bars showing, for the pages that hold up there. */
const withBars = [
  ...landscape,
  ...[SHORT_SCREEN_FIXTURE, ANDROID_BARS_FIXTURE].map((f) => ({ name: f.name, content: resolveScreenMetrics(f).content })),
];

const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width - 1e-6 && b.x < a.x + a.width - 1e-6 && a.y < b.y + b.height - 1e-6 && b.y < a.y + a.height - 1e-6;
const inside = (r: Rect, box: Rect): boolean =>
  r.x >= box.x - 1e-6 && r.y >= box.y - 1e-6 && r.x + r.width <= box.x + box.width + 1e-6 && r.y + r.height <= box.y + box.height + 1e-6;

describe('the compact Limited screens (mocks S-Limited-Hub, S-Limited-Builder)', () => {
  it('keeps the Draft page’s tiles, records and column apart, and the tiles tall enough for their words', () => {
    // A tile's tag, name and three facts, and the records strip, at the standard and the largest text.
    for (const [words, strip] of [[138, { titled: 102, bare: 44 }], [176, { titled: 122, bare: 54 }]] as const) {
      for (const { name, content } of withBars) {
        for (const records of [null, strip]) {
          const l = draftHubLayout(content, words, records);
          const [free, premium] = l.tiles;
          const at = `${name}, ${words}px words, ${records ? 'records' : 'no records'}`;
          expect(free.width, at).toBe(premium.width);
          for (const tile of l.tiles) {
            expect(inside(tile, l.shell.main), at).toBe(true);
            expect(tile.height, at).toBeGreaterThanOrEqual(words);
            expect(overlap(tile, l.column), at).toBe(false);
            if (l.records) expect(l.records.y - (tile.y + tile.height), at).toBeGreaterThanOrEqual(COMPACT.gap);
          }
          expect(premium.x - (free.x + free.width), at).toBeGreaterThanOrEqual(COMPACT.gap);
          if (l.records) expect(inside(l.records, l.shell.main), at).toBe(true);
          expect(inside(l.retire, l.column) && inside(l.foot, l.column), at).toBe(true);
          expect(l.foot.y - (l.retire.y + l.retire.height), at).toBeGreaterThanOrEqual(GAP_FLOORS.destructive);
        }
      }
    }
  });

  it('drops the records’ heading, then the records, only where they would squeeze the tiles', () => {
    const strip = { titled: 102, bare: 44 };
    for (const { name, content } of withBars) {
      const l = draftHubLayout(content, 138, strip);
      const shows = l.recordsTitled ? 'headed' : l.records ? 'a bare row' : 'none';
      expect(shows, name).toBe(name === 'phone-android-bars' ? 'none' : name === 'phone-safari' ? 'a bare row' : 'headed');
    }
  });

  it('gives each finished draft room for its words, at most four to a row', () => {
    for (const width of [150, 360, 500, 720, 1400]) {
      for (const minW of [130, 175]) {
        const { columns, w } = draftRecordColumns(width, minW);
        expect(columns).toBeLessThanOrEqual(LIMITED_COMPACT.recordMaxColumns);
        if (columns > 1) expect(w).toBeGreaterThanOrEqual(minW);
        expect(columns * w + (columns - 1) * COMPACT.gap).toBeCloseTo(width);
      }
    }
  });

  it('lays the builder’s tiles at least six across a phone, inside the grid, with the column clear', () => {
    for (const { name, content } of landscape) {
      const l = limitedBuilderLayout(content);
      const grid = limitedTileGrid(l.grid, 45, l.k);
      expect(grid.columns, name).toBeGreaterThanOrEqual(name === 'desktop' ? 6 : 5);
      for (const c of grid.cells) expect(c.x >= l.grid.x && c.x + c.width <= l.grid.x + l.grid.width - 6, name).toBe(true);
      for (const [a, b] of [[l.grid, l.details], [l.tabs, l.details], [l.clearDeck, l.lands], [l.details, l.auto]] as const) {
        expect(overlap(a, b), name).toBe(false);
      }
      expect(l.start.x - (l.auto.x + l.auto.width), name).toBeGreaterThanOrEqual(GAP_FLOORS.destructive);
    }
    const phone = landscape.find((l) => l.name === 'phone-island')!.content;
    const l = limitedBuilderLayout(phone);
    expect(limitedTileGrid(l.grid, 45, l.k).columns).toBe(6);
  });

  it('fits the land picker inside every landscape screen, its buttons apart and at the touch floor', () => {
    // The head and count heights at the standard and the largest text.
    for (const [headH, countH] of [[54, 28], [72, 36]]) {
      for (const { name, content } of landscape) {
        const l = limitedLandsLayout(content, 5, headH, countH);
        const buttons = [l.duals, l.suggest, l.done, ...l.columns.flatMap((c) => [c.add, c.remove])];
        expect(inside(l.panel, content), `${name} panel`).toBe(true);
        for (const [i, a] of buttons.entries()) {
          expect(inside(a, l.panel), name).toBe(true);
          expect(Math.min(a.width, a.height), name).toBeGreaterThanOrEqual(COMPACT.touch);
          for (const b of buttons.slice(i + 1)) expect(overlap(a, b), name).toBe(false);
        }
        for (const c of l.columns) expect(overlap(c.count, c.add) || overlap(c.count, c.remove) || overlap(c.head, c.add) || overlap(c.head, l.title), name).toBe(false);
      }
    }
  });

  it('fits a draft pack’s two rows under the seats on the reference phone, the column clear', () => {
    for (const { name, content } of landscape) {
      const l = limitedDraftLayout(content, 16, 22);
      for (const [a, b] of [[l.seats, l.packHeading], [l.packHeading, l.grid], [l.grid, l.picks], [l.seats, l.picks], [l.picks, l.foot]] as const) {
        expect(overlap(a, b), name).toBe(false);
      }
      // Seats sit inside the pane, far enough apart for their portraits.
      expect(l.seatXs[1] - l.seatXs[0], name).toBeGreaterThan(l.seatD);
      expect(l.seatXs[0] - l.seatD / 2 >= l.seats.x && l.seatXs[7] + l.seatD / 2 <= l.seats.x + l.seats.width, name).toBe(true);
      expect(l.sheet.x + l.sheet.width, name).toBeLessThanOrEqual(l.picks.x);
    }
    const l = limitedDraftLayout(landscape.find((x) => x.name === 'phone-island')!.content, 16, 22);
    const grid = draftPackGrid(l.grid, 15, l.k);
    expect(grid.columns).toBe(6);
    expect(grid.cells[6].y + grid.cells[6].height).toBeLessThanOrEqual(l.grid.height);
  });

  it('shows a whole pack at once on the desktop, and never a tile under the phone’s floor', () => {
    const D = LIMITED_DRAFT_COMPACT;
    for (const { name, content } of landscape) {
      const l = limitedDraftLayout(content, 16, 22);
      for (let count = 1; count <= 15; count++) {
        const grid = draftPackGrid(l.grid, count, l.k);
        if (name === 'desktop') expect(grid.contentH, `${count} cards`).toBeLessThanOrEqual(l.grid.height);
        for (const c of grid.cells) {
          expect(c.width, name).toBeGreaterThanOrEqual(D.tileMinW);
          expect(c.x >= l.grid.x && c.x + c.width <= l.grid.x + l.grid.width, name).toBe(true);
        }
      }
    }
  });

  it('shares the draft column between whole rows of picks and the reader, or gives the picks all of it', () => {
    const readerMin = 180;
    for (const height of [70, 120, 200, 270, 340, 420]) {
      const area = { x: 10, y: 20, width: 230, height };
      for (const count of [0, 1, 13, 44]) {
        const { list, reader } = draftColumn(area, count, readerMin);
        const at = `${height} px, ${count} picks`;
        expect(inside(list, area), at).toBe(true);
        const row = draftPicksGrid(area, count);
        // A row is either wholly in view or wholly scrolled away.
        for (const c of row.cells) expect(c.y + c.height <= list.height || c.y >= list.height, at).toBe(true);
        if (reader) {
          expect(inside(reader, area) && !overlap(list, reader), at).toBe(true);
          expect(reader.height, at).toBeGreaterThanOrEqual(readerMin);
        }
        // The reader never squeezes a long list under two rows.
        if (count > 12) expect(list.height, at).toBeGreaterThanOrEqual(row.cells[6].y + (height >= 72 ? row.cells[6].height : 0));
      }
    }
  });
});
