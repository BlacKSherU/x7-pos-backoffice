import { apiRequest } from '@/shared/api/http';
import {
  MARKETING_SEGMENT_RULE_OPERATORS,
  MARKETING_SEGMENT_STATUSES,
  MARKETING_SEGMENT_TYPES,
  type BulkSegmentResult,
  type CreateMarketingSegmentPayload,
  type CreateMarketingSegmentRulePayload,
  type MarketingSegment,
  type MarketingSegmentListQuery,
  type MarketingSegmentRule,
  type MarketingSegmentRuleListQuery,
  type MarketingSegmentRuleOperator,
  type MarketingSegmentStatus,
  type MarketingSegmentType,
  type Paginated,
  type UpdateMarketingSegmentRulePayload,
} from './marketing-segments-types';
import { toSegmentCustomer, type SegmentCustomer } from './marketing-segments-rules';

/** Controllers del back-end (el prefijo global /api lo pone apiRequest). */
export const MARKETING_SEGMENTS_PATH = '/marketing-segments';
export const MARKETING_SEGMENT_RULES_PATH = '/marketing-segment-rules';
/** Clientes del merchant de la sesión (sin companyId el back-end filtra por merchant y no pagina). */
export const SEGMENT_CUSTOMERS_PATH = '/v1/core/customers';

/** Tamaño de página máximo que aceptan ambos listados (limit 1–100). */
export const SEGMENTS_MAX_PAGE_SIZE = 100;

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

const toText = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  const text = String(value);
  return text.trim() === '' ? null : text;
};

const toTimestamp = (value: unknown): string | null => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return toText(value);
};

const toEnum = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => {
  const text = String(value ?? '').toLowerCase() as T;
  return allowed.includes(text) ? text : fallback;
};

