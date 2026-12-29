import { describe, expect, it } from 'vitest';
import { tierMonotonicityFlags } from '../../scripts/balance-matrix';
import {
  floorBrain,
  floorDifficultyPips,
  floorLevel,
  floorTier,
  TIER_DEFS,
  type TowerTier,
} from '../../src/ai/tiers';

describe('tower AI tiers', () => {
  it('defines six ordered brain tiers with decreasing noise within each brain', () => {
    const tiers = Object.keys(TIER_DEFS).map(Number) as TowerTier[];
    expect(tiers).toEqual([1, 2, 3, 4, 5, 6]);
    expect(tiers.map((tier) => TIER_DEFS[tier].brain)).toEqual([
      'easy',
      'easy',
      'medium',
      'medium',
      'hard',
      'hard',
    ]);
    expect(TIER_DEFS[1].noise).toBeGreaterThan(TIER_DEFS[2].noise);
    expect(TIER_DEFS[3].noise).toBeGreaterThan(TIER_DEFS[4].noise);
    expect(TIER_DEFS[5].noise).toBeGreaterThan(TIER_DEFS[6].noise);
    expect(TIER_DEFS[6].noise).toBe(0);
  });

  it('gives Easy, Medium and Hard six floors each and Expert the rest', () => {
    expect(Array.from({ length: 20 }, (_, i) => floorTier(i + 1))).toEqual([
      1, 1, 1, 2, 2, 2,
      3, 3, 3, 4, 4, 4,
      5, 5, 5, 5, 5, 5,
      6, 6,
    ]);
    expect(floorTier(32)).toBe(6);
    expect(floorTier(1000)).toBe(6);
  });

  it('counts Expert floors as Hard for stats but shows them as Expert, with four stars', () => {
    expect([1, 6, 7, 12, 13, 18, 19, 32].map(floorBrain)).toEqual([
      'easy', 'easy', 'medium', 'medium', 'hard', 'hard', 'hard', 'hard',
    ]);
    expect([1, 6, 7, 12, 13, 18, 19, 32].map(floorDifficultyPips)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect([13, 18, 19, 32].map(floorLevel)).toEqual(['hard', 'hard', 'expert', 'expert']);
  });

  it('accepts an exact 4pp matrix gap and flags a smaller adjacent gap', () => {
    expect(tierMonotonicityFlags([
      { tier: 1, avg: 0.56 },
      { tier: 2, avg: 0.60 },
    ])).toEqual([]);
    expect(tierMonotonicityFlags([
      { tier: 1, avg: 0.56 },
      { tier: 2, avg: 0.599 },
    ])).toHaveLength(1);
  });
});
