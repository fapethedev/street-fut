import { describe, expect, it } from 'vitest';
import {
  computePageBounds,
  dataTableFeatures,
  getAriaSortValue,
} from './data-table';

describe('DataTable TanStack Table v9 primitives', () => {
  it('maps TanStack sorting state to WCAG aria-sort values (never "none")', () => {
    expect(getAriaSortValue('asc')).toBe('ascending');
    expect(getAriaSortValue('desc')).toBe('descending');
    expect(getAriaSortValue(false)).toBeUndefined();
  });

  it('computes accurate pagination bounds for empty and populated datasets', () => {
    expect(computePageBounds(0, 10, 0)).toEqual({
      from: 0,
      to: 0,
      totalPages: 1,
    });
    expect(computePageBounds(0, 10, 25)).toEqual({
      from: 1,
      to: 10,
      totalPages: 3,
    });
    expect(computePageBounds(2, 10, 25)).toEqual({
      from: 21,
      to: 25,
      totalPages: 3,
    });
  });

  it('registers sorting, filtering and pagination features on dataTableFeatures', () => {
    expect(dataTableFeatures).toHaveProperty('rowSortingFeature');
    expect(dataTableFeatures).toHaveProperty('columnFilteringFeature');
    expect(dataTableFeatures).toHaveProperty('globalFilteringFeature');
    expect(dataTableFeatures).toHaveProperty('rowPaginationFeature');
  });
});
