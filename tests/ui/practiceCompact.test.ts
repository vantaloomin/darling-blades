import { describe, expect, it } from 'vitest';
import {
  compactPracticeLayout,
  compactPracticeLayoutFitting,
  PRACTICE_COMPACT,
  practiceGridHeight,
  practiceRoster,
  practiceStartPick,
  practiceTilePosition,
} from '../../src/ui/practiceCompact';
import { resolveScreenMetrics } from '../../src/platform/screenMetrics';
import { desktopCompactMetrics } from '../../src/platform/compactScenes';
import { DESKTOP_GRID } from '../../src/ui/compactLayout';
import { SCREEN_FIXTURES } from '../../src/platform/screenFixtures';
import { AVATARS } from '../../src/data/opponents';
import type { Rect } from '../../src/ui/layout';

const landscape = SCREEN_FIXTURES.filter((f) => f.viewportWidth > f.viewportHeight).map((f) => ({ name: f.name, m: resolveScreenMetrics(f) }));
const reference = resolveScreenMetrics(SCREEN_FIXTURES.find((f) => f.name === 'phone-island')!);

const inside = (r: Rect, box: Rect): boolean =>
  r.x >= box.x && r.y >= box.y && r.x + r.width <= box.x + box.width + 0.001 && r.y + r.height <= box.y + box.height + 0.001;
const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('the Practice roster', () => {
  it('lists every rival, easiest deck first', () => {
    const roster = practiceRoster(AVATARS);
    expect(roster).toHaveLength(AVATARS.length);
    expect(roster.map((rival) => rival.tier)).toEqual(AVATARS.map((rival) => rival.tier).sort((x, y) => x - y));
  });
});

describe('the compact Practice picker (mock M-Practice)', () => {
  it('sets the picked rival, a three-column grid and the command column on the reference phone', () => {
    const l = compactPracticeLayout(reference.content, 17);
    expect(l.columns).toBe(3);
    expect(l.tileW).toBeGreaterThanOrEqual(PRACTICE_COMPACT.minTileW);
    expect(l.launch).toEqual(l.shell.primary?.visual);
    expect(l.segments.height).toBe(44);
    expect(l.segments.y + l.segments.height).toBeLessThan(l.hardSegments.y);
    expect(l.hardSegments.y + l.hardSegments.height).toBeLessThan(l.launch.y);
    expect(l.difficultyLabel.y + 17).toBeLessThanOrEqual(l.segments.y);
    expect(l.blurb.y + l.blurb.height).toBeLessThan(l.difficultyLabel.y);
    expect(l.grid.x).toBeGreaterThan(l.hero.x + l.hero.width);
  });

  it('keeps every part inside the content box, apart, on every landscape fixture', () => {
    for (const { name, m } of landscape) {
      const l = compactPracticeLayout(m.content, 21);
      const parts = [l.hero, l.grid, l.blurb, l.segments, l.hardSegments, l.launch];
      for (const r of parts) expect(inside(r, m.content), name).toBe(true);
      for (let i = 0; i < parts.length; i++) {
        for (let j = i + 1; j < parts.length; j++) expect(overlap(parts[i], parts[j]), `${name} ${i}/${j}`).toBe(false);
      }
      const lastCol = practiceTilePosition(l.columns - 1, l.columns, l.tileW, l.tileH);
      expect(l.grid.x + lastCol.x + l.tileW, name).toBeLessThanOrEqual(l.grid.x + l.grid.width);
    }
  });
});

describe('the blurb beside the title (a phone)', () => {
  it('starts at the content top, clear of the title lines, with room for six lines at the label size on every landscape fixture', () => {
    for (const { name, m } of landscape) {
      const l = compactPracticeLayout(m.content, 16);
      expect(l.blurb.y, name).toBe(m.content.y);
      expect(l.shell.right.x + l.shell.right.width, name).toBeLessThan(l.blurb.x);
      expect(l.blurb.height, name).toBeGreaterThanOrEqual(6 * 19.2 - 4);
    }
  });

  it('leaves the desktop column under the title', () => {
    const l = compactPracticeLayout(desktopCompactMetrics().content, 16, { textPanel: { inset: 12, padY: 8 } });
    expect(l.blurb.y).toBeGreaterThan(l.shell.title.y + l.shell.title.height);
  });
});

describe('compactPracticeLayoutFitting', () => {
  it('keeps the first layout when every name fits', () => {
    const fitted = compactPracticeLayoutFitting(reference.content, 17, () => true);
    expect(fitted).toEqual(compactPracticeLayout(reference.content, 17));
  });

  it('narrows the picked rival before it drops a grid column', () => {
    const first = compactPracticeLayout(reference.content, 17);
    const need = first.tileW - 2 * PRACTICE_COMPACT.nameInset + 4;
    const fitted = compactPracticeLayoutFitting(reference.content, 17, (w) => w >= need);
    expect(fitted.columns).toBe(first.columns);
    expect(fitted.hero.width).toBeLessThan(first.hero.width);
    expect(fitted.hero.width).toBeGreaterThanOrEqual(PRACTICE_COMPACT.heroMin);
  });

  it('drops columns, down to one, when the names need it', () => {
    const first = compactPracticeLayout(reference.content, 17);
    const twoCol = compactPracticeLayoutFitting(reference.content, 17, (w) => w >= 120);
    expect(twoCol.columns).toBeLessThan(first.columns);
    expect(twoCol.hero.width).toBe(first.hero.width);
    expect(compactPracticeLayoutFitting(reference.content, 17, () => false).columns).toBe(1);
  });
});

