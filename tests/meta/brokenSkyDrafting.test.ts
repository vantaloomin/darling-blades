import { describe, expect, it } from 'vitest';
import { def } from '../../src/engine/types';
import { partnerSupport } from '../../src/meta/deckTutor/partners';
import { makePicker, scorePick } from '../../src/meta/draftPicker';
import { brokenSkyDb as db } from '../brokenSkyFixture';

const n = (id: string, count: number): string[] => Array<string>(count).fill(id);

describe('Promote and Downfall in a draft', () => {
  const profile = makePicker();
  const score = (id: string, picks: string[] = []): number => scorePick(db, id, picks, profile, 0);

  it('raises a Promote card with each creature of its type drafted, and that creature with each Promote card', () => {
    expect(score('captain', n('recruit', 3))).toBeGreaterThan(score('captain', n('beast', 3)));
    expect(score('recruit', n('captain', 3)) - score('beast', n('captain', 3))).toBeGreaterThan(score('recruit') - score('beast'));
  });

  it('marks a card down for its Downfall', () => {
    const free = { ...db, doomed: { ...db.doomed, downfall: undefined } };
    expect(score('doomed')).toBeLessThan(scorePick(free, 'doomed', [], profile, 0));
  });
});

describe('Promote in a suggested deck', () => {
  it('is backed by creatures of the type it names', () => {
    const support = (other: string): number =>
      partnerSupport(db, def(db, 'captain'), [def(db, 'captain'), ...n(other, 20).map((card) => def(db, card))]);
    expect(support('recruit')).toBe(1);
    expect(support('beast')).toBe(0);
  });
});
