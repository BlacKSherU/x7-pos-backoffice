import React, { useMemo, useState } from 'react';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import type { MarketingSegment } from './marketing-segments-types';
import type { SegmentEvaluation } from './marketing-segments-rules';
import { archiveMarketingSegments } from './marketing-segments-api';
import {
  INACTIVE_REASON_LABELS,
  buildSegmentMembersCsv,
  downloadCsv,
  findInactiveSegments,
  segmentMembersCsvFilename,
} from './marketing-segments-quick-actions';
import { MarketingQuickLaunchBar, QUICK_LAUNCH_BUTTON_CLASS } from './MarketingScreenChrome';

export interface MarketingSegmentsQuickLaunchProps {
  /** Segmentos sobre los que actúan las acciones: los que pasan la búsqueda y los chips del header. */
  segments: readonly MarketingSegment[];
  /** Segmentos totales (para indicar el alcance). */
  totalSegments: number;
  /** Hay filtros activos: las acciones solo tocan los segmentos filtrados. */
  filtered: boolean;
  /** Evaluación (reglas activas y miembros) de cada segmento activo. */
  evaluations: ReadonlyMap<number, SegmentEvaluation>;
  /** Los miembros están calculados (reglas y clientes cargados sin error). */
  membersReady: boolean;
  /** Bloquea las acciones (p. ej. mientras se cargan los segmentos). */
  disabled?: boolean;
  /**
   * RECALCULATE ALL SEGMENTS: la vista recarga reglas y clientes, recalcula los miembros de todos
   * los segmentos activos y devuelve el aviso a mostrar (lanza si la recarga falla).
   */
  onRecalculate: () => Promise<string>;
  /** Tras archivar: recarga el header y el grid desde el back-end. */
  onArchived: () => void;
  onNotify: (message: string, type: 'success' | 'error') => void;
}

type QuickAction = 'recalculate' | 'archive';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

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
 * Quick Launch de Marketing Segments (Historia 27): barra sticky justo encima del footer
 * MarketingNavHub (MarketingQuickLaunchBar) con:
 * - RECALCULATE ALL SEGMENTS: recarga reglas y clientes y recalcula los miembros de todos los
 *   segmentos activos; avisa de los miembros por segmento y la cobertura total (el header se
 *   actualiza con el resultado).
 * - EXPORT SEGMENT MEMBERS CSV: segment-members-<fecha>.csv con una línea por (segmento, cliente)
 *   de los segmentos filtrados.
 * - ARCHIVE INACTIVE: tras confirmar en un modal con la lista, DELETE (baja lógica) de los
 *   segmentos filtrados sin reglas activas o cuyas reglas no cumple ningún cliente.
 */
