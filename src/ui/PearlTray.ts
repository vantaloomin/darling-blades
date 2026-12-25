import Phaser from 'phaser';
import type { CardDef } from '../engine/types';
import { medallionRim } from './duelCompact';
import { colorInt, theme } from './theme';
import { bakeUiIcon, type UiIconName } from './uiIcons';

const KIND_ICON: Record<string, UiIconName> = {
  Tide: 'pearlTide', Ember: 'pearlEmber', Jade: 'pearlJade', Mist: 'pearlMist', Night: 'pearlNight',
};

export interface PearlSocket {
  card: CardDef;
  x: number;
  y: number;
}

/**
 * One side's Pearl tray in the Duel (2.1): five sockets, always in the same
 * order. An empty one shows its kind's mark in a faint ring, so a glance says
 * which Pearls are missing; a held Pearl's own medallion (a BoardCardView the
 * scene places) covers its socket. The scene shows a tray only while its side
 * holds a Pearl.
 *
 * Each socket has an input Zone under the medallions, so an empty one can
 * still show its card. Zones are separate from the drawing, never children of
 * a scaled container.
 */
export class PearlTray extends Phaser.GameObjects.Container {
  readonly zones: Phaser.GameObjects.Zone[];
  private readonly sockets: readonly PearlSocket[];
  private readonly d: number;

  constructor(scene: Phaser.Scene, sockets: readonly PearlSocket[], d: number, depth: number) {
    super(scene, 0, 0);
    this.sockets = sockets;
    this.d = d;
    const r = d / 2;
    const pad = 4;
    const first = sockets[0], last = sockets[sockets.length - 1];
    const w = last.x - first.x + d + 2 * pad, h = d + 2 * pad;
    const plate = scene.add.graphics()
      .fillStyle(colorInt(theme.colors.rowFill), 0.55).fillRoundedRect(first.x - r - pad, first.y - r - pad, w, h, h / 2);
    this.add(plate);
    for (const { card, x, y } of sockets) {
      const rim = colorInt(medallionRim(card.colors, card.types));
      const kind = card.subtypes.find((subtype) => KIND_ICON[subtype] !== undefined);
      this.add(scene.add.circle(x, y, r - 1, 0x0d0b16, 0.7).setStrokeStyle(1.5, rim, 0.65));
      if (kind) this.add(scene.add.image(x, y, bakeUiIcon(scene, KIND_ICON[kind])).setDisplaySize(d * 0.42, d * 0.42).setTint(rim).setAlpha(0.8));
    }
    this.setDepth(depth).setName('pearl-tray');
    scene.add.existing(this);
    this.zones = sockets.map(({ x, y }) => scene.add.zone(x, y, d, Math.max(44, d))
      .setDepth(depth).setInteractive({ useHandCursor: true }));
  }

  /** Whether this tray already stands at these spots, or has to be drawn again. */
  standsAt(spots: readonly { x: number; y: number }[], d: number): boolean {
    return d === this.d && this.sockets.every((socket, i) => socket.x === spots[i].x && socket.y === spots[i].y);
  }

  /** A second Pearl of this kind was sold: ring the one that is already there. */
  ring(cardId: string, moving: boolean): void {
    const socket = this.sockets.find(({ card }) => card.id === cardId);
    if (!socket) return;
    const ring = this.scene.add.circle(socket.x, socket.y, this.d / 2 + 2)
      .setStrokeStyle(3, colorInt(theme.colors.gold), 1).setDepth(this.depth + 2);
    this.scene.tweens.add({
      targets: ring, alpha: 0, ...(moving ? { scale: 1.5 } : {}), delay: moving ? 0 : 400, duration: 500, ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  destroy(fromScene?: boolean): void {
    for (const zone of this.zones ?? []) zone.destroy();
    super.destroy(fromScene);
  }
}
