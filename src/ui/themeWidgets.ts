import Phaser from 'phaser';
import { bindTapButton, inflateHitArea } from '../platform/gestures';
import { colorInt, theme } from './theme';
import { fitMenuName } from './menuText';
import { setFocusTraits } from './focusTargets';
import { ellipsizeText } from './textFit';
import {
  controlFontSize,
  controlStrokeWidth,
  themedButtonColors,
  triggerSelectedMark,
  tabUnderline,
  type ThemedButtonColors,
  type ThemedButtonVariant,
} from './controlStyle';
import {
  anchoredControlBounds,
  controlPadding,
  DROPDOWN_GEOMETRY,
  measureThemedButton,
  modalShellLayout,
  modalDimAlpha,
  PAGER_CENTER_OFFSET,
  sceneHeaderFooterLayout,
  type ControlSize,
  type FocusMetadata,
  type HeaderFooterLayout,
  type ModalShellLayout,
  type Rect,
  type ThemedButtonMeasurement,
} from './layout';
import {
  resolveModalDismissPresentation,
  SceneEscRouter,
  type EscStackEntry,
  type LegacyModalDismissOptions,
  type ModalDismissPreset,
} from './modalDismissPresentation';
import {
  OverlayCoordinator,
  type OverlayLease,
  type OverlayRegistration,
} from './OverlayCoordinator';
import type { BackLabel } from './navigation';
import { formatCount } from './goldFormat';
import { splitIconLabel } from './iconLabel';
import { bakeUiIcon, uiIconSize, uiIconTinted } from './uiIcons';
import { sceneStage } from './SceneBackdrop';

export type ButtonVariant = ThemedButtonVariant;
export type ButtonSize = ControlSize;

export interface ThemedButtonOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  minWidth?: number;
  /** Full labels wrap and grow vertically within this measured text column. */
  maxTextWidth?: number;
  padding?: number;
  onTap?: (pointer: Phaser.Input.Pointer) => void;
  enabled?: boolean;
  focus?: FocusMetadata;
  /**
   * `tab` draws a text tab: a borderless ghost plate, and when the variant is
   * `selected`, a gold label over a gold underline instead of the selected
   * plate (toggles and segments keep the plate).
   */
  look?: 'plate' | 'tab';
}

export interface ThemedButton {
  container: Phaser.GameObjects.Container;
  background: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  inputZone: Phaser.GameObjects.Zone;
  /** Inert metadata: the keyboard's focus manager reads `focusTargets.ts` traits instead. */
  focus?: FocusMetadata;
  getMeasuredBounds(): ThemedButtonMeasurement;
  getMeasuredSize(): {
    visual: { width: number; height: number };
    hit: { width: number; height: number };
  };
  setLabel(label: string): void;
  setVariant(variant: ButtonVariant): void;
  setEnabled(enabled: boolean): void;
}

/** A disabled button's label: visibly off, still readable (a price, a reason). */
const DISABLED_LABEL_ALPHA = 0.72;

/** The close button's width on a phone: the touch floor. */
const COMPACT_CLOSE = 44;

/** The close mark every dialog wears: the drawn icon the phone sheets use, not a small "×". */
export const CLOSE_LABEL = '{close}';

/**
 * Sit a close button's plate on its track's right edge, the edge the dialog's
 * content and footer buttons share. The track is as wide as the hit floor, so
 * a plate centred in it stops short of that edge.
 */
export function placeCloseButton(button: ThemedButton, track: Rect): void {
  button.container.setPosition(track.x + track.width - button.getMeasuredSize().visual.width / 2, track.y + track.height / 2);
}

