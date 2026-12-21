// Reglas y exportaciones de las acciones del Quick Launch de Coupon Redemptions (Historia 22):
// conciliación con las órdenes POS, CSV del libro de redenciones e informe de auditoría por cupón.
import type {
  MarketingCouponRedemption,
  RedemptionOrder,
  RedemptionOrderLookup,
} from './marketing-coupon-redemptions-types';
import { centsToPlain, formatCents, sumCents, toCents } from './marketing-coupon-redemptions-format';
import { isActiveRedemption, redemptionsByOrder } from './marketing-coupon-redemptions-metrics';

// ---------------------------------------------------------------- conciliación

/**
 * Resultado de conciliar una redención:
 * - `reconciled`: la orden existe, es del mismo cliente, no está anulada, su descuento cubre lo
 *   redimido y no hay otra redención sobre la misma orden.
 * - `discrepancy`: falla alguna de esas comprobaciones (los motivos van en `reasons`).
 * - `unverified`: la orden no se pudo cargar (red, 5xx) y no hay otra discrepancia conocida.
 */
export type ReconciliationOutcome = 'reconciled' | 'discrepancy' | 'unverified';

export interface RedemptionReconciliation {
  redemption: MarketingCouponRedemption;
  outcome: ReconciliationOutcome;
  reasons: string[];
  order: RedemptionOrder | null;
}

export interface ReconciliationReport {
  results: RedemptionReconciliation[];
  /** Órdenes distintas consultadas. */
  checkedOrders: number;
  reconciled: number;
  discrepancies: number;
  unverified: number;
  /** Órdenes del alcance redimidas más de una vez. */
  repeatedOrders: number;
}

/** Estados de negocio que anulan la orden: una redención sobre ella no debería existir. */
const VOIDED_ORDER_STATUSES = new Set(['cancelled', 'canceled', 'voided', 'void']);

/** Motivo de la redención repetida (misma orden redimida más de una vez en el libro). */
function repeatReason(row: MarketingCouponRedemption, group: readonly MarketingCouponRedemption[]): string | null {
  if (group.length < 2) return null;
  const sameCoupon = group.filter((other) => other.coupon_id === row.coupon_id).length;
  const ids = group.map((other) => `#${other.id}`).join(', ');
  return sameCoupon > 1
    ? `Duplicate: coupon #${row.coupon_id} redeemed ${sameCoupon} times on order #${row.order_id} (redemptions ${ids})`
    : `Order #${row.order_id} redeemed ${group.length} times with different coupons (redemptions ${ids})`;
}

/**
 * Concilia las redenciones del alcance (`scope`: las filas filtradas) con sus órdenes POS.
 * `ledger` es el libro completo: la suma redimida por orden y las repeticiones se miden sobre
 * todas las redenciones activas de la orden, aunque el filtro solo muestre una. Comprobaciones:
 * 1. la orden existe para este merchant (404/403 → discrepancia);
 * 2. la orden no está dada de baja ni anulada (CANCELLED);
 * 3. el cliente de la orden coincide con el de la redención;
 * 4. el descuento total de la orden (discountTotal) cubre la suma de discount_applied de sus
 *    redenciones (si la orden expone el descuento), comparando en centavos enteros;
 * 5. la orden no está redimida más de una vez.
 */
