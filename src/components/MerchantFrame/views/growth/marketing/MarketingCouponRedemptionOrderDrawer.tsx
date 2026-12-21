import React, { useEffect, useMemo, useState } from 'react';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { customerDetailsPath } from '@/modules/core/business-partners/lib/customer-details-link';
import type {
  MarketingCouponRedemption,
  RedemptionOrder,
  RedemptionOrderLookup,
} from './marketing-coupon-redemptions-types';
import { getRedemptionOrder, isMissingOrderError } from './marketing-coupon-redemptions-api';
import { reconcileRedemptions, type ReconciliationOutcome } from './marketing-coupon-redemptions-quick-actions';
import {
  formatCurrency,
  formatRedemptionTimestamp,
  orderStatusMeta,
  plural,
} from './marketing-coupon-redemptions-format';

export interface MarketingCouponRedemptionOrderDrawerProps {
  orderId: number;
  /** Redenciones del libro sobre esta orden (para listarlas y conciliarlas con la orden). */
  redemptions: readonly MarketingCouponRedemption[];
  onClose: () => void;
  /** Abre la ficha del cliente dentro de la SPA (sin callback el enlace navega el navegador). */
  onOpenCustomer?: (customerId: number) => void;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'loaded'; order: RedemptionOrder }
  | { status: 'missing'; message: string }
  | { status: 'error'; message: string };

const OUTCOME_META: Record<ReconciliationOutcome, { label: string; icon: string; className: string }> = {
  reconciled: { label: 'RECONCILED', icon: 'task_alt', className: 'bg-green-500/10 text-green-600' },
  discrepancy: { label: 'DISCREPANCY', icon: 'report', className: 'bg-red-100 text-red-800' },
  unverified: { label: 'UNVERIFIED', icon: 'help', className: 'bg-[#5f5e5e]/20 text-[#5f5e5e]' },
};

const humanize = (value: string | null) => (value ? value.replace(/_/g, ' ').toUpperCase() : '—');

const Field: React.FC<{ label: string; children: React.ReactNode; testId?: string }> = ({ label, children, testId }) => (
  <div className="min-w-0">
    <dt className="text-[10px] font-bold uppercase tracking-widest text-[#76736a]">{label}</dt>
    <dd className="mt-0.5 text-sm text-[#1d1c17] break-words" data-testid={testId}>
      {children}
    </dd>
  </div>
);

/**
 * Detalle mínimo de una orden POS (Historia 23: "Order ID link navigates to the Order detail
 * view"). El front no tiene una vista de órdenes POS con detalle (la opción "Point of Sale Orders
 * & Bills" del hub no está activa), así que el Order ID del grid abre este drawer, que carga
 * GET /orders/:id: número, estado, cliente, importes (subtotal, descuento, impuestos, propina,
 * total, pagado, saldo) y las redenciones de cupón de la orden con su conciliación.
 */
