import type Phaser from 'phaser';
import {
  focusDirection, moveFocus, nearestFocus, samePlace, stepFocus, readingOrder,
  type FocusDirection, type FocusRect,
} from '../platform/focusNavigation';
import { focusSceneTraits, focusScrolls, focusTraits, setKeyboardInUse, type FocusScroll } from './focusTargets';
import { theme } from './theme';
import { sceneHasOpenModal } from './themeWidgets';

/**
 * Playing by keyboard (2.2, DS-06): one focus for the whole game. Tab or an
 * arrow key marks a control with corner brackets, the arrows and Tab move the
 * mark, Enter or Space presses it, and I opens what a right-click opens.
 *
 * It asks Phaser what a mouse could click right now, so a new screen or dialog
 * works without registering anything, and a dialog holds the focus because
 * nothing under it can be clicked. A press is a mouse press at the mark, sent
 * to the canvas, so every control does exactly what a click does. The few
 * things a hit area cannot say live in `focusTargets.ts`.
 *
 * The mark is drawn on the page over the canvas, at screen size whatever the
 * scene's zoom. A real mouse move or a touch puts it away.
 */

/** Everything the focus can land on: a drawn control, one tile of a tile grid, or a page input. */
interface Candidate {
  scene: Phaser.Scene | null;
  object: Phaser.GameObjects.GameObject | null;
  cell: number;
  element: HTMLElement | null;
  /** In canvas px, like every rect here. */
  rect: FocusRect;
  /** A spot where a press lands on it and on nothing drawn over it. */
  point: { x: number; y: number };
  scroll: FocusScroll | null;
}

interface Focused extends Candidate {
  /** Whether a dialog was open when it was marked. */
  modal: boolean;
}

interface SceneInput {
  scene: Phaser.Scene;
  camera: Phaser.Cameras.Scene2D.Camera;
  entries: { object: Phaser.GameObjects.GameObject; rect: FocusRect }[];
}

/** Where on a control a press is tried, as shares of its rect: the middle first, then toward its edges. */
const PRESS_SPOTS = [[0.5, 0.5], [0.5, 0.25], [0.5, 0.75], [0.25, 0.5], [0.75, 0.5], [0.1, 0.5], [0.9, 0.5],
  [0.1, 0.2], [0.1, 0.8], [0.9, 0.2], [0.9, 0.8]] as const;
/** A surface covering this much of the screen is a backdrop: a click closes it, and it has a key of its own. */
const BACKDROP_SHARE = 0.5;
/** Frames a marked control may be missing (a redraw, a scene change) before the focus moves on. */
const LOST_FRAMES = 4;
/** After a control goes, the focus takes a neighbour within this share of the canvas width. */
const NEIGHBOUR_SHARE = 0.25;
/** A mouse resting on a desk drifts by a pixel or two; more than this is the player's hand. */
const MOUSE_SLOP = 4;
const BRACKET_ARM = 14;
const BRACKET_PAD = 4;
const KEYLINE = 2;

const right = (r: FocusRect): number => r.x + r.width;
const bottom = (r: FocusRect): number => r.y + r.height;
const holds = (r: FocusRect, x: number, y: number): boolean => x >= r.x && x <= right(r) && y >= r.y && y <= bottom(r);
const clip = (r: FocusRect, by: FocusRect): FocusRect => {
  const x = Math.max(r.x, by.x);
  const y = Math.max(r.y, by.y);
  return { x, y, width: Math.max(0, Math.min(right(r), right(by)) - x), height: Math.max(0, Math.min(bottom(r), bottom(by)) - y) };
};

