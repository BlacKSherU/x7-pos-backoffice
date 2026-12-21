import {
  MARKETING_MESSAGE_LOG_CHANNELS,
  MARKETING_MESSAGE_LOG_STATUSES,
  type MarketingMessageLog,
  type MarketingMessageLogChannel,
  type MarketingMessageLogStatus,
} from './marketing-message-logs-types';

/**
 * Origen de un mensaje. El back-end permite campaign_id y automation_id opcionales (y no impide
 * informar ambos): `both` y `direct` (ninguno) se cuentan aparte para que el reparto sume 100 %.
 */
export const MESSAGE_LOG_SOURCES = ['campaign', 'automation', 'both', 'direct'] as const;
export type MessageLogSource = (typeof MESSAGE_LOG_SOURCES)[number];

export const MESSAGE_LOG_SOURCE_LABELS: Record<MessageLogSource, string> = {
  campaign: 'Campaign',
  automation: 'Automation',
  both: 'Campaign + automation',
  direct: 'Direct (no source)',
};

export function messageLogSource(row: Pick<MarketingMessageLog, 'campaign_id' | 'automation_id'>): MessageLogSource {
  if (row.campaign_id !== null && row.automation_id !== null) return 'both';
  if (row.campaign_id !== null) return 'campaign';
  if (row.automation_id !== null) return 'automation';
  return 'direct';
}

/**
 * Métricas del header (Historia 20). Los estados son excluyentes y el embudo es
 * SENT → DELIVERED → OPENED → CLICKED; BOUNCED es un envío que no llegó:
 *
 * - total        = logs activos (el back-end ya excluye los dados de baja).
 * - byChannel    = logs por canal (EMAIL, SMS, PUSH, INAPP); channelShare = canal ÷ total × 100.
 * - delivered    = DELIVERED + OPENED + CLICKED (abrir o hacer clic implica entrega).
 * - opened       = OPENED + CLICKED (un clic implica apertura).
 * - deliveryRate = delivered ÷ total × 100
 * - bounceRate   = BOUNCED ÷ total × 100
 * - openRate     = opened ÷ delivered × 100
 * - clickRate    = CLICKED ÷ delivered × 100
 * - bySource     = logs por origen (campaña / automatización / ambos / directo).
 *
 * Una tasa cuyo denominador es 0 vale `null` (la UI muestra "—").
 */
export interface MessageLogMetrics {
  total: number;
  byChannel: Record<MarketingMessageLogChannel, number>;
  channelShare: Record<MarketingMessageLogChannel, number | null>;
  byStatus: Record<MarketingMessageLogStatus, number>;
  bySource: Record<MessageLogSource, number>;
  delivered: number;
  opened: number;
  clicked: number;
  bounced: number;
  deliveryRate: number | null;
  bounceRate: number | null;
  openRate: number | null;
  clickRate: number | null;
}

const zeroes = <K extends string>(keys: readonly K[]): Record<K, number> =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;

/** Porcentaje (0–100) o null si el denominador es 0. */
export const percentage = (part: number, whole: number): number | null => (whole > 0 ? (part / whole) * 100 : null);

export function computeMessageLogMetrics(rows: readonly MarketingMessageLog[]): MessageLogMetrics {
  const byChannel = zeroes(MARKETING_MESSAGE_LOG_CHANNELS);
  const byStatus = zeroes(MARKETING_MESSAGE_LOG_STATUSES);
  const bySource = zeroes(MESSAGE_LOG_SOURCES);
  let total = 0;
  for (const row of rows) {
    if (row.record_status === 'deleted') continue;
    total += 1;
    byChannel[row.channel] += 1;
    byStatus[row.status] += 1;
    bySource[messageLogSource(row)] += 1;
  }

  const delivered = byStatus.delivered + byStatus.opened + byStatus.clicked;
  const opened = byStatus.opened + byStatus.clicked;
  const clicked = byStatus.clicked;
  const bounced = byStatus.bounced;
  const channelShare = Object.fromEntries(
    MARKETING_MESSAGE_LOG_CHANNELS.map((channel) => [channel, percentage(byChannel[channel], total)]),
  ) as Record<MarketingMessageLogChannel, number | null>;

  return {
    total,
    byChannel,
    channelShare,
    byStatus,
    bySource,
    delivered,
    opened,
    clicked,
    bounced,
    deliveryRate: percentage(delivered, total),
    bounceRate: percentage(bounced, total),
    openRate: percentage(opened, delivered),
    clickRate: percentage(clicked, delivered),
  };
}

const RATE_FORMAT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

/** "66.7%", "100%"… o "—" cuando la tasa no se puede calcular. */
export const formatRate = (rate: number | null): string => (rate === null ? '—' : `${RATE_FORMAT.format(rate)}%`);

export interface MessageLogFilters {
  /** Texto libre (ver filterMessageLogs). */
  search: string;
  channel: MarketingMessageLogChannel | '';
  status: MarketingMessageLogStatus | '';
}

export const hasMessageLogFilters = (filters: MessageLogFilters): boolean =>
  Boolean(filters.search.trim() || filters.channel || filters.status);

/**
 * Filtro del grid. Un texto numérico ("42" o "#42") busca el ID de cliente o el ID del log
 * exactos (el 42 no trae al 142); cualquier otro texto busca, sin distinguir mayúsculas, en el
 * nombre y el email del cliente, el nombre de la campaña o automatización, el canal, el estado y
 * la metadata. Se combina (Y) con el canal y el estado elegidos en los chips.
 */
export function filterMessageLogs(
  rows: readonly MarketingMessageLog[],
  filters: MessageLogFilters,
): MarketingMessageLog[] {
  const query = filters.search.trim().toLowerCase().replace(/^#/, '');
  const numeric = /^\d+$/.test(query);
  return rows.filter((row) => {
    if (filters.channel && row.channel !== filters.channel) return false;
    if (filters.status && row.status !== filters.status) return false;
    if (!query) return true;
    if (numeric) return row.customer_id === Number(query) || row.id === Number(query);
    return [
      row.customer_name,
      row.customer_email,
      row.campaign_name,
      row.automation_name,
      row.channel,
      row.status,
      row.metadata,
    ].some((value) => value !== null && value.toLowerCase().includes(query));
  });
}
