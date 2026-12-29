import { describe, expect, it } from 'vitest';
import { ECONOMY } from '../../src/config/rules';
import { theme } from '../../src/ui/theme';
import { GLOSSARY_SECTIONS } from '../../src/data/glossary';
import { DECK_SHOP_GRID, DECK_SHOP_LAYOUT, deckShopLayout } from '../../src/ui/deckShopLayout';
import { gauntletPresentation, practicePickerLayout } from '../../src/ui/playPresentation';
import { SHOP_STRIP_ARROW_Y, SHOP_TAB_GAP, shopTabCenters } from '../../src/ui/shopPresentation';
import {
  boosterStripIndexForOffset,
  boosterStripLayout,
  boosterStripOffsetForIndex,
  boosterStripTap,
  boosterStripTileRect,
  boosterStripVisibility,
  clampBoosterStripOffset,
  type StripLayoutOptions,
} from '../../src/ui/boosterStripLayout';
import {
  COMPACT_TOUCH_GAP_RANGE,
  GAP_FLOORS,
  GAUNTLET_TOWER_VIEWPORT,
  gauntletFittedRowGap,
  HEADER_CURRENCY_ANCHOR,
  SCENE_TITLE,
  anchoredControlBounds,
  anchoredRect,
  clampScrollOffset,
  controlBounds,
  inactiveGap,
  isInsideTitleSafe,
  isRectContained,
  gauntletScrollToRung,
  gauntletTowerLayout,
  glossaryFrame,
  glossaryRowsLayout,
  keywordGlossaryViewport,
  measureThemedButton,
  measureControlCluster,
  measuredRowsLayout,
  backdropDimAlpha,
  HIGH_CONTRAST_BACKDROP_DIM,
  modalDimAlpha,
  MODAL_DIM_FLOOR,
  modalShellLayout,
  scrollOffsetByDelta,
  sceneHeaderFooterLayout,
  type ControlSize,
  type Rect,
} from '../../src/ui/layout';
import { CURVE_MAX } from '../../src/ui/deckStats';
import { DECK_PANE_LAYOUT, deckPaneTabRow, deckReserveLayout } from '../../src/ui/deckPanePresentation';
import {
  LIMITED_BUILDER_COLUMNS,
  LIMITED_BUILDER_HEADER,
  LIMITED_DETAILS_PANEL,
  limitedListRow,
} from '../../src/ui/limitedPanePresentation';
import { mainMenuHeaderRow, mainMenuNavRows, MAIN_MENU_VERSION } from '../../src/ui/mainMenuPresentation';

const pickerStripOptions: StripLayoutOptions = {
  visibleCount: 4,
  tileWidth: 206,
  tileHeight: 360,
  tileStride: 248,
  viewport: { x: 64, y: 126, width: 1152, height: 404 },
  verticalBand: { y: 130, height: 360 },
  tapBand: { y: 130, height: 360 },
  peekY: 130,
};

