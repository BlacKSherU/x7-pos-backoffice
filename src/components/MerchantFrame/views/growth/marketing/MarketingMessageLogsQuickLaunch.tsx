import React, { useId, useMemo, useState } from 'react';
import { AppModal, ModalFormFooter } from '@/shared/components/AppModal';
import type { MarketingMessageLog } from './marketing-message-logs-types';
import { deleteMessageLogs, reindexMarketingMessageLogs } from './marketing-message-logs-api';
import {
  DEFAULT_MESSAGE_LOG_RETENTION,
  MESSAGE_LOG_RETENTION_OPTIONS,
  archivedMessageLogs,
  downloadComplianceCsv,
  retentionCutoff,
  type MessageLogRetentionDays,
} from './marketing-message-logs-quick-actions';
import { MESSAGE_LOG_CHANNEL_META, formatMessageLogTimestamp } from './marketing-message-logs-format';
import { MarketingQuickLaunchBar, QUICK_LAUNCH_BUTTON_CLASS } from './MarketingScreenChrome';

export interface MarketingMessageLogsQuickLaunchProps {
  /** Logs sobre los que actúan PURGE y EXPORT: los que pasan la búsqueda y los chips del header. */
  rows: readonly MarketingMessageLog[];
  /** Logs totales cargados (para indicar el alcance). */
  totalRows: number;
  /** Hay filtros activos: PURGE y EXPORT solo tocan los logs filtrados. */
  filtered: boolean;
  /** Bloquea las acciones (p. ej. mientras se cargan los logs). */
  disabled?: boolean;
  /** Tras PURGE: recarga header y grid desde el back-end. */
  onCompleted: () => void;
  /** Tras RE-INDEX: el índice local reconstruido (sin repetidos, ordenado por sent_at DESC). */
  onReindexed: (rows: MarketingMessageLog[]) => void;
  onNotify: (message: string, type: 'success' | 'error') => void;
}

/** Acciones asíncronas en curso (la exportación es síncrona). */
type QuickAction = 'purge' | 'reindex';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Logs que se listan en el modal de PURGE (el resto se resume con "and N more"). */
const PURGE_PREVIEW_LIMIT = 50;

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
 * Modal de PURGE ARCHIVED LOGS: periodo de retención (30/60/90/180/365 días, 90 por defecto) y
 * los logs enviados antes de la fecha límite que se darán de baja.
 */
