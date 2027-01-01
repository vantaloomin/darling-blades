import Phaser from 'phaser';
import { COMPACT } from './compactLayout';
import { themedButtonColors } from './controlStyle';
import { facetGridCells } from './facetPickerLayout';
import type { FacetChoice, FacetPickerModel } from './filterFacets';
import type { Rect } from './layout';
import { colorInt, theme } from './theme';
import { bakeUiIcon } from './uiIcons';

/**
 * A card filter facet's choices, drawn into a scrolling list (the Collection
 * and the Deck Builder share it). A single-choice facet lists rows with the
 * chosen one outlined in gold and checked on the right. A several-tick facet
 * lays its choices out as chips, two to four to a row; a ticked chip is
 * outlined in gold and carries a gold check badge on its corner, the mark
 * that tells it from a pick-one segment. Color ends with its two-way switch.
 * A facet's note, when it has one, is the last line. Unticking everything is
 * the scene's Clear button (`model.clear`).
 *
 * Nothing here takes input: the scene's one tap zone over the list asks
 * `tapAt` which choice a tap landed on.
 */
export interface FacetPickerDrawn {
  /** The drawn block's height, for the list's scroll. */
  height: number;
  /** Apply the choice at a point in the list's own space (x as on screen, y from the list's top). True when something changed. */
  tapAt(x: number, y: number): boolean;
  /** The choices' rects in the list's own space, for the keyboard's focus. */
  tiles: readonly Rect[];
}

/** A color's mana pip texture (baked at boot by `bakeManaSymbols`), or null where it is missing. */
function pipTexture(scene: Phaser.Scene, color: string): string | null {
  const key = `pip-${color}`;
  return scene.textures.exists(key) ? key : null;
}

/**
 * Ticked colors as a row of mana pips from `x`, centred on `cy`, shrunk to
 * fit `room`. Returns the objects, or null when a pip texture is missing (the
 * caller keeps its words).
 */
export function drawColorPips(scene: Phaser.Scene, x: number, cy: number, colors: readonly string[], room: number, max = 16): Phaser.GameObjects.Image[] | null {
  const keys = colors.map((color) => pipTexture(scene, color));
  if (keys.length === 0 || keys.some((key) => key === null)) return null;
  const between = 3;
  const size = Math.min(max, Math.floor((room - between * (keys.length - 1)) / keys.length));
  if (size < 10) return null;
  return keys.map((key, i) => scene.add.image(x + i * (size + between) + size / 2, cy, key!).setDisplaySize(size, size));
}