/** Rounded button chrome with an explicit Zone input target (never the container). */
export function themedButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  initialLabel: string,
  opts: ThemedButtonOptions = {},
): ThemedButton {
  let variant = opts.variant ?? 'ghost';
  const size = opts.size ?? 'md';
  const height = size === 'sm' ? theme.control.heightSm : theme.control.heightMd;
  const fontSize = controlFontSize(size);
  const container = scene.add.container(x, y);
  const background = scene.add.graphics();
  const labelStyle = {
    fontFamily: theme.fonts.ui,
    fontSize: `${fontSize}px`,
    fontStyle: theme.weight.w600,
    color: themedButtonColors(variant).fg,
    align: 'center',
  };
  let iconParts = splitIconLabel(initialLabel);
  const label = scene.add.text(0, 0, iconParts ? iconParts.head : initialLabel, labelStyle).setOrigin(0.5);
  if (opts.maxTextWidth !== undefined) fitMenuName(label, opts.maxTextWidth, Number.POSITIVE_INFINITY);
  const inputZone = scene.add.zone(0, 0, 1, height).setInteractive({ useHandCursor: true });
  container.add([background, label, inputZone]);

  // A label with an icon token (`Buy · {gold} 500`, `{gear} Settings`)
  // draws the icon between its two runs of text. The tail and the icon are
  // made on first use; a tinted icon takes the label's colour.
  let priceTail: Phaser.GameObjects.Text | null = null;
  let coin: Phaser.GameObjects.Image | null = null;
  const coinSize = uiIconSize(fontSize);
  const coinGap = theme.space(1.5);
  const tintIcon = (): void => {
    if (!coin || !iconParts) return;
    if (uiIconTinted(iconParts.icon)) coin.setTint(colorInt(themedButtonColors(variant).fg));
    else coin.clearTint();
  };
  const contentWidth = (): number => {
    if (!iconParts || !priceTail) return label.width;
    return (iconParts.head ? label.width + coinGap : 0) + coinSize + (iconParts.tail ? coinGap + priceTail.width : 0);
  };
  const layoutLabel = (): void => {
    if (iconParts && !priceTail) {
      priceTail = scene.add.text(0, 0, '', labelStyle).setOrigin(0.5);
      coin = scene.add.image(0, 0, bakeUiIcon(scene, iconParts.icon));
      container.addAt([priceTail, coin], container.getIndex(label) + 1);
    }
    if (!iconParts || !priceTail || !coin) {
      label.setX(0);
      priceTail?.setVisible(false);
      coin?.setVisible(false);
      return;
    }
    coin.setTexture(bakeUiIcon(scene, iconParts.icon)).setDisplaySize(coinSize, coinSize);
    tintIcon();
    priceTail.setText(iconParts.tail).setVisible(iconParts.tail !== '');
    coin.setVisible(true);
    let left = -contentWidth() / 2;
    if (iconParts.head) {
      label.setX(left + label.width / 2);
      left += label.width + coinGap;
    }
    coin.setX(left + coinSize / 2);
    left += coinSize + coinGap;
    priceTail.setX(left + priceTail.width / 2);
  };
  layoutLabel();

  let enabled = opts.enabled ?? true;
  let hovered = false;
  const measure = (): ThemedButtonMeasurement => measureThemedButton(contentWidth(), size, opts.minWidth ?? 0, opts.padding,
    opts.maxTextWidth !== undefined ? label.height : 0);
  let measurement = measure();
  const redraw = (): void => {
    measurement = measure();
    const style = themedButtonColors(variant);
    // Disabled fades the plate, not the words: a price or reason on a button
    // the player can't press yet must stay readable (2026-10-08 UI review).
    const plateAlpha = enabled ? 1 : theme.alpha.subtle;
    const tab = opts.look === 'tab';
    background.clear();
    background.fillStyle(colorInt(tab ? themedButtonColors('ghost').bg : style.bg), plateAlpha);
    background.fillRoundedRect(
      measurement.visual.x,
      measurement.visual.y,
      measurement.visual.width,
      measurement.visual.height,
      theme.radius.control,
    );
    // A tab shows its border only on hover; the underline marks the open one.
    if (!tab || hovered) {
      background.lineStyle(
        controlStrokeWidth(hovered, variant),
        colorInt(hovered ? style.hoverStroke : style.stroke),
        hovered ? 1 : theme.alpha.chrome * plateAlpha,
      );
      background.strokeRoundedRect(
        measurement.visual.x,
        measurement.visual.y,
        measurement.visual.width,
        measurement.visual.height,
        theme.radius.control,
      );
    }
    if (tab && variant === 'selected') {
      const bar = tabUnderline(measurement.visual, label.width);
      background.fillStyle(colorInt(theme.colors.gold), 1);
      background.fillRect(bar.x, bar.y, bar.width, bar.height);
    }
    inputZone.setSize(measurement.width, measurement.height);
    // The Zone is the input surface. Re-apply after every label update so a
    // Phaser size/input refresh cannot regress the minimum touch target.
    inflateHitArea(
      inputZone,
      measurement.hitWidth,
      measurement.hitHeight,
    );
  };
  const setEnabled = (next: boolean): void => {
    enabled = next;
    if (!enabled) hovered = false;
    for (const part of [label, priceTail, coin]) part?.setAlpha(enabled ? 1 : DISABLED_LABEL_ALPHA);
    if (enabled) inputZone.setInteractive({ useHandCursor: true });
    else inputZone.disableInteractive();
    redraw();
  };
  const setLabel = (next: string): void => {
    iconParts = splitIconLabel(next);
    label.setText(iconParts ? iconParts.head : next);
    if (opts.maxTextWidth !== undefined) fitMenuName(label, opts.maxTextWidth, Number.POSITIVE_INFINITY);
    layoutLabel();
    for (const part of [label, priceTail, coin]) part?.setAlpha(enabled ? 1 : DISABLED_LABEL_ALPHA);
    redraw();
  };
  const setVariant = (next: ButtonVariant): void => {
    variant = next;
    label.setColor(themedButtonColors(variant).fg);
    priceTail?.setColor(themedButtonColors(variant).fg);
    tintIcon();
    redraw();
  };

  setFocusTraits(inputZone, { primary: () => enabled && variant === 'primary' });
  bindTapButton(scene, inputZone, (pointer) => {
    if (enabled) opts.onTap?.(pointer);
  });
  inputZone.on('pointerover', (pointer: Phaser.Input.Pointer) => {
    if (!pointer.wasTouch && enabled) {
      hovered = true;
      redraw();
    }
  });
  inputZone.on('pointerout', () => {
    hovered = false;
    redraw();
  });
  redraw();
  setEnabled(enabled);

  const getMeasuredBounds = (): ThemedButtonMeasurement => ({
    ...measurement,
    visual: { ...measurement.visual },
    hit: { ...measurement.hit },
  });
  const getMeasuredSize = (): {
    visual: { width: number; height: number };
    hit: { width: number; height: number };
  } => ({
    visual: { width: measurement.visual.width, height: measurement.visual.height },
    hit: { width: measurement.hit.width, height: measurement.hit.height },
  });
  return {
    container,
    background,
    label,
    inputZone,
    focus: opts.focus,
    getMeasuredBounds,
    getMeasuredSize,
    setLabel,
    setVariant,
    setEnabled,
  };
}