describe('layout geometry', () => {
  it('derives the 90% title-safe frame from the design dimensions', () => {
    const { design } = theme;
    expect(design.safeLeft).toBe(design.width * 0.05);
    expect(design.safeTop).toBe(design.height * 0.05);
    expect(design.safeRight).toBe(design.width - design.safeLeft);
    expect(design.safeBottom).toBe(design.height - design.safeTop);
    expect(design.safeWidth).toBe(design.safeRight - design.safeLeft);
    expect(design.safeHeight).toBe(design.safeBottom - design.safeTop);
    expect(design.safeCenterX).toBe(design.safeLeft + design.safeWidth / 2);
    expect(design.safeCenterY).toBe(design.safeTop + design.safeHeight / 2);
    expect(design.safeCenterX).toBe(design.centerX);
    expect(design.safeCenterY).toBe(design.centerY);
    expect(design.headerCenterY).toBe(design.safeTop + theme.control.minHitHeight / 2);
    expect(design.footerCenterY).toBe(design.safeBottom - theme.control.minHitHeight / 2);
  });

  it.each([7, 8, 10])('keeps the %i-SKU booster strip on the safe rail', (count) => {
    const layout = boosterStripLayout(count);
    expect(layout.visibleCount).toBe(4);
    expect(layout.tileWidth).toBeGreaterThanOrEqual(200);
    expect(layout.tileHitGap).toBeGreaterThanOrEqual(8);
    expect(layout.fullTileRects).toHaveLength(4);
    expect(isInsideTitleSafe(layout.viewport)).toBe(true);
    for (const rect of layout.fullTileRects) expect(isInsideTitleSafe(rect)).toBe(true);
    expect(layout.leftPeek.width).toBeGreaterThan(0);
    expect(layout.leftPeek.width).toBe(layout.rightPeek.width);
    expect(isInsideTitleSafe(layout.leftPeek)).toBe(true);
    expect(isInsideTitleSafe(layout.rightPeek)).toBe(true);

    const leftArrow = {
      x: layout.arrowCenters.left - layout.arrowHitWidth / 2,
      y: layout.viewport.y,
      width: layout.arrowHitWidth,
      height: theme.control.minHitHeight,
    };
    const rightArrow = {
      x: layout.arrowCenters.right - layout.arrowHitWidth / 2,
      y: layout.viewport.y,
      width: layout.arrowHitWidth,
      height: theme.control.minHitHeight,
    };
    expect(isInsideTitleSafe(leftArrow)).toBe(true);
    expect(isInsideTitleSafe(rightArrow)).toBe(true);
    expect(layout.fullTileRects[0].x - (leftArrow.x + leftArrow.width)).toBeGreaterThanOrEqual(8);
    expect(rightArrow.x - (layout.fullTileRects[3].x + layout.fullTileRects[3].width)).toBeGreaterThanOrEqual(8);

    const last = boosterStripLayout(count, count - 4);
    expect(last.fullTileRects).toEqual(layout.fullTileRects);
    expect(last.leftPeek.width).toBe(last.rightPeek.width);
  });

  it.each([7, 8, 10])('classifies full tiles and real edge peeks for %i SKUs', (count) => {
    const layout = boosterStripLayout(count);
    const first = boosterStripVisibility(layout, 0);
    expect(first).toEqual({
      firstFullIndex: 0,
      lastFullIndex: 3,
      leftPeekIndex: null,
      rightPeekIndex: 4,
    });
    expect(boosterStripTap(layout, 0, 280, 380)).toEqual({ kind: 'buy', index: 0 });
    // The booster peek is 81px wide, under the tap floor: a view, not a control.
    expect(boosterStripTap(layout, 0, 1200, 380)).toEqual({ kind: 'none' });
    // The caption, New chip, and blurb row is intentionally outside the buy band.
    expect(boosterStripTap(layout, 0, 280, 226)).toEqual({ kind: 'none' });

    const lastOffset = boosterStripOffsetForIndex(layout, layout.maxIndex);
    expect(clampBoosterStripOffset(layout, 9999)).toBe(0);
    expect(clampBoosterStripOffset(layout, -9999)).toBe(lastOffset);
    expect(boosterStripIndexForOffset(layout, lastOffset)).toBe(layout.maxIndex);
    expect(boosterStripVisibility(layout, lastOffset)).toEqual({
      firstFullIndex: layout.maxIndex,
      lastFullIndex: count - 1,
      leftPeekIndex: layout.maxIndex - 1,
      rightPeekIndex: null,
    });
    // Last snap keeps the last product in the fourth full slot.
    expect(boosterStripTileRect(layout, count - 1, lastOffset)).toEqual(layout.fullTileRects[3]);
    expect(boosterStripTap(layout, lastOffset, 80, 380)).toEqual({ kind: 'none' });
    expect(boosterStripTap(layout, lastOffset, 1000, 380)).toEqual({
      kind: 'buy',
      index: count - 1,
    });
  });

  it.each([18, 20, 24])('keeps the %i-avatar picker strip contained and separated', (count) => {
    const layout = boosterStripLayout(count, 0, pickerStripOptions);
    expect(layout.visibleCount).toBe(4);
    expect(layout.tileWidth).toBe(206);
    expect(layout.tileHeight).toBe(360);
    expect(layout.tileStride).toBe(248);
    expect(layout.tileHitGap).toBeGreaterThanOrEqual(8);
    expect(layout.maxIndex).toBe(count - 4);
    expect(isInsideTitleSafe(layout.viewport)).toBe(true);
    expect(layout.viewport.y).toBe(126);
    expect(layout.viewport.y + layout.viewport.height).toBe(530);
    for (const rect of layout.fullTileRects) expect(isInsideTitleSafe(rect)).toBe(true);
    expect(layout.fullTileRects[0].y + layout.fullTileRects[0].height).toBeLessThanOrEqual(530);
    expect(layout.leftPeek.width).toBeGreaterThan(0);
    expect(layout.leftPeek.width).toBe(layout.rightPeek.width);
    expect(isInsideTitleSafe(layout.leftPeek)).toBe(true);
    expect(isInsideTitleSafe(layout.rightPeek)).toBe(true);

    const leftArrow = {
      x: layout.arrowCenters.left - layout.arrowHitWidth / 2,
      y: layout.fullTileRects[0].y,
      width: layout.arrowHitWidth,
      height: theme.control.minHitHeight,
    };
    const rightArrow = {
      x: layout.arrowCenters.right - layout.arrowHitWidth / 2,
      y: layout.fullTileRects[0].y,
      width: layout.arrowHitWidth,
      height: theme.control.minHitHeight,
    };
    expect(isInsideTitleSafe(leftArrow)).toBe(true);
    expect(isInsideTitleSafe(rightArrow)).toBe(true);
    expect(layout.fullTileRects[0].x - (leftArrow.x + leftArrow.width)).toBeGreaterThanOrEqual(8);
    expect(rightArrow.x - (layout.fullTileRects[3].x + layout.fullTileRects[3].width)).toBeGreaterThanOrEqual(8);

    const first = boosterStripVisibility(layout, 0);
    expect(first).toEqual({
      firstFullIndex: 0,
      lastFullIndex: 3,
      leftPeekIndex: null,
      rightPeekIndex: 4,
    });
    const tileY = layout.tapBand.y + layout.tapBand.height / 2;
    const firstTileCenter = layout.fullTileRects[0].x + layout.tileWidth / 2;
    expect(boosterStripTap(layout, 0, firstTileCenter, tileY)).toEqual({ kind: 'buy', index: 0 });
    // The picker's 59px peek is under the tap floor, so it answers nothing.
    expect(boosterStripTap(layout, 0, layout.rightPeek.x + layout.rightPeek.width - 1, tileY)).toEqual({
      kind: 'none',
    });
    const gapX = layout.fullTileRects[0].x + layout.tileWidth + layout.tileHitGap / 2;
    expect(boosterStripTap(layout, 0, gapX, tileY)).toEqual({ kind: 'none' });

    const lastOffset = boosterStripOffsetForIndex(layout, layout.maxIndex);
    expect(clampBoosterStripOffset(layout, 9999)).toBe(0);
    expect(clampBoosterStripOffset(layout, -9999)).toBe(lastOffset);
    expect(boosterStripIndexForOffset(layout, lastOffset)).toBe(layout.maxIndex);
    expect(boosterStripVisibility(layout, lastOffset)).toEqual({
      firstFullIndex: layout.maxIndex,
      lastFullIndex: count - 1,
      leftPeekIndex: layout.maxIndex - 1,
      rightPeekIndex: null,
    });
    expect(boosterStripTileRect(layout, count - 1, lastOffset)).toEqual(layout.fullTileRects[3]);
    expect(boosterStripTap(layout, lastOffset, layout.leftPeek.x + 1, tileY)).toEqual({ kind: 'none' });
    expect(boosterStripTap(layout, lastOffset, layout.fullTileRects[3].x + layout.tileWidth / 2, tileY)).toEqual({
      kind: 'buy',
      index: count - 1,
    });
  });

  it('opens the picker on a requested selected rival and keeps that rival in a full slot', () => {
    const layout = boosterStripLayout(20, 19, pickerStripOptions);
    expect(layout.currentIndex).toBe(16);
    expect(boosterStripVisibility(layout, 0)).toEqual({
      firstFullIndex: 16,
      lastFullIndex: 19,
      leftPeekIndex: 15,
      rightPeekIndex: null,
    });
    expect(boosterStripTileRect(layout, 19, 0)).toEqual(layout.fullTileRects[3]);
  });

  /**
   * The tap floor (docs/design-system.md: core hit regions are at least
   * 90 x 44) holds for a strip's edge peeks too: a sliver of the next tile
   * answers a tap only when it is at least that wide, and then it moves one
   * snap toward itself. The 1.8.1 review measured the Practice peek at 59px.
   */
  it('lets an edge peek answer a tap only when it meets the tap floor', () => {
    const scenarios: { name: string; count: number; options?: StripLayoutOptions }[] = [
      { name: 'booster strip', count: 10 },
      { name: 'practice picker', count: 13, options: pickerStripOptions },
      {
        name: 'shop deck columns',
        count: 8,
        options: {
          visibleCount: 4,
          tileWidth: 230,
          tileHeight: 500,
          tileStride: 262,
          viewport: { x: 64, y: 166, width: 1152, height: 516 },
          verticalBand: { y: 174, height: 500 },
          tapBand: { y: 174, height: 500 },
        },
      },
      {
        name: 'a strip with a wide peek',
        count: 8,
        options: {
          visibleCount: 4,
          tileWidth: 200,
          tileStride: 210,
          viewport: { x: 64, y: 126, width: 1152, height: 404 },
          verticalBand: { y: 130, height: 360 },
          tapBand: { y: 130, height: 360 },
        },
      },
    ];
    let scrolled = 0;
    for (const { name, count, options } of scenarios) {
      const layout = boosterStripLayout(count, 0, options);
      const y = layout.tapBand.y + layout.tapBand.height / 2;
      for (const offset of [0, boosterStripOffsetForIndex(layout, layout.maxIndex)]) {
        const band = boosterStripVisibility(layout, offset);
        for (let x = layout.tapBand.x; x <= layout.tapBand.x + layout.tapBand.width; x += 2) {
          const tap = boosterStripTap(layout, offset, x, y);
          if (tap.kind !== 'scroll') continue;
          scrolled++;
          const peek = x < theme.design.centerX ? layout.leftPeek : layout.rightPeek;
          expect(peek.width, `${name} scrolled from a ${peek.width}px peek`).toBeGreaterThanOrEqual(
            theme.control.minHitWidth,
          );
          expect(x).toBeGreaterThanOrEqual(peek.x);
          expect(x).toBeLessThanOrEqual(peek.x + peek.width);
          expect(tap.targetIndex).toBe(x < theme.design.centerX ? band.firstFullIndex - 1 : band.firstFullIndex + 1);
        }
      }
    }
    // The wide peek is a real target, so the rule is not met by never scrolling.
    expect(scrolled).toBeGreaterThan(0);
  });

  /**
   * The owner kept the edge peeks (2026-10-08) and moved the page arrows off
   * them: each arrow's hit box sits in its edge column, clear of the peek and
   * of every full tile, inside the frame.
   */
  it('keeps every strip arrow off the peeks and the tiles', () => {
    const picker = practicePickerLayout();
    const strips: { name: string; layout: ReturnType<typeof boosterStripLayout>; arrowY: number; tileBottom: number }[] = [
      { name: 'booster strip', layout: boosterStripLayout(10), arrowY: SHOP_STRIP_ARROW_Y.boosters, tileBottom: 540 },
      {
        name: 'deck columns',
        layout: boosterStripLayout(8, 0, {
          visibleCount: 4, tileWidth: DECK_SHOP_GRID.width, tileHeight: DECK_SHOP_GRID.height, tileStride: DECK_SHOP_GRID.stride,
          viewport: { x: 64, y: DECK_SHOP_GRID.top - 8, width: 1152, height: DECK_SHOP_GRID.height + 16 },
          verticalBand: { y: DECK_SHOP_GRID.top, height: DECK_SHOP_GRID.height },
          tapBand: { y: DECK_SHOP_GRID.top, height: DECK_SHOP_GRID.height }, peekY: DECK_SHOP_GRID.top,
        }),
        arrowY: SHOP_STRIP_ARROW_Y.decks,
        tileBottom: DECK_SHOP_GRID.top + DECK_SHOP_GRID.height,
      },
      {
        name: 'practice picker',
        layout: boosterStripLayout(13, 0, {
          visibleCount: 4, tileWidth: 206, tileHeight: picker.columnHeight, tileStride: 248, viewport: picker.viewport,
          verticalBand: { y: picker.columnTop, height: picker.columnHeight },
          tapBand: { y: picker.columnTop, height: picker.columnHeight }, peekY: picker.columnTop,
        }),
        arrowY: picker.arrowY,
        tileBottom: picker.viewport.y + picker.viewport.height,
      },
    ];
    for (const { name, layout, arrowY, tileBottom } of strips) {
      for (const x of [layout.arrowCenters.left, layout.arrowCenters.right]) {
        const arrow = { x: x - layout.arrowHitWidth / 2, y: arrowY - theme.control.minHitHeight / 2,
          width: layout.arrowHitWidth, height: theme.control.minHitHeight };
        expect(isInsideTitleSafe(arrow), name).toBe(true);
        // Clear of the peek and tile band vertically: the arrow is above or below every card.
        const peekTop = layout.leftPeek.y;
        const clear = arrow.y >= tileBottom || arrow.y + arrow.height <= Math.min(peekTop, layout.fullTileRects[0].y);
        expect(clear, `${name} arrow at y ${arrowY}`).toBe(true);
      }
    }
  });

  it('packs each Shop tab row at one gap, centred on the frame', () => {
    for (const widths of [[150, 120], [176, 176], [200, 130, 110]]) {
      const centers = shopTabCenters(widths);
      const left = centers[0] - widths[0] / 2;
      const right = centers.at(-1)! + widths.at(-1)! / 2;
      expect((left + right) / 2).toBeCloseTo(theme.design.centerX, 6);
      for (let i = 1; i < widths.length; i++) {
        expect(centers[i] - widths[i] / 2 - (centers[i - 1] + widths[i - 1] / 2)).toBeCloseTo(SHOP_TAB_GAP, 6);
      }
    }
  });

  it('anchors rectangles to safe edges, corners, and centerlines', () => {
    expect(anchoredRect('top-left', 100, 40)).toEqual({ x: 64, y: 36, width: 100, height: 40 });
    expect(anchoredRect('top-center', 100, 40)).toEqual({ x: 590, y: 36, width: 100, height: 40 });
    expect(anchoredRect('bottom-right', 100, 40)).toEqual({ x: 1116, y: 644, width: 100, height: 40 });
    expect(anchoredRect('center', 100, 40, undefined, { x: 4, y: -4 })).toEqual({
      x: 594,
      y: 336,
      width: 100,
      height: 40,
    });
  });

  it('treats edge-touching rectangles as contained and rejects spillover', () => {
    const outer = { x: 10, y: 20, width: 100, height: 80 };
    expect(isRectContained({ x: 10, y: 20, width: 100, height: 80 }, outer)).toBe(true);
    expect(isRectContained({ x: 10, y: 20, width: 40, height: 80 }, outer)).toBe(true);
    expect(isRectContained({ x: 9, y: 20, width: 40, height: 40 }, outer)).toBe(false);
    expect(isRectContained({ x: 10, y: 20, width: 101, height: 40 }, outer)).toBe(false);
    expect(isInsideTitleSafe({ x: 64, y: 36, width: 1152, height: 648 })).toBe(true);
    expect(isInsideTitleSafe({ x: 63, y: 36, width: 100, height: 40 })).toBe(false);
    expect(isInsideTitleSafe({ x: 64, y: 684, width: 100, height: 1 })).toBe(false);
  });

  it('matches centered inflateHitArea semantics in design space', () => {
    const bounds = controlBounds({ x: 100, y: 200, width: 60, height: 30 }, {
      minHitWidth: 90,
      minHitHeight: 44,
    });
    expect(bounds.visual).toEqual({ x: 100, y: 200, width: 60, height: 30 });
    expect(bounds.hit).toEqual({ x: 85, y: 193, width: 90, height: 44 });
    expect(controlBounds({ x: 0, y: 0, width: 100, height: 50 }, {
      minHitWidth: 90,
      minHitHeight: 44,
    }).hit).toEqual({ x: 0, y: 0, width: 100, height: 50 });
  });

  it('predicts button visual and hit sizes, including relabel growth', () => {
    const short = measureThemedButton(40, 'md');
    expect(short.visual).toEqual({ x: -32, y: -20, width: 64, height: 40 });
    expect(short.hit).toEqual({ x: -45, y: -22, width: 90, height: 44 });
    expect(short.width).toBe(short.visual.width);
    expect(short.hitWidth).toBe(short.hit.width);

    const long = measureThemedButton(160, 'md');
    expect(long.visual.width).toBe(184);
    expect(long.hit.width).toBe(184);
    expect(long.visual.width).toBeGreaterThan(short.visual.width);

    const compact = measureThemedButton(50, 'sm', 90, 10);
    expect(compact.visual).toEqual({ x: -45, y: -15, width: 90, height: 30 });
    expect(compact.hit).toEqual({ x: -45, y: -22, width: 90, height: 44 });
  });

  it('keeps a safe-anchored control hit rect fully inside the title-safe frame', () => {
    const back = anchoredControlBounds('top-left', 70, 18);
    expect(back.hit).toEqual({ x: 64, y: 36, width: 90, height: 44 });
    expect(isInsideTitleSafe(back.hit)).toBe(true);
    expect(isInsideTitleSafe(back.visual)).toBe(true);
  });

  it('derives safe header/footer tracks and measured footer cluster gaps', () => {
    const layout = sceneHeaderFooterLayout({
      backVisual: { width: 70, height: 18 },
      titleVisual: { width: 200, height: 28 },
      currencyVisual: { width: 120, height: 20 },
      footerActionVisuals: [
        { width: 80, height: 40 },
        { width: 120, height: 40 },
      ],
    });
    expect(layout.headerTrack).toEqual({ x: 64, y: 36, width: 1152, height: 44 });
    expect(layout.footerTrack).toEqual({ x: 64, y: 640, width: 1152, height: 44 });
    expect(layout.back.hit).toEqual({ x: 64, y: 36, width: 90, height: 44 });
    expect(layout.currency.x + layout.currency.width).toBe(theme.design.safeRight);
    expect(layout.footerActions.map((action) => action.hit.y)).toEqual([640, 640]);
    expect(layout.footerActions.every((action) => action.hit.y + action.hit.height / 2 === theme.design.footerCenterY)).toBe(true);
    expect(inactiveGap(layout.footerActions[0].hit, layout.footerActions[1].hit).gap).toBe(8);
    expect(layout.tracksInsideTitleSafe).toBe(true);
    expect(layout.footerActions.every((action) => isInsideTitleSafe(action.hit))).toBe(true);
  });

  it('keeps modal title, close, content, and footer tracks contained and isolated', () => {
    for (const modal of [
      { width: 1080, height: 660 },
      { width: 600, height: 680 },
    ]) {
      const layout = modalShellLayout(modal);
      expect(layout.fits).toBe(true);
      expect(layout.tracksInsidePanel).toBe(true);
      expect(layout.tracksInsideTitleSafe).toBe(true);
      expect(isRectContained(layout.closeTrack, layout.panel)).toBe(true);
      expect(inactiveGap(layout.titleTrack, layout.closeTrack).intersects).toBe(false);
      expect(inactiveGap(layout.titleTrack, layout.closeTrack).gap).toBe(16);
      expect(inactiveGap(layout.titleTrack, layout.contentBounds).gap).toBe(16);
      expect(inactiveGap(layout.contentBounds, layout.footerTrack).gap).toBe(16);
    }
  });

  it('centres a modal title on the panel whether or not a close button is shown', () => {
    for (const hasClose of [true, false]) {
      const layout = modalShellLayout({ width: 900, height: 600, hasClose });
      const track = layout.centredTitleTrack;
      expect(track.x + track.width / 2).toBe(layout.panel.x + layout.panel.width / 2);
      expect(isRectContained(track, layout.titleTrack)).toBe(true);
    }
    // With no close button the title may use the full inner width.
    const open = modalShellLayout({ width: 900, height: 600, hasClose: false });
    expect(open.centredTitleTrack.width).toBe(open.inner.width);
  });

  it('keeps scene art behind one uniform scrim in high contrast', () => {
    for (const requested of [undefined, 0.45, 0.5, 0.82]) {
      expect(backdropDimAlpha(requested, true)).toBe(HIGH_CONTRAST_BACKDROP_DIM);
    }
    expect(HIGH_CONTRAST_BACKDROP_DIM).toBeLessThan(1);
    expect(backdropDimAlpha(0.5, false)).toBe(0.5);
  });

  it('never lets a modal sit on a dim light enough to read the screen behind', () => {
    expect(modalDimAlpha(0.45, 0.92)).toBe(MODAL_DIM_FLOOR);
    expect(modalDimAlpha(0.82, 0.92)).toBe(0.82);
    expect(modalDimAlpha(undefined, 0.92)).toBe(0.92);
    // High contrast's opaque dim wins over any lighter request.
    expect(modalDimAlpha(0.52, 1)).toBe(1);
  });

  it('keeps the gauntlet recap grid clear of the 820x640 modal footer track', () => {
    // Mirrors DuelScene.showGauntletRunRecap's count-aware grid math; if the
    // scene formula changes, update this in lockstep. Pins the layout facts
    // the recap relies on, then proves the last portrait row (plus its label
    // block) ends above the footer track for the full rung ladder.
    const layout = modalShellLayout({ width: 820, height: 640 });
    expect(layout.footerTrack.y).toBe(612);
    expect(layout.contentBounds.y + layout.contentBounds.height).toBe(596);

    const rungCount = ECONOMY.gauntletRungGold.length;
    const gridTop = Math.max(layout.contentBounds.y, 206);
    // The scene reserves the last row's 38px label block (8px gap + ~30px of
    // wrapped lines) out of the band before deriving the pitch.
    const gridBottom = layout.contentBounds.y + layout.contentBounds.height - 38;
    const rows = Math.ceil(rungCount / 6);
    const cols = Math.ceil(rungCount / rows);
    const xPitch = Math.min(132, layout.contentBounds.width / cols);
    const yPitch = Math.min(156, (gridBottom - gridTop) / rows);
    const cellScale = Math.min(1, xPitch / 132, yPitch / 156);
    const y0 = gridTop + (gridBottom - gridTop - rows * yPitch) / 2 + yPitch / 2;

    const portraitH = Math.round(112 * cellScale);
    const lastRowCenter = y0 + (rows - 1) * yPitch;
    // Label sits at portraitBottom + 8 and wraps to at most two 11px lines
    // (~30px with line spacing).
    const labelBottom = lastRowCenter + portraitH / 2 + 8 + 30;
    expect(labelBottom).toBeLessThan(layout.footerTrack.y);

    // The grid's left/right extents stay inside the content track.
    const x0 = theme.design.centerX - ((cols - 1) * xPitch) / 2;
    const halfCell = (92 * cellScale) / 2;
    expect(x0 - halfCell).toBeGreaterThanOrEqual(layout.contentBounds.x);
    expect(x0 + (cols - 1) * xPitch + halfCell).toBeLessThanOrEqual(
      layout.contentBounds.x + layout.contentBounds.width,
    );
  });

  it('keeps each deck sub-tab view inside the design frame, clear of the sub-tab pills', () => {
    // One section per view since the Standard/Darling sub-tab split
    // (2026-09-01). Representative rosters: 13 standard products, 14 Darlings.
    const subTabHit = measureThemedButton(110, 'sm', 160).hit;
    const subTabBottom = DECK_SHOP_LAYOUT.subTabY + subTabHit.y + subTabHit.height;
    for (const count of [13, 14]) {
      const grid = deckShopLayout([count]);
      const section = grid.sections[0];
      const lastRowCenter = section.rowCenter(section.rows - 1);
      expect(lastRowCenter + grid.plateH / 2).toBeLessThan(700);
      // The first plate row's hit rect clears the sub-tab pill row.
      expect(section.rowCenter(0) - theme.control.minHitHeight / 2 - subTabBottom).toBeGreaterThanOrEqual(
        GAP_FLOORS.ordinary,
      );
      expect(grid.rowPitch - theme.control.minHitHeight).toBeGreaterThanOrEqual(GAP_FLOORS.ordinary);
      expect(grid.plateH).toBeGreaterThanOrEqual(theme.control.heightSm);
      const totalW = DECK_SHOP_LAYOUT.cols * DECK_SHOP_LAYOUT.plateW + (DECK_SHOP_LAYOUT.cols - 1) * DECK_SHOP_LAYOUT.gapX;
      expect(grid.colLefts[0]).toBeGreaterThanOrEqual(theme.design.safeLeft);
      expect(grid.colLefts[0] + totalW).toBeLessThanOrEqual(theme.design.safeRight);
    }

    // Within a plate: Buy (130 hit, 12px inset) and Preview (90 hit) retain
    // the ordinary floor. Label widths are below both minWidths here.
    const buyHit = measureThemedButton(80, 'sm', 130).hit;
    const previewHit = measureThemedButton(48, 'sm', 90).hit;
    const buyX = DECK_SHOP_LAYOUT.plateW - 77;
    const previewX = buyX - 120;
    expect(buyX + buyHit.x + buyHit.width).toBeLessThanOrEqual(DECK_SHOP_LAYOUT.plateW);
    expect((buyX + buyHit.x) - (previewX + previewHit.x + previewHit.width)).toBeGreaterThanOrEqual(
      GAP_FLOORS.ordinary,
    );
  });

  it('reports signed axis gaps and the 82px-pitch overlap', () => {
    const first = { x: 0, y: 0, width: 90, height: 44 };
    const second = { x: 82, y: 0, width: 90, height: 44 };
    const overlap = inactiveGap(first, second);
    expect(overlap.x).toBe(-8);
    expect(overlap.gap).toBe(-8);
    expect(overlap.intersects).toBe(true);

    const separated = inactiveGap(first, { x: 98, y: 0, width: 90, height: 44 });
    expect(separated.x).toBe(8);
    expect(separated.gap).toBe(8);
    expect(separated.intersects).toBe(false);

    const vertical = inactiveGap(first, { x: 0, y: 56, width: 90, height: 44 });
    expect(vertical.y).toBe(12);
    expect(vertical.gap).toBe(12);
  });

  it('measures ordinary, compact-touch, and destructive cluster floors', () => {
    const ordinary = measureControlCluster([
      { id: 'one', visual: { x: 0, y: 0, width: 60, height: 30 } },
      { id: 'two', visual: { x: 98, y: 0, width: 60, height: 30 } },
    ]);
    expect(ordinary.pairs[0].gap.gap).toBe(GAP_FLOORS.ordinary);
    expect(ordinary.meetsFloor).toBe(true);

    const compact = measureControlCluster([
      { id: 'one', visual: { x: 0, y: 0, width: 60, height: 30 } },
      { id: 'two', visual: { x: 102, y: 0, width: 60, height: 30 } },
    ], 'compactTouch');
    expect(compact.pairs[0].gap.gap).toBe(COMPACT_TOUCH_GAP_RANGE.min);
    expect(compact.meetsFloor).toBe(true);
    expect(compact.withinCompactTouchRange).toBe(true);

    const destructive = measureControlCluster([
      { id: 'save', visual: { x: 0, y: 0, width: 60, height: 30 } },
      { id: 'delete', visual: { x: 114, y: 0, width: 60, height: 30 }, destructive: true },
    ]);
    expect(destructive.pairs[0].gap.gap).toBe(GAP_FLOORS.destructive);
    expect(destructive.pairs[0].requiredGap).toBe(GAP_FLOORS.destructive);
    expect(destructive.meetsFloor).toBe(true);

    const collision = measureControlCluster([
      { id: 'one', visual: { x: 0, y: 0, width: 60, height: 30 } },
      { id: 'two', visual: { x: 82, y: 0, width: 60, height: 30 } },
    ]);
    expect(collision.minimumGap).toBe(-8);
    expect(collision.meetsFloor).toBe(false);
  });

  it('lays out measured rows and scrolls only when content exceeds the cap', () => {
    const opts = {
      titleHeight: 20,
      horizontalPadding: 8,
      contentTopPadding: 4,
      contentBottomPadding: 4,
      rowGap: 6,
      rowPadding: 2,
      textGap: 3,
    };
    const entry = { primaryHeight: 10, secondaryHeight: 18 };
    const exact = measuredRowsLayout([entry, entry], 120, 104, opts);
    expect(exact.rows).toEqual([
      { x: 8, y: 24, width: 104, height: 35, primaryY: 26, secondaryY: 39 },
      { x: 8, y: 65, width: 104, height: 35, primaryY: 67, secondaryY: 80 },
    ]);
    expect(exact.contentHeight).toBe(76);
    expect(exact.totalHeight).toBe(104);
    expect(exact.overflow).toBe(false);
    expect(exact.maxScroll).toBe(0);

    const onePixelOver = measuredRowsLayout([entry, entry], 120, 103, opts);
    expect(onePixelOver.overflow).toBe(true);
    expect(onePixelOver.contentViewport.height).toBe(75);
    expect(onePixelOver.totalHeight).toBe(103);
    expect(onePixelOver.maxScroll).toBe(1);
    expect(scrollOffsetByDelta(0, 20, onePixelOver.maxScroll)).toBe(1);
    expect(clampScrollOffset(-4, onePixelOver.maxScroll)).toBe(0);
    expect(clampScrollOffset(99, onePixelOver.maxScroll)).toBe(1);
  });

  it('lets wrapped reminder measurements grow their row instead of clipping them', () => {
    const layout = measuredRowsLayout(
      [{ primaryHeight: 16, secondaryHeight: 48 }],
      170,
      200,
      { titleHeight: 24, horizontalPadding: 10, contentTopPadding: 8, contentBottomPadding: 8 },
    );
    expect(layout.rows[0].width).toBe(150);
    expect(layout.rows[0].height).toBe(76);
    expect(layout.rows[0].secondaryY).toBe(layout.rows[0].primaryY + 20);
    expect(layout.contentHeight).toBe(76);
    expect(layout.overflow).toBe(false);
  });

  it('keeps both real glossary hosts inside their reserved content bounds', () => {
    const compact = keywordGlossaryViewport(170);
    expect(compact).toEqual({ mode: 'compact', width: 170, hostTop: 156, hostBottom: 660, maxHeight: 504 });
    expect(compact.hostTop + compact.maxHeight).toBeLessThanOrEqual(compact.hostBottom);

    const regular = keywordGlossaryViewport(300);
    expect(regular).toEqual({ mode: 'regular', width: 300, hostTop: 150, hostBottom: 660, maxHeight: 510 });
    expect(regular.hostTop + regular.maxHeight).toBeLessThanOrEqual(regular.hostBottom);
  });

  it('caps dense glossary copy at both consumer widths and selects scroll', () => {
    const longRows = Array.from({ length: 7 }, () => ({ primaryHeight: 14, secondaryHeight: 48 }));
    const compact = keywordGlossaryViewport(170);
    const compactLayout = measuredRowsLayout(longRows, compact.width, compact.maxHeight, {
      titleHeight: 32,
      horizontalPadding: 10,
      contentTopPadding: 8,
      contentBottomPadding: 8,
      rowGap: 8,
      rowPadding: 4,
      textGap: 4,
    });
    expect(compactLayout.overflow).toBe(true);
    expect(compactLayout.totalHeight).toBe(compact.maxHeight);
    expect(compactLayout.maxScroll).toBeGreaterThan(0);

    const regular = keywordGlossaryViewport(300);
    const regularLayout = measuredRowsLayout(longRows, regular.width, regular.maxHeight, {
      titleHeight: 32,
      horizontalPadding: 14,
      contentTopPadding: 8,
      contentBottomPadding: 8,
      rowGap: 8,
      rowPadding: 4,
      textGap: 4,
    });
    expect(regularLayout.overflow).toBe(true);
    expect(regularLayout.totalHeight).toBe(regular.maxHeight);
    expect(regularLayout.maxScroll).toBeGreaterThan(0);
  });
});

