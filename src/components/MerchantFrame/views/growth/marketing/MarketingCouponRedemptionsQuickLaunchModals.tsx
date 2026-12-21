import React from 'react';
import { AppModal } from '@/shared/components/AppModal';
import type {
  CouponAuditReport,
  ReconciliationReport,
  RedemptionReconciliation,
} from './marketing-coupon-redemptions-quick-actions';
import { couponRedemptionOrderPath, formatCents, formatCurrency, formatRedemptionTimestamp, plural } from './marketing-coupon-redemptions-format';

const Tile: React.FC<{ id: string; label: string; value: number | string; tone: 'zinc' | 'green' | 'red' | 'amber' }> = ({
  id,
  label,
  value,
  tone,
}) => {
  const toneClass = {
    zinc: 'border-[#5f5e5e]',
    green: 'border-green-600',
    red: 'border-[#ae001a]',
    amber: 'border-amber-500',
  }[tone];
  return (
    <div className={`bg-[#f8f3eb] border-l-4 ${toneClass} rounded px-3 py-2 min-w-0`}>
      <div className="text-[10px] font-bold uppercase tracking-wider text-[#5f5e5e] truncate" title={label}>
        {label}
      </div>
      <div className="text-lg font-extrabold text-[#1d1c17] tabular-nums truncate" data-testid={`${id}-value`}>
        {value}
      </div>
    </div>
  );
};

const CloseFooter: React.FC<{ onClose: () => void; children?: React.ReactNode }> = ({ onClose, children }) => (
  <div className="flex flex-wrap justify-end gap-3 pt-3 border-t border-[#e8e2d8]">
    {children}
    <button
      type="button"
      onClick={onClose}
      className="px-5 py-2.5 border border-[#e8e2d8] rounded font-semibold text-[#1d1c17] hover:bg-[#f8f3eb] transition-colors cursor-pointer"
    >
      Close
    </button>
  </div>
);

