// Reglas y exportación de las acciones del Quick Launch de Marketing Segments (Historia 27).
import type { MarketingSegment } from './marketing-segments-types';
import type { CustomerCoverage, SegmentEvaluation } from './marketing-segments-rules';

/** Motivo por el que un segmento activo se considera inactivo (candidato a ARCHIVE INACTIVE). */
export type InactiveReason = 'no-rules' | 'no-members';

export const INACTIVE_REASON_LABELS: Record<InactiveReason, string> = {
  'no-rules': 'No active rules',
  'no-members': 'Rules match 0 customers',
};

/**
 * Criterio de ARCHIVE INACTIVE: un segmento ACTIVO es inactivo si
 * - no tiene reglas activas (no define ninguna audiencia), o
 * - sus reglas evaluables no las cumple ningún cliente (0 miembros).
 * Un segmento cuyas reglas no se pueden evaluar (campos desconocidos) NO se archiva: el motor no
 * puede afirmar que esté vacío. Si la lista de clientes no está disponible (`membersKnown` false),
 * solo cuenta el primer criterio.
 */
export function inactiveReason(
  segment: MarketingSegment,
  evaluation: SegmentEvaluation | undefined,
  membersKnown: boolean,
): InactiveReason | null {
  if (segment.status !== 'active' || !evaluation) return null;
  if (evaluation.activeRules.length === 0) return 'no-rules';
  if (!membersKnown || evaluation.evaluatedRules.length === 0) return null;
  return evaluation.members.length === 0 ? 'no-members' : null;
}

export interface InactiveSegment {
  segment: MarketingSegment;
  reason: InactiveReason;
}

export function findInactiveSegments(
  segments: readonly MarketingSegment[],
  evaluations: ReadonlyMap<number, SegmentEvaluation>,
  membersKnown: boolean,
): InactiveSegment[] {
  const result: InactiveSegment[] = [];
  for (const segment of segments) {
    const reason = inactiveReason(segment, evaluations.get(segment.id), membersKnown);
    if (reason) result.push({ segment, reason });
  }
  return result;
}

/** Resumen de RECALCULATE ALL SEGMENTS para el aviso: miembros por segmento y cobertura total. */
export function recalculationSummary(
  segments: readonly MarketingSegment[],
  evaluations: ReadonlyMap<number, SegmentEvaluation>,
  coverage: CustomerCoverage,
): string {
  const active = segments.filter((segment) => evaluations.has(segment.id));
  const rate = coverage.rate === null ? '—' : `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(coverage.rate)}%`;
  const head = `Recalculated ${active.length} active ${active.length === 1 ? 'segment' : 'segments'}: ${coverage.covered} of ${coverage.total} customers covered (${rate}).`;
  if (active.length === 0) return head;
  const SHOWN = 4;
  const parts = active
    .slice(0, SHOWN)
    .map((segment) => `${segment.name}: ${evaluations.get(segment.id)?.members.length ?? 0}`);
  const more = active.length > SHOWN ? ` +${active.length - SHOWN} more` : '';
  return `${head} ${parts.join(' · ')}${more}`;
}

const CSV_HEADERS = ['segment_id', 'segment_name', 'segment_type', 'customer_id', 'customer_name', 'customer_email'];

/**
 * Celda CSV: comillas si hace falta (comas, comillas, saltos de línea) y un apóstrofo delante del
 * texto que empieza por = + - @ (evita que una hoja de cálculo lo ejecute como fórmula).
 */
function csvCell(value: string | number | null): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * CSV de miembros: una línea por (segmento, cliente miembro) de los segmentos dados, con las
 * columnas segment_id, segment_name, segment_type, customer_id, customer_name, customer_email.
 * Los segmentos sin miembros no aportan líneas.
 */
export function buildSegmentMembersCsv(
  segments: readonly MarketingSegment[],
  evaluations: ReadonlyMap<number, SegmentEvaluation>,
): { csv: string; rows: number } {
  const lines = [CSV_HEADERS.join(',')];
  for (const segment of segments) {
    for (const member of evaluations.get(segment.id)?.members ?? []) {
      lines.push(
        [segment.id, segment.name, segment.type, member.id, member.name, member.email].map(csvCell).join(','),
      );
    }
  }
  return { csv: `${lines.join('\r\n')}\r\n`, rows: lines.length - 1 };
}

/** segment-members-YYYY-MM-DD.csv (fecha local). */
export function segmentMembersCsvFilename(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `segment-members-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.csv`;
}

/** Descarga un CSV en el navegador (BOM UTF-8 para que Excel respete los acentos). Devuelve el nombre. */
export function downloadCsv(csv: string, filename: string): string {
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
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