/**
 * The old Glossary pinned a Y to every section heading. Combat Traits grew to
 * twelve entries, its measured rows ran past their band, and the Mechanics
 * heading and its pager rendered on top of the last trait rows (user report
 * 2026-08-24). These pin the property that made that impossible to catch: the
 * frame is fixed chrome, and growth shows up as scroll, never as overlap.
 */
describe('glossary frame', () => {
  const frame = glossaryFrame();

  it('keeps the rail and the content panel inside the design width, without overlapping', () => {
    expect(frame.rail.x).toBeGreaterThan(0);
    expect(frame.rail.x + frame.rail.width).toBeLessThanOrEqual(frame.content.x);
    expect(frame.content.x + frame.content.width).toBeLessThanOrEqual(theme.design.width);
    expect(frame.rail.y + frame.rail.height).toBeLessThanOrEqual(theme.design.height);
  });

  it('orders the heading row, the note, the divider, and the list top down', () => {
    // Regression: the note shared the heading's band and overlapped it at the
    // left margin (preview probe 2026-08-24).
    expect(frame.heading.y + theme.type.h2 / 2).toBeLessThanOrEqual(frame.note.y);
    expect(frame.search.y + frame.search.height).toBeLessThanOrEqual(frame.dividerY);
    expect(frame.note.y + theme.type.caption).toBeLessThan(frame.dividerY);
    expect(frame.dividerY).toBeLessThan(frame.list.y);
    expect(frame.note.x).toBe(frame.heading.x);
  });

  it('keeps the search field and the heading in the same row without colliding', () => {
    expect(frame.search.x).toBeGreaterThan(frame.heading.x);
    expect(frame.search.x + frame.search.width).toBeLessThanOrEqual(frame.content.x + frame.content.width);
  });

  it('keeps the scroll viewport inside the content panel', () => {
    expect(frame.list.x).toBeGreaterThanOrEqual(frame.content.x);
    expect(frame.list.x + frame.list.width).toBeLessThanOrEqual(frame.content.x + frame.content.width);
    expect(frame.list.y + frame.list.height).toBeLessThanOrEqual(frame.content.y + frame.content.height);
    expect(frame.list.height).toBeGreaterThan(0);
  });

  it('gives every rail tab the hit-height floor and a real gap between tabs', () => {
    expect(frame.railRowHeight).toBeGreaterThanOrEqual(theme.control.minHitHeight);
    expect(frame.railRowPitch - frame.railRowHeight).toBeGreaterThanOrEqual(GAP_FLOORS.ordinary);
    // All Terms plus every section (Story Map included, as when Story Mode is live), all inside the rail.
    const lastBottom = frame.railFirstRowY + GLOSSARY_SECTIONS.length * frame.railRowPitch + frame.railRowHeight;
    expect(lastBottom).toBeLessThanOrEqual(frame.rail.y + frame.rail.height);
  });
});

