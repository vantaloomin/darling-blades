import { describe, expect, it } from 'vitest';
import type { CardDef } from '../../src/engine/types';
import { defaultFilterState } from '../../src/meta/collectionFilter';
import {
  colorPicker,
  colorPlate,
  colorSummary,
  costPicker,
  costSummary,
  raritySummary,
  typePicker,
  typeSummary,
} from '../../src/ui/filterFacets';
import { facetGridCells } from '../../src/ui/facetPickerLayout';

const NAMES = { c: 'Common', r: 'Rare', sr: 'Super Rare', ssr: 'Super Special Rare', ur: 'Ultra Rare' };
const MARKS = { c: 'C', r: 'R', sr: 'SR', ssr: 'SSR', ur: 'UR' };

describe('what a filter plate says for its ticks', () => {
  it('reads All or Any with nothing ticked, whichever way the color switch is set', () => {
    const state = { ...defaultFilterState(), colorMode: 'only' as const };
    expect(colorSummary(state)).toBe('All');
    expect(typeSummary(state)).toBe('All');
    expect(raritySummary(state, NAMES, MARKS)).toBe('All');
    expect(costSummary(state)).toBe('Any');
  });

  it('names one tick and counts several, in the list order whatever order they were tapped in', () => {
    expect(typeSummary({ types: ['charm'] })).toBe('Charm');
    expect(typeSummary({ types: ['ritual', 'creature'] })).toBe('2 types');
    expect(raritySummary({ rarities: ['ur', 'sr'] }, NAMES, MARKS)).toBe('SR, UR');
    expect(raritySummary({ rarities: ['ssr'] }, NAMES, MARKS)).toBe('Super Special Rare');
  });

  it('says when the colors are only these', () => {
    expect(colorSummary({ colors: ['U'], colorMode: 'including' })).toBe('Blue');
    expect(colorSummary({ colors: ['U'], colorMode: 'only' })).toBe('Only Blue');
    expect(colorSummary({ colors: ['R', 'U', 'B'], colorMode: 'including' })).toBe('3 colors');
    expect(colorSummary({ colors: ['R', 'U', 'B'], colorMode: 'only' })).toBe('3 only');
  });

  it('shows two to four ticked colors as pips in color order, and says only in the caption', () => {
    expect(colorPlate({ colors: ['R', 'U'], colorMode: 'including' })).toEqual({ caption: 'Color', pips: ['U', 'R'] });
    expect(colorPlate({ colors: ['R', 'U', 'C'], colorMode: 'only' })).toEqual({ caption: 'Color (only)', pips: ['U', 'R', 'C'] });
    // One tick keeps its name, and five or more keep the count.
    expect(colorPlate({ colors: ['U'], colorMode: 'only' }).pips).toBeNull();
    expect(colorPlate({ colors: ['W', 'U', 'B', 'R', 'G'], colorMode: 'including' }).pips).toBeNull();
  });

  it('folds a run of three or more costs and keeps the top tick as 7+', () => {
    expect(costSummary({ costs: [3, 1, 2, 6] })).toBe('1-3, 6');
    expect(costSummary({ costs: [2, 3] })).toBe('2, 3');
    expect(costSummary({ costs: [5, 6, 7] })).toBe('5-7+');
    expect(costSummary({ costs: [1, 3, 5, 7] })).toBe('4 costs');
    // Every cost ticked still hides lands, so it does not read Any.
    expect(costSummary({ costs: [1, 2, 3, 4, 5, 6, 7] })).toBe('All costs');
  });
});

describe('the pickers act on the filter state', () => {
  it('a tick toggles its choice and Clear is there only while something is ticked', () => {
    const state = defaultFilterState();
    expect(colorPicker(state).clear).toBeNull();
    colorPicker(state).choices.find((choice) => choice.label === 'Black')!.apply();
    colorPicker(state).choices.find((choice) => choice.label === 'Colorless')!.apply();
    expect(state.colors).toEqual(['B', 'C']);
    expect(colorPicker(state).choices.filter((choice) => choice.selected).map((choice) => choice.label)).toEqual(['Black', 'Colorless']);
    colorPicker(state).clear!();
    expect(state.colors).toEqual([]);
  });

  it('the color switch sets how several colors read; it is idle, with no line under it, until a color is ticked', () => {
    const state = defaultFilterState();
    const before = colorPicker(state);
    expect(before.mode!.idle).toBe(true);
    expect(before.note).toBeUndefined();
    expect(before.mode!.options.map((option) => option.selected)).toEqual([true, false]);
    before.mode!.options[1].apply();
    expect(state.colorMode).toBe('only');
    state.colors.push('U');
    const only = colorPicker(state);
    expect(only.mode!.idle).toBe(false);
    state.colorMode = 'including';
    expect(colorPicker(state).note).not.toBe(only.note);
  });

  it('says lands are hidden once a cost is ticked, and not before', () => {
    const state = defaultFilterState();
    expect(costPicker(state, []).note).toBeUndefined();
    state.costs.push(2);
    expect(costPicker(state, []).note).toMatch(/Lands/);
  });

  it('leaves Land out of the types where the pool holds no lands', () => {
    const state = defaultFilterState();
    expect(typePicker(state).choices.map((choice) => choice.label)).toContain('Land');
    expect(typePicker(state, { land: false }).choices.map((choice) => choice.label)).not.toContain('Land');
  });

  it('offers the costs the pool can match, ending on 7+', () => {
    const card = (generic: number): CardDef => ({
      id: `c${generic}`, name: `c${generic}`, types: ['artifact'], subtypes: [], colors: [], rarity: 'c', cost: { generic, pips: {} },
    });
    const state = defaultFilterState();
    expect(costPicker(state, [card(2), card(9)]).choices.map((choice) => choice.label)).toEqual(['1', '2', '3', '4', '5', '6', '7+']);
    expect(costPicker(state, [card(0), card(2)]).choices[0].label).toBe('0');
  });
});

describe('the picker grid', () => {
  it('shares the width between the cells of a row and wraps to the next row', () => {
    const cells = facetGridCells(6, 3, 10, 0, 216, 44, 8);
    expect(cells[2].x + cells[2].width).toBeCloseTo(226);
    expect(cells[1].x).toBeCloseTo(cells[0].x + cells[0].width + 8);
    expect(cells[3].x).toBe(cells[0].x);
    expect(cells[3].y).toBe(cells[0].y + 44 + 8);
  });
});
