import React from 'react';
import { TablePaginationFooter } from '@/shared/components/TableOptionsMenu';
import { customerDetailsPath } from '@/modules/core/business-partners/lib/customer-details-link';
import type { MarketingCouponRedemption } from './marketing-coupon-redemptions-types';
import {
  REDEMPTION_STATUS_META,
  couponRedemptionOrderPath,
  formatCurrency,
  formatRedemptionTimestamp,
  redemptionTimestampParts,
} from './marketing-coupon-redemptions-format';

export interface MarketingCouponRedemptionsGridProps {
  /** Redenciones de la página visible (ya filtradas por el header). */
  rows: readonly MarketingCouponRedemption[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  page: number;
  pageSize: number;
  /** Redenciones que pasan el filtro (todas las páginas). */
  total: number;
  onPageChange: (page: number) => void;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  /**
   * Abre el detalle de la orden dentro de la SPA. El Order ID es un enlace real a
   * /app/marketing-system/marketing-coupon-redemption?orderId=<id>: sin este callback (o con
   * Ctrl/⌘-clic) navega el navegador.
   */
  onOpenOrder?: (orderId: number) => void;
  /** Abre la ficha del cliente (/customers?customerId=<id>) dentro de la SPA. */
  onOpenCustomer?: (customerId: number) => void;
  /** Órdenes redimidas más de una vez en el libro (orderId → nº de redenciones). */
  repeatedOrders?: ReadonlyMap<number, number>;
}

const COLUMN_COUNT = 7;

const headerCell =
  'px-3 py-3 text-left text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e] font-poppins whitespace-nowrap';

/** Clic izquierdo simple: lo maneja la SPA; con modificadores o clic central navega el navegador. */
const isPlainClick = (event: React.MouseEvent<HTMLAnchorElement>) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * Grid central de Coupon Redemptions (Historia 23): Coupon ID, Order ID, Customer ID, Redeemed At,
 * Discount Applied y Status (bindings id, coupon_id, order_id, customer_id, redeemed_at,
 * discount_applied, status, created_at). El descuento va en formato moneda con 2 decimales; el
 * Order ID abre el detalle de la orden (deep link ?orderId=) y el Customer ID la ficha del cliente.
 * Las órdenes redimidas más de una vez llevan un aviso. La tabla va dentro de overflow-x-auto para
 * no desbordar el viewport. Estados de carga (skeleton), vacío (con o sin filtros) y error.
 */
export const MarketingCouponRedemptionsGrid: React.FC<MarketingCouponRedemptionsGridProps> = ({
  rows,
  loading,
  error,
  onRetry,
  page,
  pageSize,
  total,
  onPageChange,
  hasActiveFilters = false,
  onClearFilters,
  onOpenOrder,
  onOpenCustomer,
  repeatedOrders,
}) => {
  if (error) {
    return (
      <div
        className="border border-red-300 bg-red-50 rounded-xl p-8 text-center font-poppins w-full min-w-0"
        role="alert"
        data-testid="redemptions-grid-error"
      >
        <span className="material-symbols-outlined text-red-500 text-4xl" aria-hidden="true">
          error
        </span>
        <p className="mt-3 text-red-700 font-medium break-words">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 px-4 py-2 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors cursor-pointer font-poppins"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  const openOrder = (event: React.MouseEvent<HTMLAnchorElement>, orderId: number) => {
    if (!onOpenOrder || !isPlainClick(event)) return;
    event.preventDefault();
    onOpenOrder(orderId);
  };

  const openCustomer = (event: React.MouseEvent<HTMLAnchorElement>, customerId: number) => {
    if (!onOpenCustomer || !isPlainClick(event)) return;
    event.preventDefault();
    onOpenCustomer(customerId);
  };

  return (
    <div
      className="bg-white border border-[#e8e2d8] rounded-xl overflow-hidden shadow-sm font-poppins w-full min-w-0"
      data-testid="marketing-coupon-redemptions-grid"
    >
      <div className="px-4 py-3 bg-[#222222] flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="text-[11px] font-bold text-white uppercase tracking-widest font-poppins">
          Coupon Redemption Ledger
        </span>
        <span className="text-white/60 text-xs font-poppins" aria-live="polite">
          {loading ? 'Loading…' : `${total} ${total === 1 ? 'redemption' : 'redemptions'}`}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm" aria-label="Coupon redemption ledger">
          <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
            <tr>
              <th className={headerCell}>Redemption</th>
              <th className={headerCell}>Coupon ID</th>
              <th className={headerCell}>Order ID</th>
              <th className={headerCell}>Customer ID</th>
              <th className={headerCell}>Redeemed At</th>
              <th className={`${headerCell} text-right`}>Discount Applied</th>
              <th className={headerCell}>Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0ebe3]">
            {loading && rows.length === 0 ? (
              [1, 2, 3].map((i) => (
                <tr key={`skeleton-${i}`} data-testid="redemptions-skeleton-row">
                  {Array.from({ length: COLUMN_COUNT }).map((_, c) => (
                    <td key={c} className="px-3 py-4">
                      <div className="h-3.5 bg-[#ece8e0] rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={COLUMN_COUNT} className="px-6 py-12 text-center">
                  <div className="flex flex-col items-center gap-3" data-testid="redemptions-empty-state">
                    <span className="material-symbols-outlined text-[#ae001a] text-5xl" aria-hidden="true">
                      {hasActiveFilters ? 'search_off' : 'redeem'}
                    </span>
                    <p className="text-sm text-[#5f5e5e] font-poppins">
                      {hasActiveFilters
                        ? 'No redemptions match the current search.'
                        : 'No coupons have been redeemed on an order yet.'}
                    </p>
                    {hasActiveFilters && onClearFilters && (
                      <button
                        type="button"
                        onClick={onClearFilters}
                        className="text-[#ae001a] text-sm font-semibold hover:underline cursor-pointer font-poppins"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const meta = REDEMPTION_STATUS_META[row.status];
                const redeemed = redemptionTimestampParts(row.redeemed_at);
                const repeated = repeatedOrders?.get(row.order_id) ?? 0;
                const recorded = row.created_at ? `Recorded ${formatRedemptionTimestamp(row.created_at)}` : undefined;
                return (
                  <tr
                    key={row.id}
                    data-testid={`redemption-row-${row.id}`}
                    className={`border-l-2 hover:border-l-[#ae001a] hover:bg-[#f8f3eb] transition-colors duration-150 ${
                      row.status === 'deleted' ? 'border-l-transparent opacity-70' : 'border-l-transparent'
                    }`}
                  >
                    <td className="px-3 py-3 align-top">
                      <span className="font-mono text-[11px] text-[#5f5e5e] bg-[#f2ede5] px-1.5 py-0.5 rounded whitespace-nowrap">
                        #{row.id}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="font-mono text-xs font-bold text-[#1d1c17]">#{row.coupon_id}</div>
                      {row.coupon_code && (
                        <div
                          className="text-[11px] text-[#8c857b] font-mono truncate max-w-[160px]"
                          title={row.coupon_code}
                        >
                          {row.coupon_code}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <a
                        href={couponRedemptionOrderPath(row.order_id)}
                        onClick={(event) => openOrder(event, row.order_id)}
                        aria-label={`Open order #${row.order_id} details`}
                        title="Open order details"
                        className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#ae001a] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          receipt_long
                        </span>
                        #{row.order_id}
                      </a>
                      {repeated > 1 && (
                        <div
                          data-testid={`redemption-${row.id}-repeated`}
                          title={`Order #${row.order_id} has ${repeated} coupon redemptions`}
                          className="mt-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                            warning
                          </span>
                          Redeemed {repeated}×
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <a
                        href={customerDetailsPath(row.customer_id)}
                        onClick={(event) => openCustomer(event, row.customer_id)}
                        aria-label={`Open customer #${row.customer_id} details`}
                        title="Open customer details"
                        className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#ae001a] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          person
                        </span>
                        #{row.customer_id}
                      </a>
                      {row.customer_name && (
                        <div
                          className="text-[11px] text-[#8c857b] truncate max-w-[180px] font-poppins"
                          title={row.customer_email ? `${row.customer_name} · ${row.customer_email}` : row.customer_name}
                        >
                          {row.customer_name}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      {row.redeemed_at ? (
                        <time
                          dateTime={row.redeemed_at}
                          title={recorded}
                          className="flex flex-col text-xs leading-tight text-[#1d1c17] tabular-nums whitespace-nowrap"
                        >
                          {redeemed ? (
                            <>
                              <span>{redeemed.date}</span>
                              <span className="text-[11px] text-[#8c857b]">{redeemed.time}</span>
                            </>
                          ) : (
                            row.redeemed_at
                          )}
                        </time>
                      ) : (
                        <span className="text-xs text-[#b5afa5]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top text-right">
                      <span
                        data-testid={`redemption-${row.id}-discount`}
                        className="font-mono text-sm font-bold text-[#1d1c17] tabular-nums whitespace-nowrap"
                      >
                        {formatCurrency(row.discount_applied)}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span
                        data-testid={`redemption-${row.id}-status`}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider whitespace-nowrap font-poppins ${meta.pill}`}
                      >
                        <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                          {meta.icon}
                        </span>
                        {meta.label}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TablePaginationFooter
        currentPage={page}
        totalItems={total}
        pageSize={pageSize}
        totalPages={Math.max(1, Math.ceil(total / pageSize))}
        onPageChange={onPageChange}
      />
    </div>
  );
};

export default MarketingCouponRedemptionsGrid;
