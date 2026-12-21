import React, { useMemo } from 'react';
import type { MarketingCouponRedemption } from './marketing-coupon-redemptions-types';
import {
  REDEMPTION_SEARCH_FIELDS,
  computeRedemptionMetrics,
  hasRedemptionFilters,
  isActiveRedemption,
  type RedemptionSearchField,
} from './marketing-coupon-redemptions-metrics';
import { formatCents, plural, sumCents } from './marketing-coupon-redemptions-format';
import { MarketingBackToHubButton, MarketingBreadcrumb } from './MarketingScreenChrome';

export interface MarketingCouponRedemptionsHeaderProps {
  /** Todo el libro de redenciones (todas las páginas): las métricas no siguen los filtros. */
  rows: readonly MarketingCouponRedemption[];
  loading: boolean;
  error?: string | null;
  /** Búsqueda por coupon ID o customer ID (también código de cupón o nombre/email del cliente). */
  search: string;
  onSearchChange: (value: string) => void;
  /** Dónde busca el texto: ANY, COUPON o CUSTOMER. */
  searchField: RedemptionSearchField;
  onSearchFieldChange: (field: RedemptionSearchField) => void;
  /** Redenciones que pasan el filtro (las que muestra el grid). */
  matchingRows: readonly MarketingCouponRedemption[];
  onClearFilters: () => void;
  onBackToHub: () => void;
  onRefresh?: () => void;
}

type KpiAccent = 'red' | 'emerald' | 'amber' | 'zinc';

const KPI_BORDER: Record<KpiAccent, string> = {
  red: 'border-[#ae001a]',
  emerald: 'border-emerald-500',
  amber: 'border-amber-500',
  zinc: 'border-zinc-500',
};

const KpiCard: React.FC<{
  id: string;
  title: string;
  value: string;
  subtitle: string;
  icon: string;
  accent: KpiAccent;
  loading: boolean;
}> = ({ id, title, value, subtitle, icon, accent, loading }) => (
  <div
    data-testid={`redemptions-kpi-${id}`}
    className={`bg-[#222222] text-white rounded-lg border-t-4 ${KPI_BORDER[accent]} p-3.5 flex flex-col justify-between gap-2 min-w-0 min-h-[104px] font-poppins`}
  >
    <div className="flex items-center justify-between gap-2 min-w-0">
      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 leading-tight font-poppins">{title}</span>
      <span className="material-symbols-outlined text-[18px] text-zinc-400 shrink-0" aria-hidden="true">
        {icon}
      </span>
    </div>
    <div
      data-testid={`redemptions-kpi-${id}-value`}
      className="text-lg xl:text-xl font-extrabold leading-tight truncate tabular-nums font-poppins"
      title={value}
    >
      {loading ? '…' : value}
    </div>
    <div className="text-[10.5px] text-zinc-400 leading-snug font-poppins">{loading ? 'Loading…' : subtitle}</div>
  </div>
);

const segmentClass = (active: boolean) =>
  `px-3 h-8 text-[11px] font-bold tracking-wider transition-colors duration-200 cursor-pointer font-poppins ${
    active ? 'bg-[#ae001a] text-white' : 'bg-white text-[#5f5e5e] hover:text-[#ae001a]'
  }`;

const SEARCH_PLACEHOLDER: Record<RedemptionSearchField, string> = {
  any: 'Search by coupon ID or customer ID (e.g. 5, 42, SUMMER)',
  coupon: 'Coupon ID or code (e.g. 5, SUMMER2026)',
  customer: 'Customer ID, name or email (e.g. 42, Ana)',
};

/**
 * Header de Coupon Redemptions (Historia 24): título COUPON REDEMPTIONS RECONCILIATION HUB y KPIs
 * de pasivo promocional calculados sobre TODO el libro de redenciones: total de redenciones,
 * SUM(discount_applied) de los registros activos (sumado en centavos, formato moneda con 2
 * decimales), registros activos y descuento medio. Debajo, la búsqueda por coupon ID o customer
 * ID (también por código de cupón o nombre/email del cliente) que filtra el grid; la línea de
 * resumen indica cuántas redenciones y cuánto descuento quedan en el filtro.
 */
