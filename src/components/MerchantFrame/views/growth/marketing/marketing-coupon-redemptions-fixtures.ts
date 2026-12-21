// Datos de prueba de Coupon Redemptions (solo los usan los tests).
import type { MarketingCouponRedemption, RedemptionOrder } from './marketing-coupon-redemptions-types';

/** Redención interna (snake_case) con valores por defecto. */
export function redemptionRow(overrides: Partial<MarketingCouponRedemption> = {}): MarketingCouponRedemption {
  return {
    id: 1,
    coupon_id: 5,
    order_id: 100,
    customer_id: 42,
    redeemed_at: '2026-12-01T10:00:00.000Z',
    discount_applied: 10.5,
    status: 'active',
    coupon_code: 'SUMMER2026',
    customer_name: 'Ana Pérez',
    customer_email: 'ana@example.com',
    created_at: '2026-12-01T10:00:05.000Z',
    updated_at: '2026-12-01T10:00:05.000Z',
    ...overrides,
  };
}

/** Redención tal como la responde el back-end (formatMarketingCouponRedemptionResponse, camelCase). */
export function rawRedemption(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const couponId = (overrides.couponId as number | undefined) ?? 5;
  const orderId = (overrides.orderId as number | undefined) ?? 100;
  const customerId = (overrides.customerId as number | undefined) ?? 42;
  return {
    id: 1,
    couponId,
    coupon: { id: couponId, code: 'SUMMER2026' },
    orderId,
    order: { id: orderId },
    customerId,
    customer: { id: customerId, name: 'Ana Pérez', email: 'ana@example.com' },
    redeemedAt: '2026-12-01T10:00:00.000Z',
    discountApplied: 10.5,
    status: 'active',
    createdAt: '2026-12-01T10:00:05.000Z',
    updatedAt: '2026-12-01T10:00:05.000Z',
    ...overrides,
  };
}

/** Sobre paginado de GET /marketing-coupon-redemptions. */
export function redemptionsPage(
  data: Record<string, unknown>[],
  meta: Partial<{ page: number; limit: number; total: number; totalPages: number }> = {},
) {
  const page = meta.page ?? 1;
  const limit = meta.limit ?? 100;
  const total = meta.total ?? data.length;
  const totalPages = meta.totalPages ?? Math.ceil(total / limit);
  return {
    statusCode: 200,
    message: 'Marketing coupon redemptions retrieved successfully',
    data,
    paginationMeta: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
  };
}

/** Orden POS tal como la responde GET /orders/:id (OrderResponseDto, camelCase). */
export function rawOrder(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 100,
    merchantId: 1,
    tableId: null,
    collaboratorId: 3,
    businessStatus: 'paid',
    type: 'dine_in',
    customerId: 42,
    status: 'active',
    orderNumber: 'ORD-0100',
    source: 'pos',
    guestCount: 2,
    subtotal: 60,
    taxTotal: 9.5,
    discountTotal: 10.5,
    tipTotal: 0,
    total: 59,
    paidTotal: 59,
    balanceDue: 0,
    isPaid: true,
    deliveryFee: 0,
    createdAt: '2026-12-01T09:45:00.000Z',
    closedAt: '2026-12-01T10:05:00.000Z',
    updatedAt: '2026-12-01T10:05:00.000Z',
    ...overrides,
  };
}

/** Orden interna (snake_case) con valores por defecto. */
export function orderRow(overrides: Partial<RedemptionOrder> = {}): RedemptionOrder {
  return {
    id: 100,
    order_number: 'ORD-0100',
    customer_id: 42,
    business_status: 'paid',
    logical_status: 'active',
    type: 'dine_in',
    source: 'pos',
    subtotal: 60,
    discount_total: 10.5,
    tax_total: 9.5,
    tip_total: 0,
    total: 59,
    paid_total: 59,
    balance_due: 0,
    is_paid: true,
    created_at: '2026-12-01T09:45:00.000Z',
    closed_at: '2026-12-01T10:05:00.000Z',
    ...overrides,
  };
}
