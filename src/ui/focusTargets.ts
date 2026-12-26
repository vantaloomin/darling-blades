import type Phaser from 'phaser';
import type { FocusDirection } from '../platform/focusNavigation';
import type { Rect } from './layout';

/**
 * What a control or a scene tells the keyboard's focus (src/ui/focusManager.ts)
 * beyond what its hit area already says. Most controls need nothing here: the
 * manager finds everything a mouse can click.
 */

export interface FocusCells {
  count: number;
  /** A tile's rect now, in the scene's world space. */
  at: (index: number) => Rect;
}

export interface FocusTraits {
  /** The screen's gold action: where the focus starts. */
  primary?: () => boolean;
  /** The way back: never where the focus starts. */
  back?: boolean;
  /** Drawn but deaf, so the focus passes it by. */
  disabled?: () => boolean;
  /** Not a control at all: a surface that only drags or only blocks. */
  skip?: boolean;
  /** One zone that works out for itself which tile a press landed on. A tile off the zone is left out. */
  cells?: FocusCells;
  /** What I opens, where a right-click does something else. */
  inspect?: (cell: number) => void;
  /** A slider: takes the arrow keys along its own axis. True when it used the key. */
  adjust?: (direction: FocusDirection) => boolean;
}

export interface FocusSceneTraits {
  /**
   * The scene is using its own keys (a duel choosing targets walks the legal
   * ones), so the shared focus steps aside until it is done.
   */
  ownsKeys?: () => boolean;
  /** Space means something of its own here (the duel's main button) even with a control marked. */
  ownsSpace?: () => boolean;
  /** Where the focus starts, when it is not the gold button. */
  start?: () => Phaser.GameObjects.GameObject | null;
  /** A control the scene is pointing at, such as a tutorial's: the focus goes there each time it changes. */
  lead?: () => Phaser.GameObjects.GameObject | null;
}

let inUse = false;

/** Whether the player is playing by keyboard now: something is marked, or a scene's own keys hold the marking. */
export function keyboardInUse(): boolean {
  return inUse;
}

export function setKeyboardInUse(next: boolean): void {
  inUse = next;
}

const TRAITS = new WeakMap<Phaser.GameObjects.GameObject, FocusTraits>();
const SCENES = new WeakMap<Phaser.Scene, FocusSceneTraits>();
const SCROLLS = new WeakMap<Phaser.Scene, Set<FocusScroll>>();

/** A list that scrolls under the wheel, so the arrows can bring its hidden rows in. */
export interface FocusScroll {
  viewport: Rect;
  /** What moves: a control inside it shows only through the viewport. */
  content: Phaser.GameObjects.GameObject;
  /** How far it can still scroll up and down. */
  room: () => { up: number; down: number };
}

/**
 * The tiles of a scrolling list under one zone: `tiles` have their x on the
 * screen and their y down from the list's top, as `bindMenuScroll` lists do.
 */
export function listCells(view: Rect, offset: () => number, tiles: readonly Rect[]): FocusCells {
  return { count: tiles.length, at: (i) => ({ ...tiles[i], y: tiles[i].y + view.y - offset() }) };
}

export function setFocusTraits(object: Phaser.GameObjects.GameObject, traits: FocusTraits): void {
  TRAITS.set(object, { ...TRAITS.get(object), ...traits });
}

export function focusTraits(object: Phaser.GameObjects.GameObject): FocusTraits {
  return TRAITS.get(object) ?? {};
}

/** Kept for the scene's life; a scene that restarts sets it again. */
export function setFocusSceneTraits(scene: Phaser.Scene, traits: FocusSceneTraits): void {
  SCENES.set(scene, traits);
}

export function focusSceneTraits(scene: Phaser.Scene): FocusSceneTraits {
  return SCENES.get(scene) ?? {};
}

/** Returns what takes the list off again. */
export function addFocusScroll(scene: Phaser.Scene, scroll: FocusScroll): () => void {
  const set = SCROLLS.get(scene) ?? new Set<FocusScroll>();
  SCROLLS.set(scene, set.add(scroll));
  return () => set.delete(scroll);
}

export function focusScrolls(scene: Phaser.Scene): readonly FocusScroll[] {
  return [...(SCROLLS.get(scene) ?? [])];
}
