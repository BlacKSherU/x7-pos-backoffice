import { afterEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import {
  getMarketingCouponRedemption,
  getRedemptionOrder,
  listAllMarketingCouponRedemptions,
  listMarketingCouponRedemptions,
  lookupRedemptionOrders,
  normalizeMarketingCouponRedemption,
  normalizeRedemptionOrder,
} from './marketing-coupon-redemptions-api';
import { rawOrder, rawRedemption, redemptionsPage } from './marketing-coupon-redemptions-fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
});

function requestedUrls(fetchMock: ReturnType<typeof fakeBackend>): URL[] {
  return fetchMock.mock.calls.map(([input]) => new URL(String(input), 'http://localhost'));
}

describe('Historia 23 — MarketingCouponRedemption API contract', () => {
  it('normalizes the camelCase backend response to the story bindings (snake_case)', () => {
    const row = normalizeMarketingCouponRedemption(rawRedemption({ id: 9, discountApplied: '12.5', status: 'ACTIVE' }));
    expect(row).toEqual({
      id: 9,
      coupon_id: 5,
      order_id: 100,
      customer_id: 42,
      redeemed_at: '2026-12-01T10:00:00.000Z',
      discount_applied: 12.5,
      status: 'active',
      coupon_code: 'SUMMER2026',
      customer_name: 'Ana Pérez',
      customer_email: 'ana@example.com',
      created_at: '2026-12-01T10:00:05.000Z',
      updated_at: '2026-12-01T10:00:05.000Z',
    });
  });

  it('also accepts snake_case entity fields, string ids and relation ids', () => {
    const row = normalizeMarketingCouponRedemption({
      id: '3',
      coupon: { id: '8', code: 'WINTER' },
      order: { id: '77' },
      customer_id: '11',
      redeemed_at: '2026-12-02T08:00:00.000Z',
      discount_applied: '7.50',
      status: 'deleted',
    });
    expect(row).toMatchObject({
      id: 3,
      coupon_id: 8,
      order_id: 77,
      customer_id: 11,
      coupon_code: 'WINTER',
      discount_applied: 7.5,
      status: 'deleted',
      customer_name: null,
    });
  });

  it('lists one page with the query filters and reads paginationMeta', async () => {
    const fetchMock = fakeBackend({
      '/marketing-coupon-redemptions': redemptionsPage([rawRedemption()], { page: 2, limit: 10, total: 11, totalPages: 2 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await listMarketingCouponRedemptions({
      page: 2,
      limit: 10,
      couponId: 5,
      customerId: 42,
      redeemedDate: '2026-12-01',
      sortBy: 'discountApplied',
      sortOrder: 'ASC',
    });

    expect(result).toMatchObject({ page: 2, limit: 10, total: 11, totalPages: 2, hasNext: false, hasPrev: true });
    expect(result.data[0].coupon_code).toBe('SUMMER2026');
    const params = requestedUrls(fetchMock)[0].searchParams;
    expect(Object.fromEntries(params)).toEqual({
      page: '2',
      limit: '10',
      couponId: '5',
      customerId: '42',
      redeemedDate: '2026-12-01',
      sortBy: 'discountApplied',
      sortOrder: 'ASC',
    });
  });

  it('walks every page with limit=100 (max accepted) and drops rows repeated across pages', async () => {
    const pages: Record<number, Record<string, unknown>[]> = {
      1: Array.from({ length: 100 }, (_, i) => rawRedemption({ id: i + 1 })),
      2: Array.from({ length: 100 }, (_, i) => rawRedemption({ id: i + 101 })),
      3: [rawRedemption({ id: 200 }), rawRedemption({ id: 201 })],
    };
    const fetchMock = fakeBackend({
      '/marketing-coupon-redemptions': (_init: RequestInit | undefined, url: string) => {
        const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
        return jsonResponse(redemptionsPage(pages[page], { page, total: 201, totalPages: 3 }));
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    const rows = await listAllMarketingCouponRedemptions();
    expect(rows).toHaveLength(201);
    const urls = requestedUrls(fetchMock);
    expect(urls).toHaveLength(3);
    for (const url of urls) {
      expect(url.searchParams.get('limit')).toBe('100');
      expect(url.searchParams.get('sortBy')).toBe('redeemedAt');
      expect(url.searchParams.get('sortOrder')).toBe('DESC');
    }
  });

  it('propagates the backend error message', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({ '/marketing-coupon-redemptions': () => jsonResponse({ message: 'Limit must be between 1 and 100' }, 400) }),
    );
    await expect(listAllMarketingCouponRedemptions()).rejects.toThrow('Limit must be between 1 and 100');
  });

  it('reads one redemption by id', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({ '/marketing-coupon-redemptions/9': { statusCode: 200, data: rawRedemption({ id: 9 }) } }),
    );
    await expect(getMarketingCouponRedemption(9)).resolves.toMatchObject({ id: 9, order_id: 100 });
  });
});

describe('Historia 22/23 — POS order lookups (GET /orders/:id)', () => {
  it('normalizes the OrderResponseDto (businessStatus vs logical status, amounts as numbers)', () => {
    const order = normalizeRedemptionOrder(
      rawOrder({ businessStatus: 'CANCELLED', status: 'active', discountTotal: '15.50', customerId: null }),
    );
    expect(order).toMatchObject({
      id: 100,
      order_number: 'ORD-0100',
      business_status: 'cancelled',
      logical_status: 'active',
      discount_total: 15.5,
      customer_id: null,
      total: 59,
      is_paid: true,
    });
  });

  it('also accepts the entity shape (status = business status, logical_status)', () => {
    const order = normalizeRedemptionOrder({ id: 4, status: 'paid', logical_status: 'deleted', discount_total: '1.00' });
    expect(order).toMatchObject({ business_status: 'paid', logical_status: 'deleted', discount_total: 1 });
  });

  it('loads one order', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/orders/100': { statusCode: 200, data: rawOrder() } }));
    await expect(getRedemptionOrder(100)).resolves.toMatchObject({ id: 100, customer_id: 42, discount_total: 10.5 });
  });

  it('looks up each distinct order once: 404/403 → missing, other failures → error', async () => {
    const fetchMock = fakeBackend({
      '/orders/100': { data: rawOrder({ id: 100 }) },
      '/orders/101': () => jsonResponse({ message: 'Order not found' }, 404),
      '/orders/102': () => jsonResponse({ message: 'You can only access orders from your merchant' }, 403),
      '/orders/103': () => jsonResponse({ message: 'Database unavailable' }, 500),
    });
    vi.stubGlobal('fetch', fetchMock);

    const lookups = await lookupRedemptionOrders([100, 101, 100, 102, 103]);
    expect(calledRoutes(fetchMock)).toEqual(['GET /orders/100', 'GET /orders/101', 'GET /orders/102', 'GET /orders/103']);
    expect(lookups.get(100)).toMatchObject({ state: 'found', order: { id: 100 } });
    expect(lookups.get(101)).toEqual({ state: 'missing', message: 'Order not found' });
    expect(lookups.get(102)).toMatchObject({ state: 'missing' });
    expect(lookups.get(103)).toEqual({ state: 'error', message: 'Database unavailable' });
  });

  it('never has more than 4 order requests in flight', async () => {
    let inFlight = 0;
    let peak = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      const id = Number(String(input).split('/').pop());
      return jsonResponse({ data: rawOrder({ id }) });
    });
    vi.stubGlobal('fetch', fetchMock);

    const lookups = await lookupRedemptionOrders(Array.from({ length: 10 }, (_, i) => i + 1));
    expect(lookups.size).toBe(10);
    expect(fetchMock).toHaveBeenCalledTimes(10);
    expect(peak).toBeLessThanOrEqual(4);
  });
});
