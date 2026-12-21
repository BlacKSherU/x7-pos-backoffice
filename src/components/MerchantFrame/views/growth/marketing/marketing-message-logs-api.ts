import { apiRequest } from '@/shared/api/http';
import {
  MARKETING_MESSAGE_LOG_CHANNELS,
  MARKETING_MESSAGE_LOG_RECORD_STATUSES,
  MARKETING_MESSAGE_LOG_STATUSES,
  type BulkMessageLogResult,
  type MarketingMessageLog,
  type MarketingMessageLogChannel,
  type MarketingMessageLogListQuery,
  type MarketingMessageLogRecordStatus,
  type MarketingMessageLogStatus,
  type PaginatedMarketingMessageLogs,
} from './marketing-message-logs-types';
import { parseMessageLogMetadata } from './marketing-message-logs-format';

/** Controller `marketing-message-logs` (el prefijo global /api lo pone apiRequest). */
export const MARKETING_MESSAGE_LOGS_PATH = '/marketing-message-logs';

/** Tamaño de página máximo que acepta el back-end (limit 1–100). */
export const MESSAGE_LOGS_MAX_PAGE_SIZE = 100;

/** Peticiones simultáneas al recorrer páginas o aplicar acciones masivas. */
const CONCURRENCY = 4;

type RawRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is RawRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Primer valor definido entre varias claves (acepta camelCase y snake_case). */
function pick(raw: RawRecord, ...keys: string[]): unknown {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null) return raw[key];
  }
  return undefined;
}

const toNumber = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** Id opcional (bigint de Postgres: puede llegar como string); null si falta o no es positivo. */
const toOptionalId = (value: unknown): number | null => {
  if (value === undefined || value === null || value === '') return null;
  const n = toNumber(value);
  return n > 0 ? n : null;
};

const toText = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  const text = String(value);
  return text.trim() === '' ? null : text;
};

const toTimestamp = (value: unknown): string | null => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return toText(value);
};

/** Metadata cruda: texto tal cual; un objeto (si algún día llega ya parseado) se vuelve a serializar. */
const toMetadata = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value);
  return text.trim() === '' ? null : text;
};

function oneOf<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  const normalized = String(value ?? '').toLowerCase() as T;
  return allowed.includes(normalized) ? normalized : fallback;
}

/**
 * Normaliza un log al tipo interno (snake_case). El back-end responde en camelCase
 * (formatResponse: campaignId, campaign{id,name}, automationId, automation{id,name}, customerId,
 * customer{id,name,email}, channel, status, sentAt, metadata, recordStatus, createdAt, updatedAt);
 * también se aceptan las claves snake_case de la entidad. Los enums se validan: un canal o estado
 * desconocido cae en `email` / `sent` (el back-end valida ambos con IsEnum al crear).
 */
export function normalizeMarketingMessageLog(raw: unknown): MarketingMessageLog {
  const record = isRecord(raw) ? raw : {};
  const campaign = pick(record, 'campaign');
  const automation = pick(record, 'automation');
  const customer = pick(record, 'customer');
  const campaignRecord = isRecord(campaign) ? campaign : {};
  const automationRecord = isRecord(automation) ? automation : {};
  const customerRecord = isRecord(customer) ? customer : {};
  const metadata = toMetadata(pick(record, 'metadata'));

  return {
    id: toNumber(pick(record, 'id')),
    campaign_id: toOptionalId(pick(record, 'campaignId', 'campaign_id') ?? pick(campaignRecord, 'id')),
    automation_id: toOptionalId(pick(record, 'automationId', 'automation_id') ?? pick(automationRecord, 'id')),
    customer_id: toNumber(pick(record, 'customerId', 'customer_id') ?? pick(customerRecord, 'id')),
    channel: oneOf<MarketingMessageLogChannel>(MARKETING_MESSAGE_LOG_CHANNELS, pick(record, 'channel'), 'email'),
    status: oneOf<MarketingMessageLogStatus>(MARKETING_MESSAGE_LOG_STATUSES, pick(record, 'status'), 'sent'),
    sent_at: toTimestamp(pick(record, 'sentAt', 'sent_at')),
    metadata,
    parsed_metadata: parseMessageLogMetadata(metadata),
    record_status: oneOf<MarketingMessageLogRecordStatus>(
      MARKETING_MESSAGE_LOG_RECORD_STATUSES,
      pick(record, 'recordStatus', 'record_status'),
      'active',
    ),
    created_at: toTimestamp(pick(record, 'createdAt', 'created_at')),
    updated_at: toTimestamp(pick(record, 'updatedAt', 'updated_at')),
    campaign_name: toText(pick(campaignRecord, 'name')),
    automation_name: toText(pick(automationRecord, 'name')),
    customer_name: toText(pick(customerRecord, 'name')),
    customer_email: toText(pick(customerRecord, 'email')),
  };
}

