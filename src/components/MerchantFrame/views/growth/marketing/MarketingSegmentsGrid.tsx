import React from 'react';
import { TablePaginationFooter } from '@/shared/components/TableOptionsMenu';
import type { MarketingSegment, MarketingSegmentStatus, MarketingSegmentType } from './marketing-segments-types';
import type { SegmentEvaluation } from './marketing-segments-rules';
import {
  SEGMENT_STATUS_META,
  SEGMENT_TYPE_META,
  formatSegmentTimestamp,
  segmentTimestampParts,
} from './marketing-segments-format';

export interface MarketingSegmentsGridProps {
  /** Segmentos de la página visible (ya filtrados por el header). */
  rows: readonly MarketingSegment[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  page: number;
  pageSize: number;
  /** Segmentos que pasan los filtros (todas las páginas). */
  total: number;
  onPageChange: (page: number) => void;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  /** Abre el gestor de reglas del segmento (clic, Enter o Espacio en la fila). */
  onOpenSegment: (segment: MarketingSegment) => void;
  /** Evaluación de cada segmento (reglas y miembros) para la línea de resumen bajo el nombre. */
  evaluations?: ReadonlyMap<number, SegmentEvaluation>;
  /** La evaluación aún se está calculando (clientes o reglas cargando). */
  evaluationsLoading?: boolean;
}

const COLUMN_COUNT = 6;

const headerCell =
  'px-3 py-3 text-left text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e] font-poppins whitespace-nowrap';

/** Tag de tipo (AUTOMATIC / MANUAL): color, borde e icono propios de cada tipo. */
export const SegmentTypeTag: React.FC<{ type: MarketingSegmentType; testId?: string }> = ({ type, testId }) => {
  const meta = SEGMENT_TYPE_META[type];
  return (
    <span
      data-testid={testId}
      data-segment-type={type}
      title={meta.description}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider whitespace-nowrap font-poppins ${meta.tag}`}
    >
      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
        {meta.icon}
      </span>
      {meta.label}
    </span>
  );
};

/** Badge de estado (ACTIVE verde / DELETED gris). */
export const SegmentStatusBadge: React.FC<{ status: MarketingSegmentStatus; testId?: string }> = ({ status, testId }) => {
  const meta = SEGMENT_STATUS_META[status];
  return (
    <span
      data-testid={testId}
      data-segment-status={status}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider whitespace-nowrap font-poppins ${meta.badge}`}
    >
      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
        {meta.icon}
      </span>
      {meta.label}
    </span>
  );
};

const TimestampCell: React.FC<{ value: string | null; testId: string }> = ({ value, testId }) => {
  const parts = segmentTimestampParts(value);
  return (
    <td className="px-3 py-3 align-top whitespace-nowrap" data-testid={testId}>
      {value && parts ? (
        <time dateTime={value} title={formatSegmentTimestamp(value)} className="flex flex-col text-xs leading-tight text-[#1d1c17] tabular-nums">
          <span>{parts.date}</span>
          <span className="text-[11px] text-[#8c857b]">{parts.time}</span>
        </time>
      ) : (
        <span className="text-xs text-[#b5afa5]">{value ?? '—'}</span>
      )}
    </td>
  );
};

/** "3 rules · 12 members", con aviso si alguna regla no es evaluable. */
function evaluationSummary(evaluation: SegmentEvaluation | undefined, loading: boolean): string | null {
  if (!evaluation) return loading ? 'Evaluating rules…' : null;
  const rules = evaluation.activeRules.length;
  if (rules === 0) return 'No rules yet';
  const ruleText = `${rules} ${rules === 1 ? 'rule' : 'rules'}`;
  if (evaluation.state === 'not-evaluable') return `${ruleText} · not evaluable`;
  const members = evaluation.members.length;
  const memberText = loading ? 'counting members…' : `${members} ${members === 1 ? 'member' : 'members'}`;
  return `${ruleText} · ${memberText}${evaluation.state === 'partial' ? ' (partial)' : ''}`;
}

/**
 * Grid central de Marketing Segments (Historia 26): ID, Name, Type, Status, Created At y Updated At
 * (bindings id, merchant_id, name, type, status, created_at, updated_at). Tags AUTOMATIC / MANUAL
 * con estilos distintos (color + icono) y badges ACTIVE / DELETED. Cada fila es accesible por
 * teclado (Tab + Enter/Espacio) y, como el clic, abre el gestor de reglas del segmento.
 */
