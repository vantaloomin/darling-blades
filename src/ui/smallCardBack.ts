import type Phaser from 'phaser';
import { cardBackTextureKey } from '../meta/cosmetics';
import { theme } from './theme';

/** Width over height of a card back. */
export const CARD_BACK_ASPECT = 5 / 7;
/** Three texels to a design px at the Duel piles' size, so the back stays crisp on a dense screen. */
const W = 96;
const H = Math.round(W / CARD_BACK_ASPECT);
const RIM = 2.5;

/**
 * A card back's texture for places it is drawn a few dozen px wide. The full
 * bake is 600 px across and shimmers when the GPU shrinks it that far, so this
 * is a small copy, halved step by step, with a light rim: a dark back such as
 * Moonlit Veil is lost on a dark playmat without one.
 */
export function bakeSmallCardBack(scene: Phaser.Scene, backId: string | null): string {
  const wanted = cardBackTextureKey(backId);
  const full = scene.textures.exists(wanted) ? wanted : 'cardback';
  const key = `${full}-small`;
  if (scene.textures.exists(key) || !scene.textures.exists(full)) return key;
  let source = scene.textures.get(full).getSourceImage() as HTMLCanvasElement;
  while (source.width / 2 > W) {
    const half = document.createElement('canvas');
    half.width = Math.round(source.width / 2);
    half.height = Math.round(source.height / 2);
    half.getContext('2d')!.drawImage(source, 0, 0, half.width, half.height);
    source = half;
  }
  const tex = scene.textures.createCanvas(key, W, H)!;
  const ctx = tex.getContext();
  ctx.drawImage(source, 0, 0, W, H);
  ctx.strokeStyle = theme.colors.muted;
  ctx.lineWidth = RIM;
  ctx.beginPath();
  ctx.roundRect(RIM / 2, RIM / 2, W - RIM, H - RIM, 5);
  ctx.stroke();
  tex.refresh();
  return key;
}