/** Query string sin parámetros vacíos (el back-end valida enums y rechaza valores vacíos). */
function toQueryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

/** Ejecuta `task` sobre cada elemento con como mucho `size` peticiones en vuelo. */
async function mapInBatches<T, R>(
  items: readonly T[],
  size: number,
  task: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let start = 0; start < items.length; start += size) {
    const batch = items.slice(start, start + size);
    results.push(...(await Promise.allSettled(batch.map(task))));
  }
  return results;
}

/**
 * GET /marketing-message-logs — una página de logs del merchant. El back-end responde
 * `{ statusCode, message, data, paginationMeta: { page, limit, total, totalPages, hasNext,
 * hasPrev } }` y excluye siempre los registros con record_status `deleted`.
 */
export async function listMarketingMessageLogs(
  query: MarketingMessageLogListQuery = {},
): Promise<PaginatedMarketingMessageLogs> {
  const json = await apiRequest<unknown>(
    `${MARKETING_MESSAGE_LOGS_PATH}${toQueryString({
      page: query.page,
      limit: query.limit,
      campaignId: query.campaignId,
      automationId: query.automationId,
      customerId: query.customerId,
      channel: query.channel,
      status: query.status,
      sentDate: query.sentDate,
      createdDate: query.createdDate,
      sortBy: query.sortBy,
      sortOrder: query.sortBy ? query.sortOrder : undefined,
    })}`,
    { method: 'GET' },
    'Failed to load the marketing message logs.',
  );

  const body = isRecord(json) ? json : {};
  const list = Array.isArray(json) ? json : Array.isArray(body.data) ? body.data : [];
  const metaSource = pick(body, 'paginationMeta', 'pagination_meta', 'meta');
  const meta = isRecord(metaSource) ? metaSource : body;
  const data = list.map(normalizeMarketingMessageLog);
  const limit = toNumber(pick(meta, 'limit')) || query.limit || data.length || 10;
  const total = meta.total !== undefined ? toNumber(meta.total) : data.length;
  const totalPages =
    pick(meta, 'totalPages', 'total_pages') !== undefined
      ? toNumber(pick(meta, 'totalPages', 'total_pages'))
      : Math.ceil(total / Math.max(1, limit));
  const page = toNumber(pick(meta, 'page')) || query.page || 1;

  return {
    data,
    page,
    limit,
    total,
    totalPages,
    hasNext: meta.hasNext !== undefined ? Boolean(meta.hasNext) : page < totalPages,
    hasPrev: meta.hasPrev !== undefined ? Boolean(meta.hasPrev) : page > 1,
  };
}

/**
 * Todas las páginas de GET /marketing-message-logs (limit 100, sent_at DESC) concatenadas TAL
 * CUAL: si la tabla cambia mientras se recorre, un log puede llegar repetido entre páginas. La
 * primera página da el total; las demás se piden en paralelo (como mucho 4 a la vez).
 */
export async function fetchAllMarketingMessageLogPages(
  query: Omit<MarketingMessageLogListQuery, 'page' | 'limit'> = {},
): Promise<MarketingMessageLog[]> {
  const base = { sortBy: 'sentAt' as const, sortOrder: 'DESC' as const, ...query, limit: MESSAGE_LOGS_MAX_PAGE_SIZE };
  const first = await listMarketingMessageLogs({ ...base, page: 1 });
  const remainingPages = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => i + 2);
  const rest = await mapInBatches(remainingPages, CONCURRENCY, (page) => listMarketingMessageLogs({ ...base, page }));

  const rows = [...first.data];
  for (const result of rest) {
    if (result.status === 'rejected') throw result.reason;
    rows.push(...result.value.data);
  }
  return rows;
}