export const MarketingSegmentsGrid: React.FC<MarketingSegmentsGridProps> = ({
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
  onOpenSegment,
  evaluations,
  evaluationsLoading = false,
}) => {
  if (error) {
    return (
      <div
        className="border border-red-300 bg-red-50 rounded-xl p-8 text-center font-poppins"
        role="alert"
        data-testid="segments-grid-error"
      >
        <span className="material-symbols-outlined text-red-500 text-4xl" aria-hidden="true">
          error
        </span>
        <p className="mt-3 text-red-700 font-medium">{error}</p>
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

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTableRowElement>, segment: MarketingSegment) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpenSegment(segment);
    }
  };

  return (
    <div
      className="bg-white border border-[#e8e2d8] rounded-xl overflow-hidden shadow-sm font-poppins w-full min-w-0"
      data-testid="marketing-segments-grid"
    >
      <div className="px-4 py-3 bg-[#222222] flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="text-[11px] font-bold text-white uppercase tracking-widest font-poppins">Segment Definitions</span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-white/60 text-[10.5px] font-poppins">
          <span className="inline-flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              touch_app
            </span>
            Click a row to manage its rules
          </span>
          <span className="text-xs" aria-live="polite">
            {loading ? 'Loading…' : `${total} ${total === 1 ? 'segment' : 'segments'}`}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm" aria-label="Marketing segments">
          <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
            <tr>
              <th className={headerCell}>ID</th>
              <th className={headerCell}>Name</th>
              <th className={headerCell}>Type</th>
              <th className={headerCell}>Status</th>
              <th className={headerCell}>Created At</th>
              <th className={headerCell}>Updated At</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0ebe3]">
            {loading && rows.length === 0 ? (
              [1, 2, 3].map((i) => (
                <tr key={`skeleton-${i}`} data-testid="segments-skeleton-row">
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
                  <div className="flex flex-col items-center gap-3" data-testid="segments-empty-state">
                    <span className="material-symbols-outlined text-[#ae001a] text-5xl" aria-hidden="true">
                      {hasActiveFilters ? 'search_off' : 'pie_chart'}
                    </span>
                    <p className="text-sm text-[#5f5e5e] font-poppins">
                      {hasActiveFilters
                        ? 'No segments match the current search or type filter.'
                        : 'No marketing segments yet. Use + CREATE SEGMENT to define your first audience.'}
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
              rows.map((segment) => {
                const summary = evaluationSummary(evaluations?.get(segment.id), evaluationsLoading);
                const deleted = segment.status === 'deleted';
                return (
                  <tr
                    key={segment.id}
                    data-testid={`segment-row-${segment.id}`}
                    tabIndex={0}
                    onClick={() => onOpenSegment(segment)}
                    onKeyDown={(event) => handleKeyDown(event, segment)}
                    title="Open the segment rules manager"
                    className={`group cursor-pointer border-l-2 border-l-transparent hover:border-l-[#ae001a] hover:bg-[#f8f3eb] focus:outline-none focus-visible:border-l-[#ae001a] focus-visible:bg-[#f8f3eb] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ae001a]/40 transition-colors duration-150 ${
                      deleted ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="px-3 py-3 align-top">
                      <span className="font-mono text-[11px] text-[#5f5e5e] bg-[#f2ede5] px-1.5 py-0.5 rounded">#{segment.id}</span>
                    </td>
                    <td className="px-3 py-3 align-top min-w-[180px] max-w-[320px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="font-semibold text-[#1d1c17] truncate group-hover:text-[#ae001a] transition-colors"
                          title={segment.name}
                        >
                          {segment.name || 'Untitled segment'}
                        </span>
                        <span
                          className="material-symbols-outlined text-[16px] text-[#b5afa5] group-hover:text-[#ae001a] shrink-0"
                          aria-hidden="true"
                        >
                          chevron_right
                        </span>
                      </div>
                      {summary && (
                        <div className="text-[11px] text-[#8c857b] truncate" data-testid={`segment-${segment.id}-summary`} title={summary}>
                          {summary}
                        </div>
                      )}
                      <span className="sr-only">Press Enter to open the rules manager.</span>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <SegmentTypeTag type={segment.type} testId={`segment-${segment.id}-type`} />
                    </td>
                    <td className="px-3 py-3 align-top">
                      <SegmentStatusBadge status={segment.status} testId={`segment-${segment.id}-status`} />
                    </td>
                    <TimestampCell value={segment.created_at} testId={`segment-${segment.id}-created`} />
                    <TimestampCell value={segment.updated_at} testId={`segment-${segment.id}-updated`} />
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

export default MarketingSegmentsGrid;