export interface RoundedTriggerOptions {
  variant?: Extract<ButtonVariant, 'emphasis' | 'ghost'>;
  size?: ButtonSize;
  minWidth?: number;
  padding?: number;
  selected?: boolean;
  enabled?: boolean;
  onTap?: (pointer: Phaser.Input.Pointer) => void;
  focus?: FocusMetadata;
  /** Optional fixed-width select content with independently colored parts. */
  parts?: {
    label: string;
    value: string;
    maxValueWidth?: number;
  };
}

export interface RoundedTrigger {
  container: Phaser.GameObjects.Container;
  background: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  /** The only interactive object; the containing chrome stays unscaled. */
  inputZone: Phaser.GameObjects.Zone;
  /** Inert metadata: the keyboard's focus manager reads `focusTargets.ts` traits instead. */
  focus?: FocusMetadata;
  getMeasuredBounds(): ThemedButtonMeasurement;
  getMeasuredSize(): {
    visual: { width: number; height: number };
    hit: { width: number; height: number };
  };
  setLabel(label: string): void;
  setValue(value: string): void;
  setOpen(open: boolean): void;
  setVariant(variant: Extract<ButtonVariant, 'emphasis' | 'ghost'>): void;
  setSelected(selected: boolean): void;
  setEnabled(enabled: boolean): void;
  /** Grow (or restore) the visual box; a grid layout stretches triggers to its columns. */
  setMinWidth(width: number): void;
}

/**
 * Rounded select/toggle chrome with a stable visual box and an unscaled Zone
 * input. The x/y API is top-left for compatibility with the older flat Text
 * controls; the internal container remains centered like themedButton.
 */