describe('glossary rows', () => {
  const frame = glossaryFrame();
  const rows = (heights: readonly number[], opts = {}) =>
    glossaryRowsLayout(
      heights.map((descriptionHeight) => ({ nameHeight: 16, descriptionHeight })),
      frame.list,
      opts,
    );

  it('never lets one row overlap the next, however tall its copy wraps', () => {
    const layout = rows([12, 96, 12, 140, 12]);
    for (let i = 1; i < layout.rows.length; i++) {
      const previous = layout.rows[i - 1];
      expect(layout.rows[i].y).toBeGreaterThanOrEqual(previous.y + previous.height);
    }
  });

  it('grows a row to fit its taller column', () => {
    const layout = rows([200]);
    expect(layout.rows[0].height).toBeGreaterThanOrEqual(200);
  });

  it('turns overflow into scroll rather than into a taller list', () => {
    const short = rows([12, 12]);
    expect(short.overflow).toBe(false);
    expect(short.maxScroll).toBe(0);

    const long = rows(Array.from({ length: 40 }, () => 40));
    expect(long.overflow).toBe(true);
    expect(long.maxScroll).toBe(long.contentHeight - frame.list.height);
  });

  it('keeps every column inside the row width, with the badge clear of the copy', () => {
    const layout = rows([40], { hasIcons: true, hasBadge: true });
    const { columns } = layout;
    expect(columns.iconX).toBeGreaterThan(0);
    expect(columns.nameX).toBeGreaterThan(columns.iconX);
    expect(columns.descriptionX).toBeGreaterThanOrEqual(columns.nameX + columns.nameWidth);
    expect(columns.descriptionWidth).toBeGreaterThan(0);
    expect(columns.descriptionX + columns.descriptionWidth).toBeLessThanOrEqual(columns.badgeX);
    expect(columns.badgeX).toBeLessThanOrEqual(frame.list.width);
  });

  it('keeps the scroll rail in its own gutter, clear of every row plate', () => {
    const layout = rows(Array.from({ length: 40 }, () => 40), { hasIcons: true, hasBadge: true });
    for (const row of layout.rows) expect(row.x + row.width).toBeLessThan(layout.railX);
    expect(layout.railX).toBeLessThan(frame.list.width);
  });

  it('reclaims the icon and badge gutters when a section needs neither', () => {
    const plain = rows([40]).columns;
    const dressed = rows([40], { hasIcons: true, hasBadge: true }).columns;
    expect(plain.descriptionWidth).toBeGreaterThan(dressed.descriptionWidth);
  });

  it('has no rows and no scroll for an empty section', () => {
    const layout = rows([]);
    expect(layout.rows).toEqual([]);
    expect(layout.contentHeight).toBe(0);
    expect(layout.maxScroll).toBe(0);
  });
});

