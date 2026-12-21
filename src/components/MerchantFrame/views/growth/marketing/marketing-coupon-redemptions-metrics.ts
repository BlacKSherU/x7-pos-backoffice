import type { MarketingCouponRedemption } from './marketing-coupon-redemptions-types';
import { sumCents, toCents } from './marketing-coupon-redemptions-format';

export const isActiveRedemption = (row: MarketingCouponRedemption): boolean => row.status === 'active';

/**
 * Métricas del header (Historia 24). Fórmulas:
 *
 * - totalRedemptions   = número de redenciones cargadas (todas las páginas del listado).
 * - activeRecords      = redenciones con status `active`.
 * - deletedRecords     = redenciones `deleted` (el listado del back-end las excluye: suele ser 0).
 * - totalDiscountCents = SUM(discount_applied) de las redenciones ACTIVAS, sumado en centavos
 *                        enteros (sin errores de coma flotante).
 * - averageDiscountCents = totalDiscountCents ÷ activeRecords, redondeado al centavo
 *                        (null si no hay registros activos).
 * - largestDiscountCents = mayor discount_applied activo (null si no hay registros activos).
 * - distinctCoupons / distinctCustomers / distinctOrders = IDs distintos entre las activas.
 */
export interface RedemptionMetrics {
  totalRedemptions: number;
  activeRecords: number;
  deletedRecords: number;
  totalDiscountCents: number;
  averageDiscountCents: number | null;
  largestDiscountCents: number | null;
  distinctCoupons: number;
  distinctCustomers: number;
  distinctOrders: number;
}

export function computeRedemptionMetrics(rows: readonly MarketingCouponRedemption[]): RedemptionMetrics {
  const active = rows.filter(isActiveRedemption);
  const totalDiscountCents = sumCents(active.map((row) => row.discount_applied));
  const largest = active.reduce<number | null>((max, row) => {
    const cents = toCents(row.discount_applied);
    return max === null || cents > max ? cents : max;
  }, null);

  return {
    totalRedemptions: rows.length,
    activeRecords: active.length,
    deletedRecords: rows.length - active.length,
    totalDiscountCents,
    averageDiscountCents: active.length > 0 ? Math.round(totalDiscountCents / active.length) : null,
    largestDiscountCents: largest,
    distinctCoupons: new Set(active.map((row) => row.coupon_id)).size,
    distinctCustomers: new Set(active.map((row) => row.customer_id)).size,
    distinctOrders: new Set(active.map((row) => row.order_id)).size,
  };
}

/** Campo donde busca el texto del header. */
export type RedemptionSearchField = 'any' | 'coupon' | 'customer';

export const REDEMPTION_SEARCH_FIELDS: ReadonlyArray<{ value: RedemptionSearchField; label: string }> = [
  { value: 'any', label: 'ANY' },
  { value: 'coupon', label: 'COUPON' },
  { value: 'customer', label: 'CUSTOMER' },
];

export interface RedemptionFilters {
  /** Texto libre: un ID (exacto, admite "#42") o parte de un código de cupón / nombre o email de cliente. */
  search: string;
  /** Dónde buscar: coupon ID/código, customer ID/nombre/email o ambos. */
  field: RedemptionSearchField;
}

export const hasRedemptionFilters = (filters: Pick<RedemptionFilters, 'search'>): boolean =>
  Boolean(filters.search.trim());

/**
 * Filtro del grid (Historia 24: búsqueda por coupon ID o customer ID). Un texto numérico busca el
 * ID exacto ("42" no trae al 142) del cupón y/o del cliente según `field`; un texto no numérico
 * busca, sin distinguir mayúsculas, dentro del código del cupón y/o del nombre y email del cliente.
 */
export function filterRedemptionRows(
  rows: readonly MarketingCouponRedemption[],
  filters: RedemptionFilters,
): MarketingCouponRedemption[] {
  const query = filters.search.trim().toLowerCase().replace(/^#/, '');
  if (!query) return [...rows];
  const numeric = /^\d+$/.test(query);
  const inCoupon = filters.field !== 'customer';
  const inCustomer = filters.field !== 'coupon';
  return rows.filter((row) => {
    if (numeric) {
      const id = Number(query);
      return (inCoupon && row.coupon_id === id) || (inCustomer && row.customer_id === id);
    }
    const couponMatch = inCoupon && (row.coupon_code ?? '').toLowerCase().includes(query);
    const customerMatch =
      inCustomer &&
      ((row.customer_name ?? '').toLowerCase().includes(query) ||
        (row.customer_email ?? '').toLowerCase().includes(query));
    return couponMatch || customerMatch;
  });
}

/**
 * Redenciones activas agrupadas por orden. Una orden con más de una redención está "redimida más
 * de una vez" (posible doble aplicación de descuentos).
 */
export function redemptionsByOrder(
  rows: readonly MarketingCouponRedemption[],
): Map<number, MarketingCouponRedemption[]> {
  const groups = new Map<number, MarketingCouponRedemption[]>();
  for (const row of rows) {
    if (!isActiveRedemption(row)) continue;
    const group = groups.get(row.order_id);
    if (group) group.push(row);
    else groups.set(row.order_id, [row]);
  }
  return groups;
}

/** Nº de redenciones activas de cada orden que tiene más de una (orderId → nº). */
export function repeatedOrderCounts(rows: readonly MarketingCouponRedemption[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const [orderId, group] of redemptionsByOrder(rows)) {
    if (group.length > 1) counts.set(orderId, group.length);
  }
  return counts;
}
