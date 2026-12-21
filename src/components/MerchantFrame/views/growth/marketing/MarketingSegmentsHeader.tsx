import React, { useMemo } from 'react';
import type { MarketingSegment, MarketingSegmentType } from './marketing-segments-types';
import { MARKETING_SEGMENT_TYPES } from './marketing-segments-types';
import type { CustomerCoverage } from './marketing-segments-rules';
import {
  computeSegmentMetrics,
  formatCoverage,
  formatRate,
  hasSegmentFilters,
} from './marketing-segments-metrics';
import { SEGMENT_TYPE_META } from './marketing-segments-format';
import { MarketingBackToHubButton, MarketingBreadcrumb } from './MarketingScreenChrome';

export interface MarketingSegmentsHeaderProps {
  /** Todos los segmentos del merchant (todas las páginas): las métricas no siguen los filtros. */
  segments: readonly MarketingSegment[];
  loading: boolean;
  error?: string | null;
  /** Cobertura de clientes (null mientras no se puede calcular). */
  coverage: CustomerCoverage | null;
  coverageLoading: boolean;
  coverageError?: string | null;
  /** Búsqueda por nombre o ID (filtra el grid). */
  search: string;
  onSearchChange: (value: string) => void;
  /** Tipo elegido en los chips ('' = todos; filtra el grid). */
  typeFilter: MarketingSegmentType | '';
  onTypeFilterChange: (type: MarketingSegmentType | '') => void;
  /** Segmentos que pasan los filtros (los que muestra el grid). */
  matchingCount: number;
  onClearFilters: () => void;
  onBackToHub: () => void;
  onCreateSegment: () => void;
  onRefresh?: () => void;
}

type KpiAccent = 'red' | 'sky' | 'amber' | 'emerald';

const KPI_BORDER: Record<KpiAccent, string> = {
  red: 'border-[#ae001a]',
  sky: 'border-sky-500',
  amber: 'border-amber-500',
  emerald: 'border-emerald-500',
};

const KpiCard: React.FC<{
  id: string;
  title: string;
  value: string;
  subtitle: string;
  icon: string;
  accent: KpiAccent;
  loading: boolean;
  /** Valores largos (la cobertura): fuente menor y salto de línea en vez de recorte. */
  wrap?: boolean;
}> = ({ id, title, value, subtitle, icon, accent, loading, wrap = false }) => (
  <div
    data-testid={`segments-kpi-${id}`}
    className={`bg-[#222222] text-white rounded-lg border-t-4 ${KPI_BORDER[accent]} p-3.5 flex flex-col justify-between gap-2 min-w-0 min-h-[104px] font-poppins`}
  >
    <div className="flex items-center justify-between gap-2 min-w-0">
      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 leading-tight font-poppins">{title}</span>
      <span className="material-symbols-outlined text-[18px] text-zinc-400 shrink-0" aria-hidden="true">
        {icon}
      </span>
    </div>
    <div
      data-testid={`segments-kpi-${id}-value`}
      className={`font-extrabold leading-tight tabular-nums font-poppins ${
        wrap ? 'text-sm xl:text-base break-words' : 'text-lg xl:text-xl truncate'
      }`}
      title={value}
    >
      {loading ? '…' : value}
    </div>
    <div className="text-[10.5px] text-zinc-400 leading-snug font-poppins">{loading ? 'Loading…' : subtitle}</div>
  </div>
);

const chipClass = (active: boolean) =>
  `inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-semibold tracking-wide transition-colors duration-200 cursor-pointer font-poppins ${
    active
      ? 'bg-[#ae001a] border-[#ae001a] text-white shadow-xs'
      : 'bg-white border-[#e8e2d8] text-[#1d1c17] hover:border-[#ae001a] hover:text-[#ae001a]'
  }`;

const countClass = (active: boolean) =>
  `px-1.5 rounded-full text-[10px] font-bold tabular-nums ${active ? 'bg-white/20' : 'bg-[#f1ece4] text-[#5f5e5e]'}`;

/**
 * Header de Marketing Segments (Historia 25): título MARKETING SEGMENTS CONFIGURATION HUB, KPIs de
 * segmentación (segmentos activos, reparto AUTOMATIC / MANUAL en conteo y % y cobertura de
 * clientes "X of Y customers (Z%)"), botón + CREATE SEGMENT, búsqueda por nombre o ID y chips de
 * tipo. La búsqueda y los chips filtran el grid; las métricas miden todos los segmentos.
 */