const ResultLine: React.FC<{
  result: RedemptionReconciliation;
  onOpenOrder?: (orderId: number) => void;
}> = ({ result, onOpenOrder }) => {
  const row = result.redemption;
  const tone = result.outcome === 'unverified' ? 'text-[#5f5e5e]' : 'text-red-700';
  return (
    <li className="px-3 py-2.5 space-y-1" data-testid={`reconcile-line-${row.id}`} data-outcome={result.outcome}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-xs text-[#1d1c17] min-w-0 break-words">
          <span className="font-mono font-bold">Redemption #{row.id}</span> · Coupon{' '}
          <span className="font-mono">#{row.coupon_id}</span> · Order{' '}
          <a
            href={couponRedemptionOrderPath(row.order_id)}
            onClick={(event) => {
              if (!onOpenOrder || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onOpenOrder(row.order_id);
            }}
            className="font-mono font-bold text-[#ae001a] hover:underline"
          >
            #{row.order_id}
          </a>{' '}
          · Customer <span className="font-mono">#{row.customer_id}</span>
        </span>
        <span className="font-mono text-xs font-bold tabular-nums whitespace-nowrap">
          {formatCurrency(row.discount_applied)}
        </span>
      </div>
      <ul className={`list-disc pl-5 text-[11.5px] break-words ${tone}`}>
        {result.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </li>
  );
};

export interface ReconcileResultModalProps {
  report: ReconciliationReport;
  /** "all 12 redemptions" / "3 of 12 redemptions (filtered)". */
  scopeLabel: string;
  onClose: () => void;
  onOpenOrder?: (orderId: number) => void;
}

/**
 * Resultado de RECONCILE WITH ORDERS: totales (órdenes consultadas, conciliadas, con discrepancias,
 * sin verificar) y la lista de redenciones con problemas, con el motivo de cada una. Las
 * conciliadas se listan aparte (plegadas).
 */
export const ReconcileResultModal: React.FC<ReconcileResultModalProps> = ({ report, scopeLabel, onClose, onOpenOrder }) => {
  const issues = report.results.filter((result) => result.outcome !== 'reconciled');
  const reconciled = report.results.filter((result) => result.outcome === 'reconciled');

  return (
    <AppModal title="Reconcile with orders" subtitle="COUPON REDEMPTIONS" onClose={onClose} size="3xl" closeOnBackdrop>
      <div className="p-5 sm:p-6 space-y-4 font-poppins overflow-y-auto min-h-0" data-testid="reconcile-result">
        <p className="text-[12.5px] text-[#5f5e5e]">
          Checked {scopeLabel} against {plural(report.checkedOrders, 'POS order', 'POS orders')}: the order exists, is not
          cancelled, belongs to the same customer, its discount covers the redeemed amount and it is not redeemed twice.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Tile id="reconcile-orders" label="Orders checked" value={report.checkedOrders} tone="zinc" />
          <Tile id="reconcile-reconciled" label="Reconciled" value={report.reconciled} tone="green" />
          <Tile id="reconcile-discrepancies" label="Discrepancies" value={report.discrepancies} tone="red" />
          <Tile id="reconcile-unverified" label="Unverified" value={report.unverified} tone="amber" />
        </div>

        {issues.length === 0 ? (
          <div
            className="flex items-center gap-2 border border-green-200 bg-green-50 rounded px-3 py-2.5 text-sm text-green-700"
            data-testid="reconcile-all-clear"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              task_alt
            </span>
            Every redemption matches its order.
          </div>
        ) : (
          <section aria-label="Redemptions with discrepancies" className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-[#1d1c17]">
              Needs review · {plural(issues.length, 'redemption', 'redemptions')}
            </h3>
            <ul className="max-h-72 overflow-y-auto divide-y divide-[#f0ebe3] border border-[#e8e2d8] rounded">
              {issues.map((result) => (
                <ResultLine key={result.redemption.id} result={result} onOpenOrder={onOpenOrder} />
              ))}
            </ul>
          </section>
        )}

        {reconciled.length > 0 && (
          <details className="border border-[#e8e2d8] rounded">
            <summary className="px-3 py-2 text-[11px] font-bold uppercase tracking-widest text-[#5f5e5e] cursor-pointer">
              Reconciled · {plural(reconciled.length, 'redemption', 'redemptions')}
            </summary>
            <ul className="max-h-48 overflow-y-auto divide-y divide-[#f0ebe3] text-xs">
              {reconciled.map(({ redemption: row }) => (
                <li key={row.id} className="px-3 py-1.5 flex flex-wrap justify-between gap-x-3">
                  <span className="min-w-0 break-words">
                    <span className="font-mono font-bold">#{row.id}</span> · Coupon #{row.coupon_id} · Order #{row.order_id}{' '}
                    · Customer #{row.customer_id}
                  </span>
                  <span className="font-mono tabular-nums">{formatCurrency(row.discount_applied)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}

        <CloseFooter onClose={onClose} />
      </div>
    </AppModal>
  );
};

export interface AuditReportModalProps {
  report: CouponAuditReport;
  scopeLabel: string;
  onClose: () => void;
  onDownload: () => void;
}

/**
 * AUDIT REPORT: resumen por cupón de las redenciones activas del alcance (redenciones, descuento
 * total, clientes distintos, duplicados, primera y última redención) con fila TOTAL y botón para
 * descargarlo como CSV.
 */
export const AuditReportModal: React.FC<AuditReportModalProps> = ({ report, scopeLabel, onClose, onDownload }) => {
  const cell = 'px-3 py-2 whitespace-nowrap';
  return (
    <AppModal title="Audit report" subtitle="COUPON REDEMPTIONS" onClose={onClose} size="4xl" closeOnBackdrop>
      <div className="p-5 sm:p-6 space-y-4 font-poppins overflow-y-auto min-h-0" data-testid="audit-report">
        <p className="text-[12.5px] text-[#5f5e5e]">
          Per-coupon summary of {scopeLabel}. Duplicates are extra redemptions of a coupon on an order it was already
          redeemed on.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Tile id="audit-coupons" label="Coupons" value={report.totals.coupons} tone="zinc" />
          <Tile id="audit-redemptions" label="Redemptions" value={report.totals.redemptions} tone="zinc" />
          <Tile id="audit-discount" label="Total discount" value={formatCents(report.totals.discountCents)} tone="green" />
          <Tile id="audit-duplicates" label="Duplicates" value={report.totals.duplicates} tone={report.totals.duplicates > 0 ? 'red' : 'zinc'} />
        </div>

        <div className="overflow-x-auto border border-[#e8e2d8] rounded">
          <table className="w-full border-collapse text-xs" aria-label="Coupon audit summary">
            <thead className="bg-[#ece8e0] text-[10px] font-bold uppercase tracking-widest text-[#5f5e5e]">
              <tr>
                <th className={`${cell} text-left`}>Coupon</th>
                <th className={`${cell} text-right`}>Redemptions</th>
                <th className={`${cell} text-right`}>Total discount</th>
                <th className={`${cell} text-right`}>Customers</th>
                <th className={`${cell} text-right`}>Duplicates</th>
                <th className={`${cell} text-left`}>Last redeemed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0ebe3]">
              {report.rows.map((row) => (
                <tr key={row.coupon_id} data-testid={`audit-row-${row.coupon_id}`}>
                  <td className={cell}>
                    <span className="font-mono font-bold">#{row.coupon_id}</span>
                    {row.coupon_code && (
                      <span className="ml-1.5 font-mono text-[#8c857b] inline-block max-w-[140px] truncate align-bottom" title={row.coupon_code}>
                        {row.coupon_code}
                      </span>
                    )}
                  </td>
                  <td className={`${cell} text-right tabular-nums`}>{row.redemptions}</td>
                  <td className={`${cell} text-right font-mono tabular-nums`}>{formatCents(row.discountCents)}</td>
                  <td className={`${cell} text-right tabular-nums`}>{row.distinctCustomers}</td>
                  <td className={`${cell} text-right tabular-nums ${row.duplicates > 0 ? 'text-red-700 font-bold' : ''}`}>
                    {row.duplicates}
                  </td>
                  <td className={cell}>{formatRedemptionTimestamp(row.lastRedeemedAt)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#f8f3eb] font-bold">
              <tr data-testid="audit-total-row">
                <td className={cell}>TOTAL · {plural(report.totals.coupons, 'coupon', 'coupons')}</td>
                <td className={`${cell} text-right tabular-nums`}>{report.totals.redemptions}</td>
                <td className={`${cell} text-right font-mono tabular-nums`}>{formatCents(report.totals.discountCents)}</td>
                <td className={`${cell} text-right tabular-nums`}>{report.totals.distinctCustomers}</td>
                <td className={`${cell} text-right tabular-nums`}>{report.totals.duplicates}</td>
                <td className={cell} />
              </tr>
            </tfoot>
          </table>
        </div>

        <CloseFooter onClose={onClose}>
          <button
            type="button"
            onClick={onDownload}
            disabled={report.rows.length === 0}
            className="px-6 py-2.5 inline-flex items-center gap-2 text-white font-bold text-label-caps rounded bg-[#ae001a] hover:bg-[#d2272f] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            DOWNLOAD AUDIT CSV
          </button>
        </CloseFooter>
      </div>
    </AppModal>
  );
};
