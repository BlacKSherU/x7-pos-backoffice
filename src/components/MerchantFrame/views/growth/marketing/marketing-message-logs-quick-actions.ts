// Reglas y exportaciones de Marketing Message Logs: Quick Launch (Historia 18) y el reporte
// agregado de + EXPORT LOGS REPORT del header (Historia 20).
import type { MarketingMessageLog } from './marketing-message-logs-types';
import { MARKETING_MESSAGE_LOG_CHANNELS, MARKETING_MESSAGE_LOG_STATUSES } from './marketing-message-logs-types';
import { MESSAGE_LOG_CHANNEL_META, MESSAGE_LOG_STATUS_META } from './marketing-message-logs-format';
import {
  MESSAGE_LOG_SOURCES,
  MESSAGE_LOG_SOURCE_LABELS,
  computeMessageLogMetrics,
  messageLogSource,
} from './marketing-message-logs-metrics';
import { csvCell, downloadCsvFile } from './marketing-campaigns-analytics';

/** Periodos de retención de PURGE ARCHIVED LOGS (días). */
export const MESSAGE_LOG_RETENTION_OPTIONS = [30, 60, 90, 180, 365] as const;
export type MessageLogRetentionDays = (typeof MESSAGE_LOG_RETENTION_OPTIONS)[number];
export const DEFAULT_MESSAGE_LOG_RETENTION: MessageLogRetentionDays = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Fecha límite de la retención: los logs enviados antes de ella están archivados. */
export const retentionCutoff = (days: number, now: Date = new Date()): Date => new Date(now.getTime() - days * DAY_MS);

/**
 * Logs archivados (candidatos a PURGE ARCHIVED LOGS): enviados antes de la fecha límite. Si un
 * log no tiene sent_at válido se usa su created_at; sin ninguna fecha válida no se purga.
 */
export function archivedMessageLogs(
  rows: readonly MarketingMessageLog[],
  days: number,
  now: Date = new Date(),
): MarketingMessageLog[] {
  const cutoff = retentionCutoff(days, now).getTime();
  return rows.filter((row) => {
    const sent = row.sent_at ? Date.parse(row.sent_at) : Number.NaN;
    const reference = Number.isNaN(sent) ? (row.created_at ? Date.parse(row.created_at) : Number.NaN) : sent;
    return !Number.isNaN(reference) && reference < cutoff;
  });
}

const line = (cells: Array<string | number | null | undefined>) => cells.map(csvCell).join(',');

const pad = (n: number) => String(n).padStart(2, '0');
const dateStamp = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const COMPLIANCE_COLUMNS: Array<{ header: string; value: (row: MarketingMessageLog) => string | number | null }> = [
  { header: 'Log ID', value: (row) => row.id },
  { header: 'Sent At', value: (row) => row.sent_at },
  { header: 'Channel', value: (row) => MESSAGE_LOG_CHANNEL_META[row.channel].label },
  { header: 'Status', value: (row) => MESSAGE_LOG_STATUS_META[row.status].label },
  { header: 'Customer ID', value: (row) => row.customer_id },
  { header: 'Customer Name', value: (row) => row.customer_name },
  { header: 'Customer Email', value: (row) => row.customer_email },
  { header: 'Source', value: (row) => MESSAGE_LOG_SOURCE_LABELS[messageLogSource(row)] },
  { header: 'Campaign ID', value: (row) => row.campaign_id },
  { header: 'Campaign Name', value: (row) => row.campaign_name },
  { header: 'Automation ID', value: (row) => row.automation_id },
  { header: 'Automation Name', value: (row) => row.automation_name },
  { header: 'Record Status', value: (row) => row.record_status.toUpperCase() },
  { header: 'Created At', value: (row) => row.created_at },
  { header: 'Metadata', value: (row) => row.metadata },
];

/** EXPORT COMPLIANCE CSV: una línea por mensaje (timestamps ISO 8601, metadata cruda). */
export function buildComplianceCsv(rows: readonly MarketingMessageLog[]): string {
  const lines = [
    line(COMPLIANCE_COLUMNS.map((column) => column.header)),
    ...rows.map((row) => line(COMPLIANCE_COLUMNS.map((column) => column.value(row)))),
  ];
  return `${lines.join('\r\n')}\r\n`;
}

export const complianceCsvFilename = (date: Date = new Date()): string =>
  `marketing-message-logs-compliance-${dateStamp(date)}.csv`;

const share = (part: number, total: number) => (total > 0 ? `${((part / total) * 100).toFixed(1)}%` : '0.0%');

/**
 * + EXPORT LOGS REPORT: reporte agregado de las filas filtradas. Una tabla Section / Metric /
 * Count / Share: resumen (total, entregados, rebotados, aperturas, clics y sus tasas), reparto
 * por canal, por estado y por origen. Las primeras líneas dicen cuándo se generó y el alcance.
 */
export function buildLogsReportCsv(
  rows: readonly MarketingMessageLog[],
  options: { now?: Date; scope?: string } = {},
): string {
  const now = options.now ?? new Date();
  const metrics = computeMessageLogMetrics(rows);
  const { total } = metrics;
  const lines = [
    line(['Report', 'Marketing Message Logs Audit']),
    line(['Generated At', now.toISOString()]),
    line(['Scope', options.scope ?? 'All logs']),
    '',
    line(['Section', 'Metric', 'Count', 'Share']),
    line(['Summary', 'Total logs', total, total > 0 ? '100.0%' : '0.0%']),
    line(['Summary', 'Delivered (delivered + opened + clicked)', metrics.delivered, share(metrics.delivered, total)]),
    line(['Summary', 'Bounced', metrics.bounced, share(metrics.bounced, total)]),
    line(['Summary', 'Opened (of delivered)', metrics.opened, share(metrics.opened, metrics.delivered)]),
    line(['Summary', 'Clicked (of delivered)', metrics.clicked, share(metrics.clicked, metrics.delivered)]),
    ...MARKETING_MESSAGE_LOG_CHANNELS.map((channel) =>
      line(['Channel', MESSAGE_LOG_CHANNEL_META[channel].label, metrics.byChannel[channel], share(metrics.byChannel[channel], total)]),
    ),
    ...MARKETING_MESSAGE_LOG_STATUSES.map((status) =>
      line(['Status', MESSAGE_LOG_STATUS_META[status].label, metrics.byStatus[status], share(metrics.byStatus[status], total)]),
    ),
    ...MESSAGE_LOG_SOURCES.map((source) =>
      line(['Source', MESSAGE_LOG_SOURCE_LABELS[source], metrics.bySource[source], share(metrics.bySource[source], total)]),
    ),
  ];
  return `${lines.join('\r\n')}\r\n`;
}

export const logsReportFilename = (date: Date = new Date()): string =>
  `marketing-message-logs-report-${dateStamp(date)}.csv`;

/** Descarga el CSV de cumplimiento en el navegador. Devuelve el nombre del archivo. */
export function downloadComplianceCsv(rows: readonly MarketingMessageLog[], now: Date = new Date()): string {
  const filename = complianceCsvFilename(now);
  downloadCsvFile(buildComplianceCsv(rows), filename);
  return filename;
}

/** Descarga el reporte agregado en el navegador. Devuelve el nombre del archivo. */
export function downloadLogsReportCsv(
  rows: readonly MarketingMessageLog[],
  options: { now?: Date; scope?: string } = {},
): string {
  const now = options.now ?? new Date();
  const filename = logsReportFilename(now);
  downloadCsvFile(buildLogsReportCsv(rows, { ...options, now }), filename);
  return filename;
}