export function reconcileRedemptions(
  scope: readonly MarketingCouponRedemption[],
  ledger: readonly MarketingCouponRedemption[],
  lookups: ReadonlyMap<number, RedemptionOrderLookup>,
): ReconciliationReport {
  const byOrder = redemptionsByOrder(ledger.length > 0 ? ledger : scope);
  const activeScope = scope.filter(isActiveRedemption);

  const results = activeScope.map((row): RedemptionReconciliation => {
    const reasons: string[] = [];
    let unverifiedReason: string | null = null;
    let order: RedemptionOrder | null = null;
    const group = byOrder.get(row.order_id) ?? [row];

    const lookup = lookups.get(row.order_id);
    if (!lookup || lookup.state === 'error') {
      unverifiedReason = `Order #${row.order_id} could not be loaded: ${lookup ? lookup.message : 'not checked'}`;
    } else if (lookup.state === 'missing') {
      reasons.push(`Order #${row.order_id} not found (deleted or outside this branch)`);
    } else {
      order = lookup.order;
      if (order.logical_status === 'deleted') reasons.push(`Order #${row.order_id} is deleted`);
      if (order.business_status && VOIDED_ORDER_STATUSES.has(order.business_status)) {
        reasons.push(`Order #${row.order_id} is ${order.business_status.toUpperCase()}`);
      }
      if (order.customer_id === null) {
        reasons.push(`Order #${row.order_id} has no customer; the redemption is for customer #${row.customer_id}`);
      } else if (order.customer_id !== row.customer_id) {
        reasons.push(
          `Customer mismatch: order #${row.order_id} belongs to customer #${order.customer_id}, the redemption to customer #${row.customer_id}`,
        );
      }
      if (order.discount_total !== null) {
        const orderDiscountCents = toCents(order.discount_total);
        const redeemedCents = sumCents(group.map((other) => other.discount_applied));
        if (redeemedCents > orderDiscountCents) {
          const across = group.length > 1 ? ` across ${group.length} redemptions` : '';
          reasons.push(
            `Order discount ${formatCents(orderDiscountCents)} does not cover the ${formatCents(redeemedCents)} redeemed${across}`,
          );
        }
      }
    }

    const repeated = repeatReason(row, group);
    if (repeated) reasons.push(repeated);

    if (unverifiedReason) {
      // Sin la orden solo se sabe si está repetida: si no lo está, queda sin verificar.
      if (reasons.length === 0) return { redemption: row, outcome: 'unverified', reasons: [unverifiedReason], order };
      reasons.push(unverifiedReason);
    }
    return { redemption: row, outcome: reasons.length > 0 ? 'discrepancy' : 'reconciled', reasons, order };
  });

  const scopeOrders = new Set(activeScope.map((row) => row.order_id));
  return {
    results,
    checkedOrders: scopeOrders.size,
    reconciled: results.filter((result) => result.outcome === 'reconciled').length,
    discrepancies: results.filter((result) => result.outcome === 'discrepancy').length,
    unverified: results.filter((result) => result.outcome === 'unverified').length,
    repeatedOrders: [...scopeOrders].filter((orderId) => (byOrder.get(orderId)?.length ?? 0) > 1).length,
  };
}

/** Órdenes distintas (activas) del alcance, en orden de aparición: las que hay que consultar. */
export const distinctOrderIds = (rows: readonly MarketingCouponRedemption[]): number[] => [
  ...new Set(rows.filter(isActiveRedemption).map((row) => row.order_id)),
];

// ---------------------------------------------------------------- informe de auditoría

export interface CouponAuditRow {
  coupon_id: number;
  coupon_code: string | null;
  redemptions: number;
  discountCents: number;
  distinctCustomers: number;
  distinctOrders: number;
  /** Redenciones de más del cupón sobre una orden ya redimida con él (redemptions − distinctOrders). */
  duplicates: number;
  firstRedeemedAt: string | null;
  lastRedeemedAt: string | null;
}

export interface CouponAuditReport {
  rows: CouponAuditRow[];
  totals: {
    coupons: number;
    redemptions: number;
    discountCents: number;
    distinctCustomers: number;
    duplicates: number;
  };
}

const timeOf = (value: string | null): number => {
  const t = value ? new Date(value).getTime() : Number.NaN;
  return Number.isNaN(t) ? Number.NaN : t;
};

/**
 * Resumen por cupón de las redenciones activas del alcance: nº de redenciones, descuento total
 * (en centavos), clientes y órdenes distintos, duplicados y primera/última redención. Orden:
 * mayor descuento total primero (a igualdad, más redenciones y luego ID de cupón).
 */
export function buildCouponAuditReport(rows: readonly MarketingCouponRedemption[]): CouponAuditReport {
  const active = rows.filter(isActiveRedemption);
  const byCoupon = new Map<number, MarketingCouponRedemption[]>();
  for (const row of active) {
    const group = byCoupon.get(row.coupon_id);
    if (group) group.push(row);
    else byCoupon.set(row.coupon_id, [row]);
  }

  const auditRows = [...byCoupon.entries()].map(([couponId, group]): CouponAuditRow => {
    const distinctOrders = new Set(group.map((row) => row.order_id)).size;
    const times = group
      .map((row) => ({ at: row.redeemed_at, t: timeOf(row.redeemed_at) }))
      .filter((entry) => !Number.isNaN(entry.t))
      .sort((a, b) => a.t - b.t);
    return {
      coupon_id: couponId,
      coupon_code: group.find((row) => row.coupon_code)?.coupon_code ?? null,
      redemptions: group.length,
      discountCents: sumCents(group.map((row) => row.discount_applied)),
      distinctCustomers: new Set(group.map((row) => row.customer_id)).size,
      distinctOrders,
      duplicates: group.length - distinctOrders,
      firstRedeemedAt: times[0]?.at ?? null,
      lastRedeemedAt: times[times.length - 1]?.at ?? null,
    };
  });

  auditRows.sort(
    (a, b) => b.discountCents - a.discountCents || b.redemptions - a.redemptions || a.coupon_id - b.coupon_id,
  );

  return {
    rows: auditRows,
    totals: {
      coupons: auditRows.length,
      redemptions: active.length,
      discountCents: sumCents(active.map((row) => row.discount_applied)),
      distinctCustomers: new Set(active.map((row) => row.customer_id)).size,
      duplicates: auditRows.reduce((sum, row) => sum + row.duplicates, 0),
    },
  };
}

