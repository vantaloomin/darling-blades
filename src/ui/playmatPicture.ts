import type Phaser from 'phaser';
import type { PlaymatDefinition } from '../meta/cosmetics';
import { storyArtUrl } from './storyDialogue';

/**
 * The pictures behind the earned Story playmats. They are Story Mode's own
 * backgrounds, loaded on demand (the half set for the picker, the player's
 * quality tier for the Duel) under texture keys of their own, so Story freeing
 * its art never takes one from under a Duel.
 */
type PictureTier = 'full' | 'lite';

const PICTURE_PREFIX = 'playmat-picture';
const STAGE_PREFIX = 'playmat-stage:';
const waiting = new Map<string, Promise<void>>();

/** The loaded picture's texture key, or null when the playmat has none or it is not in yet. */
export function playmatPictureKey(scene: Phaser.Scene, playmat: PlaymatDefinition, tier: PictureTier): string | null {
  if (!playmat.picture) return null;
  const key = `${PICTURE_PREFIX}-${tier}:${playmat.picture}`;
  return scene.textures.exists(key) ? key : null;
}

/**
 * Load a playmat's picture. It settles with the texture key, or null when
 * there is no picture or it failed to load, and then the colors stand alone.
 */
export async function loadPlaymatPicture(scene: Phaser.Scene, playmat: PlaymatDefinition, tier: PictureTier): Promise<string | null> {
  if (!playmat.picture) return null;
  const key = `${PICTURE_PREFIX}-${tier}:${playmat.picture}`;
  const { textures } = scene;
  if (!textures.exists(key)) {
    let load = waiting.get(key);
    if (!load) {
      const image = new Image();
      image.src = storyArtUrl(playmat.picture, tier);
      load = image.decode().then(() => {
        // A Duel shows one picture at a time, and a full-size one is large.
        if (tier === 'full') {
          for (const old of textures.getTextureKeys()) if (old.startsWith(`${PICTURE_PREFIX}-full:`)) textures.remove(old);
        }
        if (!textures.exists(key)) textures.addImage(key, image);
      }, () => console.warn(`Playmat picture did not load: ${image.src}`)).finally(() => waiting.delete(key));
      waiting.set(key, load);
    }
    await load;
  }
  return textures.exists(key) ? key : null;
}

const STAGE_W = 420;
const STAGE_H = 300;

/** The picture as the picker shows it: cropped to the table's shape, shaded and split into its two halves as in a Duel. */
export async function loadPlaymatStage(scene: Phaser.Scene, playmat: PlaymatDefinition): Promise<string | null> {
  const key = STAGE_PREFIX + playmat.id;
  if (scene.textures.exists(key)) return key;
  const source = await loadPlaymatPicture(scene, playmat, 'lite');
  // Two tiles can wait on one picture; the first to wake bakes it and frees the source.
  if (scene.textures.exists(key)) return key;
  if (!source) return null;
  const image = scene.textures.get(source).getSourceImage() as HTMLImageElement;
  const texture = scene.textures.createCanvas(key, STAGE_W, STAGE_H)!;
  const ctx = texture.getContext();
  const { colors } = playmat;
  const gap = 12;
  const half = (STAGE_H - gap) / 2;
  const halves = (inset: number): void => {
    ctx.beginPath();
    for (const y of [0, half + gap]) ctx.roundRect(inset, y + inset, STAGE_W - inset * 2, half - inset * 2, 14);
  };
  ctx.save();
  halves(0);
  ctx.clip();
  const scale = Math.max(STAGE_W / image.width, STAGE_H / image.height);
  ctx.drawImage(image, (STAGE_W - image.width * scale) / 2, (STAGE_H - image.height * scale) / 2, image.width * scale, image.height * scale);
  ctx.fillStyle = `#${colors.backdrop.tint.toString(16).padStart(6, '0')}`;
  ctx.globalAlpha = colors.backdrop.alpha * 0.6;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  ctx.restore();
  halves(2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = `#${colors.zoneStroke.toString(16).padStart(6, '0')}`;
  ctx.stroke();
  texture.refresh();
  // Only the baked stage is shown, so the picture it came from can go.
  scene.textures.remove(source);
  return key;
}
