import type { MarketingSegment, MarketingSegmentType } from './marketing-segments-types';
import type { CustomerCoverage } from './marketing-segments-rules';

/**
 * Métricas de segmentación del header (Historia 25):
 * - active    = segmentos con status `active` (el listado del back-end ya excluye los `deleted`).
 * - automatic / manual = reparto de los activos por tipo; sus porcentajes son sobre `active`.
 * Un porcentaje con denominador 0 vale null (la UI muestra "—").
 */
export interface SegmentMetrics {
  active: number;
  automatic: number;
  manual: number;
  automaticRate: number | null;
  manualRate: number | null;
}

/** Porcentaje (0–100) o null si el denominador es 0. */
export const percentage = (part: number, whole: number): number | null => (whole > 0 ? (part / whole) * 100 : null);

export function computeSegmentMetrics(segments: readonly MarketingSegment[]): SegmentMetrics {
  let automatic = 0;
  let manual = 0;
  for (const segment of segments) {
    if (segment.status !== 'active') continue;
    if (segment.type === 'automatic') automatic += 1;
    else manual += 1;
  }
  const active = automatic + manual;
  return {
    active,
    automatic,
    manual,
    automaticRate: percentage(automatic, active),
    manualRate: percentage(manual, active),
  };
}

const RATE_FORMAT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

/** "66.7%", "100%"… o "—" sin base. */
export const formatRate = (rate: number | null): string => (rate === null ? '—' : `${RATE_FORMAT.format(rate)}%`);

/** "X of Y customers (Z%)" — cobertura de clientes del header. */
export function formatCoverage(coverage: CustomerCoverage): string {
  const noun = coverage.total === 1 ? 'customer' : 'customers';
  return `${coverage.covered} of ${coverage.total} ${noun} (${formatRate(coverage.rate)})`;
}

export interface SegmentFilters {
  /** Texto libre: ID del segmento (exacto, admite "#12") o parte del nombre. */
  search: string;
  /** Tipo elegido en los chips ('' = todos). */
  type: MarketingSegmentType | '';
}

export const hasSegmentFilters = (filters: SegmentFilters): boolean => Boolean(filters.search.trim() || filters.type);

/**
 * Filtro del grid (búsqueda por nombre o ID + chips de tipo). Un texto numérico busca también el
 * ID exacto ("12" no trae al 112, pero sí a un segmento llamado "Top 12"); el resto busca en el
 * nombre sin distinguir mayúsculas ni acentos.
 */
export function filterSegments(segments: readonly MarketingSegment[], filters: SegmentFilters): MarketingSegment[] {
  const fold = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const raw = filters.search.trim();
  const query = fold(raw);
  const idQuery = raw.replace(/^#/, '');
  const numeric = /^\d+$/.test(idQuery);
  return segments.filter((segment) => {
    if (filters.type && segment.type !== filters.type) return false;
    if (!query) return true;
    if (numeric && segment.id === Number(idQuery)) return true;
    return fold(segment.name).includes(query);
  });
}