export function roundedTrigger(
  scene: Phaser.Scene,
  x: number,
  y: number,
  initialLabel: string,
  opts: RoundedTriggerOptions = {},
): RoundedTrigger {
  let variant = opts.variant ?? 'ghost';
  const size = opts.size ?? 'md';
  let selected = opts.selected ?? false;
  let enabled = opts.enabled ?? true;
  let hovered = false;
  let pressed = false;
  let open = false;
  const height = size === 'sm' ? theme.control.heightSm : theme.control.heightMd;
  const fontSize = controlFontSize(size);
  const padding = opts.padding ?? controlPadding(size);
  const parts = opts.parts;
  const container = scene.add.container(0, 0);
  const background = scene.add.graphics();
  const label = scene.add
    .text(0, 0, parts?.label ?? initialLabel, {
      fontFamily: theme.fonts.ui,
      fontSize: `${fontSize}px`,
      fontStyle: theme.weight.w600,
      color: parts ? theme.colors.muted : themedButtonColors(variant).fg,
    })
    .setOrigin(parts ? 0 : 0.5, 0.5);
  const value = parts
    ? scene.add
        .text(0, 0, parts.value, {
          fontFamily: theme.fonts.ui,
          fontSize: `${fontSize}px`,
          fontStyle: theme.weight.w600,
          color: theme.colors.gold,
        })
        .setOrigin(0, 0.5)
    : null;
  const chevron = parts
    ? scene.add
        .text(0, 0, '\u25be', {
          fontFamily: theme.fonts.ui,
          fontSize: `${fontSize}px`,
          fontStyle: theme.weight.w700,
          color: theme.colors.gold,
        })
        .setOrigin(0.5, 0.5)
    : null;
  const inputZone = scene.add.zone(0, 0, 1, height).setInteractive({ useHandCursor: true });
  container.add([background, label]);
  if (value) container.add(value);
  if (chevron) container.add(chevron);
  container.add(inputZone);

  const triggerGap = DROPDOWN_GEOMETRY.triggerGap;
  const glyphSlotWidth = DROPDOWN_GEOMETRY.glyphSlotWidth;
  if (value && parts?.maxValueWidth !== undefined) ellipsizeText(value, parts.maxValueWidth);
  let minWidth = opts.minWidth ?? 0;
  const fixedMeasurement = (): ThemedButtonMeasurement | null => parts
    ? measureThemedButton(
        label.width + triggerGap + Math.max(value?.width ?? 0, parts.maxValueWidth ?? 0) + triggerGap + glyphSlotWidth,
        size,
        minWidth,
        padding,
      )
    : null;
  let measurement = fixedMeasurement() ?? measureThemedButton(label.width, size, minWidth, padding);
  const activeStyle = (): ThemedButtonColors =>
    themedButtonColors(selected && variant === 'ghost' ? 'selected' : variant);
  let placed = false;
  const redraw = (): void => {
    // Keep the trigger's visual left edge fixed when a hover/selection redraw
    // changes its measured label width. FilterBar reflows by that same edge,
    // so redraws must not silently move a CTA back to its construction x.
    const previousLeft = placed ? container.x - measurement.visual.width / 2 : null;
    measurement = fixedMeasurement() ?? measureThemedButton(label.width, size, minWidth, padding);
    const stateStyle = activeStyle();
    background.clear();
    background.fillStyle(colorInt(stateStyle.bg), 1);
    background.fillRoundedRect(
      measurement.visual.x,
      measurement.visual.y,
      measurement.visual.width,
      measurement.visual.height,
      theme.radius.control,
    );
    background.lineStyle(
      controlStrokeWidth(hovered || pressed),
      colorInt(hovered || pressed ? stateStyle.hoverStroke : stateStyle.stroke),
      hovered || pressed ? 1 : theme.alpha.chrome,
    );
    background.strokeRoundedRect(
      measurement.visual.x,
      measurement.visual.y,
      measurement.visual.width,
      measurement.visual.height,
      theme.radius.control,
    );
    // The selected mark: a short gold bar on the bottom edge, over the
    // border, so a selected tab or chip does not differ by colour alone. A
    // select (`parts`) is excluded: its open state flips the chevron.
    if (selected && !parts) {
      const mark = triggerSelectedMark({ visual: measurement.visual, labelWidth: label.width, padding });
      background.fillStyle(colorInt(theme.colors.gold), 1);
      background.fillRect(mark.x, mark.y, mark.width, mark.height);
    }
    if (parts && value && chevron) {
      const textX = measurement.visual.x + padding;
      label.setColor(theme.colors.muted);
      label.setPosition(textX, 0);
      value.setColor(theme.colors.gold);
      value.setPosition(textX + label.width + triggerGap, 0);
      chevron.setColor(theme.colors.gold);
      chevron.setText(open ? '\u25b4' : '\u25be');
      chevron.setPosition(
        measurement.visual.x + measurement.visual.width - padding - glyphSlotWidth / 2,
        0,
      );
    } else {
      label.setColor(stateStyle.fg);
    }
    inputZone.setSize(measurement.width, measurement.height);
    // The Zone is the input surface. Re-apply after every label update so its
    // minimum touch target remains explicit even when Phaser refreshes size.
    inflateHitArea(inputZone, measurement.hitWidth, measurement.hitHeight);
    container.setPosition(
      previousLeft === null ? x + measurement.visual.width / 2 : previousLeft + measurement.visual.width / 2,
      placed ? container.y : y,
    );
    placed = true;
  };
  const setEnabled = (next: boolean): void => {
    enabled = next;
    if (!enabled) {
      hovered = false;
      pressed = false;
    }
    container.setAlpha(enabled ? 1 : theme.alpha.subtle);
    if (enabled) inputZone.setInteractive({ useHandCursor: true });
    else inputZone.disableInteractive();
    redraw();
  };
  const setLabel = (next: string): void => {
    label.setText(next);
    redraw();
  };
  const setValue = (next: string): void => {
    if (value) {
      value.setText(next);
      if (parts?.maxValueWidth !== undefined) ellipsizeText(value, parts.maxValueWidth, next);
    }
    else label.setText(next);
    redraw();
  };
  const setOpen = (next: boolean): void => {
    open = next;
    if (chevron) chevron.setText(open ? '\u25b4' : '\u25be');
    redraw();
  };
  const setVariant = (next: Extract<ButtonVariant, 'emphasis' | 'ghost'>): void => {
    variant = next;
    redraw();
  };
  const setSelected = (next: boolean): void => {
    selected = next;
    redraw();
  };
  const setMinWidth = (next: number): void => {
    minWidth = next;
    redraw();
  };

  bindTapButton(scene, inputZone, (pointer) => {
    if (enabled) opts.onTap?.(pointer);
  });
  inputZone.on('pointerover', (pointer: Phaser.Input.Pointer) => {
    if (!pointer.wasTouch && enabled) {
      hovered = true;
      redraw();
    }
  });
  inputZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
    if (pointer.wasTouch && enabled) {
      pressed = true;
      redraw();
    }
  });
  inputZone.on('pointerup', () => {
    if (pressed) {
      pressed = false;
      redraw();
    }
  });
  inputZone.on('pointerout', () => {
    hovered = false;
    pressed = false;
    redraw();
  });
  redraw();
  setEnabled(enabled);

  // Existing scene consumers use Dropdown.button.setDepth(). Forward that
  // call to the visual container while retaining the Zone as the guard target.
  const zoneSetDepth = inputZone.setDepth.bind(inputZone);
  inputZone.setDepth = (depth: number): Phaser.GameObjects.Zone => {
    container.setDepth(depth);
    zoneSetDepth(depth);
    return inputZone;
  };

  const getMeasuredBounds = (): ThemedButtonMeasurement => ({
    ...measurement,
    visual: { ...measurement.visual },
    hit: { ...measurement.hit },
  });
  const getMeasuredSize = (): {
    visual: { width: number; height: number };
    hit: { width: number; height: number };
  } => ({
    visual: { width: measurement.visual.width, height: measurement.visual.height },
    hit: { width: measurement.hit.width, height: measurement.hit.height },
  });
  return {
    container,
    background,
    label,
    inputZone,
    focus: opts.focus,
    getMeasuredBounds,
    getMeasuredSize,
    setLabel,
    setValue,
    setOpen,
    setVariant,
    setSelected,
    setEnabled,
    setMinWidth,
  };
}

