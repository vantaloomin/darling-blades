/**
 * Phaser-free layout primitives for the design-system alignment waves.
 *
 * Rectangles use design-space top-left coordinates. Hit inflation is performed
 * in world/design space and is intentionally centered, matching
 * platform/gestures.ts for an unscaled object.
 */

import { theme } from './theme';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RectEdges {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Point {
  x: number;
  y: number;
}

export type RectAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type HitFloors = Pick<typeof theme.control, 'minHitWidth' | 'minHitHeight'>;

export interface ControlBounds {
  visual: Rect;
  hit: Rect;
}

/** A small inert registration shape. The keyboard's focus manager reads `focusTargets.ts` traits instead. */
export interface FocusMetadata {
  group?: string;
  order?: number;
  id?: string;
}

export type ControlSize = 'md' | 'sm';

export interface RectSize {
  width: number;
  height: number;
}

/** Measured Phaser Text heights for one stacked term/reminder row. */
export interface MeasuredTextRow {
  primaryHeight: number;
  secondaryHeight: number;
}

export interface MeasuredRowsLayoutOptions {
  titleHeight?: number;
  horizontalPadding?: number;
  contentTopPadding?: number;
  contentBottomPadding?: number;
  rowGap?: number;
  rowPadding?: number;
  textGap?: number;
}

export interface MeasuredRowRect extends Rect {
  primaryY: number;
  secondaryY: number;
}

export interface MeasuredRowsLayout {
  width: number;
  maxHeight: number;
  contentViewport: Rect;
  rows: MeasuredRowRect[];
  /** Full measured content height before the viewport cap is applied. */
  contentHeight: number;
  /** Outer panel height after applying the max-height policy. */
  totalHeight: number;
  maxScroll: number;
  overflow: boolean;
}

/** The two existing inspect hosts reserve a bottom gutter for their close hint. */
export const KEYWORD_GLOSSARY_HOST_BOUNDS = {
  compact: { width: 170, top: 156, bottom: 660 },
  regular: { width: 300, top: 150, bottom: 660 },
} as const;

export type KeywordGlossaryViewport = keyof typeof KEYWORD_GLOSSARY_HOST_BOUNDS;

export interface KeywordGlossaryViewportPolicy {
  mode: KeywordGlossaryViewport;
  width: number;
  hostTop: number;
  hostBottom: number;
  maxHeight: number;
}

/** Select the measured viewport policy used by the unchanged glossary hosts. */
export function keywordGlossaryViewport(width: number): KeywordGlossaryViewportPolicy {
  const mode: KeywordGlossaryViewport = width < 220 ? 'compact' : 'regular';
  const bounds = KEYWORD_GLOSSARY_HOST_BOUNDS[mode];
  return {
    mode,
    width: bounds.width,
    hostTop: bounds.top,
    hostBottom: bounds.bottom,
    maxHeight: bounds.bottom - bounds.top,
  };
}

/**
 * Lay out rows from rendered text measurements. The row heights are never
 * inferred from copy or a fixed English line count; Phaser supplies the two
 * text heights and this helper owns the wrapping/overflow math around them.
 */
export function measuredRowsLayout(
  measurements: readonly MeasuredTextRow[],
  width: number,
  maxHeight: number,
  opts: MeasuredRowsLayoutOptions = {},
): MeasuredRowsLayout {
  const safeWidth = Math.max(0, width);
  const safeMaxHeight = Math.max(0, maxHeight);
  const titleHeight = Math.max(0, opts.titleHeight ?? 0);
  const horizontalPadding = Math.max(0, opts.horizontalPadding ?? theme.space(2));
  const contentTopPadding = Math.max(0, opts.contentTopPadding ?? theme.space(2));
  const contentBottomPadding = Math.max(0, opts.contentBottomPadding ?? theme.space(2));
  const rowGap = Math.max(0, opts.rowGap ?? theme.space(2));
  const rowPadding = Math.max(0, opts.rowPadding ?? theme.space(1));
  const textGap = Math.max(0, opts.textGap ?? theme.space(1));
  const rowWidth = Math.max(0, safeWidth - horizontalPadding * 2);
  const rows: MeasuredRowRect[] = [];
  let cursor = titleHeight + contentTopPadding;

  for (const measurement of measurements) {
    const primaryHeight = Math.max(0, measurement.primaryHeight);
    const secondaryHeight = Math.max(0, measurement.secondaryHeight);
    const betweenTextGap = primaryHeight > 0 && secondaryHeight > 0 ? textGap : 0;
    const height = rowPadding * 2 + primaryHeight + betweenTextGap + secondaryHeight;
    const primaryY = cursor + rowPadding;
    const secondaryY = primaryY + primaryHeight + betweenTextGap;
    rows.push({
      x: horizontalPadding,
      y: cursor,
      width: rowWidth,
      height,
      primaryY,
      secondaryY,
    });
    cursor += height + rowGap;
  }

  const contentHeight = rows.length === 0 ? 0 : cursor - titleHeight - contentTopPadding - rowGap;
  const maxContentHeight = Math.max(
    0,
    safeMaxHeight - titleHeight - contentTopPadding - contentBottomPadding,
  );
  const overflow = contentHeight > maxContentHeight;
  const viewportHeight = Math.min(contentHeight, maxContentHeight);
  const contentViewport = {
    x: horizontalPadding,
    y: titleHeight + contentTopPadding,
    width: rowWidth,
    height: viewportHeight,
  };
  return {
    width: safeWidth,
    maxHeight: safeMaxHeight,
    contentViewport,
    rows,
    contentHeight,
    totalHeight: titleHeight + contentTopPadding + viewportHeight + contentBottomPadding,
    maxScroll: Math.max(0, contentHeight - maxContentHeight),
    overflow,
  };
}

export function clampScrollOffset(offset: number, maxScroll: number): number {
  return clamp(offset, 0, Math.max(0, maxScroll));
}

export function scrollOffsetByDelta(offset: number, delta: number, maxScroll: number): number {
  return clampScrollOffset(offset + delta, maxScroll);
}

export interface ThemedButtonMeasurement extends ControlBounds {
  size: ControlSize;
  labelWidth: number;
  padding: number;
  width: number;
  height: number;
  hitWidth: number;
  hitHeight: number;
}

export const GAP_FLOORS = {
  ordinary: 8,
  compactTouch: 12,
  destructive: 24,
} as const;

export const COMPACT_TOUCH_GAP_RANGE = {
  min: 12,
  max: 16,
} as const;

/**
 * Shared select geometry. The row track is deliberately wider than its hit
 * rect so adjacent options retain measurable inactive space for touch and
 * controller use.
 */
export const DROPDOWN_GEOMETRY = {
  rowHitHeight: Math.max(theme.control.minHitHeight, 44),
  rowPitch: Math.max(52, Math.max(theme.control.minHitHeight, 44) + GAP_FLOORS.ordinary),
  panelPadding: theme.space(2),
  rowTextInset: controlPadding('md'),
  glyphSlotWidth: theme.space(4),
  columnGap: GAP_FLOORS.ordinary,
  separatorHeight: theme.control.borderWidth,
  plateOffset: theme.control.borderWidth * 2,
  triggerGap: theme.space(1),
  clampMargin: 0,
} as const;

function normalizedDropdownOptionCount(optionCount: number): number {
  return Number.isFinite(optionCount) ? Math.max(0, Math.floor(optionCount)) : 0;
}

/** A short list is single-column; longer lists reserve the all-row then split. */
export function dropdownColumnCount(optionCount: number): 1 | 2 {
  return normalizedDropdownOptionCount(optionCount) > 7 ? 2 : 1;
}

export interface DropdownPanelWidthOptions {
  columns?: 1 | 2;
  rowTextInset?: number;
  glyphSlotWidth?: number;
  panelPadding?: number;
  columnGap?: number;
}

/**
 * Derive a content-sized panel width from measured Phaser Text widths. In a
 * two-column menu, the column content width is duplicated before the gap and
 * outer panel padding are added so the longest label still fits its own cell.
 */
export function dropdownPanelWidth(
  triggerVisualWidth: number,
  longestOptionLabelWidth: number,
  optionCount: number,
  opts: DropdownPanelWidthOptions = {},
): number {
  const columns = opts.columns ?? dropdownColumnCount(optionCount);
  const rowTextInset = Math.max(0, opts.rowTextInset ?? DROPDOWN_GEOMETRY.rowTextInset);
  const glyphSlotWidth = Math.max(0, opts.glyphSlotWidth ?? DROPDOWN_GEOMETRY.glyphSlotWidth);
  const panelPadding = Math.max(0, opts.panelPadding ?? DROPDOWN_GEOMETRY.panelPadding);
  const columnGap = Math.max(0, opts.columnGap ?? DROPDOWN_GEOMETRY.columnGap);
  const rowContentWidth = Math.ceil(
    Math.max(0, longestOptionLabelWidth) + rowTextInset * 2 + glyphSlotWidth,
  );
  const contentWidth = columns === 2
    ? Math.max(0, triggerVisualWidth, rowContentWidth * 2 + columnGap)
    : Math.max(0, triggerVisualWidth, rowContentWidth);
  return Math.ceil(contentWidth + panelPadding * 2);
}

export type DropdownOpenDirection = 'down' | 'up';

export interface DropdownPopoverOptions {
  panelWidth: number;
  rowHitHeight?: number;
  rowPitch?: number;
  panelPadding?: number;
  triggerGap?: number;
  clampMargin?: number;
  safeFrame?: RectEdges;
}

export interface DropdownPopoverLayout {
  panel: Rect;
  rows: Rect[];
  /** Number of equal option columns after the optional all-row. */
  columns: 1 | 2;
  /** The all-row separator, when the menu uses the two-column layout. */
  separator: Rect | null;
  direction: DropdownOpenDirection;
  rowHitHeight: number;
  rowPitch: number;
  rowGap: number;
  panelPadding: number;
  clampMargin: number;
}

export const TITLE_SAFE_EDGES: RectEdges = {
  left: theme.design.titleSafe.left,
  right: theme.design.titleSafe.right,
  top: theme.design.titleSafe.top,
  bottom: theme.design.titleSafe.bottom,
};

/** Turn an edge frame into the rectangle it encloses. */
export function rectFromEdges(edges: RectEdges): Rect {
  return {
    x: edges.left,
    y: edges.top,
    width: edges.right - edges.left,
    height: edges.bottom - edges.top,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * Place a dropdown panel from the trigger's world-space hit bounds. Horizontal
 * placement is clamped to the title-safe frame. A down-opening panel wins when
 * it fits exactly; otherwise the panel flips upward and is vertically clamped
 * to the same frame.
 */
export function dropdownPopoverLayout(
  triggerBounds: Rect,
  optionCount: number,
  opts: DropdownPopoverOptions,
): DropdownPopoverLayout {
  const safe = opts.safeFrame ?? TITLE_SAFE_EDGES;
  const rowHitHeight = Math.max(theme.control.minHitHeight, 44, opts.rowHitHeight ?? DROPDOWN_GEOMETRY.rowHitHeight);
  const rowPitch = Math.max(rowHitHeight + GAP_FLOORS.ordinary, opts.rowPitch ?? DROPDOWN_GEOMETRY.rowPitch);
  const rowGap = rowPitch - rowHitHeight;
  const panelPadding = Math.max(0, opts.panelPadding ?? DROPDOWN_GEOMETRY.panelPadding);
  const triggerGap = Math.max(0, opts.triggerGap ?? DROPDOWN_GEOMETRY.triggerGap);
  const clampMargin = Math.max(0, opts.clampMargin ?? DROPDOWN_GEOMETRY.clampMargin);
  const count = normalizedDropdownOptionCount(optionCount);
  const columns = dropdownColumnCount(count);
  const separatorHeight = columns === 2 ? DROPDOWN_GEOMETRY.separatorHeight : 0;
  const gridRows = columns === 2 ? Math.ceil(Math.max(0, count - 1) / columns) : 0;
  const trackCount = columns === 2 ? (count > 0 ? 1 + gridRows : 0) : count;
  const maxWidth = Math.max(0, safe.right - safe.left - clampMargin * 2);
  const panelWidth = Math.min(Math.max(0, opts.panelWidth), maxWidth);
  const panelHeight = panelPadding * 2 + trackCount * rowPitch + separatorHeight;
  const minX = safe.left + clampMargin;
  const maxX = safe.right - clampMargin - panelWidth;
  const panelX = clamp(triggerBounds.x, minX, maxX);

  const downY = triggerBounds.y + triggerBounds.height + triggerGap;
  const opensDown = downY + panelHeight <= safe.bottom - clampMargin;
  const direction: DropdownOpenDirection = opensDown ? 'down' : 'up';
  const requestedY = opensDown
    ? downY
    : triggerBounds.y - triggerGap - panelHeight;
  const minY = safe.top + clampMargin;
  const maxY = safe.bottom - clampMargin - panelHeight;
  const panelY = clamp(requestedY, minY, maxY);
  const panel = { x: panelX, y: panelY, width: panelWidth, height: panelHeight };
  const rowWidth = Math.max(0, panelWidth - panelPadding * 2);
  const columnGap = columns === 2 ? DROPDOWN_GEOMETRY.columnGap : 0;
  const columnWidth = columns === 2
    ? Math.max(0, (rowWidth - columnGap) / columns)
    : rowWidth;
  const rows = Array.from({ length: count }, (_, index) => {
    if (columns === 1 || index === 0) {
      return {
        x: panelX + panelPadding,
        y: panelY + panelPadding + (columns === 2 ? 0 : index * rowPitch) + (rowPitch - rowHitHeight) / 2,
        width: rowWidth,
        height: rowHitHeight,
      };
    }
    const offset = index - 1;
    const row = offset % gridRows;
    const column = Math.floor(offset / gridRows);
    return {
      x: panelX + panelPadding + column * (columnWidth + columnGap),
      y: panelY + panelPadding + rowPitch + separatorHeight + row * rowPitch + (rowPitch - rowHitHeight) / 2,
      width: columnWidth,
      height: rowHitHeight,
    };
  });
  const separator = columns === 2
    ? {
        x: panelX + panelPadding,
        y: panelY + panelPadding + rowPitch,
        width: rowWidth,
        height: separatorHeight,
      }
    : null;

  return {
    panel,
    rows,
    columns,
    separator,
    direction,
    rowHitHeight,
    rowPitch,
    rowGap,
    panelPadding,
    clampMargin,
  };
}

/**
 * Anchor a rectangle to an edge, corner, or centerline of a frame. Offsets are
 * applied to the resulting top-left coordinate and are therefore caller-owned.
 */
export function anchoredRect(
  anchor: RectAnchor,
  width: number,
  height: number,
  frame: RectEdges = theme.design.titleSafe,
  offset: Point = { x: 0, y: 0 },
): Rect {
  const centerX = (frame.left + frame.right) / 2;
  const centerY = (frame.top + frame.bottom) / 2;
  const xByAnchor: Record<RectAnchor, number> = {
    'top-left': frame.left,
    'top-center': centerX - width / 2,
    'top-right': frame.right - width,
    'center-left': frame.left,
    center: centerX - width / 2,
    'center-right': frame.right - width,
    'bottom-left': frame.left,
    'bottom-center': centerX - width / 2,
    'bottom-right': frame.right - width,
  };
  const yByAnchor: Record<RectAnchor, number> = {
    'top-left': frame.top,
    'top-center': frame.top,
    'top-right': frame.top,
    'center-left': centerY - height / 2,
    center: centerY - height / 2,
    'center-right': centerY - height / 2,
    'bottom-left': frame.bottom - height,
    'bottom-center': frame.bottom - height,
    'bottom-right': frame.bottom - height,
  };
  return { x: xByAnchor[anchor] + offset.x, y: yByAnchor[anchor] + offset.y, width, height };
}

/** True when the inner rectangle is fully contained, including edge-touching. */
export function isRectContained(inner: Rect, outer: Rect, epsilon = 0): boolean {
  return (
    inner.x >= outer.x - epsilon &&
    inner.y >= outer.y - epsilon &&
    inner.x + inner.width <= outer.x + outer.width + epsilon &&
    inner.y + inner.height <= outer.y + outer.height + epsilon
  );
}

/** True when the rectangle is fully inside the title-safe frame. */
export function isInsideTitleSafe(rect: Rect, frame: RectEdges = theme.design.titleSafe): boolean {
  return isRectContained(rect, rectFromEdges(frame));
}

/**
 * Inflate a visual rectangle to the minimum hit floors, centered on its visual
 * bounds. This is the world-space equivalent of inflateHitArea's centered
 * local-space `setTo` calculation when the object has unit scale.
 */
export function inflateHitRect(
  visual: Rect,
  minHitWidth: number,
  minHitHeight: number,
): Rect {
  const width = Math.max(visual.width, minHitWidth);
  const height = Math.max(visual.height, minHitHeight);
  return {
    x: visual.x + (visual.width - width) / 2,
    y: visual.y + (visual.height - height) / 2,
    width,
    height,
  };
}

/** Return both contracts for a control: its visual rect and final hit rect. */
export function controlBounds(
  visual: Rect,
  floors: HitFloors = theme.control,
): ControlBounds {
  return {
    visual: { ...visual },
    hit: inflateHitRect(visual, floors.minHitWidth, floors.minHitHeight),
  };
}

/** The visual text padding used by the shared button recipes. */
export function controlPadding(size: ControlSize): number {
  return size === 'sm' ? theme.space(2) : theme.space(3);
}

/**
 * Predict the shared button's final visual and hit bounds before creating it.
 * The visual rectangle is centered at the origin, matching a themedButton's
 * unscaled child Zone and Container coordinate system.
 */
export function measureThemedButton(
  labelWidth: number,
  size: ControlSize = 'md',
  minWidth = 0,
  padding = controlPadding(size),
  labelHeight = 0,
): ThemedButtonMeasurement {
  const safeLabelWidth = Math.max(0, labelWidth);
  const safePadding = Math.max(0, padding);
  const height = Math.max(size === 'sm' ? theme.control.heightSm : theme.control.heightMd,
    labelHeight > 0 ? Math.ceil(labelHeight + theme.space(2)) : 0);
  const width = Math.max(minWidth, Math.ceil(safeLabelWidth + safePadding * 2));
  const visual = {
    x: -width / 2,
    y: -height / 2,
    width,
    height,
  };
  const bounds = controlBounds(visual);
  return {
    ...bounds,
    size,
    labelWidth: safeLabelWidth,
    padding: safePadding,
    width,
    height,
    hitWidth: bounds.hit.width,
    hitHeight: bounds.hit.height,
  };
}

/** Place a visual control so its centered hit rectangle is inside a frame. */
export function anchoredControlBounds(
  anchor: RectAnchor,
  visualWidth: number,
  visualHeight: number,
  frame: RectEdges = theme.design.titleSafe,
  floors: HitFloors = theme.control,
  offset: Point = { x: 0, y: 0 },
): ControlBounds {
  const width = Math.max(0, visualWidth);
  const height = Math.max(0, visualHeight);
  const hitWidth = Math.max(width, floors.minHitWidth);
  const hitHeight = Math.max(height, floors.minHitHeight);
  const hit = anchoredRect(anchor, hitWidth, hitHeight, frame, offset);
  return {
    hit,
    visual: {
      x: hit.x + (hit.width - width) / 2,
      y: hit.y + (hit.height - height) / 2,
      width,
      height,
    },
  };
}

function centeredRect(centerX: number, centerY: number, size: RectSize): Rect {
  return {
    x: centerX - size.width / 2,
    y: centerY - size.height / 2,
    width: size.width,
    height: size.height,
  };
}

/** The pager label's centre, from the pager's x: centre a pager at `cx - PAGER_CENTER_OFFSET`. */
export const PAGER_CENTER_OFFSET = 51;

/**
 * Where the currency badge hangs on every screen that shows one: its RIGHT
 * edge on the title-safe frame's right edge, centred on the shared header
 * line. The badge is right-origin text, so this is the point its text is
 * placed at. Five scenes placed it by hand at x 1250 until the 1.8 cut
 * (2026-09-23), 34px outside the frame the design system reserves for
 * currency; the shared scene header already anchored it here.
 */
export const HEADER_CURRENCY_ANCHOR: Readonly<Point> = {
  x: theme.design.safeRight,
  y: theme.design.headerCenterY,
};

/**
 * A screen's title and the one line under it. The title is centred on the
 * frame, on the shared header line (the back button's row), in the recipe the
 * shared scene header uses (display face, h1, bold); at that size its box fits
 * the 44px header track. The subtitle hangs one grid step below the track, so
 * it never shares a band with the back button or the gold badge. Seven menus
 * set a 44px title centred at y 44-52 until 1.8.1 (2026-09-25), which started
 * its box above the frame's top edge (y 36).
 *
 * `fontSize` is read live (the h1 role at the text size in force: 28, 30, 32),
 * so a title built after a text-size change takes it.
 */
export const SCENE_TITLE = {
  x: theme.design.safeCenterX,
  y: theme.design.headerCenterY,
  get fontSize(): number {
    return theme.type.h1;
  },
  /** Top edge of the line under the title (text origin 0.5, 0). */
  subtitleTop: theme.design.safeTop + theme.control.minHitHeight + theme.space(1),
} as const;

export interface HeaderFooterLayoutOptions {
  backVisual: RectSize;
  titleVisual: RectSize;
  currencyVisual: RectSize;
  footerActionVisuals?: readonly RectSize[];
  footerGap?: number;
}

export interface HeaderFooterLayout {
  headerTrack: Rect;
  footerTrack: Rect;
  back: ControlBounds;
  titleTrack: Rect;
  title: Rect;
  currency: Rect;
  footerActionTrack: Rect;
  footerActions: ControlBounds[];
  tracksInsideTitleSafe: boolean;
}

/**
 * Derive the shared page header/footer tracks from the title-safe frame. The
 * returned footer action bounds are centered on the canonical footer line and
 * use hit widths when calculating the cluster, so isolation is measurable
 * before Phaser objects are created.
 */
export function sceneHeaderFooterLayout(opts: HeaderFooterLayoutOptions): HeaderFooterLayout {
  const headerTrack = anchoredRect(
    'top-left',
    theme.design.safeWidth,
    theme.control.minHitHeight,
  );
  const footerTrack = anchoredRect(
    'bottom-left',
    theme.design.safeWidth,
    theme.control.minHitHeight,
  );
  const back = anchoredControlBounds(
    'top-left',
    opts.backVisual.width,
    opts.backVisual.height,
  );
  const currency = centeredRect(
    HEADER_CURRENCY_ANCHOR.x - opts.currencyVisual.width / 2,
    HEADER_CURRENCY_ANCHOR.y,
    opts.currencyVisual,
  );
  const trackGap = theme.space(6);
  const titleTrack = {
    x: back.hit.x + back.hit.width + trackGap,
    y: headerTrack.y,
    width: Math.max(0, currency.x - trackGap - (back.hit.x + back.hit.width + trackGap)),
    height: headerTrack.height,
  };
  const title = centeredRect(
    titleTrack.x + titleTrack.width / 2,
    theme.design.headerCenterY,
    opts.titleVisual,
  );

  const footerGap = opts.footerGap ?? theme.space(2);
  const footerVisuals = opts.footerActionVisuals ?? [];
  const footerMeasured = footerVisuals.map((visual) =>
    controlBounds({ x: 0, y: 0, width: visual.width, height: visual.height }),
  );
  const footerHitWidth = footerMeasured.reduce((sum, bounds) => sum + bounds.hit.width, 0);
  const totalFooterWidth = footerHitWidth + Math.max(0, footerMeasured.length - 1) * footerGap;
  let cursor = theme.design.safeCenterX - totalFooterWidth / 2;
  const footerActions = footerMeasured.map((bounds) => {
    const hit = {
      x: cursor,
      y: theme.design.footerCenterY - bounds.hit.height / 2,
      width: bounds.hit.width,
      height: bounds.hit.height,
    };
    cursor += bounds.hit.width + footerGap;
    return {
      hit,
      visual: {
        x: hit.x + (hit.width - bounds.visual.width) / 2,
        y: hit.y + (hit.height - bounds.visual.height) / 2,
        width: bounds.visual.width,
        height: bounds.visual.height,
      },
    };
  });
  const tracks = [
    headerTrack,
    footerTrack,
    back.hit,
    titleTrack,
    currency,
    ...footerActions.map((action) => action.hit),
  ];
  return {
    headerTrack,
    footerTrack,
    back,
    titleTrack,
    title,
    currency,
    footerActionTrack: footerTrack,
    footerActions,
    tracksInsideTitleSafe: tracks.every((rect) => isInsideTitleSafe(rect)),
  };
}

/**
 * The lightest dim a modal may sit on. Callers asked for anything from 0.45
 * to 0.92, and below about 0.75 the screen behind reads through as a second
 * layer of UI (the 2026-10-08 UI review). Lighter requests are raised to this.
 */
export const MODAL_DIM_FLOOR = 0.78;

/**
 * The dim alpha a modal shell actually draws: the caller's request (or the
 * theme default), never lighter than `MODAL_DIM_FLOOR`, and never lighter
 * than the theme's own modal dim when that is opaque (high contrast).
 */
export function modalDimAlpha(requested: number | undefined, themeDim: number): number {
  const floor = themeDim >= 1 ? 1 : MODAL_DIM_FLOOR;
  return Math.min(1, Math.max(requested ?? themeDim, floor));
}

/**
 * High contrast's scene-art dim: one uniform scrim on every screen. Six
 * screens used to go fully opaque in high contrast, dropping their art, while
 * the rest kept their standard dim; the owner ruled on 2026-10-08 to keep the
 * art everywhere behind one dark scrim.
 */
export const HIGH_CONTRAST_BACKDROP_DIM = 0.8;

/** The dim a scene backdrop draws: its own in standard contrast, the uniform scrim in high contrast. */
export function backdropDimAlpha(requested: number | undefined, highContrast: boolean): number {
  return highContrast ? HIGH_CONTRAST_BACKDROP_DIM : requested ?? 0;
}

export interface ModalShellLayoutOptions {
  width: number;
  height: number;
  x?: number;
  y?: number;
  panelPadding?: number;
  trackGap?: number;
  titleTrackHeight?: number;
  footerTrackHeight?: number;
  closeHitWidth?: number;
  closeHitHeight?: number;
  /** False when the shell draws no close button, so no title space is held for one. */
  hasClose?: boolean;
}

export interface ModalShellLayout {
  panel: Rect;
  inner: Rect;
  titleTrack: Rect;
  /**
   * The title track trimmed equally on both sides, so a centred title sits on
   * the panel's centre line, not the close-shortened track's.
   */
  centredTitleTrack: Rect;
  contentBounds: Rect;
  /** Alias for callers that think in terms of reserved tracks. */
  contentTrack: Rect;
  footerTrack: Rect;
  closeTrack: Rect;
  fits: boolean;
  tracksInsidePanel: boolean;
  tracksInsideTitleSafe: boolean;
}

/**
 * Reserve non-intersecting modal tracks. The 24px inset is a hard minimum;
 * title/content/footer rows use a 16px inter-track gap and 44px hit-height
 * defaults, while the close track consumes the measured close target.
 */
export function modalShellLayout(opts: ModalShellLayoutOptions): ModalShellLayout {
  const x = opts.x ?? theme.design.centerX;
  const y = opts.y ?? theme.design.centerY;
  const panel = {
    x: x - opts.width / 2,
    y: y - opts.height / 2,
    width: opts.width,
    height: opts.height,
  };
  const padding = Math.max(theme.space(6), opts.panelPadding ?? theme.space(6));
  const trackGap = Math.max(theme.space(4), opts.trackGap ?? theme.space(4));
  const inner = {
    x: panel.x + padding,
    y: panel.y + padding,
    width: Math.max(0, panel.width - padding * 2),
    height: Math.max(0, panel.height - padding * 2),
  };
  const titleHeight = Math.max(theme.control.minHitHeight, opts.titleTrackHeight ?? theme.control.minHitHeight);
  const footerHeight = Math.max(theme.control.minHitHeight, opts.footerTrackHeight ?? theme.control.minHitHeight);
  const closeWidth = Math.max(theme.control.minHitWidth, opts.closeHitWidth ?? theme.control.minHitWidth);
  const closeHeight = Math.max(theme.control.minHitHeight, opts.closeHitHeight ?? theme.control.minHitHeight);
  const closeTrack = {
    x: inner.x + inner.width - closeWidth,
    y: inner.y,
    width: closeWidth,
    height: closeHeight,
  };
  const closeReach = opts.hasClose === false ? 0 : closeWidth + trackGap;
  const titleTrack = {
    x: inner.x,
    y: inner.y,
    width: Math.max(0, inner.width - closeReach),
    height: titleHeight,
  };
  const centredTitleTrack = {
    x: inner.x + closeReach,
    y: inner.y,
    width: Math.max(0, inner.width - closeReach * 2),
    height: titleHeight,
  };
  const footerTrack = {
    x: inner.x,
    y: inner.y + inner.height - footerHeight,
    width: inner.width,
    height: footerHeight,
  };
  const contentTop = titleTrack.y + titleTrack.height + trackGap;
  const contentBottom = footerTrack.y - trackGap;
  const contentY = Math.min(contentTop, contentBottom);
  const contentBounds = {
    x: inner.x,
    y: contentY,
    width: inner.width,
    height: Math.max(0, contentBottom - contentY),
  };
  const tracks = [titleTrack, contentBounds, footerTrack, closeTrack];
  return {
    panel,
    inner,
    titleTrack,
    centredTitleTrack,
    contentBounds,
    contentTrack: contentBounds,
    footerTrack,
    closeTrack,
    fits: titleTrack.width > 0 && contentBottom >= contentTop,
    tracksInsidePanel: tracks.every((rect) => isRectContained(rect, panel)),
    tracksInsideTitleSafe: tracks.every((rect) => isInsideTitleSafe(rect)),
  };
}

function axisOverlap(aStart: number, aSize: number, bStart: number, bSize: number): number {
  return Math.min(aStart + aSize, bStart + bSize) - Math.max(aStart, bStart);
}

function signedAxisGap(overlap: number): number {
  if (overlap === 0) return 0;
  return -overlap;
}

export interface RectGap {
  /** Signed separation along each axis: positive gap, negative overlap. */
  x: number;
  y: number;
  /** The relevant 2D clearance: negative for an area overlap. */
  gap: number;
  intersects: boolean;
}

/**
 * Measure inactive space between two rectangles. For a row, `gap` is the x
 * clearance; for a column it is the y clearance. For diagonal rectangles it
 * uses the smaller edge clearance. If both axes overlap, it reports the
 * shallowest negative overlap, preserving useful collision magnitude.
 */
export function inactiveGap(first: Rect, second: Rect): RectGap {
  const overlapX = axisOverlap(first.x, first.width, second.x, second.width);
  const overlapY = axisOverlap(first.y, first.height, second.y, second.height);
  const x = signedAxisGap(overlapX);
  const y = signedAxisGap(overlapY);
  const intersects = overlapX > 0 && overlapY > 0;

  let gap: number;
  if (intersects) gap = -Math.min(overlapX, overlapY);
  else if (overlapX > 0) gap = y;
  else if (overlapY > 0) gap = x;
  else gap = Math.min(x, y);

  return { x, y, gap, intersects };
}

export type ClusterMode = 'ordinary' | 'compactTouch';

export interface ClusterControl {
  id: string;
  visual: Rect;
  floors?: HitFloors;
  destructive?: boolean;
  /** Controls on different tracks are isolated even if their coordinates are close. */
  track?: string | number;
}

export interface ClusterControlBounds extends ControlBounds {
  id: string;
  destructive: boolean;
  track?: string | number;
}

export interface ClusterPairMeasurement {
  firstId: string;
  secondId: string;
  gap: RectGap;
  requiredGap: number;
  isolatedByTrack: boolean;
  meetsFloor: boolean;
}

export interface ControlClusterMeasurement {
  mode: ClusterMode;
  controls: ClusterControlBounds[];
  pairs: ClusterPairMeasurement[];
  /** Minimum geometric gap across all pairs, before track exemptions. */
  minimumGap: number;
  /** True when every pair meets its ordinary/compact/destructive requirement. */
  meetsFloor: boolean;
  /** Compact touch clusters are recommended to stay within 12–16px. */
  withinCompactTouchRange: boolean;
}

/**
 * Compute final hit rectangles and measurable pairwise isolation for a row or
 * column of controls. Destructive controls require 24px unless their track is
 * explicitly different from the neighboring control's track.
 */
export function measureControlCluster(
  controls: readonly ClusterControl[],
  mode: ClusterMode = 'ordinary',
): ControlClusterMeasurement {
  const measured = controls.map((control) => {
    const bounds = controlBounds(control.visual, control.floors ?? theme.control);
    return {
      ...bounds,
      id: control.id,
      destructive: control.destructive ?? false,
      track: control.track,
    };
  });
  const pairs: ClusterPairMeasurement[] = [];
  for (let firstIndex = 0; firstIndex < measured.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < measured.length; secondIndex += 1) {
      const first = measured[firstIndex];
      const second = measured[secondIndex];
      const destructive = first.destructive || second.destructive;
      const requiredGap = destructive
        ? GAP_FLOORS.destructive
        : mode === 'compactTouch'
          ? GAP_FLOORS.compactTouch
          : GAP_FLOORS.ordinary;
      const isolatedByTrack =
        first.track !== undefined && second.track !== undefined && first.track !== second.track;
      const gap = inactiveGap(first.hit, second.hit);
      pairs.push({
        firstId: first.id,
        secondId: second.id,
        gap,
        requiredGap,
        isolatedByTrack,
        meetsFloor: isolatedByTrack || gap.gap >= requiredGap,
      });
    }
  }
  return {
    mode,
    controls: measured,
    pairs,
    minimumGap: pairs.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...pairs.map((pair) => pair.gap.gap)),
    meetsFloor: pairs.every((pair) => pair.meetsFloor),
    withinCompactTouchRange:
      mode !== 'compactTouch' ||
      pairs.every(
        (pair) => pair.isolatedByTrack ||
          (pair.gap.gap >= COMPACT_TOUCH_GAP_RANGE.min && pair.gap.gap <= COMPACT_TOUCH_GAP_RANGE.max),
      ),
  };
}

// ---------------------------------------------------------------------------
// Glossary scene frame
// ---------------------------------------------------------------------------

/**
 * The Glossary is a browsable reference that grows every time a set adds a
 * keyword or a mechanic, so nothing about its frame may be pinned to the
 * current term count. The old page hard-coded a Y for each section heading and
 * silently collided once Combat Traits reached twelve entries; this geometry is
 * a fixed chrome frame plus a measured, scrolling list, so the only thing that
 * changes when a term is added is how far the list scrolls.
 */
export interface GlossaryFrame {
  rail: Rect;
  /** Panel holding the search field, the section heading, and the list. */
  content: Rect;
  search: Rect;
  heading: Point;
  /** Top-left of the section note, on its own band under the heading. */
  note: Point;
  /** Divider between the heading block and the scrolling list. */
  dividerY: number;
  /** Scroll viewport for the term rows, in design-space coordinates. */
  list: Rect;
  /** Vertical pitch of one rail tab, hit floors included. */
  railRowPitch: number;
  railRowHeight: number;
  railFirstRowY: number;
}

const GLOSSARY_FRAME_PADDING = theme.space(5);

export function glossaryFrame(): GlossaryFrame {
  const { design } = theme;
  // Both panels sit on the title-safe frame's side edges. They ran from x 48
  // to 1232 until the 1.8 cut (2026-09-23), which put the panel borders and
  // the rail tabs' left edge outside the frame.
  const outerX = design.safeLeft;
  const top = 112;
  const bottom = design.safeBottom;
  const height = bottom - top;
  const railWidth = 236;
  const gutter = theme.space(4);
  const contentX = outerX + railWidth + gutter;
  const contentWidth = design.safeRight - contentX;
  const pad = GLOSSARY_FRAME_PADDING;
  const searchHeight = theme.control.heightSm;
  const searchWidth = 320;
  const headingRowY = top + pad;
  // The note gets its own band. Sharing the heading's band overlapped it by a
  // few pixels at the left margin, which reads as a rendering fault rather than
  // as tight spacing (preview probe 2026-08-24). The band is reserved whether
  // or not the active section has a note, so the divider never moves between
  // tabs.
  const noteY = headingRowY + Math.max(searchHeight, theme.type.h2) + theme.space(1);
  const noteHeight = theme.type.caption + theme.space(1);
  const dividerY = noteY + noteHeight + theme.space(2);
  const listY = dividerY + theme.space(3);
  const railRowHeight = theme.control.minHitHeight;
  return {
    rail: { x: outerX, y: top, width: railWidth, height },
    content: { x: contentX, y: top, width: contentWidth, height },
    search: {
      x: contentX + contentWidth - pad - searchWidth,
      y: headingRowY,
      width: searchWidth,
      height: searchHeight,
    },
    heading: { x: contentX + pad, y: headingRowY + searchHeight / 2 },
    note: { x: contentX + pad, y: noteY },
    dividerY,
    list: {
      x: contentX + theme.space(4),
      y: listY,
      width: contentWidth - theme.space(8),
      height: top + height - pad - listY,
    },
    railRowPitch: railRowHeight + GAP_FLOORS.ordinary,
    railRowHeight,
    railFirstRowY: top + pad,
  };
}

/** Measured Phaser Text heights for one side-by-side glossary row. */
export interface GlossaryRowMeasurement {
  nameHeight: number;
  descriptionHeight: number;
}

export interface GlossaryRowRect extends Rect {
  /** Baseline-free vertical centre of the row, for origin-0.5 text. */
  centerY: number;
}

export interface GlossaryRowColumns {
  iconX: number;
  nameX: number;
  nameWidth: number;
  descriptionX: number;
  descriptionWidth: number;
  badgeX: number;
}

export interface GlossaryRowsLayoutOptions {
  /** Sections whose terms carry a trait icon reserve an icon gutter. */
  hasIcons?: boolean;
  /** The cross-section results view labels each row with its section. */
  hasBadge?: boolean;
  rowGap?: number;
  rowPaddingY?: number;
  rowPaddingX?: number;
  minRowHeight?: number;
}

export interface GlossaryRowsLayout {
  columns: GlossaryRowColumns;
  rows: GlossaryRowRect[];
  contentHeight: number;
  maxScroll: number;
  overflow: boolean;
  /** Centre x of the scroll rail, in the gutter right of the row plates. */
  railX: number;
}

/**
 * Flow term rows down a fixed-width list from their rendered text heights.
 * Rows are name-left / description-right, so a row is as tall as its taller
 * column: long reminder copy grows its own row instead of overrunning the next.
 */
export function glossaryRowsLayout(
  measurements: readonly GlossaryRowMeasurement[],
  viewport: RectSize,
  opts: GlossaryRowsLayoutOptions = {},
): GlossaryRowsLayout {
  const rowGap = Math.max(0, opts.rowGap ?? theme.space(1.5));
  const rowPaddingY = Math.max(0, opts.rowPaddingY ?? theme.space(2));
  const rowPaddingX = Math.max(0, opts.rowPaddingX ?? theme.space(3.5));
  const minRowHeight = Math.max(0, opts.minRowHeight ?? theme.space(9));
  const iconWidth = opts.hasIcons ? theme.space(9) : 0;
  const badgeWidth = opts.hasBadge ? theme.space(24) : 0;
  // The scroll rail gets its own gutter right of the row plates. It used to
  // sit inside them, where the plates painted over it and the list read as
  // having no scrollbar (owner, 2026-10-09).
  const railWidth = theme.space(4);
  const width = Math.max(0, viewport.width - railWidth);
  const nameWidth = theme.space(42);
  const columnGap = theme.space(4);
  const descriptionX = rowPaddingX + iconWidth + nameWidth + columnGap;
  const columns: GlossaryRowColumns = {
    iconX: rowPaddingX + iconWidth / 2,
    nameX: rowPaddingX + iconWidth,
    nameWidth,
    descriptionX,
    descriptionWidth: Math.max(0, width - descriptionX - rowPaddingX - badgeWidth),
    badgeX: width - rowPaddingX,
  };

  const rows: GlossaryRowRect[] = [];
  let cursor = 0;
  for (const measurement of measurements) {
    const tallest = Math.max(Math.max(0, measurement.nameHeight), Math.max(0, measurement.descriptionHeight));
    const height = Math.max(minRowHeight, tallest + rowPaddingY * 2);
    rows.push({ x: 0, y: cursor, width, height, centerY: cursor + height / 2 });
    cursor += height + rowGap;
  }

  const contentHeight = rows.length === 0 ? 0 : cursor - rowGap;
  const maxHeight = Math.max(0, viewport.height);
  return {
    columns,
    rows,
    contentHeight,
    maxScroll: Math.max(0, contentHeight - maxHeight),
    overflow: contentHeight > maxHeight,
    railX: width + railWidth / 2,
  };
}

// ---------------------------------------------------------------------------
// Gauntlet tower
// ---------------------------------------------------------------------------

/**
 * The tower is a ladder whose length is the tower's length: it grew from 12
 * rungs to 22 and the old layout divided a fixed 500px column by the rung
 * count, so rows shrank to ~24px with ~12px plates behind a 16px font. Worse,
 * the row placed its name at a fixed left offset with NO width cap and its
 * difficulty stars at a fixed right offset inside the same box, so a long
 * avatar name ran underneath the stars (user report 2026-08-24).
 *
 * The fix is structural rather than a smaller font: rows keep a readable pitch,
 * the column scrolls, and the star column is subtracted from the name's width
 * budget here so the two can never occupy the same pixels.
 */
/** The tower's scrollbar: a thin rail one step right of the viewport, and a wider thumb centred on it. */
export const GAUNTLET_TOWER_SCROLLBAR = {
  /** From the viewport's right edge to the rail's left edge. */
  gap: theme.space(2),
  railWidth: theme.space(0.5),
  thumbWidth: theme.space(1.5),
} as const;

/** How far the scrollbar column reaches past the viewport's right edge. */
const TOWER_SCROLLBAR_REACH =
  GAUNTLET_TOWER_SCROLLBAR.gap +
  (GAUNTLET_TOWER_SCROLLBAR.railWidth + GAUNTLET_TOWER_SCROLLBAR.thumbWidth) / 2;

/**
 * The Gauntlet tower's scroll viewport, anchored so the rows AND the scrollbar
 * beside them end on the title-safe frame's right edge. The viewport sat at
 * x 820-1240 until the 1.8 cut (2026-09-23), so every rung's tap target ran
 * 24px past the frame and the scrollbar 36px past it.
 */
export const GAUNTLET_TOWER_VIEWPORT: Readonly<Rect> = {
  x: theme.design.safeRight - TOWER_SCROLLBAR_REACH - 420,
  y: 156,
  width: 420,
  // Ends on the detail panel's bottom (the footer hit track's top, 640) so the
  // two columns share a baseline; it ran 16px past the panel until 2026-10-08.
  height: theme.design.footerCenterY - theme.control.minHitHeight / 2 - 156,
};

export interface GauntletTowerLayout {
  /** Scroll viewport in design space; rows are positioned relative to its top. */
  viewport: Rect;
  /** The scrollbar column (the thumb's full sweep), drawn only when the tower overflows. */
  scrollbar: Rect;
  rowPitch: number;
  rowHeight: number;
  rowWidth: number;
  /** Left edge of the status glyph and name text, relative to the row. */
  labelX: number;
  /** Hard width cap for the name; ellipsize past it. */
  labelWidth: number;
  /** Right edge of the reserved star column, relative to the row. */
  starRightX: number;
  contentHeight: number;
  maxScroll: number;
  overflow: boolean;
}

export interface GauntletTowerOptions {
  /** Widest the star column ever renders (three stars at label size). */
  starColumnWidth?: number;
  rowGap?: number;
  rowHeight?: number;
}

export function gauntletTowerLayout(
  rungs: number,
  viewport: Rect,
  opts: GauntletTowerOptions = {},
): GauntletTowerLayout {
  const rowHeight = Math.max(0, opts.rowHeight ?? Math.max(theme.control.minHitHeight, Math.ceil(theme.type.body * 4 / 3) + theme.space(4)));
  const rowGap = Math.max(0, opts.rowGap ?? theme.space(3));
  const rowPitch = rowHeight + rowGap;
  const rowWidth = Math.max(0, viewport.width);
  const padX = theme.space(3);
  const starColumnWidth = Math.max(0, opts.starColumnWidth ?? Math.ceil(theme.space(9) * theme.type.label / theme.typeBase.label));
  // The label clears the selected row's left accent bar (listRowAccentBar).
  const labelX = padX + theme.space(2);
  const count = Math.max(0, rungs);
  const contentHeight = count === 0 ? 0 : count * rowPitch - rowGap;
  const { gap, railWidth, thumbWidth } = GAUNTLET_TOWER_SCROLLBAR;
  return {
    viewport,
    scrollbar: {
      x: viewport.x + viewport.width + gap - (thumbWidth - railWidth) / 2,
      y: viewport.y,
      width: thumbWidth,
      height: viewport.height,
    },
    rowPitch,
    rowHeight,
    rowWidth,
    labelX,
    // The star column and both paddings come out of the name's budget, which
    // is what makes the overlap unrepresentable rather than merely unlikely.
    labelWidth: Math.max(0, rowWidth - labelX - padX - starColumnWidth - theme.space(2)),
    starRightX: rowWidth - padX,
    contentHeight,
    maxScroll: Math.max(0, contentHeight - viewport.height),
    overflow: contentHeight > viewport.height,
  };
}

/**
 * The row gap that makes a whole number of rows fill the viewport exactly, so
 * the ladder rests on whole rows at either end of its scroll (the climb opens
 * at rung 1, at the bottom). As many rows as fit at the default 12px gap,
 * with the leftover height shared between them, so the gap never shrinks.
 */
export function gauntletFittedRowGap(viewportHeight: number, rowHeight: number): number {
  const base = theme.space(3);
  const rows = Math.floor((viewportHeight + base) / (rowHeight + base));
  if (rows < 2) return base;
  return (viewportHeight - rows * rowHeight) / (rows - 1);
}

/**
 * Scroll offset that brings one rung's row fully into view, biased to sit the
 * row a little above centre so the rungs you are climbing toward stay visible.
 * Rows render bottom-up: rung 1 is the LAST row.
 */
export function gauntletScrollToRung(
  rung: number,
  rungs: number,
  layout: GauntletTowerLayout,
): number {
  const rowIndex = Math.max(0, Math.min(rungs - 1, rungs - rung));
  const rowTop = rowIndex * layout.rowPitch;
  const centred = rowTop - layout.viewport.height / 2 + layout.rowHeight / 2;
  return clampScrollOffset(centred, layout.maxScroll);
}
