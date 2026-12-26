import { describe, expect, it } from 'vitest';
import { createInitialBuilderState, evaluateBuilder, fromCardDef, toCardDef } from '../../src/forge/logic';
import { validateCard } from '../../src/forge/validate';
import { scoreCard, type ScorableCardDef } from '../../src/power/scoreCore';
import { brassDb as db } from '../brassFixture';

const load = (id: string): ScorableCardDef => ({ ...db[id], set: 'base' });

describe('The Brass Court in the Forge', () => {
  it.each(['drummer', 'salvage-2', 'wings'])('loads %s into the editors and back unchanged', (id) => {
    const result = validateCard(load(id));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { salvage, rig, abilities } = db[id];
    expect(result.card.salvage).toEqual(salvage);
    expect(result.card.rig?.cost.generic).toEqual(rig?.cost.generic);
    expect(result.card.rig?.linked.grantKeywords).toEqual(rig?.linked.grantKeywords);
    expect(result.card.abilities?.[0]?.condition).toEqual(abilities?.[0]?.condition);
    expect(evaluateBuilder(fromCardDef(result.card)).warnings.filter((w) => w.kind === 'illegal')).toEqual([]);
  });

  it('says when the game would refuse the card', () => {
    const ids = (change: (state: ReturnType<typeof createInitialBuilderState>) => void) => {
      const state = fromCardDef(load('harness'));
      change(state);
      return evaluateBuilder(state).warnings.filter((w) => w.kind === 'illegal').map((w) => w.id);
    };
    expect(ids((s) => { s.mechanics.salvage.enabled = true; })).toEqual(['salvage-with-rig']);
    expect(ids((s) => { s.mechanics.rig.cost.generic = 0; })).toEqual(['rig-free']);
    expect(ids((s) => { s.mechanics.rig.p = 0; s.mechanics.rig.t = 0; })).toEqual(['rig-no-bonus']);
    expect(ids((s) => { s.abilities = fromCardDef(load('drummer')).abilities; })).toEqual(['rig-with-abilities']);
    const plain = createInitialBuilderState();
    plain.mechanics.rig.enabled = true;
    expect(evaluateBuilder(plain).warnings.map((w) => w.id)).toContain('rig-carrier');
  });
});

describe('what the scorer makes of them', () => {
  const power = (card: ScorableCardDef): number => scoreCard(card).power;

  it('prices a Full Steam line below the same line always on, and names all three', () => {
    const drummer = load('drummer');
    const always = { ...drummer, abilities: [{ ...drummer.abilities![0], condition: undefined }] };
    expect(power(drummer)).toBeLessThan(power(always));
    expect(power(drummer)).toBeGreaterThan(power({ ...drummer, abilities: undefined }));
    for (const id of ['drummer', 'salvage-2', 'wings']) expect([...scoreCard(load(id)).unknowns]).toEqual([]);
  });

  it('prices Salvage by the Mark, and a rig as an option on top of its body', () => {
    const bare = { ...load('salvage-2'), salvage: undefined };
    expect(power({ ...bare, salvage: 2 }) - power({ ...bare, salvage: 1 })).toBeGreaterThan(1);
    const harness = load('harness');
    expect(power(harness)).toBeGreaterThan(power({ ...harness, rig: undefined }));
    expect(power({ ...harness, rig: { ...harness.rig!, cost: { generic: 4, pips: {} } } })).toBeLessThan(power(harness));
  });
  it('round-trips through the builder with the same power', () => {
    expect(power(toCardDef(fromCardDef(load('wings'))))).toBeCloseTo(power(load('wings')));
  });
});