export interface PanelOptions {
  alpha?: number;
  strokeAlpha?: number;
  radius?: number;
}

export function panel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  opts: PanelOptions = {},
): Phaser.GameObjects.Graphics {
  return scene.add
    .graphics()
    .fillStyle(theme.graphics.panelFill, opts.alpha ?? theme.alpha.panel)
    .fillRoundedRect(x, y, width, height, opts.radius ?? theme.radius.panel)
    .lineStyle(theme.control.borderWidth, theme.graphics.panelStroke, opts.strokeAlpha ?? theme.alpha.chrome)
    .strokeRoundedRect(x, y, width, height, opts.radius ?? theme.radius.panel);
}

export type SceneFooterAction = Omit<ThemedButtonOptions, 'onTap'> & {
  label: string;
  onTap?: (pointer: Phaser.Input.Pointer) => void;
};

export interface SceneHeaderFooterOptions {
  title: string;
  backLabel: BackLabel;
  onBack?: (pointer: Phaser.Input.Pointer) => void;
  currency?: GoldBadgeOptions;
  showCurrency?: boolean;
  footerActions?: readonly SceneFooterAction[];
  depth?: number;
  focus?: FocusMetadata;
  backFocus?: FocusMetadata;
}

export interface SceneHeaderFooter {
  container: Phaser.GameObjects.Container;
  back: Phaser.GameObjects.Text;
  title: Phaser.GameObjects.Text;
  currency: GoldBadge;
  footerActions: ThemedButton[];
  layout: HeaderFooterLayout;
  /** Inert metadata: the keyboard's focus manager reads `focusTargets.ts` traits instead. */
  focus?: FocusMetadata;
}

/** Safe-anchored page chrome for Wave 2 scene adoption. */
export function sceneHeaderFooter(
  scene: Phaser.Scene,
  opts: SceneHeaderFooterOptions,
): SceneHeaderFooter {
  const back = backButton(scene, opts.backLabel, opts.onBack, { focus: opts.backFocus });
  const title = scene.add
    .text(0, 0, opts.title, {
      fontFamily: theme.fonts.display,
      fontSize: `${theme.type.h1}px`,
      fontStyle: theme.weight.w700,
      color: theme.colors.heading,
    })
    .setOrigin(0.5);
  const currency = goldBadge(scene, 0, 0, opts.currency);
  const showCurrency = opts.showCurrency ?? true;
  currency.container.setVisible(showCurrency);
  const footerActions = (opts.footerActions ?? []).map((action) => {
    const { label, ...buttonOpts } = action;
    return themedButton(scene, 0, 0, label, buttonOpts);
  });
  const layout = sceneHeaderFooterLayout({
    backVisual: { width: back.width, height: back.height },
    titleVisual: { width: title.width, height: title.height },
    currencyVisual: showCurrency
      ? { width: currency.width(), height: currency.text.height }
      : { width: 0, height: 0 },
    footerActionVisuals: footerActions.map((action) => {
      const size = action.getMeasuredSize().visual;
      return { width: size.width, height: size.height };
    }),
  });
  back.setPosition(layout.back.visual.x, layout.back.visual.y + layout.back.visual.height / 2);
  title.setPosition(layout.title.x + layout.title.width / 2, layout.title.y + layout.title.height / 2);
  currency.container.setPosition(
    layout.currency.x + layout.currency.width,
    layout.currency.y + layout.currency.height / 2,
  );
  footerActions.forEach((action, index) => {
    const visual = layout.footerActions[index].visual;
    action.container.setPosition(visual.x + visual.width / 2, visual.y + visual.height / 2);
  });
  const container = scene.add
    .container(0, 0, [back, title, currency.container, ...footerActions.map((action) => action.container)])
    .setDepth(opts.depth ?? theme.depth.hud);
  return { container, back, title, currency, footerActions, layout, focus: opts.focus };
}

export interface ModalShellOptions {
  width: number;
  height: number;
  x?: number;
  y?: number;
  dimAlpha?: number;
  /**
   * @deprecated Every modal panel is now opaque: a 10% see-through panel let
   * the screen underneath ghost through the copy (2026-10-08 UI review).
   */
  opaque?: boolean;
  /** Named dismissal behavior. Every migrated scene call site sets this. */
  dismissal?: ModalDismissPreset;
  /** @deprecated Use `dismissal`; retained for shared helpers outside this wave. */
  escToClose?: boolean;
  depth?: number;
  /** @deprecated Use `dismissal`; retained for shared helpers outside this wave. */
  showClose?: boolean;
  /** @deprecated Use `dismissal`; retained for shared helpers outside this wave. */
  tapDimToClose?: boolean;
  onClose?: () => void;
  panelPadding?: number;
  trackGap?: number;
  titleTrackHeight?: number;
  footerTrackHeight?: number;
  focus?: FocusMetadata;
  /** Optional Wave 1 registration; omitted callers retain the old lifecycle. */
  coordinator?: OverlayCoordinator;
  registration?: OverlayRegistration;
}

