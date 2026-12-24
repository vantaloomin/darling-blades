import { describe, expect, it } from 'vitest';
import { duelRecapLayout } from '../../src/ui/duelRecapPresentation';
import { modalShellLayout } from '../../src/ui/layout';
import { theme } from '../../src/ui/theme';
import { forEachA11yCell } from './a11yCells';

describe('Duel recap reading budget', () => {
  it('keeps every name clear of the next portrait, the pager and the result buttons, at every rung count', () => {
    const shell = modalShellLayout({ width: 1120, height: 640 });
    const { contentBounds } = shell;
    forEachA11yCell(cell => {
      for (const count of [6, 28]) for (const lines of [1, 2, 3]) {
        const height = (theme.type.micro + 3) * lines;
        const where = `${cell.name}, ${count} rungs, ${lines} lines`;
        const indices: number[] = [];
        const { pageCount } = duelRecapLayout(contentBounds, count, height);
        for (let page = 0; page < pageCount; page++) {
          const sheet = duelRecapLayout(contentBounds, count, height, page);
          expect(sheet.portraitHeight, where).toBeGreaterThanOrEqual(48);
          for (let i = 0; i < sheet.visibleCount; i++) {
            const slot = sheet.slot(i);
            expect(slot.y - sheet.portraitHeight / 2, where).toBeGreaterThanOrEqual(sheet.gridTop - 1);
            if (i + sheet.columns < sheet.visibleCount) {
              expect(slot.labelY + height, where).toBeLessThan(sheet.slot(i + sheet.columns).y - sheet.portraitHeight / 2);
            }
            expect(slot.labelY + height, where).toBeLessThanOrEqual(sheet.gridBottom + 1);
            expect(slot.x - sheet.labelWidth / 2, where).toBeGreaterThanOrEqual(contentBounds.x);
            expect(slot.x + sheet.labelWidth / 2, where).toBeLessThanOrEqual(contentBounds.x + contentBounds.width);
            indices.push(sheet.start + i);
          }
          expect(sheet.gridBottom, where).toBeLessThanOrEqual(shell.footerTrack.y);
          if (pageCount > 1) {
            expect(sheet.gridBottom, where).toBeLessThan(sheet.pagerY - 22);
            expect(sheet.pagerY + 22, where).toBeLessThan(shell.footerTrack.y);
          }
        }
        expect(indices, where).toEqual(Array.from({ length: count }, (_, index) => index));
      }
    });
  });
});
