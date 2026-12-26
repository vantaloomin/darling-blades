import Phaser from 'phaser';
import type { CardBackFinish } from '../../meta/cosmetics';
import { addLoop } from '../motion';
import { fxPolicy } from './FXSupport';
import { applyHolo, type HoloHandle } from './HoloEffects';

/** As a share of the back's width: a rect set in this far has its corners on the baked back's rounded ones. */
const CORNER_INSET = 10 / 600;
/** The overlay bakes, at half the back's own size and with its rounded corners (34 of 600). */
const W = 300;
const H = 420;
const RADIUS = 17;

/**
 * Lay a bought finish over a card back already placed in `container` (its
 * origin at the centre). Shiny, Rainbow and Pearlescent are the finishes cards
 * are pulled with, over the whole back. Fractal and Void have overlays of
 * their own: on a card theirs sit on a small picture, and spread over a back
 * they were too faint for the two dearest things in the game.
 */
export function addCardBackFinish(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  back: Phaser.GameObjects.Image,
  finish: CardBackFinish | null,
): HoloHandle | null {
  if (!finish) return null;
  const inset = back.displayWidth * CORNER_INSET;
  const rect = {
    x: back.x - back.displayWidth / 2 + inset,
    y: back.y - back.displayHeight / 2 + inset,
    w: back.displayWidth - inset * 2,
    h: back.displayHeight - inset * 2,
  };
  const extras: (() => void)[] = [];
  /** One baked overlay; with `to` it fades to that strength and back, so two of them trade places. */
  const overlay = (key: string, blend: Phaser.BlendModes, alpha: number, to?: number): void => {
    const image = scene.add.image(back.x, back.y, key)
      .setDisplaySize(back.displayWidth, back.displayHeight).setBlendMode(blend).setAlpha(alpha);
    container.add(image);
    const tween = to === undefined ? null
      : addLoop(scene, { targets: image, alpha: to, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    extras.push(() => {
      tween?.remove();
      image.destroy();
    });
  };

  let holo: HoloHandle | null = null;
  if (finish === 'fractal') {
    // Rainbow light in the picture, under two sheets of coloured crystal that glint in turn.
    holo = applyHolo(scene, container, back, 'rainbow', rect);
    overlay(bakeCrystal(scene, 0), Phaser.BlendModes.SCREEN, 0.85, 0.15);
    overlay(bakeCrystal(scene, 1), Phaser.BlendModes.SCREEN, 0.15, 0.85);
  } else if (finish === 'void') {
    overlay(bakeVoidDark(scene), Phaser.BlendModes.NORMAL, 1);
    overlay(bakeNebula(scene, 0), Phaser.BlendModes.SCREEN, 1, 0.35);
    overlay(bakeNebula(scene, 1), Phaser.BlendModes.SCREEN, 0.35, 1);
    extras.push(addMotes(scene, container, back, rect));
  } else {
    holo = applyHolo(scene, container, back, finish, rect);
  }

  const handle: HoloHandle = {
    setPointer: (x, y) => holo?.setPointer(x, y),
    destroy: () => {
      for (const drop of extras.splice(0)) drop();
      holo?.destroy();
      holo = null;
    },
  };
  // A rebuilt screen just drops its container, so the loops stop with it.
  container.once(Phaser.GameObjects.Events.DESTROY, () => handle.destroy());
  return handle;
}

/** Sparks drawn into the middle, thinned by the effects setting and gone when it is off. */
function addMotes(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  back: Phaser.GameObjects.Image,
  rect: { x: number; y: number; w: number; h: number },
): () => void {
  const { particleScale } = fxPolicy(scene);
  if (particleScale <= 0) return () => {};
  const size = Math.max(0.12, rect.w / W);
  const motes = scene.add.particles(0, 0, 'fx-star', {
    x: { min: rect.x + rect.w * 0.05, max: rect.x + rect.w * 0.95 },
    y: { min: rect.y + rect.h * 0.05, max: rect.y + rect.h * 0.95 },
    moveToX: back.x,
    moveToY: back.y,
    lifespan: 1500,
    frequency: 150 / Math.min(1, particleScale),
    scale: { start: 0.7 * size, end: 0.05 * size },
    alpha: { start: 0.95, end: 0 },
    tint: [0xe6ccff, 0xb37dff, 0x7fb4ff],
    blendMode: Phaser.BlendModes.ADD,
  });
  container.add(motes);
  return () => motes.destroy();
}

/** A small seeded generator, so every bake comes out the same. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Bake one overlay the first time it is wanted, clipped to the back's rounded corners. */
function bakeOverlay(scene: Phaser.Scene, key: string, draw: (ctx: CanvasRenderingContext2D) => void): string {
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, W, H)!;
  const ctx = texture.getContext();
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, RADIUS);
  ctx.clip();
  draw(ctx);
  texture.refresh();
  return key;
}

