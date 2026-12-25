import Phaser from 'phaser';
import { PEARL_KINDS } from '../engine/pearls';
import type { PearlKind } from '../engine/types';
import { addLoop } from './motion';
import { theme } from './theme';

/** Each kind's colour on the wheel, lit and unlit. The Pearl window names them, so colour is never the only sign. */
const KIND_COLOUR: Record<PearlKind, { lit: string; dim: string }> = {
  Tide: { lit: '#4aa8ff', dim: '#1c3250' },
  Ember: { lit: '#ff5f40', dim: '#4a2222' },
  Jade: { lit: '#45cf78', dim: '#1c4030' },
  Mist: { lit: '#fff3cf', dim: '#4a4638' },
  Night: { lit: '#a56cf0', dim: '#352450' },
};

const BAKE = 128;
const GLOW_KEY = 'pearl-wheel-glow';
/** The glow's reach, in wheel diameters. */
const GLOW_REACH = 1.9;

function bakeWheel(scene: Phaser.Scene, held: ReadonlySet<PearlKind>): string {
  const key = `pearl-wheel-${PEARL_KINDS.map((kind) => (held.has(kind) ? 1 : 0)).join('')}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, BAKE, BAKE)!;
  const ctx = tex.getContext();
  const c = BAKE / 2, rim = c - 4, r = rim - 7;
  ctx.fillStyle = '#0d0b16';
  ctx.beginPath();
  ctx.arc(c, c, rim, 0, Math.PI * 2);
  ctx.fill();
  const step = (Math.PI * 2) / PEARL_KINDS.length;
  PEARL_KINDS.forEach((kind, i) => {
    const from = -Math.PI / 2 + i * step;
    ctx.fillStyle = held.has(kind) ? KIND_COLOUR[kind].lit : KIND_COLOUR[kind].dim;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, r, from, from + step);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0d0b16';
    ctx.lineWidth = 5;
    ctx.stroke();
  });
  if (held.size > 0) {
    // A pearl's sheen, from the upper left.
    const sheen = ctx.createRadialGradient(c - r * 0.35, c - r * 0.45, 0, c, c, r);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.08)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = held.size > 0 ? theme.colors.gold : theme.colors.panelStroke;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(c, c, rim, 0, Math.PI * 2);
  ctx.stroke();
  tex.refresh();
  return key;
}

function bakeGlow(scene: Phaser.Scene): string {
  if (scene.textures.exists(GLOW_KEY)) return GLOW_KEY;
  const size = BAKE * 2, c = size / 2;
  const tex = scene.textures.createCanvas(GLOW_KEY, size, size)!;
  const ctx = tex.getContext();
  const inner = c / GLOW_REACH;
  // Soft rays first, then the halo they rise out of.
  for (let i = 0; i < 15; i++) {
    const at = (i / 15) * Math.PI * 2;
    const reach = i % 3 === 0 ? 0.98 : 0.8;
    const ray = ctx.createRadialGradient(c, c, inner, c, c, c * reach);
    ray.addColorStop(0, 'rgba(255, 226, 150, 0.7)');
    ray.addColorStop(1, 'rgba(255, 210, 110, 0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(at - 0.12) * inner * 0.9, c + Math.sin(at - 0.12) * inner * 0.9);
    ctx.lineTo(c + Math.cos(at) * c * reach, c + Math.sin(at) * c * reach);
    ctx.lineTo(c + Math.cos(at + 0.12) * inner * 0.9, c + Math.sin(at + 0.12) * inner * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  const halo = ctx.createRadialGradient(c, c, inner * 0.9, c, c, c * 0.82);
  halo.addColorStop(0, 'rgba(255, 232, 170, 0.95)');
  halo.addColorStop(0.35, 'rgba(255, 214, 120, 0.4)');
  halo.addColorStop(1, 'rgba(255, 200, 90, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();
  tex.refresh();
  return GLOW_KEY;
}

/**
 * The five-colour circle that stands for one side's Pearls in the Duel (2.1;
 * the owner's design, 2026-12-25): one wedge for each kind, clockwise from the
 * top in `PEARL_KINDS` order, lit while that side holds it. Holding any Pearl
 * gives the circle a glow, which breathes while one can be used now.
 */
export class PearlWheel extends Phaser.GameObjects.Container {
  private readonly glow: Phaser.GameObjects.Image;
  private readonly wheel: Phaser.GameObjects.Image;
  private readonly d: number;
  private breath: Phaser.Tweens.Tween | null = null;
  private drawn = '';

  constructor(scene: Phaser.Scene, x: number, y: number, d: number) {
    super(scene, x, y);
    this.d = d;
    this.glow = scene.add.image(0, 0, bakeGlow(scene)).setDisplaySize(d * GLOW_REACH, d * GLOW_REACH).setVisible(false);
    this.wheel = scene.add.image(0, 0, bakeWheel(scene, new Set())).setDisplaySize(d, d);
    this.add([this.glow, this.wheel]);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.breath?.remove());
  }

  setHeld(held: ReadonlySet<PearlKind>, usable: boolean): this {
    const key = bakeWheel(this.scene, held);
    const drawn = `${key}:${usable}`;
    if (drawn === this.drawn) return this;
    this.drawn = drawn;
    this.wheel.setTexture(key).setDisplaySize(this.d, this.d);
    this.breath?.remove();
    this.breath = null;
    this.glow.setVisible(held.size > 0).setAlpha(usable ? 1 : 0.6);
    if (usable) {
      this.breath = addLoop(this.scene, {
        targets: this.glow, alpha: 0.5, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      });
    }
    return this;
  }

  /** A quick swell: a Pearl came, went, or was sold here. */
  pop(): void {
    this.scene.tweens.killTweensOf(this);
    this.setScale(1);
    this.scene.tweens.add({ targets: this, scale: 1.3, duration: 160, yoyo: true, ease: 'Quad.easeOut' });
  }
}
