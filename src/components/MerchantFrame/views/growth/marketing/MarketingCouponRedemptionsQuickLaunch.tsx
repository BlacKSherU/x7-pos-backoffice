import React, { useMemo, useState } from 'react';
import type { MarketingCouponRedemption } from './marketing-coupon-redemptions-types';
import { lookupRedemptionOrders } from './marketing-coupon-redemptions-api';
import {
  AUDIT_CSV_PREFIX,
  REDEMPTIONS_CSV_PREFIX,
  buildCouponAuditCsv,
  buildCouponAuditReport,
  buildRedemptionsCsv,
  datedCsvFilename,
  distinctOrderIds,
  downloadCsv,
  reconcileRedemptions,
  type CouponAuditReport,
  type ReconciliationReport,
} from './marketing-coupon-redemptions-quick-actions';
import { plural } from './marketing-coupon-redemptions-format';
import { MarketingQuickLaunchBar, QUICK_LAUNCH_BUTTON_CLASS } from './MarketingScreenChrome';
import { AuditReportModal, ReconcileResultModal } from './MarketingCouponRedemptionsQuickLaunchModals';

export interface MarketingCouponRedemptionsQuickLaunchProps {
  /** Redenciones sobre las que actúan las acciones: las que pasan la búsqueda del header. */
  rows: readonly MarketingCouponRedemption[];
  /** Libro completo (para medir repeticiones y la suma redimida por orden al conciliar). */
  allRows: readonly MarketingCouponRedemption[];
  /** Hay filtros activos: las acciones solo tocan las filas filtradas. */
  filtered: boolean;
  /** Bloquea las acciones (p. ej. mientras se carga el libro). */
  disabled?: boolean;
  onNotify: (message: string, type: 'success' | 'error') => void;
  /** Abre el detalle de una orden (desde el resultado de la conciliación). */
  onOpenOrder?: (orderId: number) => void;
}

const QuickLaunchButton: React.FC<{
  label: string;
  icon: string;
  title: string;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}> = ({ label, icon, title, busy, disabled, onClick }) => (
  <button
    type="button"
    className={QUICK_LAUNCH_BUTTON_CLASS}
    onClick={onClick}
    disabled={disabled}
    title={title}
    aria-busy={busy}
  >
    <span aria-hidden="true" className={`material-symbols-outlined text-[18px] ${busy ? 'animate-spin' : ''}`}>
      {busy ? 'progress_activity' : icon}
    </span>
    {label}
  </button>
);

/**
 * Quick Launch de Coupon Redemptions (Historia 22): barra inferior fija (sticky) debajo del grid y
 * justo encima del footer MarketingNavHub con RECONCILE WITH ORDERS, EXPORT REDEMPTIONS CSV y
 * AUDIT REPORT. Las tres actúan sobre las redenciones que muestra el grid (todo el libro si no hay
 * búsqueda) y ninguna modifica datos:
 * - RECONCILE WITH ORDERS: consulta cada orden distinta (GET /orders/:id, 4 a la vez) y comprueba
 *   que existe, que no está anulada, que el cliente coincide, que su descuento cubre lo redimido y
 *   que no está redimida más de una vez; el resultado se muestra en un modal con el motivo por fila.
 * - EXPORT REDEMPTIONS CSV: descarga coupon-redemptions-<fecha>.csv.
 * - AUDIT REPORT: modal con el resumen por cupón y descarga coupon-redemptions-audit-<fecha>.csv.
 */