export interface ModalShell {
  container: Phaser.GameObjects.Container;
  dim: Phaser.GameObjects.Rectangle;
  panel: Phaser.GameObjects.Graphics;
  closeButton?: ThemedButton;
  interactiveChildren: Phaser.GameObjects.GameObject[];
  tracks: Pick<ModalShellLayout, 'titleTrack' | 'centredTitleTrack' | 'contentBounds' | 'footerTrack' | 'closeTrack'>;
  contentBounds: Rect;
  /** Inert metadata: the keyboard's focus manager reads `focusTargets.ts` traits instead. */
  focus?: FocusMetadata;
  /** The coordinator lease when this shell was registered, if any. */
  overlayLease?: OverlayLease;
  close(): void;
  isTop(): boolean;
}

/** One Esc route per running scene; see `SceneEscRouter` for the rules. */
const SCENE_ESC_ROUTERS = new WeakMap<Phaser.Scene, SceneEscRouter>();

function sceneEscRouter(scene: Phaser.Scene): SceneEscRouter {
  let router = SCENE_ESC_ROUTERS.get(scene);
  if (!router) {
    const created = new SceneEscRouter();
    router = created;
    SCENE_ESC_ROUTERS.set(scene, created);
    // Scenes are reused across restarts; each run gets a fresh stack. Shells
    // hold their own router reference, so their teardown is unaffected.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (SCENE_ESC_ROUTERS.get(scene) === created) SCENE_ESC_ROUTERS.delete(scene);
    });
  }
  return router;
}

/**
 * Whether any modalShell is open on this scene. Scene-level wheel and
 * keyboard listeners bypass ModalGuard (playbook trap), so paging shortcuts
 * gate on this instead of reaching into per-shell state.
 */
export function sceneHasOpenModal(scene: Phaser.Scene): boolean {
  return (SCENE_ESC_ROUTERS.get(scene)?.size ?? 0) > 0;
}

export interface SceneBackNavigationOptions {
  coordinator?: OverlayCoordinator;
}

/**
 * Register the one scene-level ESC route for a screen with a back affordance.
 * The top-most open modal takes the press first, whether it opened before or
 * after this route was registered; only a press no modal claimed goes back.
 */
export function registerSceneBackNavigation(
  scene: Phaser.Scene,
  onBack: () => void,
  opts: SceneBackNavigationOptions = {},
): void {
  const onEsc = (event?: KeyboardEvent): void => {
    sceneEscRouter(scene).onBackEsc(event, onBack, () => opts.coordinator?.dispatchEsc().consumed ?? false);
  };
  scene.input.keyboard?.on('keydown-ESC', onEsc);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.input.keyboard?.off('keydown-ESC', onEsc);
  });
}

