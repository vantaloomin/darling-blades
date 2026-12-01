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
 * gives each choice a checkbox on the left, or, where the choices sit three
 * or more to a row (the colors, the costs), a chip that fills when ticked.
 * Color ends with its two-way switch and a line saying what the chosen side
 * does. Unticking everything is the scene's Clear button (`model.clear`).
 *
 * Nothing here takes input: the scene's one tap zone over the list asks
 * `tapAt` which choice a tap landed on.
 */
export interface FacetPickerDrawn {
  /** The drawn block's height, for the list's scroll. */
  height: number;
  /** Apply the choice at a point in the list's own space (x as on screen, y from the list's top). True when something changed. */
  tapAt(x: number, y: number): boolean;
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
  const box = Math.round(type.body * 1.2);
  const regions: { rect: Rect; choice: FacetChoice; inert: boolean }[] = [];
  const many = model.kind === 'many';
  const chips = many && model.columns > 2;

  const plate = (r: Rect, on: boolean): void => {
    list.add(scene.add.graphics()
      .fillStyle(on ? theme.graphics.rowFillActive : theme.graphics.rowFill, theme.alpha.panel)
      .fillRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control)
      .lineStyle(theme.control.borderWidth, on ? colorInt(theme.colors.gold) : theme.graphics.panelStroke, on ? 1 : theme.alpha.chrome)
      .strokeRoundedRect(r.x, r.y, r.width, r.height, theme.radius.control));
  };
  const text = (label: string, on: boolean, wrap: number): Phaser.GameObjects.Text =>
    scene.add.text(0, 0, label, {
      fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, fontStyle: theme.weight.w600,
      color: on ? theme.colors.gold : theme.colors.body, wordWrap: { width: Math.max(1, wrap) },
    });
  const check = (cx: number, cy: number, size: number, tint: string): void => {
    list.add(scene.add.image(cx, cy, bakeUiIcon(scene, 'check')).setDisplaySize(size, size).setTint(colorInt(tint)));
  };

  /** A single choice: its words, and a check on the right while it is the chosen one. */
  const radioRow = (choice: FacetChoice, r: Rect, label: Phaser.GameObjects.Text): void => {
    plate(r, choice.selected);
    label.setPosition(r.x + pad, r.y + (r.height - label.height) / 2);
    list.add(label);
    if (choice.selected) check(r.x + r.width - pad - icon / 2, r.y + r.height / 2, icon, theme.colors.gold);
    // The chosen single choice has nothing to change.
    regions.push({ rect: r, choice, inert: choice.selected });
  };
  /** A tick: a checkbox on the left, gold and checked while ticked. */
  const tickRow = (choice: FacetChoice, r: Rect, label: Phaser.GameObjects.Text): void => {
    plate(r, choice.selected);
    const bx = r.x + pad - 2;
    const by = r.y + (r.height - box) / 2;
    list.add(scene.add.graphics()
      .fillStyle(colorInt(choice.selected ? theme.colors.gold : theme.colors.btnGhostBg), 1)
      .fillRoundedRect(bx, by, box, box, 4)
      .lineStyle(theme.control.borderWidth, colorInt(choice.selected ? theme.colors.gold : theme.colors.panelStroke), 1)
      .strokeRoundedRect(bx, by, box, box, 4));
    if (choice.selected) check(bx + box / 2, by + box / 2, Math.round(box * 0.8), theme.colors.onGold);
    label.setPosition(bx + box + gap, r.y + (r.height - label.height) / 2);
    list.add(label);
    regions.push({ rect: r, choice, inert: false });
  };
  /** A chip: the words centred, filled gold-edged while ticked. */
  const chip = (choice: FacetChoice, r: Rect, label: Phaser.GameObjects.Text): void => {
    plate(r, choice.selected);
    label.setOrigin(0.5).setPosition(r.x + r.width / 2, r.y + r.height / 2);
    list.add(label);
    regions.push({ rect: r, choice, inert: false });
  };

  let y = 0;
  // A row of cells shares the tallest label's height, so wrapped words never cut a neighbour short.
  const per = Math.max(1, model.columns);
  const cellW = (width - gap * (per - 1)) / per;
  const labelRoom = chips ? cellW - 8 : many ? cellW - (pad - 2) - box - gap - pad : cellW - pad * 2 - icon - gap;
  const labels = model.choices.map((choice) => text(choice.label, choice.selected, labelRoom));
  // Chips share one size: the label size when any word would not fit at body.
  if (chips && labels.some((label) => label.width > labelRoom)) labels.forEach((label) => label.setFontSize(type.label));
  for (let from = 0; from < model.choices.length; from += per) {
    const rowLabels = labels.slice(from, from + per);
    const h = Math.max(touch, ...rowLabels.map((label) => label.height + 12));
    const cells = facetGridCells(rowLabels.length, per, x, y, width, h, gap);
    rowLabels.forEach((label, k) => {
      const choice = model.choices[from + k];
      if (chips) chip(choice, cells[k], label);
      else if (many) tickRow(choice, cells[k], label);
      else radioRow(choice, cells[k], label);
    });
    y += h + gap;
  }

  if (model.mode) {
    // The two-way switch: one plate, the chosen side filled in the selected style.
    const inset = 4;
    const ghost = themedButtonColors('ghost');
    const chosen = themedButtonColors('selected');
    const n = model.mode.options.length;
    const segW = (width - inset * 2) / n;
    const segLabels = model.mode.options.map((option) => scene.add.text(0, 0, option.label, {
      fontFamily: theme.fonts.ui, fontSize: `${type.label}px`, fontStyle: theme.weight.w600,
      color: option.selected ? chosen.fg : ghost.fg, align: 'center', wordWrap: { width: Math.max(1, segW - 8) },
    }).setOrigin(0.5));
    const h = Math.max(touch, ...segLabels.map((label) => label.height + 12));
    y += gap;
    const g = scene.add.graphics()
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
    const note = scene.add.text(x + 2, y, model.mode.note, {
      fontFamily: theme.fonts.ui, fontSize: `${type.caption}px`, color: theme.colors.muted, wordWrap: { width: Math.max(1, width - 4) },
    });
    list.add(note);
    y += note.height + gap;
  }

  return {
    height: Math.max(0, y - gap),
    tapAt: (px, py) => {
      const hit = regions.find(({ rect }) => px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height);
      if (!hit || hit.inert) return false;
      hit.choice.apply();
      return true;
    },
  };
}
