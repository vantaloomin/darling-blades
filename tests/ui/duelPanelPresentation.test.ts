import { describe, expect, it } from 'vitest';
import { coachInfoLayout, dutyPanelPages, historyPanelPages, historyReadingOrder, stackPanelPage, zonePanelHeaderFindings, zonePanelLayout, type ZonePanelInput } from '../../src/ui/duelPanelPresentation';
import { CARD_FACE_H } from '../../src/config/cardFaceGeometry';
import { theme } from '../../src/ui/theme';
import { forEachA11yCell } from './a11yCells';

describe('Duel panel reading tracks', () => {
  /** A zone's window as the modal measures it: `kind` is what its busiest card carries. */
  const zoneInput = (count: number, kind: 'plain' | 'action' | 'whispers'): ZonePanelInput => ({
    count,
    titleHeight: theme.type.h1 + 6, subtitleHeight: theme.type.label + 4, headerWidth: 420,
    badgeHeight: theme.type.micro + 8,
    deadlineHeight: kind === 'whispers' ? (theme.type.micro + 4) * 2 : 0,
    actionCount: kind === 'plain' ? 0 : kind === 'action' ? 1 : 3,
    actionHeight: Math.max(28, theme.type.micro + 16), actionWidth: kind === 'plain' ? 0 : 130,
  });

  it('keeps every part of the zone window inside its panel, and the panel inside the title-safe frame', () => {
    const { safeTop, safeBottom, safeWidth } = theme.design;
    forEachA11yCell(({ name }) => {
      for (const kind of ['plain', 'action', 'whispers'] as const) for (const count of [0, 1, 4, 9, 14, 40]) {
        const input = zoneInput(count, kind), layout = zonePanelLayout(input);
        const where = `${name} ${kind} ${count}`;
        const bottom = layout.top + layout.height;
        expect(layout.top, where).toBeGreaterThanOrEqual(safeTop);
        expect(bottom, where).toBeLessThanOrEqual(safeBottom);
        expect(layout.width, where).toBeLessThanOrEqual(safeWidth);
        expect(layout.subtitleY - input.subtitleHeight / 2 - (layout.titleY + input.titleHeight / 2), where).toBeGreaterThanOrEqual(4);
        if (count === 0) continue;
        // The badge straddles the card's top edge.
        const gridTop = layout.firstY - CARD_FACE_H * layout.scale / 2 - input.badgeHeight / 2;
        expect(gridTop - (layout.subtitleY + input.subtitleHeight / 2), where).toBeGreaterThanOrEqual(4);
        const last = layout.firstY + (layout.rows - 1) * layout.pitch
          + (input.actionCount > 0 ? layout.actionOffset + (input.actionCount - 1) * layout.actionGap + input.actionHeight / 2 : CARD_FACE_H * layout.scale / 2);
        const paged = count > layout.pageSize;
        expect(last, where).toBeLessThanOrEqual(paged ? layout.pagerY - 22 : bottom);
        expect(layout.columns * layout.columnPitch, where).toBeLessThanOrEqual(layout.width);
        if (input.actionCount > 1) expect(layout.actionGap, where).toBeGreaterThanOrEqual(44);
      }
    });
  });

  it('shows a small zone at the largest card size, and never smaller cards than a paged one', () => {
    const small = zonePanelLayout(zoneInput(3, 'plain'));
    expect(small.pageSize).toBeGreaterThanOrEqual(3);
    for (const count of [6, 12, 14, 40]) expect(zonePanelLayout(zoneInput(count, 'plain')).scale, `${count}`).toBeLessThanOrEqual(small.scale);
    expect(small.width).toBeLessThan(zonePanelLayout(zoneInput(12, 'plain')).width);
  });

  it('reports subtitle clearance failures against rendered titles, image thumbs and raised badges', () => {
    const title = { y: 20, height: 30 }, subtitle = { y: 54, height: 18 };
    const thumb = { y: 76, height: 100 };
    expect(zonePanelHeaderFindings(title, subtitle, [thumb])).toEqual([]);
    expect(zonePanelHeaderFindings(title, { ...subtitle, y: 53 }, [thumb])).toEqual(['title']);
    expect(zonePanelHeaderFindings(title, subtitle, [{ ...thumb, y: 75 }])).toEqual(['grid']);
    expect(zonePanelHeaderFindings(title, subtitle, [thumb, { y: 70, height: 20 }])).toEqual(['grid']);
  });

  it('keeps each whole Duty readable and puts overflow options on reachable pages', () => {
    forEachA11yCell(() => {
      const heights = [40, 70, 150, 250, 90];
      const layout = dutyPanelPages(heights, theme.type.h1 * 2, theme.type.body + 4);
      expect(layout.pages.flat().map(row => row.index)).toEqual([0, 1, 2, 3, 4]);
      for (const rows of layout.pages) for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        expect(row.height).toBeGreaterThanOrEqual(heights[row.index] + 28);
        expect(row.top).toBeGreaterThanOrEqual(layout.hintY + (theme.type.body + 4) / 2 + 12);
        expect(row.top + row.height).toBeLessThanOrEqual(layout.bottom);
        if (i) expect(row.top).toBeGreaterThanOrEqual(rows[i - 1].top + rows[i - 1].height + 8);
      }
      const release = dutyPanelPages([40, 60, 76], 32, 20);
      expect(release.pages.map(rows => rows.length)).toEqual([3]);
      expect(release.pages[0].map(row => row.top)).toEqual([210, 322, 434]);
    });
  });

  it('keeps the coach footer outside the reading viewport at every text size', () => {
    forEachA11yCell(() => {
      for (const lines of [1, 4, 12, 40]) {
        const line = theme.type.h2 + 6;
        const hint = theme.type.label + 2;
        const layout = coachInfoLayout(line * lines, line, hint);
        expect(layout.top).toBeGreaterThanOrEqual(theme.design.safeTop);
        expect(layout.top + layout.height).toBeLessThanOrEqual(theme.design.safeBottom);
        expect(layout.bodyTop + layout.bodyViewportHeight + 16).toBeLessThanOrEqual(layout.hintY - hint / 2);
        expect(layout.bodyViewportHeight % line).toBe(0);
      }
    });
  });

  it('preserves complete history entries and their release gap across pages', () => {
    forEachA11yCell(() => {
      const heights = Array.from({ length: 14 }, (_, index) => (index % 3 + 1) * (theme.type.caption + 4));
      const pages = historyPanelPages(heights, 106, 620);
      expect(pages.flat().map(row => row.index)).toEqual(Array.from({ length: 14 }, (_, index) => index));
      for (const page of pages) for (let i = 0; i < page.length; i++) {
        const row = page[i];
        expect(row.y).toBeGreaterThanOrEqual(106);
        expect(row.y + heights[row.index]).toBeLessThanOrEqual(620);
        if (i) expect(row.y - page[i - 1].y - heights[page[i - 1].index]).toBe(6);
      }
    });
  });

  it('lists the log newest turn first with each heading over its lines, never alone at the foot of a page', () => {
    // As logged: newest first, so a turn's heading arrives under its own lines.
    const logged: { id: string; heading?: boolean }[] = [
      ...['4c', '4b', '4a'].map(id => ({ id })), { id: 'T4', heading: true },
      { id: '3a' }, { id: 'T3', heading: true }, { id: 'T2', heading: true }, { id: 'opening' },
    ];
    const listed = historyReadingOrder(logged);
    expect(listed.map(entry => entry.id)).toEqual(['T4', '4c', '4b', '4a', 'T3', '3a', 'T2', 'opening']);
    const heights = listed.map(() => 20);
    for (let bottom = 130; bottom <= 300; bottom += 7) {
      const pages = historyPanelPages(heights, 60, bottom, index => listed[index].heading === true);
      expect(pages.flat().map(row => row.index)).toEqual(listed.map((_, index) => index));
      for (const page of pages) expect(listed[page[page.length - 1].index].heading, `bottom ${bottom}`).not.toBe(true);
    }
  });

  it('keeps deep stack pages inside the frame without shrinking cards or losing stack order', () => {
    forEachA11yCell(() => {
      for (const count of [1, 6, 12, 40]) {
        const indices: number[] = [];
        const first = stackPanelPage(count, 0, 400, 96, 8);
        for (let page = 0; page < first.pageCount; page++) {
          const layout = stackPanelPage(count, page, 400, 96, 8);
          expect(400 - layout.width / 2 - 28).toBeGreaterThanOrEqual(64);
          expect(400 + layout.width / 2 + 28).toBeLessThanOrEqual(1216);
          expect(layout.width).toBe(layout.count * 96 + (layout.count - 1) * 8);
          indices.push(...Array.from({ length: layout.count }, (_, index) => layout.start + index));
        }
        expect(indices).toEqual(Array.from({ length: count }, (_, index) => index));
        expect(stackPanelPage(count, Number.MAX_SAFE_INTEGER, 400, 96, 8).page).toBe(first.pageCount - 1);
      }
    });
  });
});
