import { describe, expect, it } from 'vitest';
import { gridTiles, moveFocus, nearestFocus, readingOrder, samePlace, stepFocus, type FocusRect } from '../../src/platform/focusNavigation';

const at = (x: number, y: number, width = 100, height = 40): FocusRect => ({ x, y, width, height });

/** The main menu's shape: a tall tile, a column of buttons, and two small buttons under the tile. */
const MENU = {
  tile: at(24, 80, 240, 500), howToPlay: at(24, 586), glossary: at(24, 638),
  reroll: at(830, 170), shop: at(980, 80, 276, 62), collection: at(980, 152, 276, 62), play: at(980, 655, 276, 50),
};
const names = Object.keys(MENU) as (keyof typeof MENU)[];
const go = (from: keyof typeof MENU, direction: 'up' | 'down' | 'left' | 'right'): string | null => {
  const others = names.filter((name) => name !== from);
  return others[moveFocus(MENU[from], others.map((name) => MENU[name]), direction)] ?? null;
};

describe('arrow keys', () => {
  it('walk a grid by its rows and columns', () => {
    const tiles = gridTiles(9, { columns: 4, pitchX: 110, pitchY: 60 }, 100, 50, 20);
    const move = (i: number, direction: 'up' | 'down' | 'left' | 'right'): number => {
      const rest = tiles.map((_, k) => k).filter((k) => k !== i);
      return rest[moveFocus(tiles[i], rest.map((k) => tiles[k]), direction)] ?? -1;
    };
    expect([move(1, 'right'), move(1, 'left'), move(1, 'down'), move(5, 'up'), move(4, 'down')]).toEqual([2, 0, 5, 1, 8]);
    expect(move(0, 'left')).toBe(-1);
    expect(move(3, 'right')).toBe(-1);
  });

  it('take the next control in a column over a nearer one beside it', () => {
    expect(go('shop', 'down')).toBe('collection');
    expect(go('collection', 'down')).toBe('play');
    expect(go('howToPlay', 'down')).toBe('glossary');
    expect(go('glossary', 'up')).toBe('howToPlay');
  });

  it('reach every control on an uneven screen from any other', () => {
    for (const start of names) {
      const seen = new Set<string>([start]);
      const queue = [start];
      while (queue.length > 0) {
        const from = queue.pop()!;
        for (const direction of ['up', 'down', 'left', 'right'] as const) {
          const next = go(from, direction) as keyof typeof MENU | null;
          if (next && !seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        }
      }
      expect([...seen].sort()).toEqual([...names].sort());
    }
  });
});

describe('Tab', () => {
  it('reads rows from the top, each from the left, and lines up controls of different heights', () => {
    const rects = [at(300, 100, 100, 60), at(0, 200), at(0, 110), at(150, 104)];
    expect(readingOrder(rects)).toEqual([2, 3, 0, 1]);
  });

  it('wraps at both ends and starts at the first or last control when nothing is marked', () => {
    const rects = [at(0, 0), at(200, 0), at(0, 100)];
    expect([stepFocus(rects, 2, 1), stepFocus(rects, 0, -1), stepFocus(rects, -1, 1), stepFocus(rects, -1, -1)]).toEqual([0, 2, 0, 2]);
    expect(stepFocus([], -1, 1)).toBe(-1);
  });
});

describe('finding a control again after its screen is redrawn', () => {
  it('knows the same button when its label changed its width, and not its neighbour', () => {
    expect(samePlace(at(100, 100, 200, 50), at(90, 100, 220, 50))).toBe(true);
    expect(samePlace(at(100, 100, 200, 50), at(100, 155, 200, 50))).toBe(false);
  });

  it('falls back to the closest one left', () => {
    expect(nearestFocus(at(200, 200), [at(0, 0), at(210, 260), at(600, 200)])).toBe(1);
  });
});