/**
 * The tower divided a fixed 500px column by the rung count, so growing from 12
 * rungs to 22 shrank rows to ~24px with ~12px plates, and the row placed its
 * name at a fixed offset with NO width cap while the stars sat at a fixed right
 * offset in the same box, so long avatar names ran under the stars (user report
 * 2026-08-24). These pin the two properties that make both impossible: the row
 * pitch does not depend on the rung count, and the name budget has the star
 * column subtracted out of it.
 */
describe('gauntlet tower', () => {
  const viewport = { x: 620, y: 156, width: 420, height: 500 };

  it('keeps the row pitch constant however long the tower gets', () => {
    const twelve = gauntletTowerLayout(12, viewport);
    const twentyTwo = gauntletTowerLayout(22, viewport);
    const hundred = gauntletTowerLayout(100, viewport);
    expect(twentyTwo.rowPitch).toBe(twelve.rowPitch);
    expect(hundred.rowPitch).toBe(twelve.rowPitch);
    expect(twelve.rowHeight).toBeGreaterThanOrEqual(40);
  });

  it('reserves the star column out of the name budget', () => {
    const layout = gauntletTowerLayout(22, viewport);
    const nameRight = layout.labelX + layout.labelWidth;
    const starColumnLeft = layout.starRightX - theme.space(9);
    expect(nameRight).toBeLessThanOrEqual(starColumnLeft);
    expect(layout.starRightX).toBeLessThanOrEqual(layout.rowWidth);
    expect(layout.labelWidth).toBeGreaterThan(0);
  });

  it('turns extra rungs into scroll, never into shorter rows', () => {
    const short = gauntletTowerLayout(6, viewport);
    expect(short.overflow).toBe(false);
    expect(short.maxScroll).toBe(0);

    const full = gauntletTowerLayout(22, viewport);
    expect(full.overflow).toBe(true);
    expect(full.maxScroll).toBe(full.contentHeight - viewport.height);
    expect(full.rowHeight).toBe(short.rowHeight);
  });

  it('scrolls the current rung into view, clamped at both ends', () => {
    const rungs = 22;
    const layout = gauntletTowerLayout(rungs, viewport);
    const visible = (rung: number, offset: number): boolean => {
      const rowTop = (rungs - rung) * layout.rowPitch;
      return rowTop >= offset && rowTop + layout.rowHeight <= offset + viewport.height;
    };
    for (const rung of [1, 5, 12, 18, 22]) {
      const offset = gauntletScrollToRung(rung, rungs, layout);
      expect(offset).toBeGreaterThanOrEqual(0);
      expect(offset).toBeLessThanOrEqual(layout.maxScroll);
      expect(visible(rung, offset), `rung ${rung} off screen`).toBe(true);
    }
    // Rung 1 is the LAST row, so it pins to the bottom of the scroll range.
    expect(gauntletScrollToRung(1, rungs, layout)).toBe(layout.maxScroll);
    expect(gauntletScrollToRung(rungs, rungs, layout)).toBe(0);
  });

  it('has no scroll for a tower that fits', () => {
    const layout = gauntletTowerLayout(3, viewport);
    expect(gauntletScrollToRung(1, 3, layout)).toBe(0);
    expect(layout.contentHeight).toBeLessThan(viewport.height);
  });
});