describe('the rival grid', () => {
  it('runs row-major and measures its rows', () => {
    expect(practiceTilePosition(4, 3, 90, 100)).toEqual({ x: 90 + PRACTICE_COMPACT.tileGap, y: 100 + PRACTICE_COMPACT.tileGap });
    expect(practiceGridHeight(7, 3, 100)).toBe(3 * 100 + 2 * PRACTICE_COMPACT.tileGap);
    expect(practiceGridHeight(0, 3, 100)).toBe(0);
  });
});

describe('the desktop rival grid (whole rows)', () => {
  it('shows only whole rows on desktop, the tiles near their shape, and scrolls a row at a time; a phone keeps the free grid', () => {
    const content = desktopCompactMetrics().content;
    const free = compactPracticeLayout(content, 17, { minTileW: DESKTOP_GRID.practiceTileMinW });
    const whole = compactPracticeLayout(content, 17, { minTileW: DESKTOP_GRID.practiceTileMinW, wholeRows: true });
    expect(whole.columns).toBe(free.columns);
    expect(whole.tileW).toBe(free.tileW);
    expect(Math.abs(whole.tileH / whole.tileW - PRACTICE_COMPACT.tileAspect)).toBeLessThanOrEqual(PRACTICE_COMPACT.tileAspect * PRACTICE_COMPACT.wholeRowsSlack);
    const rows = Math.round((whole.gridView.height + PRACTICE_COMPACT.tileGap) / (whole.tileH + PRACTICE_COMPACT.tileGap));
    expect(whole.gridView.height).toBe(practiceGridHeight(rows * whole.columns, whole.columns, whole.tileH));
    expect(whole.gridView.height).toBeLessThanOrEqual(whole.grid.height);
    expect(whole.gridStep).toBe(whole.tileH + PRACTICE_COMPACT.tileGap);
    // Unchanged on a phone.
    const phone = compactPracticeLayout(reference.content, 17);
    expect(phone.gridView).toEqual(phone.grid);
    expect(phone.gridStep).toBe(0);
  });
});

describe('the desktop text panel', () => {
  it('sits on the column exactly, holds the blurb and "Difficulty" inset, and clears the segments; a phone has none', () => {
    const content = desktopCompactMetrics().content;
    const l = compactPracticeLayout(content, 17, { textPanel: { inset: 12, padY: 8 } });
    const column = l.shell.column!;
    const panel = l.textPanel!;
    expect(panel.x).toBe(column.x);
    expect(panel.width).toBe(column.width);
    expect(l.blurb.x).toBe(column.x + 12);
    expect(l.blurb.width).toBe(column.width - 24);
    expect(inside(l.blurb, panel)).toBe(true);
    expect(l.difficultyLabel.x).toBe(column.x + 12);
    expect(l.difficultyLabel.y + 17 + 8).toBe(panel.y + panel.height);
    expect(panel.y + panel.height).toBeLessThan(l.segments.y);
    expect(l.segments.width).toBe(column.width);
    expect(compactPracticeLayout(reference.content, 17).textPanel).toBeNull();
  });
});

describe('practiceStartPick', () => {
  const roster = [{ id: 'summit', tier: 3 }, { id: 'middle', tier: 2 }, { id: 'gentle', tier: 1 }];
  type Replay = Parameters<typeof practiceStartPick>[0][number];
  const duel = (mode: Replay['context']['mode'], opponentId: string | null, difficulty: Replay['context']['difficulty'], result: Replay['result']): Replay =>
    ({ context: { mode, opponentId, difficulty }, result });

  const record = (easy: number, medium: number, hard: number) => ({ easy: { w: easy }, medium: { w: medium }, hard: { w: hard } });

  it('opens on the easiest rival at Easy for a player who has won nothing yet', () => {
    const easiest = { rivalId: 'gentle', difficulty: 'easy' };
    expect(practiceStartPick([], roster, record(0, 0, 0))).toEqual(easiest);
    expect(practiceStartPick([duel('practice', 'summit', 'medium', 'loss')], roster, record(0, 0, 0))).toEqual(easiest);
  });

  it('keeps a stronger player off Easy when their Practice wins are no longer in the kept replays', () => {
    expect(practiceStartPick([duel('gauntlet', 'summit', 'hard', 'win')], roster, record(12, 9, 0))).toEqual({ rivalId: 'gentle', difficulty: 'medium' });
  });

  it('opens on the newest Practice duel once one was won, skipping duels with no rival of the roster', () => {
    const replays = [
      duel('story', 'summit', 'easy', 'win'),
      duel('practice', null, 'hard', 'win'),
      duel('practice', 'middle', 'hard', 'loss'),
      duel('practice', 'gentle', 'easy', 'win'),
    ];
    expect(practiceStartPick(replays, roster, record(1, 0, 0))).toEqual({ rivalId: 'middle', difficulty: 'hard' });
  });
});
