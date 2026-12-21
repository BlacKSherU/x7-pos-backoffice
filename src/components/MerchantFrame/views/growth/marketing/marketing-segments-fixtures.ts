// Datos de prueba de Marketing Segments (solo los usan los tests).
import type { MarketingSegment, MarketingSegmentRule } from './marketing-segments-types';
import { toSegmentCustomer, type SegmentCustomer } from './marketing-segments-rules';

/** Fecha de referencia fija para last_order_days. */
export const FIXTURE_NOW = new Date('2026-12-20T12:00:00.000Z');

/** Segmento interno (snake_case) con valores por defecto. */
export function segmentRow(overrides: Partial<MarketingSegment> = {}): MarketingSegment {
  return {
    id: 1,
    merchant_id: 3,
    merchant_name: 'Restaurant ABC',
    name: 'VIP Customers',
    type: 'automatic',
    status: 'active',
    created_at: '2026-11-30T12:00:00.000Z',
    updated_at: '2026-12-01T09:30:00.000Z',
    ...overrides,
  };
}

/** Segmento tal como lo responde el back-end (formatMarketingSegmentResponse, camelCase). */
export function rawSegment(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 1,
    merchantId: 3,
    merchant: { id: 3, name: 'Restaurant ABC' },
    name: 'VIP Customers',
    type: 'automatic',
    status: 'active',
    createdAt: '2026-11-30T12:00:00.000Z',
    updatedAt: '2026-12-01T09:30:00.000Z',
    ...overrides,
  };
}

/** Regla interna con valores por defecto. */
export function ruleRow(overrides: Partial<MarketingSegmentRule> = {}): MarketingSegmentRule {
  return {
    id: 1,
    segment_id: 1,
    segment_name: 'VIP Customers',
    field: 'total_spent',
    operator: '>=',
    value: '100',
    status: 'active',
    created_at: '2026-11-30T12:00:00.000Z',
    updated_at: '2026-11-30T12:00:00.000Z',
    ...overrides,
  };
}

/** Regla tal como la responde el back-end (formatMarketingSegmentRuleResponse). */
export function rawRule(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 1,
    segmentId: 1,
    segment: { id: 1, name: 'VIP Customers' },
    field: 'total_spent',
    operator: '>=',
    value: '100',
    status: 'active',
    createdAt: '2026-11-30T12:00:00.000Z',
    updatedAt: '2026-11-30T12:00:00.000Z',
    ...overrides,
  };
}

/** Sobre paginado de GET /marketing-segments y /marketing-segment-rules. */
export function pageOf(
  data: Record<string, unknown>[],
  meta: Partial<{ page: number; limit: number; total: number; totalPages: number }> = {},
) {
  const page = meta.page ?? 1;
  const limit = meta.limit ?? 100;
  const total = meta.total ?? data.length;
  const totalPages = meta.totalPages ?? Math.ceil(total / limit);
  return {
    statusCode: 200,
    message: 'Retrieved successfully',
    data,
    paginationMeta: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
  };
}

/** Cliente tal como lo responde GET /v1/core/customers (con pedidos y membresías). */
export function rawCustomer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 1,
    name: 'Ana Pérez',
    email: 'ana@example.com',
    phone: '+56911111111',
    document_id: '11.111.111-1',
    rut: '11.111.111-1',
    address: '123 Main St',
    city: 'Santiago',
    state: 'Metropolitana',
    country: 'Chile',
    merchantId: 3,
    companyId: 1,
    orders: [],
    loyaltyCustomers: [],
    ...overrides,
  };
}

/** Pedido mínimo para los derivados (total y fecha). */
export const order = (total: number, createdAt: string, extra: Record<string, unknown> = {}) => ({
  id: Math.round(total * 100),
  total: total.toFixed(2),
  created_at: createdAt,
  logical_status: 'active',
  ...extra,
});

/** Cliente ya normalizado para el motor. */
export const segmentCustomer = (overrides: Record<string, unknown> = {}): SegmentCustomer =>
  toSegmentCustomer(rawCustomer(overrides), FIXTURE_NOW);

/**
 * Tres clientes de referencia:
 * - 1 Ana (Santiago): 2 pedidos, total 150, último hace 5 días, miembro Gold con 500 puntos.
 * - 2 Bruno (Lima): 1 pedido de 40 hace 60 días.
 * - 3 Carla (Santiago, gmail): sin pedidos.
 */
export function sampleRawCustomers(): Record<string, unknown>[] {
  return [
    rawCustomer({
      id: 1,
      orders: [order(100, '2026-12-01T10:00:00.000Z'), order(50, '2026-12-15T10:00:00.000Z')],
      loyaltyCustomers: [{ id: 9, currentPoints: 500, lifetimePoints: 2500, loyaltyTierId: 2, loyaltyTier: { id: 2, name: 'Gold' } }],
    }),
    rawCustomer({
      id: 2,
      name: 'Bruno Díaz',
      email: 'bruno@example.com',
      city: 'Lima',
      country: 'Peru',
      orders: [order(40, '2026-10-21T10:00:00.000Z')],
    }),
    rawCustomer({ id: 3, name: 'Carla Soto', email: 'carla@gmail.com', city: 'Santiago' }),
  ];
}

export const sampleCustomers = (): SegmentCustomer[] =>
  sampleRawCustomers().map((raw) => toSegmentCustomer(raw, FIXTURE_NOW));