export function installKeyboardFocus(game: Phaser.Game): void {
  let on = false;
  let current: Focused | null = null;
  /** The last control marked outside a dialog, to return to when the dialog closes. */
  let underDialog: Focused | null = null;
  /** A control that went dead under the mark (the duel's button on the rival's turn): the mark returns when it wakes, unless the player has moved on. */
  let resting: Candidate | null = null;
  /** The control a scene last led the focus to. */
  let followed: Phaser.GameObjects.GameObject | null = null;
  /** Where the focus was in each screen, for coming back to it. */
  const lastInScene = new Map<string, FocusRect>();
  let lost = 0;
  /** Set while a press or a move of ours is on its way through the canvas. */
  let sending = false;
  let mouse: { x: number; y: number } | null = null;

  const mark = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  mark.setAttribute('aria-hidden', 'true');
  mark.id = 'keyboard-focus';
  Object.assign(mark.style, { position: 'fixed', left: '0', top: '0', overflow: 'visible', pointerEvents: 'none', zIndex: '10', display: 'none' });
  const strokes = [0, 1].map(() => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke-linecap', 'square');
    mark.appendChild(path);
    return path;
  });
  document.body.appendChild(mark);

  // ---------------------------------------------------------------- finding controls

  const toCanvas = (camera: Phaser.Cameras.Scene2D.Camera, r: FocusRect): FocusRect => ({
    x: camera.x + (r.x - camera.worldView.x) * camera.zoomX,
    y: camera.y + (r.y - camera.worldView.y) * camera.zoomY,
    width: r.width * camera.zoomX,
    height: r.height * camera.zoomY,
  });

  /** A hit area's bounds in the scene's world space. */
  const hitBounds = (object: Phaser.GameObjects.GameObject): FocusRect | null => {
    const o = object as unknown as Phaser.GameObjects.Zone;
    const area = object.input?.hitArea as { x?: number; y?: number; width?: number; height?: number; radius?: number; points?: { x: number; y: number }[] } | undefined;
    if (!area) return null;
    let box: FocusRect;
    if (area.points) {
      const xs = area.points.map((p) => p.x);
      const ys = area.points.map((p) => p.y);
      box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    } else if (area.radius !== undefined) {
      box = { x: area.x! - area.radius, y: area.y! - area.radius, width: 2 * area.radius, height: 2 * area.radius };
    } else if (area.width !== undefined) {
      box = { x: area.x!, y: area.y!, width: area.width, height: area.height! };
    } else return null;
    const m = o.getWorldTransformMatrix();
    const left = box.x - (o.displayOriginX ?? 0);
    const top = box.y - (o.displayOriginY ?? 0);
    const corners = [[left, top], [left + box.width, top], [left, top + box.height], [left + box.width, top + box.height]]
      .map(([x, y]) => m.transformPoint(x, y));
    const x = Math.min(...corners.map((p) => p.x));
    const y = Math.min(...corners.map((p) => p.y));
    return { x, y, width: Math.max(...corners.map((p) => p.x)) - x, height: Math.max(...corners.map((p) => p.y)) - y };
  };

  /** Every live input object, by scene, the scene drawn on top first. */
  const sceneInputs = (): SceneInput[] => game.scene.getScenes(true).reverse().flatMap((scene) => {
    const plugin = scene.input as Phaser.Input.InputPlugin & { _list: Phaser.GameObjects.GameObject[] };
    const camera = scene.cameras?.main;
    if (!plugin?.enabled || !camera || !scene.sys.isVisible()) return [];
    const entries = plugin._list.flatMap((object) => {
      if (!object.active || !object.input?.enabled) return [];
      const bounds = hitBounds(object);
      return bounds ? [{ object, rect: toCanvas(camera, bounds) }] : [];
    });
    return [{ scene, camera, entries }];
  });

  /** What a click at a canvas point would land on. */
  const topAt = (inputs: readonly SceneInput[], x: number, y: number): Phaser.GameObjects.GameObject | null => {
    for (const { scene, camera, entries } of inputs) {
      const near = entries.filter((e) => holds(e.rect, x, y)).map((e) => e.object);
      if (near.length === 0) continue;
      const pointer = { x, y, camera } as unknown as Phaser.Input.Pointer;
      const over = game.input.hitTest(pointer, near, camera, []);
      if (over.length > 0) return scene.input.sortGameObjects(over, pointer)[0];
    }
    return null;
  };

  const scrollOf = (scene: Phaser.Scene, object: Phaser.GameObjects.GameObject): FocusScroll | null => {
    const lists = focusScrolls(scene).filter((s) => s.content.active);
    for (let o: Phaser.GameObjects.GameObject | null = object; o; o = o.parentContainer) {
      const found = lists.find((s) => s.content === o);
      if (found) return found;
    }
    return null;
  };

  const spotOn = (inputs: readonly SceneInput[], object: Phaser.GameObjects.GameObject, rect: FocusRect): { x: number; y: number } | null => {
    for (const [fx, fy] of PRESS_SPOTS) {
      const x = rect.x + rect.width * fx;
      const y = rect.y + rect.height * fy;
      if (x >= 0 && y >= 0 && x < game.scale.width && y < game.scale.height && topAt(inputs, x, y) === object) return { x, y };
    }
    return null;
  };

  /** The rect the brackets go round: the control's own bounds, where its hit area is grown past them for a finger. */
  const markBounds = (camera: Phaser.Cameras.Scene2D.Camera, object: Phaser.GameObjects.GameObject, hit: FocusRect): FocusRect => {
    const o = object as unknown as Phaser.GameObjects.Image;
    if (object.type === 'Container' || typeof o.getBounds !== 'function') return hit;
    const b = o.getBounds();
    const drawn = clip(toCanvas(camera, { x: b.x, y: b.y, width: b.width, height: b.height }), hit);
    return drawn.width > 8 && drawn.height > 8 ? drawn : hit;
  };

  /** `only`: just this tile of a tile grid. */
  const candidatesFor = (inputs: readonly SceneInput[], input: SceneInput, entry: SceneInput['entries'][number], only?: number): Candidate[] => {
    const { object } = entry;
    const traits = focusTraits(object);
    if (traits.skip || traits.disabled?.()) return [];
    const { scene, camera } = input;
    const { cells } = traits;
    if (cells) {
      const scroll = focusScrolls(scene).find((s) => {
        const view = toCanvas(camera, s.viewport);
        return s.content.active && samePlace(view, entry.rect);
      }) ?? null;
      return (only === undefined ? Array.from({ length: cells.count }, (_, i) => i) : [only]).flatMap((i) => {
        if (i >= cells.count) return [];
        const full = toCanvas(camera, cells.at(i));
        const rect = clip(full, entry.rect);
        if (rect.height < full.height * 0.4 || rect.width < full.width * 0.4) return [];
        const point = spotOn(inputs, object, rect);
        return point ? [{ scene, object, cell: i, element: null, rect, point, scroll }] : [];
      });
    }
    if (entry.rect.width < 4 || entry.rect.height < 4) return [];
    const scroll = scrollOf(scene, object);
    let hit = entry.rect;
    if (scroll) {
      hit = clip(entry.rect, toCanvas(camera, scroll.viewport));
      if (hit.height < entry.rect.height * 0.4 || hit.width < entry.rect.width * 0.4) return [];
    }
    const point = spotOn(inputs, object, hit);
    return point ? [{ scene, object, cell: -1, element: null, rect: markBounds(camera, object, hit), point, scroll }] : [];
  };

  const elementRect = (element: HTMLElement): FocusRect => {
    const r = element.getBoundingClientRect();
    const canvas = game.canvas.getBoundingClientRect();
    const k = game.scale.width / Math.max(1, canvas.width);
    return { x: (r.left - canvas.left) * k, y: (r.top - canvas.top) * k, width: r.width * k, height: r.height * k };
  };

  /** Page inputs over the canvas (the search box, a deck code): part of the order while they show. */
  const pageInputs = (): Candidate[] => [...(game.domContainer?.querySelectorAll<HTMLElement>('input, textarea') ?? [])]
    .filter((el) => el.offsetParent !== null && !(el as HTMLInputElement).disabled && el.getAttribute('aria-disabled') !== 'true'
      && getComputedStyle(el).visibility !== 'hidden')
    .map((element) => {
      const rect = elementRect(element);
      return { scene: null, object: null, cell: -1, element, rect, point: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }, scroll: null };
    });

  const collect = (): Candidate[] => {
    const inputs = sceneInputs();
    const all = inputs.flatMap((input) => input.entries.flatMap((entry) => candidatesFor(inputs, input, entry))).concat(pageInputs());
    const screen = game.scale.width * game.scale.height;
    return all.filter((c) => c.rect.width * c.rect.height < screen * BACKDROP_SHARE);
  };

  const sameControl = (a: Candidate, b: Candidate): boolean => (a.element ? a.element === b.element : a.object === b.object && a.cell === b.cell);

  // ---------------------------------------------------------------- the mark

  const drawMark = (): void => {
    if (!on || !current || ownsKeys()) {
      mark.style.display = 'none';
      return;
    }
    const canvas = game.canvas.getBoundingClientRect();
    const k = canvas.width / game.scale.width;
    const width = theme.outline.focus;
    const pad = BRACKET_PAD + width / 2;
    // Never off the page, so a control on the screen's edge keeps its corners.
    const l = Math.max(width, canvas.left + current.rect.x * k - pad);
    const t = Math.max(width, canvas.top + current.rect.y * k - pad);
    const r = Math.min(window.innerWidth - width, canvas.left + right(current.rect) * k + pad);
    const b = Math.min(window.innerHeight - width, canvas.top + bottom(current.rect) * k + pad);
    const ax = Math.min(BRACKET_ARM, (r - l) / 3);
    const ay = Math.min(BRACKET_ARM, (b - t) / 3);
    const d = `M${l} ${t + ay}V${t}H${l + ax}M${r - ax} ${t}H${r}V${t + ay}M${r} ${b - ay}V${b}H${r - ax}M${l + ax} ${b}H${l}V${b - ay}`;
    strokes[0].setAttribute('stroke', theme.colors.dim);
    strokes[0].setAttribute('stroke-width', `${width + 2 * KEYLINE}`);
    strokes[1].setAttribute('stroke', theme.colors.heading);
    strokes[1].setAttribute('stroke-width', `${width}`);
    for (const path of strokes) path.setAttribute('d', d);
    mark.style.display = 'block';
  };

  // ---------------------------------------------------------------- acting on the canvas

  const send = (type: 'mousemove' | 'mousedown' | 'mouseup' | 'wheel', at: { x: number; y: number }, extra: WheelEventInit = {}): void => {
    const canvas = game.canvas.getBoundingClientRect();
    const init = {
      bubbles: true, cancelable: true, view: window, ...extra,
      clientX: canvas.left + at.x * canvas.width / game.scale.width,
      clientY: canvas.top + at.y * canvas.height / game.scale.height,
    };
    sending = true;
    try {
      game.canvas.dispatchEvent(type === 'wheel' ? new WheelEvent('wheel', init) : new MouseEvent(type, init));
    } finally {
      sending = false;
    }
  };

  const focus = (next: Candidate): void => {
    const modal = next.scene !== null && sceneHasOpenModal(next.scene);
    current = { ...next, modal };
    lost = 0;
    if (!modal && next.scene) {
      underDialog = current;
      lastInScene.set(next.scene.sys.settings.key, next.rect);
    }
    // The pointer goes with the mark: a card opens its preview, a button lights up.
    if (!next.element) send('mousemove', next.point);
    drawMark();
  };

  const press = (button: 0 | 2): void => {
    if (!current) return;
    if (current.element) {
      current.element.focus();
      return;
    }
    const { point } = current;
    const held = button === 0 ? 1 : 2;
    send('mousemove', point);
    send('mousedown', point, { button, buttons: held });
    send('mouseup', point, { button, buttons: 0 });
  };

  const isBack = (c: Candidate): boolean => c.object !== null && focusTraits(c.object).back === true;

  /**
   * Mark where a new screen's focus belongs. A screen still loading shows only
   * its way back, which is never marked unasked: a second Enter would leave.
   */
  const arrive = (list: readonly Candidate[]): void => {
    const start = startAt(list);
    if (start && !isBack(start)) focus(start);
    else current = null;
  };

  /** Follow the control a scene points at, once it can be pressed. */
  const followLead = (): boolean => {
    const next = game.scene.getScenes(true).reverse().map((scene) => focusSceneTraits(scene).lead?.()).find(Boolean) ?? null;
    if (next === followed) return false;
    const found = next && collect().find((c) => c.object === next || c.object?.parentContainer === next);
    if (next && !found) return false;
    followed = next;
    if (found) focus(found);
    return !!found;
  };

  /** Where a scene itself says its focus belongs, such as the next card to play. */
  const sceneStart = (list: readonly Candidate[]): Candidate | null => {
    for (const scene of game.scene.getScenes(true).reverse()) {
      const start = focusSceneTraits(scene).start?.();
      const found = start && list.find((c) => c.object === start || c.object?.parentContainer === start);
      if (found) return found;
    }
    return null;
  };

  const startAt = (list: readonly Candidate[]): Candidate | null => {
    if (list.length === 0) return null;
    const start = sceneStart(list);
    if (start) return start;
    const key = list[0].scene?.sys.settings.key;
    const was = key !== undefined && !(list[0].scene && sceneHasOpenModal(list[0].scene)) ? lastInScene.get(key) : undefined;
    const back = was && list.find((c) => samePlace(c.rect, was));
    if (back) return back;
    const primary = list.find((c) => c.object && focusTraits(c.object).primary?.());
    if (primary) return primary;
    const order = readingOrder(list.map((c) => c.rect)).map((i) => list[i]);
    return order.find((c) => !isBack(c)) ?? order[0];
  };

  /** The marked control is gone or covered: find where the focus belongs now. */
  const refocus = (): void => {
    const list = collect();
    const was = current;
    if (list.length === 0) return;
    const covered = was?.object?.active === true && was.object.input?.enabled === true
      && !focusTraits(was.object).disabled?.() && was.scene?.sys.isActive() === true;
    const sameScreen = was !== null && list.some((c) => c.scene === was.scene) && was.scene?.sys.isActive() === true;
    resting = sameScreen && was?.object?.active === true && !covered ? was : null;
    if (!was || !sameScreen || (covered && list.every((c) => c.object !== was.object))) {
      arrive(list);
      return;
    }
    const closed = was.modal && was.scene && !sceneHasOpenModal(was.scene);
    const from = closed && underDialog?.scene === was.scene ? underDialog! : was;
    const again = list.find((c) => sameControl(c, from)) ?? list.find((c) => samePlace(c.rect, from.rect));
    if (again) {
      focus(again);
      return;
    }
    const start = sceneStart(list);
    if (start) {
      focus(start);
      return;
    }
    const onward = list.filter((c) => !isBack(c));
    if (onward.length === 0) {
      arrive(list);
      return;
    }
    const near = onward[nearestFocus(from.rect, onward.map((c) => c.rect))];
    const distance = Math.hypot(
      near.rect.x + near.rect.width / 2 - from.rect.x - from.rect.width / 2,
      near.rect.y + near.rect.height / 2 - from.rect.y - from.rect.height / 2);
    if (distance < game.scale.width * NEIGHBOUR_SHARE) focus(near);
    else arrive(list);
  };

  /** A control as it stands now (it may have moved), or null when a press would miss it. */
  const fresh = (was: Candidate | null): Candidate | null => {
    if (!was) return null;
    if (was.element) return was.element.isConnected && was.element.offsetParent !== null ? { ...was, rect: elementRect(was.element) } : null;
    if (!was.object?.active || !was.scene?.sys.isActive()) return null;
    const inputs = sceneInputs();
    const input = inputs.find((i) => i.scene === was.scene);
    const entry = input?.entries.find((e) => e.object === was.object);
    return input && entry ? candidatesFor(inputs, input, entry, was.cell < 0 ? undefined : was.cell).find((c) => c.cell === was.cell) ?? null : null;
  };

  const freshCurrent = (): Candidate | null => fresh(current);

  const refresh = (): void => {
    if (!on || ownsKeys()) {
      drawMark();
      return;
    }
    if (followLead()) {
      resting = null;
      return;
    }
    const awake = fresh(resting);
    if (awake) {
      resting = null;
      focus(awake);
      return;
    }
    const now = freshCurrent();
    if (now && current) {
      lost = 0;
      Object.assign(current, now);
      drawMark();
      return;
    }
    mark.style.display = 'none';
    lost++;
    if (lost > LOST_FRAMES && lost % 3 === 0) refocus();
  };

  const scrollBy = (candidate: Candidate, dy: number): void => {
    const { scroll, scene } = candidate;
    if (!scroll || !scene) return;
    const view = toCanvas(scene.cameras.main, scroll.viewport);
    const at = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
    send('mousemove', at);
    send('wheel', at, { deltaY: dy });
  };

  /** Bring a control that is cut off by its list's edge fully into view. */
  const reveal = (candidate: Candidate): void => {
    const { scroll, scene, object, cell } = candidate;
    if (!scroll || !scene || !object) return;
    const world = cell >= 0 ? focusTraits(object).cells?.at(cell) : hitBounds(object);
    if (!world || world.height > scroll.viewport.height) return;
    const over = bottom(world) - bottom(scroll.viewport);
    const under = scroll.viewport.y - world.y;
    if (over > 1 || under > 1) scrollBy(candidate, over > 1 ? over + 4 : -under - 4);
  };

  /** False when there was nowhere to go, which leaves the key to the scene (an arrow then scrolls a list of plain text). */
  const move = (direction: FocusDirection): boolean => {
    let from = freshCurrent();
    if (!from) {
      wake();
      return true;
    }
    resting = null;
    if (from.object && focusTraits(from.object).adjust?.(direction)) return true;
    let list = collect();
    const others = (within: readonly Candidate[]): Candidate | null => {
      const rest = within.filter((c) => !sameControl(c, from!));
      return rest[moveFocus(from!.rect, rest.map((c) => c.rect), direction)] ?? null;
    };
    let next: Candidate | null = null;
    if (from.scroll && (direction === 'up' || direction === 'down')) {
      const { scroll } = from;
      for (let tries = 0; tries < 4 && !next; tries++) {
        next = others(list.filter((c) => c.scroll === scroll));
        if (next || scroll.room()[direction] <= 0) break;
        const step = Math.min(scroll.room()[direction], scroll.viewport.height * 0.5);
        scrollBy(from, direction === 'down' ? step : -step);
        const moved = freshCurrent();
        list = collect();
        // Scrolled out from under the mark: go on from the edge it left by.
        from = moved ?? { ...from, rect: { ...from.rect, y: from.rect.y + (direction === 'down' ? -from.rect.height : from.rect.height) } };
      }
    }
    next ??= others(list);
    if (!next) return false;
    focus(next);
    reveal(next);
    return true;
  };

  const step = (delta: 1 | -1): void => {
    const list = collect();
    if (list.length === 0) return;
    resting = null;
    const at = current ? list.findIndex((c) => sameControl(c, current!)) : -1;
    const next = list[stepFocus(list.map((c) => c.rect), at, delta)];
    focus(next);
    reveal(next);
  };

  const wake = (): void => {
    on = true;
    setKeyboardInUse(true);
    lost = 0;
    const list = collect();
    const still = current && list.find((c) => sameControl(c, current!));
    const start = still ?? startAt(list);
    if (start) focus(start);
    else current = null;
  };

  const sleep = (): void => {
    if (!on) return;
    on = false;
    followed = null;
    resting = null;
    setKeyboardInUse(false);
    drawMark();
  };

  // ---------------------------------------------------------------- the keys

  function ownsKeys(): boolean {
    return game.scene.getScenes(true).some((scene) => focusSceneTraits(scene).ownsKeys?.() === true);
  }

  const inField = (event: KeyboardEvent): boolean => event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;

  /** A page dialog (a blocking notice, the legal reader) keeps the browser's own focus. */
  const pageHasFocus = (): boolean => {
    const el = document.activeElement;
    return el !== null && el !== document.body && el !== game.canvas && !game.domContainer?.contains(el);
  };

  /** Phaser passes over a key whose default was prevented, so the scenes never hear it. */
  const consume = (event: KeyboardEvent): void => event.preventDefault();

  /** Before the scenes see a key: while something is marked, the moving and pressing keys are the focus's. */
  const beforeScenes = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || pageHasFocus()) return;
    if (event.key === 'Tab') {
      consume(event);
      if (ownsKeys()) return;
      const typing = inField(event);
      if (typing) {
        const element = event.target as HTMLElement;
        const field = pageInputs().find((c) => c.element === element);
        element.blur();
        if (field) current = { ...field, modal: false };
        on = true;
        setKeyboardInUse(true);
      }
      if (!on) wake();
      else step(event.shiftKey ? -1 : 1);
      return;
    }
    if (!on || inField(event) || ownsKeys()) return;
    const direction = focusDirection(event.key);
    if (direction) {
      if (move(direction)) consume(event);
      return;
    }
    const space = event.key === ' ';
    if (event.key === 'Enter' || (space && !game.scene.getScenes(true).some((s) => focusSceneTraits(s).ownsSpace?.()))) {
      if (freshCurrent()) {
        consume(event);
        if (!event.repeat) press(0);
      } else if (collect().length > 0) {
        // The marked control is between two states: a press meant for it must not reach the scene's own Enter.
        consume(event);
      }
    } else if (event.key === 'i' || event.key === 'I' || event.key === 'ContextMenu') {
      consume(event);
      if (event.repeat || !current || !freshCurrent()) return;
      const inspect = current.object && focusTraits(current.object).inspect;
      if (inspect) inspect(current.cell);
      else press(2);
    }
  };

  /** After the scenes: an arrow key no screen used marks the first control, so a player need not know about Tab. */
  const afterScenes = (event: KeyboardEvent): void => {
    if (on || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || inField(event) || pageHasFocus()) return;
    const direction = focusDirection(event.key);
    if (!direction || ownsKeys()) return;
    const name = `keydown-${direction.toUpperCase()}`;
    if (game.scene.getScenes(true).some((s) => (s.input.keyboard?.listenerCount(name) ?? 0) > 0)) return;
    event.preventDefault();
    wake();
  };

  window.addEventListener('keydown', beforeScenes, true);
  window.addEventListener('keydown', afterScenes);
  window.addEventListener('mousemove', (event) => {
    if (sending) return;
    const moved = mouse !== null && Math.hypot(event.clientX - mouse.x, event.clientY - mouse.y) > MOUSE_SLOP;
    if (moved || mouse === null) mouse = { x: event.clientX, y: event.clientY };
    if (moved) sleep();
  }, true);
  for (const type of ['mousedown', 'touchstart'] as const) {
    window.addEventListener(type, () => { if (!sending) sleep(); }, { capture: true, passive: true });
  }
  window.addEventListener('blur', () => { mark.style.display = 'none'; });
  game.events.on('poststep', refresh);
}
