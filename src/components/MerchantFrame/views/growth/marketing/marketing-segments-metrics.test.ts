import { describe, expect, it } from 'vitest';
import {
  computeSegmentMetrics,
  filterSegments,
  formatCoverage,
  formatRate,
  hasSegmentFilters,
} from './marketing-segments-metrics';
import { segmentRow } from './marketing-segments-fixtures';

const segments = [
  segmentRow({ id: 1, name: 'VIP Customers', type: 'automatic' }),
  segmentRow({ id: 2, name: 'Lapsed diners', type: 'automatic' }),
  segmentRow({ id: 12, name: 'Café regulars', type: 'manual' }),
  segmentRow({ id: 112, name: 'Top 12', type: 'manual', status: 'deleted' }),
];

describe('Historia 25 — segment metrics', () => {
  it('counts active segments and the automatic vs manual split (count and %)', () => {
    expect(computeSegmentMetrics(segments)).toEqual({
      active: 3,
      automatic: 2,
      manual: 1,
      automaticRate: (2 / 3) * 100,
      manualRate: (1 / 3) * 100,
    });
    expect(computeSegmentMetrics([])).toEqual({ active: 0, automatic: 0, manual: 0, automaticRate: null, manualRate: null });
  });

  it('formats rates and the coverage line "X of Y customers (Z%)"', () => {
    expect(formatRate((2 / 3) * 100)).toBe('66.7%');
    expect(formatRate(null)).toBe('—');
    expect(formatCoverage({ covered: 2, total: 3, rate: (2 / 3) * 100 })).toBe('2 of 3 customers (66.7%)');
    expect(formatCoverage({ covered: 0, total: 0, rate: null })).toBe('0 of 0 customers (—)');
    expect(formatCoverage({ covered: 1, total: 1, rate: 100 })).toBe('1 of 1 customer (100%)');
  });

  it('filters by name (accent-insensitive), exact ID and type', () => {
    const search = (text: string, type: '' | 'automatic' | 'manual' = '') =>
      filterSegments(segments, { search: text, type }).map((s) => s.id);
    expect(search('vip')).toEqual([1]);
    expect(search('cafe')).toEqual([12]);
    // "12" trae el ID 12 y el nombre "Top 12", pero no el ID 112 por su número.
    expect(search('12')).toEqual([12, 112]);
    expect(search('#2')).toEqual([2]);
    expect(search('', 'automatic')).toEqual([1, 2]);
    expect(search('lapsed', 'manual')).toEqual([]);
    expect(hasSegmentFilters({ search: ' ', type: '' })).toBe(false);
    expect(hasSegmentFilters({ search: '', type: 'manual' })).toBe(true);
  });
});