export function drawFacetPicker(
  scene: Phaser.Scene,
  list: Phaser.GameObjects.Container,
  x: number,
  width: number,
  model: FacetPickerModel,
): FacetPickerDrawn {
  const type = theme.compactType;
  const { touch, gap } = COMPACT;
  const pad = 12;
  const icon = Math.round(type.body * 1.1);
  const badge = Math.round(type.body * 1.05);
  const regions: { rect: Rect; choice: FacetChoice; inert: boolean }[] = [];
  const many = model.kind === 'many';
  const chosen = themedButtonColors('selected');

  const text = (label: string, on: boolean, wrap: number): Phaser.GameObjects.Text =>
    scene.add.text(0, 0, label, {
      fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, fontStyle: theme.weight.w600,
      color: on ? theme.colors.gold : theme.colors.body, wordWrap: { width: Math.max(1, wrap) },
    });

  /** A single choice: its words, and a check on the right while it is the chosen one. */
  const radioRow = (choice: FacetChoice, r: Rect, label: Phaser.GameObjects.Text, detail: Phaser.GameObjects.Text | null): void => {
    list.add(scene.add.graphics()
      .fillStyle(choice.selected ? theme.graphics.rowFillActive : theme.graphics.rowFill, theme.alpha.panel)
      .fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control)
      .lineStyle(theme.control.borderWidth, choice.selected ? colorInt(theme.colors.gold) : theme.graphics.panelStroke, choice.selected ? 1 : theme.alpha.chrome)
      .strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control));
    label.setPosition(r.x + pad, r.y + (r.height - label.height - (detail ? detail.height + 2 : 0)) / 2);
    list.add(label);
    if (detail) list.add(detail.setPosition(label.x, label.y + label.height + 2));
    if (choice.selected) {
      list.add(scene.add.image(r.x + r.width - pad - icon / 2, r.y + r.height / 2, bakeUiIcon(scene, 'check'))
        .setDisplaySize(icon, icon).setTint(colorInt(theme.colors.gold)));
    }
    // The chosen single choice has nothing to change.
    regions.push({ rect: r, choice, inert: choice.selected });
  };
  /** A tick: the words centred; ticked, the selected fill, a gold edge and a check badge on the top right corner. */
  const chip = (choice: FacetChoice, r: Rect, label: Phaser.GameObjects.Text): void => {
    const g = scene.add.graphics();
    if (choice.selected) {
      g.fillStyle(colorInt(chosen.bg), 1).fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control)
        .lineStyle(theme.control.borderWidth, colorInt(theme.colors.gold), 1)
        .strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control);
    } else {
      g.fillStyle(theme.graphics.rowFill, theme.alpha.panel).fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control)
        .lineStyle(theme.control.borderWidth, theme.graphics.panelStroke, theme.alpha.chrome)
        .strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control);
    }
    list.add(g);
    const pip = choice.pip ? pipTexture(scene, choice.pip) : null;
    if (pip) {
      // The pip sits over the word, the pair centred in the chip.
      const top = r.y + (r.height - pipSize - 2 - label.height) / 2;
      list.add(scene.add.image(r.x + r.width / 2, top + pipSize / 2, pip).setDisplaySize(pipSize, pipSize));
      label.setOrigin(0.5, 0).setAlign('center').setPosition(r.x + r.width / 2, top + pipSize + 2);
    } else {
      label.setOrigin(0.5).setAlign('center').setPosition(r.x + r.width / 2, r.y + r.height / 2);
    }
    list.add(label);
    if (choice.selected) {
      const bx = r.x + r.width - badge + 3;
      const by = r.y - 3;
      g.fillStyle(colorInt(theme.colors.gold), 1).fillRoundedRect(bx, by, badge, badge, 4);
      list.add(scene.add.image(bx + badge / 2, by + badge / 2, bakeUiIcon(scene, 'check'))
        .setDisplaySize(Math.round(badge * 0.8), Math.round(badge * 0.8)).setTint(colorInt(theme.colors.onGold)));
    }
    regions.push({ rect: r, choice, inert: false });
  };

  // The badge overhangs a chip's top edge by 3, so a chip grid starts that far down.
  let y = many ? 3 : 0;
  // A row of cells shares the tallest label's height, so wrapped words never cut a neighbour short.
  const per = Math.max(1, model.columns);
  const cellW = (width - gap * (per - 1)) / per;
  const labelRoom = many ? cellW - 12 : cellW - pad * 2 - icon - gap;
  const labels = model.choices.map((choice) => text(choice.label, choice.selected, labelRoom));
  const details = model.choices.map((choice) => (choice.detail && !many ? scene.add.text(0, 0, choice.detail, {
    fontFamily: theme.fonts.ui, fontSize: `${type.caption}px`, color: theme.colors.muted, wordWrap: { width: Math.max(1, labelRoom) },
  }) : null));
  // Chips share one size: the label size when any single word would not fit at body.
  const piped = model.choices.some((choice) => choice.pip && pipTexture(scene, choice.pip));
  const pipSize = Math.round(type.body * 1.15);
  // A word under a pip is always the label size, so the pair fits the touch floor.
  if (many && (piped || labels.some((label) => label.width > labelRoom))) labels.forEach((label) => label.setFontSize(type.label));
  for (let from = 0; from < model.choices.length; from += per) {
    const rowLabels = labels.slice(from, from + per);
    const h = Math.max(touch, ...rowLabels.map((label, k) => {
      const detail = details[from + k];
      return label.height + (detail ? detail.height + 2 : 0) + (piped ? pipSize + 2 + 8 : 12);
    }));
    // Cells keep their share of the row even when the last row is short.
    const cells = facetGridCells(per, per, x, y, width, h, gap);
    rowLabels.forEach((label, k) => {
      const choice = model.choices[from + k];
      if (many) chip(choice, cells[k], label);
      else radioRow(choice, cells[k], label, details[from + k]);
    });
    y += h + gap;
  }

  if (model.mode) {
    // The two-way switch: one plate, the chosen side filled in the selected style. Dimmed while it changes nothing.
    const inset = 4;
    const ghost = themedButtonColors('ghost');
    const n = model.mode.options.length;
    const segW = (width - inset * 2) / n;
    const alpha = model.mode.idle ? 0.5 : 1;
    const segLabels = model.mode.options.map((option) => scene.add.text(0, 0, option.label, {
      fontFamily: theme.fonts.ui, fontSize: `${type.label}px`, fontStyle: theme.weight.w600,
      color: option.selected ? chosen.fg : ghost.fg, align: 'center', wordWrap: { width: Math.max(1, segW - 8) },
    }).setOrigin(0.5).setAlpha(alpha));
    const h = Math.max(touch, ...segLabels.map((label) => label.height + 12));
    y += gap;
    const g = scene.add.graphics().setAlpha(alpha)
      .fillStyle(colorInt(ghost.bg), 1).fillRoundedRect(x, y, width, h, theme.radius.panel)
      .lineStyle(theme.control.borderWidth, colorInt(ghost.stroke), theme.alpha.chrome)
      .strokeRoundedRect(x, y, width, h, theme.radius.panel);
    list.add(g);
    model.mode.options.forEach((option, i) => {
      const r = { x: x + inset + i * segW, y, width: segW, height: h };
      if (option.selected) {
        g.fillStyle(colorInt(chosen.bg), 1)
          .fillRoundedRect(r.x, y + inset, segW, h - inset * 2, theme.radius.control)
          .lineStyle(theme.control.borderWidth, colorInt(chosen.stroke), 1)
          .strokeRoundedRect(r.x, y + inset, segW, h - inset * 2, theme.radius.control);
      }
      segLabels[i].setPosition(r.x + segW / 2, y + h / 2);
      regions.push({ rect: r, choice: option, inert: option.selected });
    });
    list.add(segLabels);
    y += h + gap;
  }

  if (model.note) {
    const note = scene.add.text(x + 2, y, model.note, {
      fontFamily: theme.fonts.ui, fontSize: `${type.caption}px`, color: theme.colors.muted, wordWrap: { width: Math.max(1, width - 4) },
    });
    list.add(note);
    y += note.height + gap;
  }

  return {
    height: Math.max(0, y - gap),
    tiles: regions.map(({ rect }) => rect),
    tapAt: (px, py) => {
      const hit = regions.find(({ rect }) => px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height);
      if (!hit || hit.inert) return false;
      hit.choice.apply();
      return true;
    },
  };
}