/** Standardized modal chrome; callers retain ownership of ModalGuard lists. */
export function modalShell(scene: Phaser.Scene, opts: ModalShellOptions): ModalShell {
  // The scene's own stage: the 1280×720 window, or a phone's design space when
  // the scene draws its compact composition. A dialog never outgrows the
  // stage's content box, and the dim covers the whole stage.
  const stage = sceneStage(scene);
  const width = Math.min(opts.width, stage.content.width);
  const height = Math.min(opts.height, stage.content.height);
  const x = opts.x ?? (stage.compact ? stage.content.x + stage.content.width / 2 : theme.design.centerX);
  const y = opts.y ?? (stage.compact ? stage.content.y + stage.content.height / 2 : theme.design.centerY);
  const dim = scene.add.rectangle(
    stage.width / 2,
    stage.height / 2,
    stage.width,
    stage.height,
    theme.graphics.dim,
    modalDimAlpha(opts.dimAlpha, theme.alpha.overlayDim),
  );
  const plate = new Phaser.Geom.Rectangle(x - width / 2, y - height / 2, width, height);
  const chrome = panel(scene, plate.x, plate.y, plate.width, plate.height, { alpha: 1 });
  const container = scene.add.container(0, 0, [dim, chrome]).setDepth(opts.depth ?? theme.depth.modal);
  const interactiveChildren: Phaser.GameObjects.GameObject[] = [];
  const usesCoordinator = opts.coordinator !== undefined;
  const dismissalInput: ModalDismissPreset | LegacyModalDismissOptions = opts.dismissal ?? {
    escToClose: opts.escToClose ?? true,
    tapDimToClose: opts.tapDimToClose ?? false,
    showClose: opts.showClose ?? true,
  };
  const dismissal = resolveModalDismissPresentation(
    dismissalInput,
    usesCoordinator ? opts.registration : undefined,
  );
  let closed = false;
  let overlayLease: OverlayLease | undefined;
  let unregisterSceneModal: (() => void) | null = null;
  const escRouter = sceneEscRouter(scene);
  const escEntry: EscStackEntry = { dismissible: dismissal.escToClose, close: () => close() };
  // A shell's own Esc listener answers only while this shell is the top-most
  // modal and no other listener has taken the press (SceneEscRouter), so one
  // press closes one modal and never also runs the screen's back action.
  const onEsc = (event?: KeyboardEvent): void => escRouter.onShellEsc(escEntry, event);
  const cleanup = (): void => {
    if (!usesCoordinator && dismissal.escToClose) scene.input.keyboard?.off('keydown-ESC', onEsc);
  };
  const close = (): void => {
    if (closed) return;
    closed = true;
    cleanup();
    unregisterSceneModal?.();
    unregisterSceneModal = null;
    const lease = overlayLease;
    overlayLease = undefined;
    if (lease) opts.coordinator?.close(lease);
    opts.onClose?.();
    if (container.active) container.destroy();
  };

  if (dismissal.tapDimToClose) {
    dim.setInteractive({ useHandCursor: true });
    bindTapButton(scene, dim, (pointer) => {
      // The dim runs under the panel too: a press resting on the panel's text is not a press beside it.
      if (!pointer.rightButtonReleased() && !Phaser.Geom.Rectangle.Contains(plate, pointer.worldX, pointer.worldY)) close();
    });
  } else {
    dim.setInteractive();
  }
  interactiveChildren.push(dim);
  let closeButton: ThemedButton | undefined;
  if (dismissal.showClose) {
    // A phone gets the mocks' square 44 px close (M-SettingsLegal, M-WhatIsSent).
    closeButton = themedButton(scene, 0, 0, CLOSE_LABEL, {
      variant: 'ghost',
      size: stage.compact ? 'md' : 'sm',
      minWidth: stage.compact ? COMPACT_CLOSE : 30,
      onTap: close,
    });
    setFocusTraits(closeButton.inputZone, { back: true });
    container.add(closeButton.container);
    interactiveChildren.push(closeButton.inputZone);
  }
  const closeSize = closeButton?.getMeasuredSize().hit ?? {
    width: theme.control.minHitWidth,
    height: theme.control.minHitHeight,
  };
  const layout = modalShellLayout({
    width,
    height,
    x,
    y,
    panelPadding: opts.panelPadding,
    trackGap: opts.trackGap,
    titleTrackHeight: opts.titleTrackHeight,
    footerTrackHeight: opts.footerTrackHeight,
    closeHitWidth: closeSize.width,
    closeHitHeight: closeSize.height,
    hasClose: closeButton !== undefined,
  });
  if (closeButton) placeCloseButton(closeButton, layout.closeTrack);
  if (!usesCoordinator && dismissal.escToClose) scene.input.keyboard?.on('keydown-ESC', onEsc);
  if (opts.coordinator) {
    const registration: OverlayRegistration = {
      ...opts.registration,
      focus: opts.registration?.focus ?? opts.focus,
      mandatory: dismissal.mandatory,
      dismissible: dismissal.coordinatorDismissible,
      onDismiss: () => {
        const callback = opts.registration?.onDismiss;
        close();
        callback?.();
      },
    };
    overlayLease = opts.coordinator.open(registration);
  }
  unregisterSceneModal = escRouter.push(escEntry);
  container.once('destroy', () => {
    cleanup();
    unregisterSceneModal?.();
    unregisterSceneModal = null;
    const lease = overlayLease;
    overlayLease = undefined;
    if (lease) opts.coordinator?.close(lease);
  });
  return {
    container,
    dim,
    panel: chrome,
    closeButton,
    interactiveChildren,
    tracks: {
      titleTrack: layout.titleTrack,
      centredTitleTrack: layout.centredTitleTrack,
      contentBounds: layout.contentBounds,
      footerTrack: layout.footerTrack,
      closeTrack: layout.closeTrack,
    },
    contentBounds: layout.contentBounds,
    focus: opts.focus,
    overlayLease,
    close,
    isTop: () => escRouter.top === escEntry,
  };
}

/** The single shared back affordance for future scene migrations. */
export interface BackButtonOptions {
  focus?: FocusMetadata;
}

type FocusableText = Phaser.GameObjects.Text & { focusMetadata?: FocusMetadata };

export function backButton(
  scene: Phaser.Scene,
  label: BackLabel,
  onTap: (pointer: Phaser.Input.Pointer) => void = () => scene.scene.start('MainMenu'),
  opts: BackButtonOptions = {},
): FocusableText {
  const button = scene.add
    .text(0, 0, `← ${label}`, {
      fontFamily: theme.fonts.ui,
      fontSize: `${theme.type.label}px`,
      fontStyle: theme.weight.w600,
      color: theme.colors.gold,
    })
    .setOrigin(0, 0.5)
    .setInteractive({ useHandCursor: true });
  // The label starts on the title-safe left edge, the line every panel and
  // grid starts on; its inflated hit band grows rightward from there instead
  // of centring the label inside it (which set "← Menu" ~12px inboard).
  const placement = anchoredControlBounds('top-left', button.width, button.height);
  button.setPosition(placement.hit.x, placement.visual.y + placement.visual.height / 2);
  const inflate = (): void => {
    inflateHitArea(button, theme.control.minHitWidth, theme.control.minHitHeight,
      { biasX: (placement.hit.width - button.width) / 2 });
  };
  setFocusTraits(button, { back: true });
  bindTapButton(scene, button, onTap);
  inflate();
  button.on('pointerover', (pointer: Phaser.Input.Pointer) => {
    if (!pointer.wasTouch) {
      button.setColor(theme.colors.goldHover);
      inflate();
    }
  });
  button.on('pointerout', (pointer: Phaser.Input.Pointer) => {
    if (!pointer.wasTouch) {
      button.setColor(theme.colors.gold);
      inflate();
    }
  });
  const focusable = button as FocusableText;
  focusable.focusMetadata = opts.focus;
  return focusable;
}

