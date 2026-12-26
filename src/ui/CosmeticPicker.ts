import Phaser from 'phaser';
import { cardBackTextureKey, type CardBackDefinition, type CardBackFinish, type PlaymatDefinition } from '../meta/cosmetics';
import { bindTapButton } from '../platform/gestures';
import type { FinishChoice } from './cosmeticPresentation';
import type { Rect } from './layout';
import { colorInt, theme } from './theme';
import { bakeUiIcon } from './uiIcons';

/** The drawing parts of the Deck Builder's card back and playmat sheet. */

/** Texture keys are game-global, so a lightweight probe may reach a scene before the bake. */
export function safeCardBackTexture(scene: Phaser.Scene, entry: CardBackDefinition): string {
  const key = cardBackTextureKey(entry.id);
  return scene.textures.exists(key) ? key : 'cardback';
}

/** A miniature of the duel stage: backdrop, both zones, and the stage light. */
export function paintPlaymatSwatch(
  target: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  playmat: PlaymatDefinition,
  width: number,
  height: number,
): void {
  const colors = playmat.colors;
  target.clear();
  target.fillStyle(colors.backdrop.tint, 1);
  target.fillRoundedRect(x - width / 2, y - height / 2, width, height, 4);
  target.fillStyle(colors.opponentZone.fill, 0.9);
  target.fillRoundedRect(x - width / 2 + 2, y - height / 2 + 2, width - 4, height / 2 - 2, 2);
  target.fillStyle(colors.playerZone.fill, 0.95);
  target.fillRoundedRect(x - width / 2 + 2, y + 1, width - 4, height / 2 - 3, 2);
  target.fillStyle(colors.stageLight, Math.min(1, colors.stageLightAlpha + 0.22));
  target.fillEllipse(x, y, width * 0.5, height * 0.7);
  target.lineStyle(1, colors.zoneStroke, colors.zoneStrokeAlpha);
  target.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 4);
}

/** A choice's plate: gold-rimmed when it is the picked one. */
export function paintStylePlate(plate: Phaser.GameObjects.Graphics, r: Rect, chosen: boolean, radius: number = theme.radius.control): void {
  plate.clear()
    .fillStyle(chosen ? theme.graphics.rowFillActive : theme.graphics.rowFill, theme.alpha.panel)
    .fillRoundedRect(r.x, r.y, r.width, r.height, radius)
    .lineStyle(chosen ? 2 : theme.control.borderWidth, chosen ? colorInt(theme.colors.gold) : theme.graphics.panelStroke, chosen ? 1 : theme.alpha.chrome)
    .strokeRoundedRect(r.x, r.y, r.width, r.height, radius);
}

/**
 * The finish chips: name over price, two to a row. Returns the repaint, which
 * takes the choices for the picked back. With no `note` size (largest phone
 * text) a chip shows the name alone; the action still says the price.
 */
export function drawFinishChips(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  rects: readonly Rect[],
  size: { name: number; note: number | null },
  onPick: (finish: CardBackFinish | null) => void,
): (choices: readonly FinishChoice[], picked: CardBackFinish | null, enabled: boolean) => void {
  let shown: readonly FinishChoice[] = [];
  const parts = rects.map((r, i) => {
    const cx = r.x + r.width / 2;
    const plate = scene.add.graphics();
    const name = scene.add.text(cx, r.y + r.height / 2, '', {
      fontFamily: theme.fonts.ui, fontSize: `${size.name}px`, fontStyle: theme.weight.w600, color: theme.colors.heading,
    }).setOrigin(0.5, size.note === null ? 0.5 : 1);
    const note = scene.add.text(cx, r.y + r.height / 2, '', {
      fontFamily: theme.fonts.ui, fontSize: `${size.note ?? size.name}px`, color: theme.colors.muted,
    }).setOrigin(0.5, 0).setVisible(size.note !== null);
    const coin = scene.add.image(0, 0, bakeUiIcon(scene, 'gold'));
    const zone = scene.add.zone(cx, r.y + r.height / 2, r.width, r.height).setInteractive({ useHandCursor: true });
    bindTapButton(scene, zone, () => {
      if (shown[i]) onPick(shown[i].finish);
    });
    container.add([plate, name, note, coin, zone]);
    return { r, cx, plate, name, note, coin };
  });
  return (choices, picked, enabled) => {
    shown = choices;
    parts.forEach(({ r, cx, plate, name, note, coin }, i) => {
      const choice = choices[i];
      if (!choice) return;
      const chosen = choice.finish === picked;
      const priced = /^\d/.test(choice.note);
      paintStylePlate(plate, r, chosen);
      name.setText(choice.name).setAlpha(enabled ? 1 : 0.6);
      note.setText(choice.note).setAlpha(enabled ? 1 : 0.6)
        .setColor(priced ? theme.colors.gold : choice.note === 'Owned' ? theme.colors.success : theme.colors.muted);
      const coinSize = Math.round((size.note ?? 0) * 1.15);
      const showCoin = priced && size.note !== null;
      coin.setVisible(showCoin).setAlpha(enabled ? 1 : 0.6);
      note.setX(showCoin ? cx + (coinSize + 4) / 2 : cx);
      if (showCoin) coin.setDisplaySize(coinSize, coinSize).setPosition(note.x - note.width / 2 - 4 - coinSize / 2, note.y + note.height / 2);
    });
  };
}