export const MarketingSegmentsQuickLaunch: React.FC<MarketingSegmentsQuickLaunchProps> = ({
  segments,
  totalSegments,
  filtered,
  evaluations,
  membersReady,
  disabled = false,
  onRecalculate,
  onArchived,
  onNotify,
}) => {
  const [busy, setBusy] = useState<QuickAction | null>(null);
  const [confirmingArchive, setConfirmingArchive] = useState(false);
  const inactive = useMemo(
    () => findInactiveSegments(segments, evaluations, membersReady),
    [segments, evaluations, membersReady],
  );
  const memberRows = useMemo(
    () => segments.reduce((sum, segment) => sum + (evaluations.get(segment.id)?.members.length ?? 0), 0),
    [segments, evaluations],
  );
  const locked = disabled || busy !== null;

  const recalculate = async () => {
    if (locked) return;
    setBusy('recalculate');
    try {
      onNotify(await onRecalculate(), 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'The segments could not be recalculated.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const exportCsv = () => {
    if (locked || !membersReady || memberRows === 0) return;
    try {
      const { csv, rows } = buildSegmentMembersCsv(segments, evaluations);
      const filename = downloadCsv(csv, segmentMembersCsvFilename());
      onNotify(`Exported ${plural(rows, 'segment member row', 'segment member rows')} to ${filename}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'The segment members could not be exported.', 'error');
    }
  };

  const archive = async () => {
    if (busy !== null || inactive.length === 0) return;
    setBusy('archive');
    try {
      const result = await archiveMarketingSegments(inactive.map((item) => item.segment));
      const total = result.succeeded.length + result.failed.length;
      const firstError = result.failed[0]?.message ?? '';
      if (result.failed.length === 0) {
        onNotify(`${plural(total, 'inactive segment', 'inactive segments')} archived.`, 'success');
      } else if (result.succeeded.length === 0) {
        onNotify(`No inactive segment could be archived: ${firstError}`, 'error');
      } else {
        onNotify(
          `${result.succeeded.length} of ${plural(total, 'inactive segment', 'inactive segments')} archived; ${result.failed.length} failed: ${firstError}`,
          'error',
        );
      }
      if (result.succeeded.length > 0) onArchived();
    } finally {
      setBusy(null);
      setConfirmingArchive(false);
    }
  };

  const scope = filtered ? `${segments.length} of ${totalSegments} segments (filtered)` : `all ${totalSegments} segments`;
  const membersText = membersReady ? `${memberRows} member rows` : 'members pending';

  return (
    <>
      <MarketingQuickLaunchBar
        label="Marketing Segments quick launch"
        testId="marketing-segments-quick-launch"
        description={`Acting on ${scope} · ${membersText} · ${inactive.length} inactive`}
        descriptionTestId="segments-quick-launch-scope"
      >
        <QuickLaunchButton
          label="RECALCULATE ALL SEGMENTS"
          icon="sync"
          title="Reload the rules and customers and recalculate the members of every active segment"
          busy={busy === 'recalculate'}
          disabled={locked}
          onClick={() => void recalculate()}
        />
        <QuickLaunchButton
          label="EXPORT SEGMENT MEMBERS CSV"
          icon="download"
          title="Download one row per segment member (segment_id, segment_name, segment_type, customer_id, customer_name, customer_email)"
          busy={false}
          disabled={locked || !membersReady || memberRows === 0}
          onClick={exportCsv}
        />
        <QuickLaunchButton
          label="ARCHIVE INACTIVE"
          icon="archive"
          title="Archive the segments without active rules or whose rules match no customer"
          busy={busy === 'archive'}
          disabled={locked || inactive.length === 0}
          onClick={() => setConfirmingArchive(true)}
        />
      </MarketingQuickLaunchBar>

      {confirmingArchive && (
        <AppModal
          title="Archive inactive segments"
          subtitle="MARKETING SEGMENTS"
          onClose={() => setConfirmingArchive(false)}
          closeDisabled={busy === 'archive'}
          size="md"
        >
          <div className="p-6 space-y-4 font-poppins">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-red-600 text-[28px]" aria-hidden="true">
                archive
              </span>
              <div className="space-y-2 text-sm text-[#1d1c17] min-w-0">
                <p>
                  Archive <strong>{plural(inactive.length, 'inactive segment', 'inactive segments')}</strong>?
                </p>
                <p className="text-[12.5px] text-[#5f5e5e]" data-testid="archive-criteria">
                  A segment is inactive when it has <strong>no active rules</strong>, or when its rules{' '}
                  <strong>match 0 customers</strong>
                  {membersReady ? '' : ' (not checked now: the customer list is unavailable)'}. Segments whose rules cannot
                  be evaluated are kept. Each one is logically deleted: it leaves the list and the metrics.
                  {filtered ? ' Only the segments matching the current filters are considered.' : ''}
                </p>
              </div>
            </div>
            <ul
              className="max-h-48 overflow-y-auto divide-y divide-[#f0ebe3] border border-[#e8e2d8] rounded text-xs"
              aria-label="Inactive segments to archive"
            >
              {inactive.map(({ segment, reason }) => (
                <li key={segment.id} className="px-3 py-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <span className="min-w-0 truncate font-semibold text-[#1d1c17]" title={segment.name}>
                    #{segment.id} {segment.name}
                  </span>
                  <span className="text-[#8c857b]">{INACTIVE_REASON_LABELS[reason]}</span>
                </li>
              ))}
            </ul>
            <ModalFormFooter
              onCancel={() => setConfirmingArchive(false)}
              submitType="button"
              onSubmit={() => void archive()}
              isSubmitting={busy === 'archive'}
              submitLabel={busy === 'archive' ? 'Archiving…' : 'CONFIRM ARCHIVE'}
              destructive
            />
          </div>
        </AppModal>
      )}
    </>
  );
};

export default MarketingSegmentsQuickLaunch;
