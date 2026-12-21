// Formato de importes, fechas, estados y enlaces de la pantalla Coupon Redemptions.
import type { MarketingCouponRedemptionStatus } from './marketing-coupon-redemptions-types';
import { marketingPathForFeature } from './marketing-navigation';

/** featureId de la pantalla (NavHub, registro de vistas y deep link). */
export const COUPON_REDEMPTIONS_FEATURE_ID = 'marketing-coupon-redemption';

/** URL directa de la pantalla: /app/marketing-system/marketing-coupon-redemption. */
export const COUPON_REDEMPTIONS_PATH =
  marketingPathForFeature(COUPON_REDEMPTIONS_FEATURE_ID) ?? `/app/marketing-system/${COUPON_REDEMPTIONS_FEATURE_ID}`;

/** Parámetro de la URL que abre el detalle de una orden (?orderId=42). */
export const ORDER_DETAILS_PARAM = 'orderId';

/** ID de orden válido (entero positivo) o null. */
export function parseOrderId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const id = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * Enlace directo al detalle de una orden desde esta pantalla: no hay vista de órdenes POS en el
 * front (la opción "Point of Sale Orders & Bills" del hub no está activa), así que el detalle se
 * abre en un drawer de la propia pantalla a partir de ?orderId=<id>.
 */
export function couponRedemptionOrderPath(orderId: number | string): string {
  return `${COUPON_REDEMPTIONS_PATH}?${ORDER_DETAILS_PARAM}=${encodeURIComponent(String(orderId))}`;
}

/** Orden pedida en la query string (`?orderId=42`) o null. */
export function readOrderDetailsParam(search: string | URLSearchParams): number | null {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  return parseOrderId(params.get(ORDER_DETAILS_PARAM));
}

/**
 * Importe en centavos enteros. Los importes llegan en unidades de moneda (número o string
 * decimal, p. ej. "10.50"): se redondea a 2 decimales, así las sumas se hacen con enteros y no
 * acumulan errores de coma flotante (0.1 + 0.2). Valores no numéricos → 0.
 */
export function toCents(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

/** Suma exacta de importes (en centavos enteros). */
export function sumCents(values: Iterable<unknown>): number {
  let total = 0;
  for (const value of values) total += toCents(value);
  return total;
}

/** Importe en unidades redondeado a 2 decimales (o null si no es numérico). */
export function toAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  return Number.isFinite(n) ? toCents(n) / 100 : null;
}

const CURRENCY_FORMAT = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "$1,234.50" a partir de centavos enteros. */
export const formatCents = (cents: number): string => CURRENCY_FORMAT.format(cents / 100);

/** "$1,234.50" a partir de un importe en unidades (número o string); "—" si no hay importe. */
export function formatCurrency(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  return formatCents(toCents(value));
}

/** Importe con 2 decimales sin símbolo, para el CSV: "1234.50". */
export const centsToPlain = (cents: number): string => {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
};

export interface RedemptionStatusMeta {
  label: string;
  icon: string;
  pill: string;
}

/** Badges de estado según las reglas visuales (active verde, inactivo/borrado gris). */
export const REDEMPTION_STATUS_META: Record<MarketingCouponRedemptionStatus, RedemptionStatusMeta> = {
  active: { label: 'ACTIVE', icon: 'check_circle', pill: 'bg-green-500/10 text-green-600' },
  deleted: { label: 'DELETED', icon: 'delete', pill: 'bg-[#5f5e5e]/20 text-[#5f5e5e]' },
};

/** Estado de negocio de la orden POS: etiqueta y color del badge del drawer de detalle. */
export function orderStatusMeta(status: string | null): { label: string; pill: string } {
  const value = (status ?? '').toLowerCase();
  const label = value ? value.replace(/_/g, ' ').toUpperCase() : 'UNKNOWN';
  switch (value) {
    case 'paid':
    case 'completed':
      return { label, pill: 'bg-green-500/10 text-green-600' };
    case 'cancelled':
      return { label, pill: 'bg-red-100 text-red-800' };
    case 'partially_paid':
    case 'partially_refunded':
      return { label, pill: 'bg-amber-100 text-amber-800' };
    case 'pending':
    case 'in_progress':
      return { label, pill: 'bg-sky-100 text-sky-800' };
    default:
      return { label, pill: 'bg-[#5f5e5e]/20 text-[#5f5e5e]' };
  }
}

/** Fecha y hora por separado (dos líneas en el grid). null si el valor no es una fecha. */
export function redemptionTimestampParts(value: string | null): { date: string; time: string } | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    date: date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' }),
    time: date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
  };
}

/** "Dec 01, 2026, 10:00 AM" (hora local) o "—". */
export function formatRedemptionTimestamp(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "1 redemption" / "3 redemptions". */
export const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;
