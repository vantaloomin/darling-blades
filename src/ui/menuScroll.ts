import Phaser from 'phaser';
import { tapSlopWorldPx } from '../platform/renderScale';
import { isRectContained, type Rect } from './layout';
import { addFocusScroll } from './focusTargets';
import { menuScrollOffset, scrollKeyTarget } from './menuText';
import { theme } from './theme';
import { sceneHasOpenModal, type ModalShell, type ThemedButton } from './themeWidgets';

/** What a caller can do with a bound column after it is built. */
export interface MenuScrollHandle {
  /** Scroll to `offset` (clamped), as a jump list does; `onScroll` is not told. */
  scrollTo(offset: number): void;
  offset(): number;
  maxScroll: number;
  /** Told the new offset whenever the player scrolls (drag or wheel). */
  onScroll: ((offset: number) => void) | null;
}

/** The live columns of each scene, so one key press scrolls one of them. */
const COLUMNS = new WeakMap<Phaser.Scene, Set<KeyColumn>>();

interface KeyColumn {
  viewport: Rect;
  unavailable(): boolean;
  contains(p: Phaser.Input.Pointer): boolean;
}

/** The column a key scrolls: the one under the pointer, else the largest one on screen. */
function keyColumn(scene: Phaser.Scene): KeyColumn | null {
  const open = [...(COLUMNS.get(scene) ?? [])].filter((column) => !column.unavailable());
  const area = (column: KeyColumn): number => column.viewport.width * column.viewport.height;
  return open.find((column) => column.contains(scene.input.activePointer))
    ?? open.reduce<KeyColumn | null>((best, column) => (best && area(best) >= area(column) ? best : column), null);
}

/** Keys typed into the search box or a code field belong to the field. */
function typingInField(event: KeyboardEvent): boolean {
  const target = event.target as { tagName?: string } | null;
  return target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
}

/** A measured menu column. Its content uses world x and local y; no scaled input. */
export function bindMenuScroll(
  scene: Phaser.Scene, content: Phaser.GameObjects.Container, viewport: Rect, contentHeight: number,
  blocked: () => boolean = () => false, buttons: readonly ThemedButton[] = [], step = 0, modal?: ModalShell,
  initialOffset = 0,
): MenuScrollHandle {
  const maxScroll = Math.max(0, contentHeight - viewport.height);
  const mask = scene.add.graphics().fillStyle(theme.graphics.panelFill, 1)
    .fillRect(viewport.x, viewport.y, viewport.width, viewport.height).setVisible(false);
  content.setMask(mask.createGeometryMask());
  const thumb = scene.add.graphics();
  content.parentContainer?.add(thumb);
  let offset = 0;
  let requested = 0;
  let drag: { id: number; y: number; offset: number } | null = null;
  const contains = (p: Phaser.Input.Pointer): boolean => p.worldX >= viewport.x && p.worldX <= viewport.x + viewport.width
    && p.worldY >= viewport.y && p.worldY <= viewport.y + viewport.height;
  const unavailable = (): boolean => blocked() || (modal ? !modal.isTop() : sceneHasOpenModal(scene));
  const place = (next: number): void => {
    requested = Math.max(0, Math.min(maxScroll, next));
    offset = menuScrollOffset(requested, maxScroll, step);
    content.setY(viewport.y - offset);
    for (const button of buttons) {
      const hit = button.getMeasuredBounds().hit;
      const world = button.container.getWorldTransformMatrix();
      button.setEnabled(isRectContained({ ...hit, x: hit.x + world.tx, y: hit.y + world.ty }, viewport));
    }
    thumb.clear();
    if (maxScroll > 0) {
      const height = Math.max(theme.space(8), viewport.height * viewport.height / contentHeight);
      thumb.fillStyle(theme.graphics.panelStroke, theme.alpha.chrome).fillRoundedRect(
        viewport.x + viewport.width - theme.space(1), viewport.y + offset / maxScroll * (viewport.height - height),
        theme.space(1), height, theme.space(0.5));
    }
  };
  place(initialOffset);
  const handle: MenuScrollHandle = { scrollTo: place, offset: () => offset, maxScroll, onScroll: null };
  if (maxScroll <= 0) {
    content.once('destroy', () => { mask.destroy(); thumb.destroy(); });
    return handle;
  }
  const scrolled = (next: number): void => {
    place(next);
    handle.onScroll?.(offset);
  };
  const wheel = (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number): void => {
    if (!unavailable() && contains(p)) scrolled(requested + dy);
  };
  const down = (p: Phaser.Input.Pointer): void => {
    if (!unavailable() && contains(p)) drag = { id: p.id, y: p.worldY, offset };
  };
  const move = (p: Phaser.Input.Pointer): void => {
    if (unavailable()) { drag = null; return; }
    if (drag?.id === p.id && Math.abs(p.worldY - drag.y) > tapSlopWorldPx()) scrolled(drag.offset + drag.y - p.worldY);
  };
  const up = (p: Phaser.Input.Pointer): void => { if (drag?.id === p.id) drag = null; };
  const column: KeyColumn = { viewport, unavailable, contains };
  const columns = COLUMNS.get(scene) ?? new Set<KeyColumn>();
  COLUMNS.set(scene, columns.add(column));
  const key = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || typingInField(event) || keyColumn(scene) !== column) return;
    const next = scrollKeyTarget(event.key, requested, maxScroll, viewport.height);
    if (next === null) return;
    event.preventDefault();
    scrolled(next);
  };
  const offFocus = addFocusScroll(scene, { viewport, content, room: () => ({ up: offset, down: maxScroll - offset }) });
  let disposed = false;
  const cleanup = (): void => {
    if (disposed) return;
    disposed = true;
    columns.delete(column);
    offFocus();
    scene.input.keyboard?.off('keydown', key);
    scene.input.off('wheel', wheel); scene.input.off('pointerdown', down); scene.input.off('pointermove', move);
    scene.input.off('pointerup', up); scene.input.off('pointerupoutside', up);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    mask.destroy(); thumb.destroy();
  };
  scene.input.keyboard?.on('keydown', key);
  scene.input.on('wheel', wheel); scene.input.on('pointerdown', down); scene.input.on('pointermove', move);
  scene.input.on('pointerup', up); scene.input.on('pointerupoutside', up);
  content.once('destroy', cleanup);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  return handle;
}