const PurgeArchivedLogsModal: React.FC<{
  rows: readonly MarketingMessageLog[];
  filtered: boolean;
  submitting: boolean;
  onConfirm: (archived: MarketingMessageLog[], days: MessageLogRetentionDays) => void;
  onClose: () => void;
}> = ({ rows, filtered, submitting, onConfirm, onClose }) => {
  // La fecha de referencia se fija al abrir el modal: el conteo no cambia mientras se decide.
  const [now] = useState(() => new Date());
  const selectId = useId();
  const [days, setDays] = useState<MessageLogRetentionDays>(DEFAULT_MESSAGE_LOG_RETENTION);
  const archived = useMemo(() => archivedMessageLogs(rows, days, now), [rows, days, now]);
  const cutoff = retentionCutoff(days, now);

  return (
    <AppModal title="Purge archived logs" subtitle="MARKETING MESSAGE LOGS" onClose={onClose} closeDisabled={submitting} size="md">
      <div className="p-6 space-y-4 font-poppins">
        <div className="flex items-start gap-3">
          <span className="material-symbols-outlined text-red-600 text-[28px]" aria-hidden="true">
            auto_delete
          </span>
          <p className="text-[12.5px] text-[#5f5e5e] leading-relaxed">
            Logs sent before the retention period are archived. Purging logically deletes each one: it leaves the
            delivery log, the metrics and the exports (the record is kept as DELETED in the database).
            {filtered ? ' Only the logs matching the current filters are purged.' : ''}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={selectId} className="text-[11px] font-bold uppercase tracking-widest text-[#5f5e5e]">
            Retention period
          </label>
          <select
            id={selectId}
            value={days}
            onChange={(event) => setDays(Number(event.target.value) as MessageLogRetentionDays)}
            disabled={submitting}
            className="h-10 px-3 rounded-lg border border-[#d5cfc4] bg-white text-sm font-semibold text-[#1d1c17] outline-none focus:border-[#ae001a] cursor-pointer"
          >
            {MESSAGE_LOG_RETENTION_OPTIONS.map((option) => (
              <option key={option} value={option}>
                Keep the last {option} days
              </option>
            ))}
          </select>
        </div>

        <p className="text-sm text-[#1d1c17]" data-testid="purge-archived-summary" aria-live="polite">
          {archived.length > 0 ? (
            <>
              <strong>{plural(archived.length, 'log', 'logs')}</strong> sent before{' '}
              <strong>{formatMessageLogTimestamp(cutoff.toISOString())}</strong> will be purged.
            </>
          ) : (
            <>No logs were sent before {formatMessageLogTimestamp(cutoff.toISOString())}: nothing to purge.</>
          )}
        </p>

        {archived.length > 0 && (
          <ul
            className="max-h-40 overflow-y-auto divide-y divide-[#f0ebe3] border border-[#e8e2d8] rounded text-xs"
            aria-label="Archived logs to purge"
          >
            {archived.slice(0, PURGE_PREVIEW_LIMIT).map((row) => (
              <li key={row.id} className="px-3 py-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="font-mono font-bold text-[#1d1c17]">Log #{row.id}</span>
                <span className="text-[#5f5e5e]">{MESSAGE_LOG_CHANNEL_META[row.channel].label}</span>
                <span className="text-[#8c857b]">Customer #{row.customer_id}</span>
                <span className="text-[#8c857b]">{formatMessageLogTimestamp(row.sent_at ?? row.created_at)}</span>
              </li>
            ))}
            {archived.length > PURGE_PREVIEW_LIMIT && (
              <li className="px-3 py-2 text-[#8c857b] italic">and {archived.length - PURGE_PREVIEW_LIMIT} more…</li>
            )}
          </ul>
        )}

        <ModalFormFooter
          onCancel={onClose}
          submitType="button"
          onSubmit={() => onConfirm(archived, days)}
          isSubmitting={submitting}
          submitDisabled={archived.length === 0}
          submitLabel={submitting ? 'Purging…' : 'CONFIRM PURGE'}
          destructive
        />
      </div>
    </AppModal>
  );
};

/**
 * Quick Launch de Message Logs (Historia 18): barra fija (sticky) justo encima del footer
 * MarketingNavHub con:
 * - PURGE ARCHIVED LOGS: tras elegir la retención en un modal, DELETE (baja lógica) de cada log
 *   filtrado enviado antes de la fecha límite; recarga header y grid.
 * - EXPORT COMPLIANCE CSV: CSV por mensaje de los logs filtrados.
 * - RE-INDEX LOGS: vuelve a leer todas las páginas del back-end y reconstruye el índice local
 *   (sin repetidos, ordenado por sent_at DESC, metadata re-interpretada).
 */
export const MarketingMessageLogsQuickLaunch: React.FC<MarketingMessageLogsQuickLaunchProps> = ({
  rows,
  totalRows,
  filtered,
  disabled = false,
  onCompleted,
  onReindexed,
  onNotify,
}) => {
  const [busy, setBusy] = useState<QuickAction | null>(null);
  const [confirmingPurge, setConfirmingPurge] = useState(false);
  const locked = disabled || busy !== null;

  const purge = async (archived: MarketingMessageLog[], days: MessageLogRetentionDays) => {
    if (busy !== null || archived.length === 0) return;
    setBusy('purge');
    try {
      const result = await deleteMessageLogs(archived);
      const purged = result.succeeded.length;
      const firstError = result.failed[0]?.message ?? '';
      if (result.failed.length === 0) {
        onNotify(`${plural(purged, 'archived log', 'archived logs')} older than ${days} days purged.`, 'success');
      } else if (purged === 0) {
        onNotify(`No archived logs could be purged: ${firstError}`, 'error');
      } else {
        onNotify(
          `${purged} of ${plural(archived.length, 'archived log', 'archived logs')} purged; ${result.failed.length} failed: ${firstError}`,
          'error',
        );
      }
      if (purged > 0) onCompleted();
    } finally {
      setBusy(null);
      setConfirmingPurge(false);
    }
  };

  const exportCsv = () => {
    if (locked || rows.length === 0) return;
    try {
      const filename = downloadComplianceCsv(rows);
      onNotify(`Exported ${plural(rows.length, 'message log', 'message logs')} to ${filename}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'The compliance CSV could not be exported.', 'error');
    }
  };

  const reindex = async () => {
    if (locked) return;
    setBusy('reindex');
    try {
      const index = await reindexMarketingMessageLogs();
      onReindexed(index.rows);
      onNotify(
        `Re-indexed ${plural(index.rows.length, 'log', 'logs')} · ${plural(index.duplicates, 'duplicate', 'duplicates')} discarded · ${plural(index.nonJsonMetadata, 'log', 'logs')} with non-JSON metadata.`,
        'success',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'The message logs could not be re-indexed.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const scope = filtered ? `${rows.length} of ${totalRows} logs (filtered)` : `all ${totalRows} logs`;

  return (
    <>
      <MarketingQuickLaunchBar
        label="Message Logs quick launch"
        testId="marketing-message-logs-quick-launch"
        description={`Purge and export act on ${scope} · re-index reloads every log`}
        descriptionTestId="message-logs-quick-launch-scope"
      >
        <QuickLaunchButton
          label="PURGE ARCHIVED LOGS"
          icon="auto_delete"
          title="Remove the logs sent before a retention period"
          busy={busy === 'purge'}
          disabled={locked || rows.length === 0}
          onClick={() => setConfirmingPurge(true)}
        />
        <QuickLaunchButton
          label="EXPORT COMPLIANCE CSV"
          icon="download"
          title="Download one CSV line per message (customer, channel, status, source and metadata)"
          busy={false}
          disabled={locked || rows.length === 0}
          onClick={exportCsv}
        />
        <QuickLaunchButton
          label="RE-INDEX LOGS"
          icon="manage_search"
          title="Reload every log from the server and rebuild the local index"
          busy={busy === 'reindex'}
          disabled={locked}
          onClick={() => void reindex()}
        />
      </MarketingQuickLaunchBar>

      {confirmingPurge && (
        <PurgeArchivedLogsModal
          rows={rows}
          filtered={filtered}
          submitting={busy === 'purge'}
          onConfirm={(archived, days) => void purge(archived, days)}
          onClose={() => setConfirmingPurge(false)}
        />
      )}
    </>
  );
};

export default MarketingMessageLogsQuickLaunch;
