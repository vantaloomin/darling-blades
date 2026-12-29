import { describe, expect, it } from 'vitest';
import { createInitialBuilderState, evaluateBuilder, fromCardDef, toCardDef } from '../../src/forge/logic';
import { validateCard } from '../../src/forge/validate';
import { scoreCard, type ScorableCardDef } from '../../src/power/scoreCore';
import { brokenSkyDb as db } from '../brokenSkyFixture';

const load = (id: string): ScorableCardDef => ({ ...db[id], set: 'base' });

describe('The Broken Sky in the Forge', () => {
  it('loads a card with both rules into the editors and back unchanged', () => {
    const result = validateCard(load('rider'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const back = toCardDef(fromCardDef(result.card));
    expect(back.promote).toMatchObject({ subtype: 'Soldier', cost: { generic: 0, pips: { G: 1 } } });
    expect(back.downfall).toBe(2);
    expect(evaluateBuilder(fromCardDef(result.card)).warnings.filter((w) => w.kind === 'illegal')).toEqual([]);
  });

  it('refuses a shared card whose Downfall or Promote is malformed', () => {
    expect(validateCard({ ...load('doomed'), downfall: 0 }).ok).toBe(false);
    expect(validateCard({ ...load('captain'), promote: { cost: { generic: 1, pips: {} } } }).ok).toBe(false);
  });

  it('says when the game would refuse the card', () => {
    const illegal = (id: string, change: (state: ReturnType<typeof createInitialBuilderState>) => void) => {
      const state = fromCardDef(load(id));
      change(state);
      return evaluateBuilder(state).warnings.filter((w) => w.kind === 'illegal').map((w) => w.id);
    };
    expect(illegal('captain', (s) => { s.mechanics.promote.subtype = ' '; })).toEqual(['promote-no-type']);
    expect(illegal('captain', (s) => { s.mechanics.tithe.enabled = true; })).toContain('promote-with-cost');
    expect(illegal('bolt', (s) => { s.mechanics.downfall.enabled = true; })).toContain('downfall-carrier');
    expect(illegal('bolt', (s) => { s.mechanics.promote.enabled = true; })).toContain('promote-carrier');
  });
});

describe('what the scorer makes of them', () => {
  const power = (card: ScorableCardDef): number => scoreCard(card).power;

  it('takes Downfall off by the life, and adds a little for each mana Promote saves', () => {
    const doomed = load('doomed');
    expect(power(doomed)).toBeLessThan(power({ ...doomed, downfall: undefined }));
    expect(power({ ...doomed, downfall: 5 })).toBeLessThan(power(doomed));
    const captain = load('captain');
    expect(power(captain)).toBeGreaterThan(power({ ...captain, promote: { ...captain.promote!, cost: { generic: 3, pips: { G: 1 } } } }));
    expect(power({ ...captain, promote: { ...captain.promote!, cost: captain.cost! } })).toBeCloseTo(power({ ...captain, promote: undefined }));
    for (const id of ['rider', 'doomed', 'captain']) expect([...scoreCard(load(id)).unknowns]).toEqual([]);
  });
});
