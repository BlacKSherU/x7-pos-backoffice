import { describe, expect, it } from 'vitest';
import type { RedemptionOrderLookup } from './marketing-coupon-redemptions-types';
import {
  buildCouponAuditCsv,
  buildCouponAuditReport,
  buildRedemptionsCsv,
  csvCell,
  datedCsvFilename,
  distinctOrderIds,
  reconcileRedemptions,
} from './marketing-coupon-redemptions-quick-actions';
import { orderRow, redemptionRow } from './marketing-coupon-redemptions-fixtures';

const found = (overrides: Parameters<typeof orderRow>[0] = {}): RedemptionOrderLookup => ({
  state: 'found',
  order: orderRow(overrides),
});

describe('Historia 22 — RECONCILE WITH ORDERS rules', () => {
  it('reconciles a redemption whose order exists, matches the customer, is not cancelled and covers the discount', () => {
    const row = redemptionRow({ id: 1, order_id: 100, customer_id: 42, discount_applied: 10.5 });
    const report = reconcileRedemptions([row], [row], new Map([[100, found({ discount_total: 10.5 })]]));
    expect(report).toMatchObject({ checkedOrders: 1, reconciled: 1, discrepancies: 0, unverified: 0, repeatedOrders: 0 });
    expect(report.results[0]).toMatchObject({ outcome: 'reconciled', reasons: [] });
  });

  it('flags a missing order, a customer mismatch, a cancelled order and an uncovered discount with a reason each', () => {
    const missing = redemptionRow({ id: 1, order_id: 200 });
    const otherCustomer = redemptionRow({ id: 2, order_id: 201, customer_id: 42 });
    const cancelled = redemptionRow({ id: 3, order_id: 202, customer_id: 42 });
    const uncovered = redemptionRow({ id: 4, order_id: 203, customer_id: 42, discount_applied: 12.01 });
    const scope = [missing, otherCustomer, cancelled, uncovered];
    const lookups = new Map<number, RedemptionOrderLookup>([
      [200, { state: 'missing', message: 'Order not found' }],
      [201, found({ id: 201, customer_id: 77 })],
      [202, found({ id: 202, business_status: 'cancelled' })],
      [203, found({ id: 203, discount_total: 12 })],
    ]);

    const report = reconcileRedemptions(scope, scope, lookups);
    expect(report).toMatchObject({ checkedOrders: 4, reconciled: 0, discrepancies: 4, unverified: 0 });
    const reasons = report.results.map((result) => result.reasons);
    expect(reasons[0]).toEqual(['Order #200 not found (deleted or outside this branch)']);
    expect(reasons[1]).toEqual([
      'Customer mismatch: order #201 belongs to customer #77, the redemption to customer #42',
    ]);
    expect(reasons[2]).toEqual(['Order #202 is CANCELLED']);
    expect(reasons[3]).toEqual(['Order discount $12.00 does not cover the $12.01 redeemed']);
  });

  it('skips the discount check when the order does not expose its discount, and flags orders without customer', () => {
    const row = redemptionRow({ id: 1, order_id: 100, discount_applied: 99 });
    const report = reconcileRedemptions([row], [row], new Map([[100, found({ discount_total: null, customer_id: null })]]));
    expect(report.results[0].reasons).toEqual(['Order #100 has no customer; the redemption is for customer #42']);
  });

  it('detects the same order redeemed more than once, measured on the whole ledger even when filtered', () => {
    const a = redemptionRow({ id: 1, coupon_id: 5, order_id: 100, discount_applied: 6 });
    const b = redemptionRow({ id: 2, coupon_id: 5, order_id: 100, discount_applied: 6 });
    const c = redemptionRow({ id: 3, coupon_id: 9, order_id: 101, discount_applied: 2 });
    const d = redemptionRow({ id: 4, coupon_id: 8, order_id: 101, discount_applied: 2 });
    const ledger = [a, b, c, d];
    const lookups = new Map<number, RedemptionOrderLookup>([
      [100, found({ id: 100, discount_total: 10 })],
      [101, found({ id: 101, discount_total: 4 })],
    ]);

    // El filtro solo deja la redención 1 y la 3: la repetición se mide sobre todo el libro.
    const report = reconcileRedemptions([a, c], ledger, lookups);
    expect(report).toMatchObject({ checkedOrders: 2, discrepancies: 2, repeatedOrders: 2 });
    expect(report.results[0].reasons).toEqual([
      'Order discount $10.00 does not cover the $12.00 redeemed across 2 redemptions',
      'Duplicate: coupon #5 redeemed 2 times on order #100 (redemptions #1, #2)',
    ]);
    expect(report.results[1].reasons).toEqual([
      'Order #101 redeemed 2 times with different coupons (redemptions #3, #4)',
    ]);
  });

  it('leaves a redemption unverified when its order could not be loaded', () => {
    const row = redemptionRow({ id: 1, order_id: 100 });
    const report = reconcileRedemptions([row], [row], new Map([[100, { state: 'error', message: 'Network down' }]]));
    expect(report).toMatchObject({ reconciled: 0, discrepancies: 0, unverified: 1 });
    expect(report.results[0].reasons).toEqual(['Order #100 could not be loaded: Network down']);
  });

  it('lists the distinct active orders to look up', () => {
    expect(
      distinctOrderIds([
        redemptionRow({ id: 1, order_id: 3 }),
        redemptionRow({ id: 2, order_id: 1 }),
        redemptionRow({ id: 3, order_id: 3 }),
        redemptionRow({ id: 4, order_id: 9, status: 'deleted' }),
      ]),
    ).toEqual([3, 1]);
  });
});