/** Índice local de logs reconstruido a partir de las páginas del back-end. */
export interface MessageLogIndex {
  /** Logs únicos, ordenados por sent_at DESC (sin fecha al final; empate: id DESC). */
  rows: MarketingMessageLog[];
  /** Filas recibidas del back-end (con repetidos). */
  fetched: number;
  /** Repetidos descartados (mismo id en más de una página). */
  duplicates: number;
  /** Logs con metadata que no es un objeto/array JSON (texto plano o JSON roto). */
  nonJsonMetadata: number;
}

const sentAtTime = (row: MarketingMessageLog): number => {
  const time = row.sent_at ? Date.parse(row.sent_at) : Number.NaN;
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
};

/**
 * Reconstruye el índice local: descarta repetidos por id (se queda la primera aparición),
 * vuelve a interpretar la metadata de cada log y ordena por sent_at DESC.
 */
export function buildMessageLogIndex(rows: readonly MarketingMessageLog[]): MessageLogIndex {
  const byId = new Map<number, MarketingMessageLog>();
  for (const row of rows) {
    if (!byId.has(row.id)) byId.set(row.id, { ...row, parsed_metadata: parseMessageLogMetadata(row.metadata) });
  }
  const unique = [...byId.values()].sort((a, b) => sentAtTime(b) - sentAtTime(a) || b.id - a.id);
  return {
    rows: unique,
    fetched: rows.length,
    duplicates: rows.length - unique.length,
    nonJsonMetadata: unique.filter((row) => row.parsed_metadata.kind === 'text').length,
  };
}

/** Todos los logs del merchant (todas las páginas), sin repetidos y ordenados por sent_at DESC. */
export async function listAllMarketingMessageLogs(
  query: Omit<MarketingMessageLogListQuery, 'page' | 'limit'> = {},
): Promise<MarketingMessageLog[]> {
  return buildMessageLogIndex(await fetchAllMarketingMessageLogPages(query)).rows;
}

/** RE-INDEX LOGS (Historia 18): vuelve a leer todas las páginas y reconstruye el índice local. */
export async function reindexMarketingMessageLogs(): Promise<MessageLogIndex> {
  return buildMessageLogIndex(await fetchAllMarketingMessageLogPages());
}

type Envelope = { data?: unknown };

/** GET /marketing-message-logs/:id — un log del merchant (404 si no existe o está dado de baja). */
export async function getMarketingMessageLog(id: number): Promise<MarketingMessageLog> {
  const json = await apiRequest<Envelope>(
    `${MARKETING_MESSAGE_LOGS_PATH}/${id}`,
    { method: 'GET' },
    'Failed to load the marketing message log.',
  );
  return normalizeMarketingMessageLog(json?.data ?? json);
}

/**
 * DELETE /marketing-message-logs/:id — baja lógica: el back-end pone record_status `deleted` y
 * el log deja de aparecer en el listado (y en las métricas). Devuelve el log ya dado de baja.
 */
export async function deleteMarketingMessageLog(id: number): Promise<MarketingMessageLog> {
  const json = await apiRequest<Envelope>(
    `${MARKETING_MESSAGE_LOGS_PATH}/${id}`,
    { method: 'DELETE' },
    'Failed to delete the marketing message log.',
  );
  return normalizeMarketingMessageLog(json?.data ?? json);
}

/** PURGE ARCHIVED LOGS (Historia 18): baja lógica de cada log con DELETE /:id (4 en vuelo). */
export async function deleteMessageLogs(rows: readonly MarketingMessageLog[]): Promise<BulkMessageLogResult> {
  const results = await mapInBatches(rows, CONCURRENCY, (row) => deleteMarketingMessageLog(row.id));
  const outcome: BulkMessageLogResult = { succeeded: [], failed: [] };
  results.forEach((result, index) => {
    const id = rows[index].id;
    if (result.status === 'fulfilled') {
      outcome.succeeded.push(id);
    } else {
      const reason: unknown = result.reason;
      outcome.failed.push({ id, message: reason instanceof Error ? reason.message : String(reason) });
    }
  });
  return outcome;
}