export const MarketingCouponRedemptionsHeader: React.FC<MarketingCouponRedemptionsHeaderProps> = ({
  rows,
  loading,
  error,
  search,
  onSearchChange,
  searchField,
  onSearchFieldChange,
  matchingRows,
  onClearFilters,
  onBackToHub,
  onRefresh,
}) => {
  const metrics = useMemo(() => computeRedemptionMetrics(rows), [rows]);
  const matchingDiscountCents = useMemo(
    () => sumCents(matchingRows.filter(isActiveRedemption).map((row) => row.discount_applied)),
    [matchingRows],
  );
  const hasFilters = hasRedemptionFilters({ search });

  return (
    <header
      data-testid="marketing-coupon-redemptions-header"
      className="bg-white border border-[#e8e2d8] rounded-xl shadow-sm overflow-hidden font-poppins w-full min-w-0"
    >
      <div className="px-5 sm:px-6 pt-5 pb-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <MarketingBackToHubButton onClick={onBackToHub} />
          <MarketingBreadcrumb icon="redeem" screen="Coupon Redemptions" />
          <h1 className="mt-1 text-xl md:text-2xl font-black text-[#1d1c17] tracking-tight leading-tight break-words font-poppins">
            COUPON REDEMPTIONS RECONCILIATION HUB
          </h1>
          <p className="mt-1 text-sm text-[#5f5e5e] max-w-3xl leading-relaxed font-poppins">
            Every coupon redeemed on a POS order and the discount it applied. Totals measure the promotional discount
            liability across all active redemption records; search by coupon or customer to audit them against sales.
          </p>
        </div>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="self-start shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#d5cfc4] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] hover:text-[#ae001a] hover:border-[#ae001a] transition-colors cursor-pointer font-poppins"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            Refresh metrics
          </button>
        )}
      </div>

      <section
        aria-label="Coupon redemption liability KPIs"
        className="px-5 sm:px-6 pb-5 grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-3 w-full min-w-0"
      >
        <KpiCard
          id="total"
          title="Total redemptions"
          value={String(metrics.totalRedemptions)}
          subtitle={`${plural(metrics.distinctCoupons, 'coupon', 'coupons')} · ${plural(metrics.distinctCustomers, 'customer', 'customers')}`}
          icon="redeem"
          accent="red"
          loading={loading}
        />
        <KpiCard
          id="discount"
          title="Total discount applied"
          value={formatCents(metrics.totalDiscountCents)}
          subtitle={`SUM over ${plural(metrics.activeRecords, 'active record', 'active records')}`}
          icon="payments"
          accent="emerald"
          loading={loading}
        />
        <KpiCard
          id="active"
          title="Active redemption records"
          value={String(metrics.activeRecords)}
          subtitle={
            metrics.deletedRecords > 0
              ? `${metrics.deletedRecords} deleted not counted`
              : `${plural(metrics.distinctOrders, 'order', 'orders')} · deleted records excluded`
          }
          icon="verified"
          accent="amber"
          loading={loading}
        />
        <KpiCard
          id="average"
          title="Average discount"
          value={metrics.averageDiscountCents === null ? '—' : formatCents(metrics.averageDiscountCents)}
          subtitle={
            metrics.largestDiscountCents === null
              ? 'No active redemptions yet'
              : `Per redemption · largest ${formatCents(metrics.largestDiscountCents)}`
          }
          icon="calculate"
          accent="zinc"
          loading={loading}
        />
      </section>

      <div className="px-5 sm:px-6 py-3 border-t border-[#f0ebe3] bg-[#faf8f5] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:flex-1 min-w-0">
          <div
            role="group"
            aria-label="Search in"
            className="inline-flex shrink-0 rounded-lg border border-[#d5cfc4] overflow-hidden divide-x divide-[#d5cfc4]"
          >
            {REDEMPTION_SEARCH_FIELDS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={searchField === option.value}
                data-testid={`redemptions-search-field-${option.value}`}
                onClick={() => onSearchFieldChange(option.value)}
                className={segmentClass(searchField === option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-0 sm:max-w-md basis-56">
            <span
              className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#8c857b] text-[20px]"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={SEARCH_PLACEHOLDER[searchField]}
              aria-label="Search redemptions by coupon ID or customer ID"
              className="w-full h-10 pl-10 pr-3 rounded-lg border border-[#d5cfc4] bg-white text-sm text-[#1d1c17] placeholder:text-[#8c857b] outline-none focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]/30 font-poppins"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <p
            className="text-[11px] text-[#5f5e5e] font-poppins min-w-0 break-words"
            aria-live="polite"
            data-testid="redemptions-filter-summary"
          >
            {error
              ? error
              : loading
                ? 'Loading redemptions…'
                : hasFilters
                  ? `${matchingRows.length} of ${metrics.totalRedemptions} redemptions match · ${formatCents(matchingDiscountCents)} discount`
                  : `${plural(metrics.totalRedemptions, 'redemption', 'redemptions')} · ${formatCents(metrics.totalDiscountCents)} in active discounts`}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="h-8 px-3 rounded-lg border border-red-200 text-xs font-semibold text-[#ae001a] hover:bg-red-50 transition-colors cursor-pointer font-poppins"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export default MarketingCouponRedemptionsHeader;
