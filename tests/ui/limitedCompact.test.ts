import { describe, expect, it } from 'vitest';
import { COMPACT } from '../../src/ui/compactLayout';
import { limitedHubLayout } from '../../src/ui/limitedCompact';
import { limitedBuilderLayout, limitedTileGrid } from '../../src/ui/limitedBuilderCompact';
import { draftColumn, draftPackGrid, draftPicksGrid, LIMITED_DRAFT_COMPACT, limitedDraftLayout } from '../../src/ui/limitedDraftCompact';
import { desktopCompactMetrics } from '../../src/platform/compactScenes';
import { resolveScreenMetrics } from '../../src/platform/screenMetrics';
import { SCREEN_FIXTURES } from '../../src/platform/screenFixtures';
import { GAP_FLOORS, type Rect } from '../../src/ui/layout';

const landscape = [
  ...SCREEN_FIXTURES.filter((f) => f.viewportWidth > f.viewportHeight).map((f) => ({ name: f.name, content: resolveScreenMetrics(f).content })),
  { name: 'desktop', content: desktopCompactMetrics().content },
];

const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width - 1e-6 && b.x < a.x + a.width - 1e-6 && a.y < b.y + b.height - 1e-6 && b.y < a.y + a.height - 1e-6;
const inside = (r: Rect, box: Rect): boolean =>
  r.x >= box.x - 1e-6 && r.y >= box.y - 1e-6 && r.x + r.width <= box.x + box.width + 1e-6 && r.y + r.height <= box.y + box.height + 1e-6;

describe('the compact Limited screens (mocks S-Limited-Hub, S-Limited-Builder)', () => {
  it('keeps the hub’s records in view under a run panel with a portrait, on every landscape screen', () => {
    for (const { name, content } of landscape) {
      const l = limitedHubLayout(content, 32, 96, true);
      for (const [a, b] of [[l.intro, l.run], [l.run, l.records], [l.run, l.column], [l.records, l.column]] as const) {
        expect(overlap(a, b), name).toBe(false);
      }
      expect(inside(l.portrait!, l.run) && inside(l.runText, l.run), name).toBe(true);
      expect(overlap(l.portrait!, l.runText), name).toBe(false);
      // The run panel takes at most half of what the rules leave, so the records keep the other half.
      expect(l.records.height, name).toBeGreaterThanOrEqual(l.run.height - COMPACT.gap);
      expect(inside(l.retire, l.column) && inside(l.foot, l.column), name).toBe(true);
      expect(l.foot.y - (l.retire.y + l.retire.height), name).toBeGreaterThanOrEqual(GAP_FLOORS.destructive);
    }
  });

  it('lays the builder’s tiles at least six across a phone, inside the grid, with the column clear', () => {
    for (const { name, content } of landscape) {
      const l = limitedBuilderLayout(content);
      const grid = limitedTileGrid(l.grid, 45, l.k);
      expect(grid.columns, name).toBeGreaterThanOrEqual(name === 'desktop' ? 6 : 5);
      for (const c of grid.cells) expect(c.x >= l.grid.x && c.x + c.width <= l.grid.x + l.grid.width - 6, name).toBe(true);
      for (const [a, b] of [[l.grid, l.details], [l.tabs, l.details], [l.clearDeck, l.removeDuals], [l.details, l.auto]] as const) {
        expect(overlap(a, b), name).toBe(false);
      }
      expect(l.start.x - (l.auto.x + l.auto.width), name).toBeGreaterThanOrEqual(GAP_FLOORS.destructive);
    }
    const phone = landscape.find((l) => l.name === 'phone-island')!.content;
    const l = limitedBuilderLayout(phone);
    expect(limitedTileGrid(l.grid, 45, l.k).columns).toBe(6);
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
