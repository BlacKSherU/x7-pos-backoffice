import { describe, expect, it } from 'vitest';
import {
  computeRedemptionMetrics,
  filterRedemptionRows,
  hasRedemptionFilters,
  repeatedOrderCounts,
} from './marketing-coupon-redemptions-metrics';
import { redemptionRow } from './marketing-coupon-redemptions-fixtures';

const rows = [
  redemptionRow({ id: 1, coupon_id: 5, order_id: 100, customer_id: 42, discount_applied: 0.1 }),
  redemptionRow({ id: 2, coupon_id: 5, order_id: 101, customer_id: 43, discount_applied: 0.2, customer_name: 'Luis Gómez', customer_email: 'luis@example.com' }),
  redemptionRow({ id: 3, coupon_id: 42, order_id: 102, customer_id: 44, discount_applied: 19.99, coupon_code: 'VIP42' }),
  redemptionRow({ id: 4, coupon_id: 7, order_id: 103, customer_id: 142, discount_applied: 5, status: 'deleted' }),
];

describe('Historia 24 — header metrics', () => {
  it('counts redemptions and sums discount_applied of the ACTIVE records in exact cents', () => {
    const metrics = computeRedemptionMetrics(rows);
    expect(metrics.totalRedemptions).toBe(4);
    expect(metrics.activeRecords).toBe(3);
    expect(metrics.deletedRecords).toBe(1);
    // 0.10 + 0.20 + 19.99 = 20.29 (el deleted de 5.00 no cuenta).
    expect(metrics.totalDiscountCents).toBe(2029);
    expect(metrics.averageDiscountCents).toBe(676);
    expect(metrics.largestDiscountCents).toBe(1999);
    expect(metrics.distinctCoupons).toBe(2);
    expect(metrics.distinctCustomers).toBe(3);
    expect(metrics.distinctOrders).toBe(3);
  });

  it('has no average or largest discount without active records', () => {
    const metrics = computeRedemptionMetrics([]);
    expect(metrics).toMatchObject({ totalRedemptions: 0, totalDiscountCents: 0, averageDiscountCents: null, largestDiscountCents: null });
  });
});

describe('Historia 24 — search by coupon ID or customer ID', () => {
  const ids = (field: 'any' | 'coupon' | 'customer', search: string) =>
    filterRedemptionRows(rows, { search, field }).map((row) => row.id);

  it('matches the exact coupon ID or customer ID (42 does not bring 142)', () => {
    expect(ids('any', '42')).toEqual([1, 3]);
    expect(ids('any', '#42')).toEqual([1, 3]);
    expect(ids('coupon', '42')).toEqual([3]);
    expect(ids('customer', '42')).toEqual([1]);
    expect(ids('customer', '142')).toEqual([4]);
  });

  it('matches coupon codes and customer names or emails by text', () => {
    expect(ids('any', 'vip')).toEqual([3]);
    expect(ids('customer', 'vip')).toEqual([]);
    expect(ids('any', 'luis@')).toEqual([2]);
    expect(ids('coupon', 'luis')).toEqual([]);
  });

  it('returns every row without a search', () => {
    expect(ids('any', '  ')).toEqual([1, 2, 3, 4]);
    expect(hasRedemptionFilters({ search: ' ' })).toBe(false);
    expect(hasRedemptionFilters({ search: '5' })).toBe(true);
  });
});

describe('repeated orders', () => {
  it('counts the active redemptions of each order redeemed more than once', () => {
    const counts = repeatedOrderCounts([
      ...rows,
      redemptionRow({ id: 5, order_id: 100 }),
      redemptionRow({ id: 6, order_id: 103 }), // la otra redención de la 103 está deleted
    ]);
    expect([...counts.entries()]).toEqual([[100, 2]]);
  });
});