export const MarketingSegmentsHeader: React.FC<MarketingSegmentsHeaderProps> = ({
  segments,
  loading,
  error,
  coverage,
  coverageLoading,
  coverageError,
  search,
  onSearchChange,
  typeFilter,
  onTypeFilterChange,
  matchingCount,
  onClearFilters,
  onBackToHub,
  onCreateSegment,
  onRefresh,
}) => {
  const metrics = useMemo(() => computeSegmentMetrics(segments), [segments]);
  const hasFilters = hasSegmentFilters({ search, type: typeFilter });
  const counts: Record<MarketingSegmentType, number> = { automatic: metrics.automatic, manual: metrics.manual };

  const coverageValue = coverageError ? 'Unavailable' : coverage ? formatCoverage(coverage) : '—';
  const coverageSubtitle = coverageError
    ? coverageError
    : coverage && coverage.total === 0
      ? 'No customers registered yet'
      : 'Customers matching the active rules of at least one active segment';

  return (
    <header
      data-testid="marketing-segments-header"
      className="bg-white border border-[#e8e2d8] rounded-xl shadow-sm overflow-hidden font-poppins w-full min-w-0"
    >
      <div className="px-5 sm:px-6 pt-5 pb-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <MarketingBackToHubButton onClick={onBackToHub} />
          <MarketingBreadcrumb icon="pie_chart" screen="Segments" />
          <h1 className="mt-1 text-xl md:text-2xl font-black text-[#1d1c17] tracking-tight leading-tight break-words font-poppins">
            MARKETING SEGMENTS CONFIGURATION HUB
          </h1>
          <p className="mt-1 text-sm text-[#5f5e5e] max-w-3xl leading-relaxed font-poppins">
            Customer segmentation groups for targeted campaigns. Each segment's active rules are evaluated against your
            customer list to measure its audience; open a segment to manage its rules.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#d5cfc4] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] hover:text-[#ae001a] hover:border-[#ae001a] transition-colors cursor-pointer font-poppins"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                refresh
              </span>
              Refresh
            </button>
          )}
          <button
            type="button"
            onClick={onCreateSegment}
            data-testid="create-segment-button"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ae001a] hover:bg-[#930015] text-white text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer font-poppins"
          >
            + CREATE SEGMENT
          </button>
        </div>
      </div>

      <section
        aria-label="Segmentation KPIs"
        className="px-5 sm:px-6 pb-5 grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-3 w-full min-w-0"
      >
        <KpiCard
          id="active"
          title="Active segments"
          value={String(metrics.active)}
          subtitle={`${metrics.automatic} automatic · ${metrics.manual} manual`}
          icon="pie_chart"
          accent="red"
          loading={loading}
        />
        <KpiCard
          id="automatic"
          title="Automatic"
          value={`${metrics.automatic} · ${formatRate(metrics.automaticRate)}`}
          subtitle="Rule-driven segments of the active total"
          icon={SEGMENT_TYPE_META.automatic.icon}
          accent="sky"
          loading={loading}
        />
        <KpiCard
          id="manual"
          title="Manual"
          value={`${metrics.manual} · ${formatRate(metrics.manualRate)}`}
          subtitle="Curated segments of the active total"
          icon={SEGMENT_TYPE_META.manual.icon}
          accent="amber"
          loading={loading}
        />
        <KpiCard
          id="coverage"
          title="Customer coverage"
          value={coverageValue}
          subtitle={coverageSubtitle}
          icon="groups"
          accent="emerald"
          loading={loading || coverageLoading}
          wrap
        />
      </section>

      <div className="px-5 sm:px-6 py-3 border-t border-[#f0ebe3] bg-[#faf8f5] flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by segment type">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#76736a] mr-1 font-poppins">Types</span>
          <button
            type="button"
            onClick={() => onTypeFilterChange('')}
            aria-pressed={typeFilter === ''}
            data-testid="segments-type-all"
            className={chipClass(typeFilter === '')}
          >
            ALL
            <span className={countClass(typeFilter === '')}>{loading ? '…' : metrics.active}</span>
          </button>
          {MARKETING_SEGMENT_TYPES.map((type) => {
            const active = typeFilter === type;
            const meta = SEGMENT_TYPE_META[type];
            return (
              <button
                key={type}
                type="button"
                onClick={() => onTypeFilterChange(active ? '' : type)}
                aria-pressed={active}
                data-testid={`segments-type-${type}`}
                className={chipClass(active)}
              >
                <span className={`h-2 w-2 rounded-full ${active ? 'bg-white' : meta.dot}`} aria-hidden="true" />
                {meta.label}
                <span className={countClass(active)} data-testid={`segments-type-${type}-count`}>
                  {loading ? '…' : counts[type]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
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
              placeholder="Search by segment name or ID (e.g. VIP, 12)"
              aria-label="Search segments by name or ID"
              className="w-full h-10 pl-10 pr-3 rounded-lg border border-[#d5cfc4] bg-white text-sm text-[#1d1c17] placeholder:text-[#8c857b] outline-none focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]/30 font-poppins"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <p className="text-[11px] text-[#5f5e5e] font-poppins" aria-live="polite" data-testid="segments-filter-summary">
              {error
                ? error
                : loading
                  ? 'Loading segments…'
                  : hasFilters
                    ? `${matchingCount} of ${metrics.active} segments match`
                    : `${metrics.active} active ${metrics.active === 1 ? 'segment' : 'segments'}`}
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
      </div>
    </header>
  );
};

export default MarketingSegmentsHeader;
