import { describe, expect, it } from 'vitest';
import {
  COUPON_REDEMPTIONS_PATH,
  centsToPlain,
  couponRedemptionOrderPath,
  formatCents,
  formatCurrency,
  orderStatusMeta,
  parseOrderId,
  readOrderDetailsParam,
  sumCents,
  toCents,
} from './marketing-coupon-redemptions-format';

describe('Historia 23 — currency formatting of discount_applied', () => {
  it('formats amounts as currency with 2-decimal precision (numbers or decimal strings)', () => {
    expect(formatCurrency(10.5)).toBe('$10.50');
    expect(formatCurrency('10.5')).toBe('$10.50');
    expect(formatCurrency('1234')).toBe('$1,234.00');
    expect(formatCurrency(0)).toBe('$0.00');
    expect(formatCurrency(null)).toBe('—');
  });

  it('converts to integer cents so sums carry no floating-point error', () => {
    expect(toCents('10.50')).toBe(1050);
    expect(toCents(0.1)).toBe(10);
    expect(toCents('abc')).toBe(0);
    expect(toCents(undefined)).toBe(0);
    // 0.1 + 0.2 en coma flotante es 0.30000000000000004; en centavos, 30 exactos.
    expect(sumCents([0.1, 0.2])).toBe(30);
    expect(formatCents(sumCents([0.1, 0.2]))).toBe('$0.30');
    expect(sumCents(Array.from({ length: 10 }, () => '0.10'))).toBe(100);
  });

  it('renders plain 2-decimal amounts for CSV cells', () => {
    expect(centsToPlain(1050)).toBe('10.50');
    expect(centsToPlain(5)).toBe('0.05');
    expect(centsToPlain(123400)).toBe('1234.00');
    expect(centsToPlain(-250)).toBe('-2.50');
  });
});

describe('Historia 23 — order detail deep link', () => {
  it('builds /app/marketing-system/marketing-coupon-redemption?orderId=<id>', () => {
    expect(COUPON_REDEMPTIONS_PATH).toBe('/app/marketing-system/marketing-coupon-redemption');
    expect(couponRedemptionOrderPath(42)).toBe('/app/marketing-system/marketing-coupon-redemption?orderId=42');
  });

  it('reads only positive integer order ids from the query string', () => {
    expect(readOrderDetailsParam('?orderId=42')).toBe(42);
    expect(readOrderDetailsParam(new URLSearchParams('orderId=7&x=1'))).toBe(7);
    expect(readOrderDetailsParam('?orderId=abc')).toBeNull();
    expect(readOrderDetailsParam('?orderId=-3')).toBeNull();
    expect(readOrderDetailsParam('')).toBeNull();
    expect(parseOrderId('1.5')).toBeNull();
  });
});

describe('order status badges', () => {
  it('maps business statuses to labels and colors', () => {
    expect(orderStatusMeta('cancelled')).toEqual({ label: 'CANCELLED', pill: 'bg-red-100 text-red-800' });
    expect(orderStatusMeta('partially_paid').label).toBe('PARTIALLY PAID');
    expect(orderStatusMeta('paid').pill).toContain('green');
    expect(orderStatusMeta(null).label).toBe('UNKNOWN');
  });
});