/**
 * The title-safe contract (docs/design-system.md, "Safe-area model"): every
 * persistent control and piece of header or footer chrome sits inside
 * x 64-1216, y 36-684, so nothing a player needs is lost to overscan or a
 * cropped edge. The 1.8 QC-day survey (PR #412) checked the top and bottom
 * edges only; the 1.8 cut found controls past the left and right edges in the
 * main menu, the Gauntlet, the Glossary, both deck builders, and every scene
 * that shows the gold badge. These cover the placements that live in pure
 * layout modules; scene-local positions are anchored to the same frame.
 */
describe('title-safe frame: every placed control', () => {
  /** A themed button's final hit rectangle, centred at (x, y). */
  const buttonHit = (x: number, y: number, size: ControlSize, minWidth: number): Rect => {
    const { hit } = measureThemedButton(0, size, minWidth);
    return { x: x + hit.x, y: y + hit.y, width: hit.width, height: hit.height };
  };
  const expectInside = (name: string, rect: Rect): void => {
    expect(isInsideTitleSafe(rect), `${name} ${JSON.stringify(rect)}`).toBe(true);
  };

  it('hangs the gold badge inside the frame on every screen that shows it', () => {
    // Right-origin text: the anchor is its right edge. A six-digit balance
    // at the badge's 20px size is well under 160px wide.
    const badge = (x: number, y: number): Rect => ({ x: x - 160, y: y - 13, width: 160, height: 26 });
    expectInside('scene badge', badge(HEADER_CURRENCY_ANCHOR.x, HEADER_CURRENCY_ANCHOR.y));
    const header = mainMenuHeaderRow([110, 130, 110], 120, 160);
    expectInside('main menu badge', badge(header.badgeX, header.y));
  });

  it('keeps the main menu header row, nav column and build stamp inside the frame', () => {
    const header = mainMenuHeaderRow([110, 130, 110], 120, 160);
    header.leftX.forEach((x, i) => expectInside(`header ${i}`, buttonHit(x, header.y, 'sm', 110)));
    expectInside('Settings', buttonHit(header.rightX, header.y, 'sm', 120));
    mainMenuNavRows().forEach((row, i) => expectInside(`nav ${i}`, row));
    expectInside('build stamp', { x: MAIN_MENU_VERSION.x, y: MAIN_MENU_VERSION.y - 24, width: 120, height: 24 });
  });

  it('keeps the Gauntlet ladder and its scrollbar inside the frame', () => {
    const layout = gauntletTowerLayout(ECONOMY.gauntletRungGold.length, GAUNTLET_TOWER_VIEWPORT);
    // Rows span the viewport's width, so the viewport bounds every rung's tap target.
    expectInside('tower viewport', layout.viewport);
    expectInside('tower scrollbar', layout.scrollbar);
  });

  it('fits whole Gauntlet rows to the ladder viewport without shrinking the gap', () => {
    for (const rowHeight of [44, 52, 56, 64]) {
      const gap = gauntletFittedRowGap(GAUNTLET_TOWER_VIEWPORT.height, rowHeight);
      const l = gauntletTowerLayout(ECONOMY.gauntletRungGold.length, GAUNTLET_TOWER_VIEWPORT, { rowHeight, rowGap: gap });
      expect(gap).toBeGreaterThanOrEqual(theme.space(3));
      const rows = (GAUNTLET_TOWER_VIEWPORT.height + gap) / l.rowPitch;
      expect(rows).toBeCloseTo(Math.round(rows), 6);
      // Resting at either end, the viewport's edge falls on a row boundary.
      expect(l.maxScroll / l.rowPitch).toBeCloseTo(Math.round(l.maxScroll / l.rowPitch), 6);
    }
  });

  it('lines the Gauntlet detail panel up with the ladder and centres its contents', () => {
    const p = gauntletPresentation();
    const panel = p.detailPanel;
    expectInside('detail panel', panel);
    expect(panel.x).toBe(theme.design.safeLeft);
    expect(panel.y).toBe(p.railHeadingTop);
    expect(panel.y + panel.height).toBe(p.tower.y + p.tower.height);
    // The portrait card and text column leave equal margins inside the panel.
    const leftMargin = p.portraitX - p.themeWidth / 2 - panel.x;
    const rightMargin = panel.x + panel.width - (p.textX + p.textWidth);
    expect(leftMargin).toBeCloseTo(rightMargin, 5);
    expect(leftMargin).toBeGreaterThanOrEqual(theme.space(6));
  });

  it('keeps the Glossary rail, content panel, and search inside the frame', () => {
    const frame = glossaryFrame();
    expectInside('rail', frame.rail);
    expectInside('content', frame.content);
    expectInside('search', frame.search);
    expectInside('list', frame.list);
  });

  it('keeps the Limited deck builder panels and their rows inside the frame', () => {
    const c = LIMITED_BUILDER_COLUMNS;
    const panels = [c.poolX, c.deckX, c.detailsX].map((x) => ({ x, y: c.y, width: c.width, height: c.height }));
    panels.forEach((rect, i) => expectInside(`panel ${i}`, rect));
    for (const [i, panelX] of [c.poolX, c.deckX].entries()) {
      const row = limitedListRow(panelX);
      const rowY = c.y + 56;
      expectInside(`row plate ${i}`, { x: row.plateX, y: rowY, width: row.plateWidth, height: 25 });
      const action = buttonHit(row.actionX, rowY + 12, 'sm', row.actionWidth);
      expectInside(`row action ${i}`, action);
      // The action's inflated hit box stays clear of the next panel.
      expect(action.x + action.width).toBeLessThan(panels[i + 1].x);
    }
    const L = LIMITED_DETAILS_PANEL;
    expectInside('details content', { x: L.contentX, y: L.y, width: L.contentRight - L.contentX, height: L.height });
    const lastBar = L.curve.firstX + CURVE_MAX * L.curve.pitch;
    expectInside('details curve', {
      x: L.curve.firstX - L.curve.barWidth / 2,
      y: L.curve.baseY - L.curve.maxHeight,
      width: lastBar - L.curve.firstX + L.curve.barWidth,
      height: L.curve.maxHeight,
    });
  });

  it('keeps the Deck Builder pane inside the frame, the bottom action row included', () => {
    const d = DECK_PANE_LAYOUT;
    const t = d.toggle;
    // The widest measured labels (130% text, the Warchest warning; see deckPanePresentation.test.ts).
    const viewWidths = [84, 111, 84];
    deckPaneTabRow(50, viewWidths).forEach((x, i) => expectInside(`view ${i}`, buttonHit(x, t.y, 'sm', viewWidths[i])));
    const f = d.formatRow;
    const formatWidths = [87, 81];
    deckPaneTabRow(50, formatWidths).forEach((x, i) => expectInside(`format tab ${i}`, buttonHit(x, f.y, 'sm', formatWidths[i])));
    const reserve = deckReserveLayout({ top: d.content.top, bottom: d.content.bottom,
      headerHeights: [24, 20, 20], rulesHeight: 56, slotHeight: 44, slotCount: 10 });
    for (let i = 0; i < Math.min(10, reserve.pageSize); i++) {
      const slot = reserve.slotCenter(i);
      expectInside(`Warchest slot ${i}`, buttonHit(slot.x, slot.y, 'sm', reserve.slotWidth));
    }
    const rowY = d.content.top + d.cards.rowPitch;
    expectInside('card row', { x: d.cards.starX, y: rowY, width: d.cards.countRightX - d.cards.starX, height: d.cards.rowPitch });
    expectInside('mana curve', {
      x: d.curve.firstX - d.curve.barWidth / 2,
      y: d.summary.barBaseY - d.summary.barMaxHeight,
      width: CURVE_MAX * d.curve.pitch + d.curve.barWidth,
      height: d.summary.barMaxHeight,
    });
    const cta = d.cta;
    expectInside('Export Code', buttonHit(cta.exportX, d.summary.ctaY, 'sm', cta.sideMinWidth));
    expectInside('Save Deck', buttonHit(cta.saveX, d.summary.ctaY, 'md', cta.saveMinWidth));
    expectInside('Import Code', buttonHit(cta.importX, d.summary.ctaY, 'sm', cta.sideMinWidth));
    // The pane's title row sits on the shared header line since 1.8.1, and
    // tests/ui/deckPanePresentation.test.ts holds that row, the Decks button's
    // tap band included, to the frame's top edge. This check is horizontal:
    // the right-aligned Decks button's tap area stays between the frame's side
    // edges (the row's y does not enter it).
    const decks = buttonHit(d.decks.x, 0, 'sm', d.decks.minWidth);
    expect(decks.x).toBeGreaterThanOrEqual(theme.design.safeLeft);
    expect(decks.x + decks.width).toBeLessThanOrEqual(theme.design.safeRight);
  });
});

