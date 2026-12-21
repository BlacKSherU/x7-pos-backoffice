// Tipos de Marketing Coupon Redemptions (back-end: src/growth/marketing/marketing-coupon-redemptions)
// y de la orden POS que se consulta para conciliar (back-end: src/restaurant-operations/pos/orders).

/**
 * Estados del enum MarketingCouponRedemptionStatus del back-end. `deleted` es la baja lógica de
 * DELETE /marketing-coupon-redemptions/:id: GET /marketing-coupon-redemptions la excluye siempre
 * (no hay filtro de estado), así que en la práctica el listado solo trae registros `active`.
 */
export type MarketingCouponRedemptionStatus = 'active' | 'deleted';

export const MARKETING_COUPON_REDEMPTION_STATUSES: readonly MarketingCouponRedemptionStatus[] = ['active', 'deleted'];

/**
 * Redención de un cupón en una orden. Los campos siguen los bindings de la historia
 * (snake_case); la capa de API normaliza la respuesta camelCase del back-end.
 */
export interface MarketingCouponRedemption {
  id: number;
  coupon_id: number;
  order_id: number;
  customer_id: number;
  /** Momento de la redención (ISO 8601). */
  redeemed_at: string | null;
  /**
   * Descuento aplicado en UNIDADES de moneda (decimal 10,2 del back-end, no centavos), ya
   * redondeado a 2 decimales. Para sumar sin errores de coma flotante usar `toCents`.
   */
  discount_applied: number;
  status: MarketingCouponRedemptionStatus;
  /** Contexto de las relaciones que adjunta el back-end (coupon / customer). */
  coupon_code: string | null;
  customer_name: string | null;
  customer_email: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** Campos de ordenación que acepta GET /marketing-coupon-redemptions (sortBy). */
export type MarketingCouponRedemptionSortBy = 'redeemedAt' | 'discountApplied' | 'createdAt' | 'updatedAt';

export interface MarketingCouponRedemptionListQuery {
  page?: number;
  /** 1–100 (el back-end rechaza más de 100). */
  limit?: number;
  couponId?: number;
  orderId?: number;
  customerId?: number;
  /** YYYY-MM-DD */
  redeemedDate?: string;
  /** YYYY-MM-DD */
  createdDate?: string;
  sortBy?: MarketingCouponRedemptionSortBy;
  sortOrder?: 'ASC' | 'DESC';
}

export interface PaginatedMarketingCouponRedemptions {
  data: MarketingCouponRedemption[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Estado de negocio de una orden POS (OrderBusinessStatus del back-end). `cancelled` es la orden
 * anulada: una redención sobre ella es una discrepancia.
 */
export type RedemptionOrderBusinessStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'paid'
  | 'partially_paid'
  | 'partially_refunded';

/**
 * Orden POS tal como la devuelve GET /orders/:id (OrderResponseDto), solo con los campos que usan
 * la conciliación y el drawer de detalle. Importes en unidades de moneda (decimal 12,2); null si
 * el back-end no los expone.
 */
export interface RedemptionOrder {
  id: number;
  order_number: string | null;
  customer_id: number | null;
  business_status: string | null;
  /** Baja lógica de la orden (`active` / `deleted`). */
  logical_status: string | null;
  type: string | null;
  source: string | null;
  subtotal: number | null;
  discount_total: number | null;
  tax_total: number | null;
  tip_total: number | null;
  total: number | null;
  paid_total: number | null;
  balance_due: number | null;
  is_paid: boolean;
  created_at: string | null;
  closed_at: string | null;
}

/**
 * Resultado de buscar una orden para conciliar:
 * - `found`: la orden existe y es del merchant.
 * - `missing`: el back-end responde 404 (no existe o está dada de baja) o 403 (es de otro merchant).
 * - `error`: no se pudo comprobar (red, 5xx…): la redención queda sin verificar.
 */
export type RedemptionOrderLookup =
  | { state: 'found'; order: RedemptionOrder }
  | { state: 'missing'; message: string }
  | { state: 'error'; message: string };
