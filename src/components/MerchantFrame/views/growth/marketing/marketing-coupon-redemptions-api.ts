import { apiRequest } from '@/shared/api/http';
import { ApiError } from '@/shared/lib/api-error';
import {
  MARKETING_COUPON_REDEMPTION_STATUSES,
  type MarketingCouponRedemption,
  type MarketingCouponRedemptionListQuery,
  type MarketingCouponRedemptionStatus,
  type PaginatedMarketingCouponRedemptions,
  type RedemptionOrder,
  type RedemptionOrderLookup,
} from './marketing-coupon-redemptions-types';
import { toAmount } from './marketing-coupon-redemptions-format';

/** Controller `marketing-coupon-redemptions` (prefijo global /api lo pone apiRequest). */
export const MARKETING_COUPON_REDEMPTIONS_PATH = '/marketing-coupon-redemptions';

/** Controller `orders` del POS (GET /orders/:id). */
export const ORDERS_PATH = '/orders';

/** Tamaño de página máximo que acepta el back-end (limit 1–100). */
export const REDEMPTIONS_MAX_PAGE_SIZE = 100;

/** Peticiones simultáneas al recorrer páginas o consultar órdenes. */
export const REDEMPTIONS_CONCURRENCY = 4;

type RawRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is RawRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Primer valor definido entre varias claves (acepta camelCase y snake_case). */
function pick(raw: RawRecord, ...keys: string[]): unknown {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null) return raw[key];
  }
  return undefined;
}

const toNumber = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};

const toOptionalId = (value: unknown): number | null => {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const toText = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  const text = String(value);
  return text.trim() === '' ? null : text;
};

const toTimestamp = (value: unknown): string | null => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return toText(value);
};

const toStatus = (value: unknown): MarketingCouponRedemptionStatus => {
  const status = String(value ?? '').toLowerCase() as MarketingCouponRedemptionStatus;
  return MARKETING_COUPON_REDEMPTION_STATUSES.includes(status) ? status : 'active';
};

/**
 * Normaliza una redención al tipo interno (snake_case). El back-end responde en camelCase
 * (formatMarketingCouponRedemptionResponse: couponId, coupon{id,code}, orderId, order{id},
 * customerId, customer{id,name,email}, redeemedAt, discountApplied, status, createdAt, updatedAt);
 * también se aceptan las claves snake_case de la entidad. `discountApplied` puede llegar como
 * string decimal ("10.50"): se convierte a número con 2 decimales.
 */
export function normalizeMarketingCouponRedemption(raw: unknown): MarketingCouponRedemption {
  const record = isRecord(raw) ? raw : {};
  const coupon = pick(record, 'coupon');
  const order = pick(record, 'order');
  const customer = pick(record, 'customer');
  const couponRecord = isRecord(coupon) ? coupon : {};
  const orderRecord = isRecord(order) ? order : {};
  const customerRecord = isRecord(customer) ? customer : {};

  return {
    id: toNumber(pick(record, 'id')),
    coupon_id: toNumber(pick(record, 'couponId', 'coupon_id') ?? pick(couponRecord, 'id')),
    order_id: toNumber(pick(record, 'orderId', 'order_id') ?? pick(orderRecord, 'id')),
    customer_id: toNumber(pick(record, 'customerId', 'customer_id') ?? pick(customerRecord, 'id')),
    redeemed_at: toTimestamp(pick(record, 'redeemedAt', 'redeemed_at')),
    discount_applied: toAmount(pick(record, 'discountApplied', 'discount_applied')) ?? 0,
    status: toStatus(pick(record, 'status')),
    coupon_code: toText(pick(couponRecord, 'code')),
    customer_name: toText(pick(customerRecord, 'name')),
    customer_email: toText(pick(customerRecord, 'email')),
    created_at: toTimestamp(pick(record, 'createdAt', 'created_at')),
    updated_at: toTimestamp(pick(record, 'updatedAt', 'updated_at')),
  };
}

/** Query string sin parámetros vacíos (el back-end valida enums y fechas y rechaza vacíos). */
function toQueryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