// ---------------------------------------------------------------- CSV

type CsvValue = string | number | null;

/**
 * Celda CSV: comillas si hace falta (comas, comillas, saltos de línea) y un apóstrofo delante del
 * texto que empieza por = + - @ (evita que una hoja de cálculo lo ejecute como fórmula).
 */
export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildCsv<T>(columns: Array<{ header: string; value: (row: T) => CsvValue }>, rows: readonly T[]): string {
  const lines = [
    columns.map((column) => csvCell(column.header)).join(','),
    ...rows.map((row) => columns.map((column) => csvCell(column.value(row))).join(',')),
  ];
  return `${lines.join('\r\n')}\r\n`;
}

const LEDGER_COLUMNS: Array<{ header: string; value: (row: MarketingCouponRedemption) => CsvValue }> = [
  { header: 'Redemption ID', value: (row) => row.id },
  { header: 'Coupon ID', value: (row) => row.coupon_id },
  { header: 'Coupon Code', value: (row) => row.coupon_code },
  { header: 'Order ID', value: (row) => row.order_id },
  { header: 'Customer ID', value: (row) => row.customer_id },
  { header: 'Customer', value: (row) => row.customer_name },
  { header: 'Customer Email', value: (row) => row.customer_email },
  { header: 'Redeemed At', value: (row) => row.redeemed_at },
  // Importe con 2 decimales y sin símbolo de moneda para que la hoja de cálculo lo sume.
  { header: 'Discount Applied', value: (row) => centsToPlain(toCents(row.discount_applied)) },
  { header: 'Status', value: (row) => row.status.toUpperCase() },
  { header: 'Created At', value: (row) => row.created_at },
];

/** CSV del libro de redenciones (cabecera + una línea por redención; fechas en ISO 8601). */
export const buildRedemptionsCsv = (rows: readonly MarketingCouponRedemption[]): string =>
  buildCsv(LEDGER_COLUMNS, rows);

const AUDIT_COLUMNS: Array<{ header: string; value: (row: CouponAuditRow) => CsvValue }> = [
  { header: 'Coupon ID', value: (row) => row.coupon_id },
  { header: 'Coupon Code', value: (row) => row.coupon_code },
  { header: 'Redemptions', value: (row) => row.redemptions },
  { header: 'Total Discount', value: (row) => centsToPlain(row.discountCents) },
  { header: 'Distinct Customers', value: (row) => row.distinctCustomers },
  { header: 'Distinct Orders', value: (row) => row.distinctOrders },
  { header: 'Duplicates', value: (row) => row.duplicates },
  { header: 'First Redeemed At', value: (row) => row.firstRedeemedAt },
  { header: 'Last Redeemed At', value: (row) => row.lastRedeemedAt },
];

/** CSV del informe de auditoría por cupón, con una línea final TOTAL. */
export function buildCouponAuditCsv(report: CouponAuditReport): string {
  const body = buildCsv(AUDIT_COLUMNS, report.rows);
  const { totals } = report;
  const totalLine = [
    'TOTAL',
    `${totals.coupons} coupons`,
    String(totals.redemptions),
    centsToPlain(totals.discountCents),
    String(totals.distinctCustomers),
    '',
    String(totals.duplicates),
    '',
    '',
  ]
    .map((value) => csvCell(value))
    .join(',');
  return `${body}${totalLine}\r\n`;
}

/** <prefijo>-YYYY-MM-DD.csv (fecha local). */
export function datedCsvFilename(prefix: string, date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${prefix}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.csv`;
}

export const REDEMPTIONS_CSV_PREFIX = 'coupon-redemptions';
export const AUDIT_CSV_PREFIX = 'coupon-redemptions-audit';

/** Descarga un CSV en el navegador (BOM UTF-8 para que Excel respete los acentos). Devuelve el nombre. */
export function downloadCsv(content: string, filename: string): string {
  const blob = new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Se libera después: algunos navegadores leen el blob de forma asíncrona tras el clic.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