export const MarketingCouponRedemptionOrderDrawer: React.FC<MarketingCouponRedemptionOrderDrawerProps> = ({
  orderId,
  redemptions,
  onClose,
  onOpenCustomer,
}) => {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    getRedemptionOrder(orderId)
      .then((order) => {
        if (!cancelled) setState({ status: 'loaded', order });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Failed to load the order.';
        setState(isMissingOrderError(err) ? { status: 'missing', message } : { status: 'error', message });
      });
    return () => {
      cancelled = true;
    };
  }, [orderId, reloadKey]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const reconciliation = useMemo(() => {
    if (state.status === 'loading') return null;
    const lookup: RedemptionOrderLookup =
      state.status === 'loaded'
        ? { state: 'found', order: state.order }
        : { state: state.status === 'missing' ? 'missing' : 'error', message: state.message };
    return reconcileRedemptions(redemptions, redemptions, new Map([[orderId, lookup]]));
  }, [state, redemptions, orderId]);

  const order = state.status === 'loaded' ? state.order : null;
  const status = orderStatusMeta(order?.business_status ?? null);

  const openCustomer = (event: React.MouseEvent<HTMLAnchorElement>, customerId: number) => {
    if (!onOpenCustomer || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpenCustomer(customerId);
  };

  return (
    <SideDrawer
      title={order?.order_number ? `Order ${order.order_number}` : `Order #${orderId}`}
      subtitle="POS ORDER DETAIL"
      onClose={onClose}
      maxWidth={560}
    >
      <div className="flex-1 overflow-y-auto p-5 space-y-5 font-poppins" data-testid="redemption-order-drawer">
        {state.status === 'loading' && (
          <div className="space-y-3" data-testid="redemption-order-loading" aria-busy="true">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-4 bg-[#ece8e0] rounded animate-pulse" />
            ))}
          </div>
        )}

        {state.status === 'missing' && (
          <div className="border border-red-300 bg-red-50 rounded-lg p-4 text-sm text-red-800" role="alert">
            <p className="font-bold">Order #{orderId} was not found.</p>
            <p className="mt-1 text-[12.5px]">
              It may have been deleted or belong to another branch. Redemptions pointing to it cannot be reconciled.
            </p>
          </div>
        )}

        {state.status === 'error' && (
          <div className="border border-red-300 bg-red-50 rounded-lg p-4 text-sm text-red-800" role="alert">
            <p className="font-bold break-words">{state.message}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="mt-3 px-3 py-1.5 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {order && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="redemption-order-status"
                className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${status.pill}`}
              >
                {status.label}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                  order.is_paid ? 'bg-green-500/10 text-green-600' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {order.is_paid ? 'PAID' : 'NOT PAID'}
              </span>
              <span className="font-mono text-[11px] text-[#5f5e5e] bg-[#f2ede5] px-1.5 py-0.5 rounded">#{order.id}</span>
            </div>

            <dl className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-x-4 gap-y-3">
              <Field label="Customer" testId="redemption-order-customer">
                {order.customer_id ? (
                  <a
                    href={customerDetailsPath(order.customer_id)}
                    onClick={(event) => openCustomer(event, order.customer_id as number)}
                    className="font-mono text-xs font-bold text-[#ae001a] hover:underline"
                  >
                    #{order.customer_id}
                  </a>
                ) : (
                  '—'
                )}
              </Field>
              <Field label="Type">{humanize(order.type)}</Field>
              <Field label="Created">{formatRedemptionTimestamp(order.created_at)}</Field>
              <Field label="Closed">{formatRedemptionTimestamp(order.closed_at)}</Field>
            </dl>

            <section aria-label="Order amounts" className="border border-[#e8e2d8] rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-[#ece8e0] text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e]">
                Amounts
              </div>
              <dl className="divide-y divide-[#f0ebe3] text-sm">
                {(
                  [
                    ['Subtotal', order.subtotal, 'subtotal'],
                    ['Discount total', order.discount_total, 'discount'],
                    ['Tax', order.tax_total, 'tax'],
                    ['Tip', order.tip_total, 'tip'],
                    ['Total', order.total, 'total'],
                    ['Paid', order.paid_total, 'paid'],
                    ['Balance due', order.balance_due, 'balance'],
                  ] as const
                ).map(([label, value, key]) => (
                  <div key={key} className="px-3 py-2 flex items-center justify-between gap-3">
                    <dt className="text-[#5f5e5e]">{label}</dt>
                    <dd
                      className={`font-mono tabular-nums ${key === 'total' ? 'font-bold text-[#1d1c17]' : 'text-[#1d1c17]'}`}
                      data-testid={`redemption-order-${key}`}
                    >
                      {formatCurrency(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </>
        )}

        {reconciliation && (
          <section aria-label="Coupon redemptions on this order" className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-[#1d1c17]">
              Coupon redemptions on this order · {plural(redemptions.length, 'redemption', 'redemptions')}
            </h3>
            {reconciliation.results.length === 0 ? (
              <p className="text-xs text-[#5f5e5e]">No active coupon redemptions point to this order.</p>
            ) : (
              <ul className="divide-y divide-[#f0ebe3] border border-[#e8e2d8] rounded-lg">
                {reconciliation.results.map((result) => {
                  const outcome = OUTCOME_META[result.outcome];
                  const row = result.redemption;
                  return (
                    <li key={row.id} className="px-3 py-2.5 space-y-1" data-testid={`redemption-order-line-${row.id}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[#1d1c17] min-w-0">
                          <span className="font-mono font-bold">#{row.id}</span> · Coupon{' '}
                          <span className="font-mono">#{row.coupon_id}</span>
                          {row.coupon_code ? ` (${row.coupon_code})` : ''} · Customer{' '}
                          <span className="font-mono">#{row.customer_id}</span>
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums">
                          {formatCurrency(row.discount_applied)}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${outcome.className}`}
                      >
                        <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                          {outcome.icon}
                        </span>
                        {outcome.label}
                      </span>
                      {result.reasons.length > 0 && (
                        <ul className="list-disc pl-5 text-[11.5px] text-red-700 break-words">
                          {result.reasons.map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </SideDrawer>
  );
};

export default MarketingCouponRedemptionOrderDrawer;