/**
 * Menu titles belong to the title-safe frame too (docs/design-system.md,
 * "Safe-area model", and the h1 "Page or modal title" role). Seven menus set
 * a 44px display title centred at y 44-52 until 1.8.1 (2026-09-25); its box
 * began 19-27px from the top, above the frame. Titles now share the header
 * line, and the line under a title hangs below the header track.
 */
describe('title-safe frame: scene titles', () => {
  /**
   * Phaser sizes a Text from the ink extents of "|MÉqs". Measured from the
   * shipped fonts at these sizes (2026-09-25): Cinzel 700 at h1, Inter 400 at
   * label and body, Inter 400 at caption.
   */
  const BOX = { title: 33, label: 18, body: 20, caption: 15 } as const;
  /** The widest title a menu sets: "Limited Deck Builder" at h1 bold. */
  const WIDEST_TITLE = 326;
  const headerTrackBottom = theme.design.safeTop + theme.control.minHitHeight;

  it('keeps the widest title inside the frame and inside the header track', () => {
    const title = {
      x: SCENE_TITLE.x - WIDEST_TITLE / 2,
      y: SCENE_TITLE.y - BOX.title / 2,
      width: WIDEST_TITLE,
      height: BOX.title,
    };
    expect(isInsideTitleSafe(title), JSON.stringify(title)).toBe(true);
    expect(title.y + title.height).toBeLessThanOrEqual(headerTrackBottom);
    // Clear of the back control on the same line, whatever its label.
    const back = anchoredControlBounds('top-left', 0, BOX.label);
    expect(title.x).toBeGreaterThanOrEqual(back.hit.x + back.hit.width + GAP_FLOORS.ordinary);
  });

  it('hangs the line under a title below the header track and the title box', () => {
    expect(SCENE_TITLE.subtitleTop).toBeGreaterThanOrEqual(headerTrackBottom);
    expect(SCENE_TITLE.subtitleTop).toBeGreaterThanOrEqual(SCENE_TITLE.y + BOX.title / 2);
  });

  it('stacks the Limited deck builder header lines above its panels, and the panels above the footer', () => {
    const H = LIMITED_BUILDER_HEADER;
    const c = LIMITED_BUILDER_COLUMNS;
    expect(H.premiumNoteTop).toBeGreaterThanOrEqual(H.rulesTop + BOX.label);
    expect(c.y).toBeGreaterThanOrEqual(H.premiumNoteTop + BOX.caption + GAP_FLOORS.ordinary);
    // The footer row's buttons fill the footer track; the panels end above it.
    expect(c.y + c.height).toBeLessThanOrEqual(theme.design.safeBottom - theme.control.minHitHeight);
  });
});