/** Ejecuta `task` sobre cada elemento con como mucho `size` peticiones en vuelo. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  size: number,
  task: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let start = 0; start < items.length; start += size) {
    const batch = items.slice(start, start + size);
    results.push(...(await Promise.allSettled(batch.map(task))));
  }
  return results;
}

/**
 * GET /marketing-coupon-redemptions — una página de redenciones del merchant. El back-end
 * responde `{ statusCode, message, data, paginationMeta: { page, limit, total, totalPages,
 * hasNext, hasPrev } }` y excluye siempre las filas `deleted`.
 */
export async function listMarketingCouponRedemptions(
  query: MarketingCouponRedemptionListQuery = {},
): Promise<PaginatedMarketingCouponRedemptions> {
  const json = await apiRequest<unknown>(
    `${MARKETING_COUPON_REDEMPTIONS_PATH}${toQueryString({
      page: query.page,
      limit: query.limit,
      couponId: query.couponId,
      orderId: query.orderId,
      customerId: query.customerId,
      redeemedDate: query.redeemedDate,
      createdDate: query.createdDate,
      sortBy: query.sortBy,
      sortOrder: query.sortBy ? query.sortOrder : undefined,
    })}`,
    { method: 'GET' },
    'Failed to load the coupon redemptions.',
  );

  const body = isRecord(json) ? json : {};
  const list = Array.isArray(json) ? json : Array.isArray(body.data) ? body.data : [];
  const metaSource = pick(body, 'paginationMeta', 'pagination_meta', 'meta');
  const meta = isRecord(metaSource) ? metaSource : body;
  const data = list.map(normalizeMarketingCouponRedemption);
  const limit = toNumber(pick(meta, 'limit')) || query.limit || data.length || 10;
  const total = meta.total !== undefined ? toNumber(meta.total) : data.length;
  const totalPages =
    pick(meta, 'totalPages', 'total_pages') !== undefined
      ? toNumber(pick(meta, 'totalPages', 'total_pages'))
      : Math.ceil(total / Math.max(1, limit));
  const page = toNumber(pick(meta, 'page')) || query.page || 1;

  return {
    data,
    page,
    limit,
    total,
    totalPages,
    hasNext: meta.hasNext !== undefined ? Boolean(meta.hasNext) : page < totalPages,
    hasPrev: meta.hasPrev !== undefined ? Boolean(meta.hasPrev) : page > 1,
  };
}

/**
 * Todo el libro de redenciones del merchant: recorre todas las páginas con el tamaño máximo (100)
 * para que el header mida el total y no solo la página visible. Orden: redención DESC. Las filas
 * repetidas entre páginas (si la tabla cambia mientras se recorre) se descartan por id.
 */
export async function listAllMarketingCouponRedemptions(
  query: Omit<MarketingCouponRedemptionListQuery, 'page' | 'limit'> = {},
): Promise<MarketingCouponRedemption[]> {
  const base = {
    sortBy: 'redeemedAt' as const,
    sortOrder: 'DESC' as const,
    ...query,
    limit: REDEMPTIONS_MAX_PAGE_SIZE,
  };
  const first = await listMarketingCouponRedemptions({ ...base, page: 1 });
  const remainingPages = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => i + 2);
  const rest = await mapWithConcurrency(remainingPages, REDEMPTIONS_CONCURRENCY, (page) =>
    listMarketingCouponRedemptions({ ...base, page }),
  );

  const rows = [...first.data];
  for (const result of rest) {
    if (result.status === 'rejected') throw result.reason;
    rows.push(...result.value.data);
  }

  const seen = new Set<number>();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

type Envelope = { data?: unknown };

/** GET /marketing-coupon-redemptions/:id — una redención (incluye coupon, order y customer). */
export async function getMarketingCouponRedemption(id: number): Promise<MarketingCouponRedemption> {
  const json = await apiRequest<Envelope>(
    `${MARKETING_COUPON_REDEMPTIONS_PATH}/${id}`,
    { method: 'GET' },
    'Failed to load the coupon redemption.',
  );
  return normalizeMarketingCouponRedemption(json?.data ?? json);
}