describe('Historia 22 — EXPORT REDEMPTIONS CSV', () => {
  it('exports the ledger with 2-decimal discounts and escaped cells', () => {
    const csv = buildRedemptionsCsv([
      redemptionRow({ id: 1, discount_applied: 10.5, customer_name: 'Pérez, Ana' }),
      redemptionRow({ id: 2, discount_applied: 3, coupon_code: '=HYPERLINK("x")' }),
    ]);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe(
      'Redemption ID,Coupon ID,Coupon Code,Order ID,Customer ID,Customer,Customer Email,Redeemed At,Discount Applied,Status,Created At',
    );
    expect(lines[1]).toBe(
      '1,5,SUMMER2026,100,42,"Pérez, Ana",ana@example.com,2026-12-01T10:00:00.000Z,10.50,ACTIVE,2026-12-01T10:00:05.000Z',
    );
    expect(lines[2]).toContain(`"'=HYPERLINK(""x"")"`);
    expect(lines[2]).toContain(',3.00,');
    expect(csvCell(null)).toBe('');
  });

  it('names files with the local date', () => {
    expect(datedCsvFilename('coupon-redemptions', new Date(2026, 0, 5))).toBe('coupon-redemptions-2026-01-05.csv');
  });
});

describe('Historia 22 — AUDIT REPORT', () => {
  const rows = [
    redemptionRow({ id: 1, coupon_id: 5, coupon_code: 'SUMMER', order_id: 100, customer_id: 42, discount_applied: 0.1, redeemed_at: '2026-12-02T10:00:00.000Z' }),
    redemptionRow({ id: 2, coupon_id: 5, coupon_code: 'SUMMER', order_id: 100, customer_id: 42, discount_applied: 0.2, redeemed_at: '2026-12-01T10:00:00.000Z' }),
    redemptionRow({ id: 3, coupon_id: 5, coupon_code: 'SUMMER', order_id: 101, customer_id: 43, discount_applied: 1, redeemed_at: '2026-12-03T10:00:00.000Z' }),
    redemptionRow({ id: 4, coupon_id: 9, coupon_code: 'VIP', order_id: 102, customer_id: 44, discount_applied: 25 }),
    redemptionRow({ id: 5, coupon_id: 9, coupon_code: 'VIP', order_id: 103, customer_id: 44, discount_applied: 5, status: 'deleted' }),
  ];

  it('summarizes each coupon: redemptions, total discount, distinct customers and duplicates', () => {
    const report = buildCouponAuditReport(rows);
    expect(report.rows).toEqual([
      expect.objectContaining({ coupon_id: 9, redemptions: 1, discountCents: 2500, distinctCustomers: 1, duplicates: 0 }),
      expect.objectContaining({
        coupon_id: 5,
        coupon_code: 'SUMMER',
        redemptions: 3,
        discountCents: 130,
        distinctCustomers: 2,
        distinctOrders: 2,
        duplicates: 1,
        firstRedeemedAt: '2026-12-01T10:00:00.000Z',
        lastRedeemedAt: '2026-12-03T10:00:00.000Z',
      }),
    ]);
    expect(report.totals).toEqual({ coupons: 2, redemptions: 4, discountCents: 2630, distinctCustomers: 3, duplicates: 1 });
  });

  it('downloads as CSV with a TOTAL line', () => {
    const lines = buildCouponAuditCsv(buildCouponAuditReport(rows)).trim().split('\r\n');
    expect(lines[0]).toBe(
      'Coupon ID,Coupon Code,Redemptions,Total Discount,Distinct Customers,Distinct Orders,Duplicates,First Redeemed At,Last Redeemed At',
    );
    expect(lines[2]).toBe('5,SUMMER,3,1.30,2,2,1,2026-12-01T10:00:00.000Z,2026-12-03T10:00:00.000Z');
    expect(lines[3]).toBe('TOTAL,2 coupons,4,26.30,3,,1,,');
  });
});