const toOperator = (value: unknown): MarketingSegmentRuleOperator => {
  const text = String(value ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
  return (MARKETING_SEGMENT_RULE_OPERATORS as readonly string[]).includes(text)
    ? (text as MarketingSegmentRuleOperator)
    : (String(value ?? '') as MarketingSegmentRuleOperator);
};

/**
 * Normaliza un segmento (formatMarketingSegmentResponse: id, merchantId, merchant { id, name },
 * name, type, status, createdAt, updatedAt). También acepta las claves snake_case de la entidad.
 */
export function normalizeMarketingSegment(raw: unknown): MarketingSegment {
  const record = isRecord(raw) ? raw : {};
  const merchant = pick(record, 'merchant');
  const merchantRecord = isRecord(merchant) ? merchant : {};
  return {
    id: toNumber(pick(record, 'id')),
    merchant_id: toNumber(pick(record, 'merchantId', 'merchant_id') ?? pick(merchantRecord, 'id')),
    merchant_name: toText(pick(merchantRecord, 'name')),
    name: toText(pick(record, 'name')) ?? '',
    type: toEnum<MarketingSegmentType>(pick(record, 'type'), MARKETING_SEGMENT_TYPES, 'manual'),
    status: toEnum<MarketingSegmentStatus>(pick(record, 'status'), MARKETING_SEGMENT_STATUSES, 'active'),
    created_at: toTimestamp(pick(record, 'createdAt', 'created_at')),
    updated_at: toTimestamp(pick(record, 'updatedAt', 'updated_at')),
  };
}

/**
 * Normaliza una regla (formatMarketingSegmentRuleResponse: id, segmentId, segment { id, name },
 * field, operator, value, status, createdAt, updatedAt).
 */
export function normalizeMarketingSegmentRule(raw: unknown): MarketingSegmentRule {
  const record = isRecord(raw) ? raw : {};
  const segment = pick(record, 'segment');
  const segmentRecord = isRecord(segment) ? segment : {};
  return {
    id: toNumber(pick(record, 'id')),
    segment_id: toNumber(pick(record, 'segmentId', 'segment_id') ?? pick(segmentRecord, 'id')),
    segment_name: toText(pick(segmentRecord, 'name')),
    field: toText(pick(record, 'field')) ?? '',
    operator: toOperator(pick(record, 'operator')),
    value: String(pick(record, 'value') ?? ''),
    status: toEnum(pick(record, 'status'), ['active', 'deleted'] as const, 'active'),
    created_at: toTimestamp(pick(record, 'createdAt', 'created_at')),
    updated_at: toTimestamp(pick(record, 'updatedAt', 'updated_at')),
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
    results.push(...(await Promise.allSettled(items.slice(start, start + size).map(task))));
  }
  return results;
}

/** Lee el sobre `{ data, paginationMeta }` de un listado paginado. */
function readPage<T>(json: unknown, normalize: (raw: unknown) => T, query: { page?: number; limit?: number }): Paginated<T> {
  const body = isRecord(json) ? json : {};
  const list = Array.isArray(json) ? json : Array.isArray(body.data) ? body.data : [];
  const metaSource = pick(body, 'paginationMeta', 'pagination_meta', 'meta');
  const meta = isRecord(metaSource) ? metaSource : body;
  const data = list.map(normalize);
  const limit = toNumber(pick(meta, 'limit')) || query.limit || data.length || 10;
  const total = meta.total !== undefined ? toNumber(meta.total) : data.length;
  const totalPagesRaw = pick(meta, 'totalPages', 'total_pages');
  const totalPages = totalPagesRaw !== undefined ? toNumber(totalPagesRaw) : Math.ceil(total / Math.max(1, limit));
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

/** Recorre todas las páginas de un listado (descarta repetidos por id si la tabla cambia entre páginas). */
async function listAllPages<T extends { id: number }>(
  fetchPage: (page: number) => Promise<Paginated<T>>,
): Promise<T[]> {
  const first = await fetchPage(1);
  const remaining = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => i + 2);
  const rest = await mapInBatches(remaining, CONCURRENCY, fetchPage);
  const rows = [...first.data];
  for (const result of rest) {
    if (result.status === 'rejected') throw result.reason;
    rows.push(...result.value.data);
  }
  const seen = new Set<number>();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

type Envelope = { data?: unknown };

/**
 * GET /marketing-segments — una página de segmentos del merchant. El back-end excluye siempre los
 * segmentos `deleted` (no hay filtro de estado).
 */
export async function listMarketingSegments(query: MarketingSegmentListQuery = {}): Promise<Paginated<MarketingSegment>> {
  const json = await apiRequest<unknown>(
    `${MARKETING_SEGMENTS_PATH}${toQueryString({
      page: query.page,
      limit: query.limit,
      type: query.type,
      name: query.name,
      sortBy: query.sortBy,
      sortOrder: query.sortBy ? query.sortOrder : undefined,
    })}`,
    { method: 'GET' },
    'Failed to load the marketing segments.',
  );
  return readPage(json, normalizeMarketingSegment, query);
}

/** Todos los segmentos del merchant (todas las páginas de 100), creación DESC. */
export function listAllMarketingSegments(
  query: Omit<MarketingSegmentListQuery, 'page' | 'limit'> = {},
): Promise<MarketingSegment[]> {
  const base = { sortBy: 'createdAt' as const, sortOrder: 'DESC' as const, ...query, limit: SEGMENTS_MAX_PAGE_SIZE };
  return listAllPages((page) => listMarketingSegments({ ...base, page }));
}

/** POST /marketing-segments — alta (nace `active` para el merchant de la sesión). */
export async function createMarketingSegment(payload: CreateMarketingSegmentPayload): Promise<MarketingSegment> {
  const json = await apiRequest<Envelope>(
    MARKETING_SEGMENTS_PATH,
    { method: 'POST', body: JSON.stringify({ name: payload.name.trim(), type: payload.type }) },
    'Failed to create the marketing segment.',
  );
  return normalizeMarketingSegment(json?.data ?? json);
}

/** DELETE /marketing-segments/:id — baja lógica (status `deleted`); deja de listarse. */
export async function deleteMarketingSegment(id: number): Promise<MarketingSegment> {
  const json = await apiRequest<Envelope>(
    `${MARKETING_SEGMENTS_PATH}/${id}`,
    { method: 'DELETE' },
    'Failed to archive the marketing segment.',
  );
  return normalizeMarketingSegment(json?.data ?? json);
}

/** GET /marketing-segment-rules — una página de reglas (excluye las `deleted`). */
export async function listMarketingSegmentRules(
  query: MarketingSegmentRuleListQuery = {},
): Promise<Paginated<MarketingSegmentRule>> {
  const json = await apiRequest<unknown>(
    `${MARKETING_SEGMENT_RULES_PATH}${toQueryString({
      page: query.page,
      limit: query.limit,
      segmentId: query.segmentId,
      field: query.field,
      operator: query.operator,
      sortBy: query.sortBy,
      sortOrder: query.sortBy ? query.sortOrder : undefined,
    })}`,
    { method: 'GET' },
    'Failed to load the segment rules.',
  );
  return readPage(json, normalizeMarketingSegmentRule, query);
}

/**
 * Todas las reglas: de un segmento (segmentId) o de todo el merchant (sin filtro, para evaluar
 * todos los segmentos de una vez). Orden de creación ASC (el orden en que se definieron).
 */
export function listAllMarketingSegmentRules(
  query: Omit<MarketingSegmentRuleListQuery, 'page' | 'limit'> = {},
): Promise<MarketingSegmentRule[]> {
  const base = { sortBy: 'createdAt' as const, sortOrder: 'ASC' as const, ...query, limit: SEGMENTS_MAX_PAGE_SIZE };
  return listAllPages((page) => listMarketingSegmentRules({ ...base, page }));
}

/** POST /marketing-segment-rules. */
export async function createMarketingSegmentRule(payload: CreateMarketingSegmentRulePayload): Promise<MarketingSegmentRule> {
  const json = await apiRequest<Envelope>(
    MARKETING_SEGMENT_RULES_PATH,
    {
      method: 'POST',
      body: JSON.stringify({
        segmentId: payload.segmentId,
        field: payload.field.trim(),
        operator: payload.operator,
        value: payload.value.trim(),
      }),
    },
    'Failed to create the segment rule.',
  );
  return normalizeMarketingSegmentRule(json?.data ?? json);
}

/** PUT /marketing-segment-rules/:id — actualización parcial (campo, operador, valor). */
export async function updateMarketingSegmentRule(
  id: number,
  payload: UpdateMarketingSegmentRulePayload,
): Promise<MarketingSegmentRule> {
  const body: UpdateMarketingSegmentRulePayload = {};
  if (payload.field !== undefined) body.field = payload.field.trim();
  if (payload.operator !== undefined) body.operator = payload.operator;
  if (payload.value !== undefined) body.value = payload.value.trim();
  const json = await apiRequest<Envelope>(
    `${MARKETING_SEGMENT_RULES_PATH}/${id}`,
    { method: 'PUT', body: JSON.stringify(body) },
    'Failed to update the segment rule.',
  );
  return normalizeMarketingSegmentRule(json?.data ?? json);
}

/** DELETE /marketing-segment-rules/:id — baja lógica de la regla. */
export async function deleteMarketingSegmentRule(id: number): Promise<void> {
  await apiRequest<unknown>(
    `${MARKETING_SEGMENT_RULES_PATH}/${id}`,
    { method: 'DELETE' },
    'Failed to delete the segment rule.',
  );
}

/**
 * Clientes del merchant para evaluar las reglas: GET /v1/core/customers sin companyId (el back-end
 * filtra por el merchant de la sesión y, sin page/limit, devuelve la lista completa con sus pedidos
 * y membresías de lealtad). Acepta también un sobre `{ data }`.
 */
export async function listSegmentCustomers(now: Date = new Date()): Promise<SegmentCustomer[]> {
  const json = await apiRequest<unknown>(SEGMENT_CUSTOMERS_PATH, { method: 'GET' }, 'Failed to load the customers.');
  const body = isRecord(json) ? json : {};
  const list = Array.isArray(json) ? json : Array.isArray(body.data) ? body.data : [];
  return list.map((raw) => toSegmentCustomer(raw, now)).filter((customer) => customer.id > 0);
}

/** ARCHIVE INACTIVE (Historia 27): baja lógica de cada segmento con DELETE /marketing-segments/:id. */
export async function archiveMarketingSegments(segments: readonly MarketingSegment[]): Promise<BulkSegmentResult> {
  const results = await mapInBatches(segments, CONCURRENCY, (segment) => deleteMarketingSegment(segment.id));
  const outcome: BulkSegmentResult = { succeeded: [], failed: [] };
  results.forEach((result, index) => {
    const id = segments[index].id;
    if (result.status === 'fulfilled') {
      outcome.succeeded.push(id);
    } else {
      const reason: unknown = result.reason;
      outcome.failed.push({ id, message: reason instanceof Error ? reason.message : String(reason) });
    }
  });
  return outcome;
}