/**
 * Normaliza la orden POS de GET /orders/:id (OrderResponseDto, camelCase: orderNumber,
 * customerId, businessStatus, status = baja lógica, subtotal, discountTotal, taxTotal, tipTotal,
 * total, paidTotal, balanceDue, isPaid, createdAt, closedAt). Los importes pueden llegar como
 * string decimal.
 */
export function normalizeRedemptionOrder(raw: unknown): RedemptionOrder {
  const record = isRecord(raw) ? raw : {};
  // El DTO expone el estado de negocio como `businessStatus` y la baja lógica como `status`; la
  // entidad los llama `status` y `logical_status`.
  const entityShape = record.logical_status !== undefined && record.businessStatus === undefined;
  const businessStatus = entityShape ? record.status : pick(record, 'businessStatus', 'business_status');
  const logicalStatus = entityShape ? record.logical_status : record.status;
  return {
    id: toNumber(pick(record, 'id')),
    order_number: toText(pick(record, 'orderNumber', 'order_number')),
    customer_id: toOptionalId(pick(record, 'customerId', 'customer_id')),
    business_status: toText(businessStatus)?.toLowerCase() ?? null,
    logical_status: toText(logicalStatus)?.toLowerCase() ?? null,
    type: toText(pick(record, 'type')),
    source: toText(pick(record, 'source')),
    subtotal: toAmount(pick(record, 'subtotal')),
    discount_total: toAmount(pick(record, 'discountTotal', 'discount_total')),
    tax_total: toAmount(pick(record, 'taxTotal', 'tax_total')),
    tip_total: toAmount(pick(record, 'tipTotal', 'tip_total')),
    total: toAmount(pick(record, 'total')),
    paid_total: toAmount(pick(record, 'paidTotal', 'paid_total')),
    balance_due: toAmount(pick(record, 'balanceDue', 'balance_due')),
    is_paid: Boolean(pick(record, 'isPaid', 'is_paid')),
    created_at: toTimestamp(pick(record, 'createdAt', 'created_at')),
    closed_at: toTimestamp(pick(record, 'closedAt', 'closed_at')),
  };
}

/**
 * GET /orders/:id — detalle de una orden POS del merchant. El back-end solo devuelve órdenes
 * activas (404 si no existe o está dada de baja) y responde 403 si es de otro merchant.
 */
export async function getRedemptionOrder(orderId: number): Promise<RedemptionOrder> {
  const json = await apiRequest<Envelope>(`${ORDERS_PATH}/${orderId}`, { method: 'GET' }, 'Failed to load the order.');
  return normalizeRedemptionOrder(json?.data ?? json);
}

/** Orden que no existe para este merchant (404) o que pertenece a otro (403). */
export const isMissingOrderError = (err: unknown): boolean =>
  err instanceof ApiError && (err.status === 404 || err.status === 403);

const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/**
 * Consulta cada orden distinta (como mucho REDEMPTIONS_CONCURRENCY a la vez) para la conciliación.
 * 404/403 → `missing`; cualquier otro fallo → `error` (la redención queda sin verificar).
 */
export async function lookupRedemptionOrders(orderIds: readonly number[]): Promise<Map<number, RedemptionOrderLookup>> {
  const ids = [...new Set(orderIds)].filter((id) => id > 0);
  const results = await mapWithConcurrency(ids, REDEMPTIONS_CONCURRENCY, (id) => getRedemptionOrder(id));
  const lookups = new Map<number, RedemptionOrderLookup>();
  results.forEach((result, index) => {
    const id = ids[index];
    if (result.status === 'fulfilled') {
      lookups.set(id, { state: 'found', order: result.value });
    } else if (isMissingOrderError(result.reason)) {
      lookups.set(id, { state: 'missing', message: errorMessage(result.reason) });
    } else {
      lookups.set(id, { state: 'error', message: errorMessage(result.reason) });
    }
  });
  return lookups;
}
