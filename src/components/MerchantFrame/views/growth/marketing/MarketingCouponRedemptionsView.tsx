import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { customerDetailsPath } from '@/modules/core/business-partners/lib/customer-details-link';
import { listAllMarketingCouponRedemptions } from './marketing-coupon-redemptions-api';
import type { MarketingCouponRedemption } from './marketing-coupon-redemptions-types';
import {
  filterRedemptionRows,
  hasRedemptionFilters,
  repeatedOrderCounts,
  type RedemptionSearchField,
} from './marketing-coupon-redemptions-metrics';
import { ORDER_DETAILS_PARAM, readOrderDetailsParam } from './marketing-coupon-redemptions-format';
import { MarketingCouponRedemptionsHeader } from './MarketingCouponRedemptionsHeader';
import { MarketingCouponRedemptionsGrid } from './MarketingCouponRedemptionsGrid';
import { MarketingCouponRedemptionsQuickLaunch } from './MarketingCouponRedemptionsQuickLaunch';
import { MarketingCouponRedemptionOrderDrawer } from './MarketingCouponRedemptionOrderDrawer';
import { MARKETING_HUB_ID } from './marketing-navigation';

export interface MarketingCouponRedemptionsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

const PAGE_SIZE = 10;

/**
 * Workspace de Marketing Coupon Redemptions (/app/marketing-system/marketing-coupon-redemption).
 * Carga TODO el libro de redenciones del merchant (todas las páginas de
 * GET /marketing-coupon-redemptions) para que el header mida el pasivo promocional completo; la
 * búsqueda del header filtra el grid en cliente (paginado de 10 en 10). El Order ID del grid abre
 * el detalle de la orden POS en un drawer (deep link ?orderId=<id>, compartible y con historial)
 * y el Customer ID la ficha del cliente en Customers (/customers?customerId=<id>). Debajo, el
 * Quick Launch (RECONCILE WITH ORDERS, EXPORT REDEMPTIONS CSV, AUDIT REPORT) actúa sobre las
 * redenciones filtradas. La barra inferior MarketingNavHub, con COUPON REDEMPTIONS activa, la
 * monta MerchantFrame: el Quick Launch queda fijo justo encima.
 */
export const MarketingCouponRedemptionsView: React.FC<MarketingCouponRedemptionsViewProps> = ({ onNavigate }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Datos (todo el libro de redenciones)
  const [rows, setRows] = useState<MarketingCouponRedemption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestSeq = useRef(0);

  // Búsqueda del header y página del grid
  const [search, setSearch] = useState('');
  const [searchField, setSearchField] = useState<RedemptionSearchField>('any');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    listAllMarketingCouponRedemptions()
      .then((data) => {
        if (seq === requestSeq.current) setRows(data);
      })
      .catch((err: unknown) => {
        if (seq !== requestSeq.current) return;
        setError(err instanceof Error ? err.message : 'Failed to load the coupon redemptions.');
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }, [reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const filteredRows = useMemo(
    () => filterRedemptionRows(rows, { search, field: searchField }),
    [rows, search, searchField],
  );
  const repeatedOrders = useMemo(() => repeatedOrderCounts(rows), [rows]);
  const hasFilters = hasRedemptionFilters({ search });
  // Si una recarga o un filtro deja menos páginas, se muestra la última que exista.
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // Detalle de orden abierto por la URL (?orderId=42): el enlace se puede compartir o recargar,
  // y Atrás del navegador cierra el drawer.
  const openOrderId = readOrderDetailsParam(searchParams);
  const openOrderRedemptions = useMemo(
    () => (openOrderId === null ? [] : rows.filter((row) => row.order_id === openOrderId)),
    [rows, openOrderId],
  );

  const openOrder = useCallback(
    (orderId: number) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set(ORDER_DETAILS_PARAM, String(orderId));
        return next;
      });
    },
    [setSearchParams],
  );

  const closeOrder = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete(ORDER_DETAILS_PARAM);
      return next;
    });
  }, [setSearchParams]);

  const openCustomer = useCallback((customerId: number) => navigate(customerDetailsPath(customerId)), [navigate]);

  const changeSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const changeSearchField = (field: RedemptionSearchField) => {
    setSearchField(field);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch('');
    setSearchField('any');
    setPage(1);
  };

  return (
    <div
      className="w-full min-w-0 flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="marketing-coupon-redemptions-view"
    >
      <MarketingCouponRedemptionsHeader
        rows={rows}
        loading={loading}
        error={error}
        search={search}
        onSearchChange={changeSearch}
        searchField={searchField}
        onSearchFieldChange={changeSearchField}
        matchingRows={filteredRows}
        onClearFilters={clearFilters}
        onBackToHub={() => onNavigate?.(MARKETING_HUB_ID)}
        onRefresh={reload}
      />

      <MarketingCouponRedemptionsGrid
        rows={pageRows}
        loading={loading}
        error={error}
        onRetry={reload}
        page={currentPage}
        pageSize={PAGE_SIZE}
        total={filteredRows.length}
        onPageChange={setPage}
        hasActiveFilters={hasFilters}
        onClearFilters={clearFilters}
        onOpenOrder={openOrder}
        onOpenCustomer={openCustomer}
        repeatedOrders={repeatedOrders}
      />

      <MarketingCouponRedemptionsQuickLaunch
        rows={filteredRows}
        allRows={rows}
        filtered={hasFilters}
        disabled={loading || Boolean(error)}
        onNotify={showToast}
        onOpenOrder={openOrder}
      />

      {openOrderId !== null && (
        <MarketingCouponRedemptionOrderDrawer
          key={openOrderId}
          orderId={openOrderId}
          redemptions={openOrderRedemptions}
          onClose={closeOrder}
          onOpenCustomer={openCustomer}
        />
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default MarketingCouponRedemptionsView;
