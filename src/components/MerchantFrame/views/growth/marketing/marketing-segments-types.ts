// Tipos de Marketing Segments y de sus reglas (back-end: src/growth/marketing/marketing-segments y
// src/growth/marketing/marketing-segment-rules).

/** Tipos del enum MarketingSegmentType del back-end. */
export type MarketingSegmentType = 'automatic' | 'manual';

export const MARKETING_SEGMENT_TYPES: readonly MarketingSegmentType[] = ['automatic', 'manual'];

/**
 * Estados del enum MarketingSegmentStatus. `deleted` es la baja lógica de
 * DELETE /marketing-segments/:id: el listado lo excluye siempre.
 */
export type MarketingSegmentStatus = 'active' | 'deleted';

export const MARKETING_SEGMENT_STATUSES: readonly MarketingSegmentStatus[] = ['active', 'deleted'];

/**
 * Segmento de marketing. Los campos siguen los bindings de la historia (snake_case); la capa de API
 * normaliza la respuesta camelCase del back-end (formatMarketingSegmentResponse).
 */
export interface MarketingSegment {
  id: number;
  merchant_id: number;
  /** Nombre del merchant (relación `merchant` de la respuesta), si viene. */
  merchant_name: string | null;
  name: string;
  type: MarketingSegmentType;
  status: MarketingSegmentStatus;
  created_at: string | null;
  updated_at: string | null;
}

/** Campos de ordenación que acepta GET /marketing-segments (sortBy). */
export type MarketingSegmentSortBy = 'name' | 'type' | 'createdAt' | 'updatedAt';

export interface MarketingSegmentListQuery {
  page?: number;
  /** 1–100 (el back-end rechaza más de 100). */
  limit?: number;
  type?: MarketingSegmentType;
  /** Búsqueda ILIKE por nombre. */
  name?: string;
  sortBy?: MarketingSegmentSortBy;
  sortOrder?: 'ASC' | 'DESC';
}

/**
 * Cuerpo de POST /marketing-segments (CreateMarketingSegmentDto). El back-end valida con
 * whitelist + forbidNonWhitelisted: solo nombre (1–255) y tipo; el merchant sale de la sesión y el
 * estado nace `active`.
 */
export interface CreateMarketingSegmentPayload {
  name: string;
  type: MarketingSegmentType;
}

/** Operadores del enum MarketingSegmentRuleOperator (valores literales del back-end). */
export type MarketingSegmentRuleOperator =
  | '='
  | '!='
  | '>'
  | '<'
  | '>='
  | '<='
  | 'IN'
  | 'NOT IN'
  | 'LIKE'
  | 'NOT LIKE';

export const MARKETING_SEGMENT_RULE_OPERATORS: readonly MarketingSegmentRuleOperator[] = [
  '=',
  '!=',
  '>',
  '<',
  '>=',
  '<=',
  'IN',
  'NOT IN',
  'LIKE',
  'NOT LIKE',
];

export type MarketingSegmentRuleStatus = 'active' | 'deleted';

/** Regla de un segmento: campo del cliente, operador y valor (siempre texto en el back-end). */
export interface MarketingSegmentRule {
  id: number;
  segment_id: number;
  segment_name: string | null;
  field: string;
  operator: MarketingSegmentRuleOperator;
  value: string;
  status: MarketingSegmentRuleStatus;
  created_at: string | null;
  updated_at: string | null;
}

/** Campos de ordenación que acepta GET /marketing-segment-rules (sortBy). */
export type MarketingSegmentRuleSortBy = 'field' | 'operator' | 'createdAt' | 'updatedAt';

export interface MarketingSegmentRuleListQuery {
  page?: number;
  limit?: number;
  segmentId?: number;
  field?: string;
  operator?: MarketingSegmentRuleOperator;
  sortBy?: MarketingSegmentRuleSortBy;
  sortOrder?: 'ASC' | 'DESC';
}

/** Cuerpo de POST /marketing-segment-rules (CreateMarketingSegmentRuleDto). */
export interface CreateMarketingSegmentRulePayload {
  segmentId: number;
  field: string;
  operator: MarketingSegmentRuleOperator;
  value: string;
}

/** Cuerpo de PUT /marketing-segment-rules/:id (UpdateMarketingSegmentRuleDto, parcial). */
export type UpdateMarketingSegmentRulePayload = Partial<Omit<CreateMarketingSegmentRulePayload, 'segmentId'>>;

/** Respuesta paginada (`paginationMeta`) de los listados de segmentos y reglas. */
export interface Paginated<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/** Resultado de una acción masiva: ids procesados y fallos con su mensaje. */
export interface BulkSegmentResult {
  succeeded: number[];
  failed: Array<{ id: number; message: string }>;
}