/** A sheet of cut crystal: a jittered triangle mesh, every facet its own colour and brightness. */
function bakeCrystal(scene: Phaser.Scene, sheet: 0 | 1): string {
  return bakeOverlay(scene, `fx-back-crystal-${sheet}`, (ctx) => {
    const rand = seeded(sheet === 0 ? 4242 : 7177);
    const cols = 5;
    const rows = 7;
    const point = (gx: number, gy: number): { x: number; y: number } => ({
      x: ((gx + (gx > 0 && gx < cols ? (rand() - 0.5) * 0.8 : 0)) * W) / cols,
      y: ((gy + (gy > 0 && gy < rows ? (rand() - 0.5) * 0.8 : 0)) * H) / rows,
    });
    const mesh = Array.from({ length: rows + 1 }, (_, gy) => Array.from({ length: cols + 1 }, (__, gx) => point(gx, gy)));
    ctx.lineJoin = 'round';
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const [a, b, c, d] = [mesh[gy][gx], mesh[gy][gx + 1], mesh[gy + 1][gx], mesh[gy + 1][gx + 1]];
        for (const facet of rand() < 0.5 ? [[a, b, c], [b, d, c]] : [[a, b, d], [a, d, c]]) {
          const lit = rand();
          ctx.beginPath();
          facet.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.closePath();
          ctx.fillStyle = `hsla(${Math.floor(170 + rand() * 190)}, 95%, 66%, ${(lit * lit * 0.62).toFixed(3)})`;
          ctx.fill();
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = 'rgba(240,248,255,0.5)';
          ctx.stroke();
        }
      }
    }
  });
}

/** The dark that closes in from the edges and leaves the middle of the picture lit. */
function bakeVoidDark(scene: Phaser.Scene): string {
  return bakeOverlay(scene, 'fx-back-void', (ctx) => {
    const dark = ctx.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, H * 0.56);
    dark.addColorStop(0, 'rgba(14,4,30,0.1)');
    dark.addColorStop(0.45, 'rgba(14,4,30,0.62)');
    dark.addColorStop(1, 'rgba(4,1,12,0.95)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, W, H);
  });
}

/** Two arms of violet cloud winding into the middle, with stars; the second sheet is turned a quarter. */
function bakeNebula(scene: Phaser.Scene, sheet: 0 | 1): string {
  return bakeOverlay(scene, `fx-back-nebula-${sheet}`, (ctx) => {
    const rand = seeded(sheet === 0 ? 1313 : 9091);
    const colors = ['150,70,255', '90,80,255', '230,80,220', '60,130,255'];
    for (let arm = 0; arm < 2; arm++) {
      for (let i = 0; i < 46; i++) {
        const t = i / 46;
        const angle = arm * Math.PI + sheet * (Math.PI / 2) + t * Math.PI * 2.1;
        const reach = 34 + t * 190;
        const x = W / 2 + Math.cos(angle) * reach * 0.8 + (rand() - 0.5) * 26;
        const y = H / 2 + Math.sin(angle) * reach * 1.1 + (rand() - 0.5) * 26;
        const r = 16 + t * 34 + rand() * 16;
        const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
        cloud.addColorStop(0, `rgba(${colors[(i + arm) % colors.length]},0.34)`);
        cloud.addColorStop(1, `rgba(${colors[(i + arm) % colors.length]},0)`);
        ctx.fillStyle = cloud;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    for (let i = 0; i < 90; i++) {
      ctx.beginPath();
      ctx.arc(rand() * W, rand() * H, 0.5 + rand() * 1.3, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${(0.35 + rand() * 0.6).toFixed(2)})`;
      ctx.fill();
    }
  });
}
