import { describe, expect, it } from 'vitest';

import { categoryName, categorySplitOption, dealerCategoryOption } from '../vehicleCategory';

describe('insurance by vehicle category', () => {
  it('names a category in full beside its short name', () => {
    const names = { PV: 'Passenger vehicles' };
    expect(categoryName({ key: 'PV', label: 'PV' }, names)).toBe('PV · Passenger vehicles');
    expect(categoryName({ key: '-', label: 'Category not set' }, names)).toBe('Category not set');
    expect(categoryName({ key: 'EV', label: 'EV' })).toBe('EV');
  });

  it('draws each category as shares that add up to its deals', () => {
    const option = categorySplitOption([
      { label: 'PV', deals: 200, inhouse: 150, outside: 40, noPolicy: 10 },
      { label: 'EV', deals: 0, inhouse: 0, outside: 0, noPolicy: 0 },
    ]);
    expect((option?.yAxis as { data: string[] }).data).toEqual(['PV (200)', 'EV (0)']);
    expect(option?.series.map((series) => series.data)).toEqual([[75, 0], [20, 0], [5, 0]]);
    expect(categorySplitOption([])).toBeNull();
    expect(categorySplitOption([{ label: 'PV', deals: 0, inhouse: 0, outside: 0, noPolicy: 0 }])).toBeNull();
  });

  it('sets each dealership\'s PV, CV and EV side by side, leaving out what no category is set for', () => {
    const option = dealerCategoryOption([
      { parent: 'Dealer B', category: 'EV', deals: 20, inhousePercent: 80 },
      { parent: 'Dealer A', category: 'PV', deals: 100, inhousePercent: 70 },
      { parent: 'Dealer A', category: 'EV', deals: 10, inhousePercent: 90 },
      { parent: 'Dealer A', category: '-', deals: 4, inhousePercent: 0 },
    ]);
    expect((option?.xAxis as { data: string[] }).data).toEqual(['Dealer A', 'Dealer B']);
    // Only the categories present, in the one order; a dealership with none of one has no bar.
    expect(option?.series.map((series) => [series.name, series.data])).toEqual([['PV', [70, null]], ['EV', [90, 80]]]);
    expect(dealerCategoryOption([{ parent: 'Dealer A', category: '-', deals: 4, inhousePercent: 0 }])).toBeNull();
  });
});
