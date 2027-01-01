// Card preview bundle for the art-run tracker page (scripts/art-tracker/page.html).
// It exposes the game's own CardView as window.DBCard so the page can draw a candidate
// image inside the real card frame. See scripts/art-tracker/README.md.
import Phaser from 'phaser';
import { Art, ArtResolver, bakeArtLoadingTexture, type ArtRef } from '../../src/art/ArtResolver';
import type { ArtTier } from '../../src/art/artStore';
import {
  FULL_ART_FACE,
  FULL_ART_MIN_ZOOM,
  FULL_ART_NAME_PLATE,
  autoFullArtFraming,
  placeArt,
  type FullArtFraming,
} from '../../src/config/cardFaceGeometry';
import { CARD_DB } from '../../src/data/catalog';
import { fullArtFramingFor } from '../../src/data/fullArtFraming';
import type { CardDef } from '../../src/engine/types';
import { bakeCardFrames } from '../../src/ui/CardFrameFactory';
import { CARD_H, CARD_W, CardView } from '../../src/ui/CardView';
import { bakeFxTextures } from '../../src/ui/fx/HoloEffects';
import { bakeManaSymbols } from '../../src/ui/ManaSymbols';

class PreviewResolver extends ArtResolver {
  key: string | null = null;
  override getArt(cardId: string, landStyle?: string, tier?: ArtTier): ArtRef {
    if (this.key) return { textureKey: this.key };
    return super.getArt(cardId, landStyle, tier);
  }
}

const SCALE = 2;
const PAD = 12;
const W = CARD_W * SCALE + PAD * 2;
const H = CARD_H * SCALE + PAD * 2;
// The donor must have no hand-set full-art framing of its own, or every automatic preview would borrow it.
const DONOR = Object.values(CARD_DB).find(
  (d) => d.types.includes('creature') && !d.supertypes?.includes('basic') && !fullArtFramingFor(d),
)!.id;

/** The framing a full-art preview was drawn with, and where that card's text starts (card-local y). */
interface ShownFraming {
  framing: FullArtFraming;
  source: 'page' | 'game' | 'auto';
  textTop: number;
}

let view: CardView | null = null;
let textures: Phaser.Textures.TextureManager | null = null;
let seq = 0;
let resolveReady: () => void;
const ready = new Promise<void>((r) => (resolveReady = r));

class PreviewScene extends Phaser.Scene {
  constructor() { super('Preview'); }
  preload(): void { Art.resolver = new PreviewResolver(this, CARD_DB); }
  async create(): Promise<void> {
    try {
      await Promise.all(['700 17px Cinzel', '500 17px Cinzel', '400 12px Inter', '600 12px Inter'].map((f) => document.fonts.load(f)));
      await document.fonts.ready;
    } catch { /* fall back to system faces */ }
    bakeManaSymbols(this);
    bakeCardFrames(this);
    bakeFxTextures(this);
    bakeArtLoadingTexture(this);
    Art.resolver!.generatePlaceholders();
    view = new CardView(this, W / 2, H / 2).setScale(SCALE);
    textures = this.textures;
    resolveReady();
  }
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = url;
  });
}

/**
 * Draws a card. In full art the picture is framed the way the game frames it: by `opts.fullArtFraming` (a setting
 * made on the page), else the card's own hand setting, else the automatic one. Resolves to the framing used.
 */
async function show(
  def: CardDef & { __printed?: string },
  art: string | HTMLCanvasElement | null,
  opts: { fullArt?: boolean; fullArtFraming?: FullArtFraming } = {},
): Promise<ShownFraming | null> {
  await ready;
  const mine = ++seq;
  const img = typeof art === 'string' ? await loadImage(art) : art;
  if (mine !== seq || !textures || !view) return null;
  const resolver = Art.resolver as PreviewResolver;
  const key = 'preview-art-' + mine;
  if (img instanceof HTMLCanvasElement) textures.addCanvas(key, img);
  else if (img) textures.addImage(key, img);
  resolver.key = img ? key : null;
  const set = opts.fullArtFraming ?? fullArtFramingFor(def);
  view.setCard({ ...def, id: DONOR }, { fx: 'full', fullArt: opts.fullArt === true, fullArtFraming: set });
  for (const k of textures.getTextureKeys()) if (k.startsWith('preview-art-') && k !== key) textures.remove(k);
  if (!opts.fullArt) return null;
  const textTop = view['typePlate'].y - view['typePlate'].height / 2;
  const source = opts.fullArtFraming ? 'page' : set ? 'game' : 'auto';
  return { framing: set ?? autoFullArtFraming(textTop), source, textTop };
}

/** The full-art window over the 640x800 picture, as fractions of it, with the rows the name ends and the text starts at. */
function place(framing: FullArtFraming, textTop: number) {
  const { scale, crop } = placeArt(640, 800, FULL_ART_FACE.art, framing);
  const row = (y: number): number => (crop.y + (y - FULL_ART_FACE.art.y) / scale) / 800;
  return {
    x: crop.x / 640,
    y: crop.y / 800,
    w: crop.w / 640,
    h: crop.h / 800,
    name: row(FULL_ART_NAME_PLATE.y + FULL_ART_NAME_PLATE.h),
    text: row(textTop),
  };
}

/** Keeps a setting inside what the game accepts (tests/data/fullArtFraming.test.ts), to three decimals. */
function clampFraming({ shift, zoom }: FullArtFraming): FullArtFraming {
  const z = Math.min(1, Math.max(Math.ceil(FULL_ART_MIN_ZOOM * 1000) / 1000, Math.round(zoom * 1000) / 1000));
  // Under two thirds of a window, more than a third of the card would be a mirror image.
  return { shift: Math.round(Math.min(z - 0.67, Math.max(0, shift)) * 1000) / 1000, zoom: z };
}

/** The card's hand setting in the game data, if it has one. */
function gameFraming(def: CardDef): FullArtFraming | null {
  return fullArtFramingFor(def) ?? null;
}

function mount(parent: HTMLElement): void {
  new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    width: W,
    height: H,
    transparent: true,
    audio: { noAudio: true },
    banner: false,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY },
    scene: [PreviewScene],
  });
}

/** The card's real definition when it is already in the game data, so the page prints its real rules text. */
function def(id: string): CardDef | null {
  return CARD_DB[id] ?? null;
}

(window as unknown as { DBCard: unknown }).DBCard = { mount, show, def, ready, place, clampFraming, gameFraming };
