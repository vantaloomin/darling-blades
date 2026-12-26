import { describe, expect, it } from 'vitest';
import { def } from '../../src/engine/types';
import { partnerSupport } from '../../src/meta/deckTutor/partners';
import { makePicker, scorePick } from '../../src/meta/draftPicker';
import { brassDb as db } from '../brassFixture';

const n = (id: string, count: number): string[] => Array<string>(count).fill(id);

describe('Full Steam and Salvage in a draft', () => {
  const profile = makePicker();
  const edge = (id: string, twin: string, picks: string[] = []): number =>
    scorePick(db, id, picks, profile, 0) - scorePick(db, twin, picks, profile, 0);

  it('raises a card that wants artifacts with each one drafted, and an artifact with each card that wants it', () => {
    expect(edge('drummer', 'body', n('machine', 3))).toBeGreaterThan(edge('drummer', 'body', n('body', 3)));
    expect(edge('salvage-1', 'body', n('machine', 3))).toBeGreaterThan(edge('salvage-1', 'body', n('body', 3)));
    expect(edge('machine', 'body', n('drummer', 3))).toBeGreaterThan(edge('machine', 'body', n('body', 3)));
  });

  it('does not count a Pearl as an artifact', () => {
    expect(edge('drummer', 'body', n('tok-tide-pearl', 3))).toBe(edge('drummer', 'body', n('body', 3)));
  });
});

describe('Full Steam and Salvage in a suggested deck', () => {
  it('are backed by artifacts that Full Steam counts', () => {
    const support = (id: string, other: string): number =>
      partnerSupport(db, def(db, id), [def(db, id), ...n(other, 20).map((card) => def(db, card))]);
    for (const id of ['drummer', 'salvage-1']) {
      expect(support(id, 'machine')).toBe(1);
      expect(support(id, 'body')).toBe(0);
      expect(support(id, 'tok-tide-pearl')).toBe(0);
    }
  });
});