export const MarketingCouponRedemptionsQuickLaunch: React.FC<MarketingCouponRedemptionsQuickLaunchProps> = ({
  rows,
  allRows,
  filtered,
  disabled = false,
  onNotify,
  onOpenOrder,
}) => {
  const [reconciling, setReconciling] = useState(false);
  const [reconcileReport, setReconcileReport] = useState<ReconciliationReport | null>(null);
  const [auditReport, setAuditReport] = useState<CouponAuditReport | null>(null);
  const orderIds = useMemo(() => distinctOrderIds(rows), [rows]);
  const locked = disabled || reconciling;
  const empty = rows.length === 0;

  const scopeLabel = filtered
    ? `${rows.length} of ${plural(allRows.length, 'redemption', 'redemptions')} (filtered)`
    : `all ${plural(rows.length, 'redemption', 'redemptions')}`;

  const reconcile = async () => {
    if (locked || empty) return;
    setReconciling(true);
    try {
      const lookups = await lookupRedemptionOrders(orderIds);
      const report = reconcileRedemptions(rows, allRows, lookups);
      setReconcileReport(report);
      const unverified = report.unverified > 0 ? ` · ${report.unverified} unverified` : '';
      onNotify(
        `Reconciled ${report.reconciled} of ${plural(report.results.length, 'redemption', 'redemptions')} · ${report.discrepancies} with discrepancies${unverified}.`,
        report.discrepancies > 0 || report.unverified > 0 ? 'error' : 'success',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'The redemptions could not be reconciled.', 'error');
    } finally {
      setReconciling(false);
    }
  };

  const exportCsv = () => {
    if (locked || empty) return;
    try {
      const filename = downloadCsv(buildRedemptionsCsv(rows), datedCsvFilename(REDEMPTIONS_CSV_PREFIX));
      onNotify(`Exported ${plural(rows.length, 'redemption', 'redemptions')} to ${filename}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'The redemption ledger could not be exported.', 'error');
    }
  };

  const openAudit = () => {
    if (locked || empty) return;
    setAuditReport(buildCouponAuditReport(rows));
  };

  const downloadAudit = () => {
    if (!auditReport) return;
    try {
      const filename = downloadCsv(buildCouponAuditCsv(auditReport), datedCsvFilename(AUDIT_CSV_PREFIX));
      onNotify(`Audit report of ${plural(auditReport.totals.coupons, 'coupon', 'coupons')} downloaded as ${filename}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'The audit report could not be downloaded.', 'error');
    }
  };

  return (
    <>
      <MarketingQuickLaunchBar
        label="Coupon Redemptions quick launch"
        testId="marketing-coupon-redemptions-quick-launch"
        description={`Acting on ${scopeLabel} · ${plural(orderIds.length, 'order', 'orders')} to reconcile`}
        descriptionTestId="redemptions-quick-launch-scope"
      >
        <QuickLaunchButton
          label="RECONCILE WITH ORDERS"
          icon="fact_check"
          title="Check every redemption against its POS order (customer, cancellation, discount, duplicates)"
          busy={reconciling}
          disabled={locked || empty}
          onClick={() => void reconcile()}
        />
        <QuickLaunchButton
          label="EXPORT REDEMPTIONS CSV"
          icon="download"
          title="Download the redemption ledger as CSV"
          busy={false}
          disabled={locked || empty}
          onClick={exportCsv}
        />
        <QuickLaunchButton
          label="AUDIT REPORT"
          icon="summarize"
          title="Per-coupon summary: redemptions, total discount, distinct customers and duplicates"
          busy={false}
          disabled={locked || empty}
          onClick={openAudit}
        />
      </MarketingQuickLaunchBar>

      {reconcileReport && (
        <ReconcileResultModal
          report={reconcileReport}
          scopeLabel={scopeLabel}
          onClose={() => setReconcileReport(null)}
          onOpenOrder={
            onOpenOrder
              ? (orderId) => {
                  setReconcileReport(null);
                  onOpenOrder(orderId);
                }
              : undefined
          }
        />
      )}

      {auditReport && (
        <AuditReportModal
          report={auditReport}
          scopeLabel={scopeLabel}
          onClose={() => setAuditReport(null)}
          onDownload={downloadAudit}
        />
      )}
    </>
  );
};

export default MarketingCouponRedemptionsQuickLaunch;