export interface GoldBadgeOptions {
  getValue?: () => number;
  flashOnChange?: boolean;
  /** The number's size; the desktop h2 by default (the phone top bar passes its own). */
  fontSize?: number;
}

export interface GoldBadge {
  /** The coin and the number, right-aligned on the badge's x. */
  container: Phaser.GameObjects.Container;
  text: Phaser.GameObjects.Text;
  coin: Phaser.GameObjects.Image;
  /** The coin, the gap and the number, as drawn. */
  width(): number;
  refresh(value?: number): void;
}

export function goldBadge(
  scene: Phaser.Scene,
  x: number,
  y: number,
  opts: GoldBadgeOptions = {},
): GoldBadge {
  const fontSize = opts.fontSize ?? theme.type.h2;
  const text = scene.add
    .text(0, 0, '0', {
      fontFamily: theme.fonts.ui,
      fontSize: `${fontSize}px`,
      fontStyle: theme.weight.w600,
      color: theme.colors.gold,
    })
    .setOrigin(1, 0.5);
  const coinSize = uiIconSize(fontSize);
  const gap = theme.space(2);
  const coin = scene.add.image(0, 0, bakeUiIcon(scene, 'gold')).setDisplaySize(coinSize, coinSize);
  const container = scene.add.container(x, y, [coin, text]);
  const width = (): number => coinSize + gap + text.width;
  let lastValue: number | null = null;
  const refresh = (value = opts.getValue?.() ?? 0): void => {
    const changed = lastValue !== null && value !== lastValue;
    lastValue = value;
    text.setText(formatCount(value));
    coin.setX(-text.width - gap - coinSize / 2);
    if (changed && opts.flashOnChange && text.active) {
      scene.tweens.add({
        targets: text,
        alpha: 0.35,
        yoyo: true,
        duration: theme.motion.fast,
        repeat: 1,
        onComplete: () => {
          if (text.active) text.setAlpha(1);
        },
      });
    }
  };
  refresh();
  return { container, text, coin, width, refresh };
}

export interface Pager {
  container: Phaser.GameObjects.Container;
  previous: Phaser.GameObjects.Text;
  next: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  focus?: FocusMetadata;
  previousFocus?: FocusMetadata;
  nextFocus?: FocusMetadata;
  refresh(page: number, pageCount: number): void;
}

export interface PagerOptions {
  focus?: FocusMetadata;
  previousFocus?: FocusMetadata;
  nextFocus?: FocusMetadata;
}

export { PAGER_CENTER_OFFSET };

export function pager(
  scene: Phaser.Scene,
  x: number,
  y: number,
  page: number,
  pageCount: number,
  onChange: (page: number) => void,
  opts: PagerOptions = {},
): Pager {
  // All three share the y centerline (the chevrons' old top-origin hung them
  // below the middle-anchored label), and the label centers BETWEEN the
  // chevrons so "1 / 1" and "10 / 12" both sit symmetric (user-reported
  // 2026-07-12).
  // The chevrons are the h2 role plus one grid step: 24px at the standard
  // text size (their size before 1.9), following h2 as text grows.
  const chevronSize = `${theme.type.h2 + theme.space(1)}px`;
  const previous = scene.add.text(x, y, '‹', { fontFamily: theme.fonts.display, fontSize: chevronSize, color: theme.colors.gold }).setOrigin(0, 0.5);
  const label = scene.add.text(x + PAGER_CENTER_OFFSET, y, '', { fontFamily: theme.fonts.ui, fontSize: `${theme.type.caption}px`, color: theme.colors.body }).setOrigin(0.5);
  const next = scene.add.text(x + 88, y, '›', { fontFamily: theme.fonts.display, fontSize: chevronSize, color: theme.colors.gold }).setOrigin(0, 0.5);
  const container = scene.add.container(0, 0, [previous, label, next]);
  let current = page;
  let total = pageCount;
  const setDirectionEnabled = (button: Phaser.GameObjects.Text, enabled: boolean): void => {
    if (enabled) button.setInteractive({ useHandCursor: true });
    else button.disableInteractive();
    inflateHitArea(button, theme.control.minHitHeight, theme.control.minHitHeight);
  };
  const refresh = (nextPage: number, nextPageCount: number): void => {
    current = nextPage;
    total = Math.max(1, nextPageCount);
    label.setText(`${current + 1} / ${total}`);
    const previousEnabled = current > 0;
    const nextEnabled = current < total - 1;
    previous.setAlpha(previousEnabled ? 1 : theme.alpha.subtle);
    next.setAlpha(nextEnabled ? 1 : theme.alpha.subtle);
    setDirectionEnabled(previous, previousEnabled);
    setDirectionEnabled(next, nextEnabled);
  };
  for (const [button, delta] of [[previous, -1], [next, 1]] as const) {
    bindTapButton(scene, button, () => {
      const target = current + delta;
      if (target >= 0 && target < total) onChange(target);
    });
  }
  refresh(page, pageCount);
  return {
    container,
    previous,
    next,
    label,
    focus: opts.focus,
    previousFocus: opts.previousFocus,
    nextFocus: opts.nextFocus,
    refresh,
  };
}
