// Tipos de Marketing Message Logs (back-end: src/growth/marketing/marketing-message-logs).

/** Canales del enum MarketingMessageLogChannel del back-end, en el orden del header. */
export const MARKETING_MESSAGE_LOG_CHANNELS = ['email', 'sms', 'push', 'inapp'] as const;
export type MarketingMessageLogChannel = (typeof MARKETING_MESSAGE_LOG_CHANNELS)[number];

/** Estados de entrega del enum MarketingMessageLogStatus, en el orden del embudo (BOUNCED al final). */
export const MARKETING_MESSAGE_LOG_STATUSES = ['sent', 'delivered', 'opened', 'clicked', 'bounced'] as const;
export type MarketingMessageLogStatus = (typeof MARKETING_MESSAGE_LOG_STATUSES)[number];

/**
 * Estado del registro (MarketingMessageLogRecordStatus). `deleted` es la baja lógica de
 * DELETE /marketing-message-logs/:id: el listado lo excluye siempre.
 */
export const MARKETING_MESSAGE_LOG_RECORD_STATUSES = ['active', 'deleted'] as const;
export type MarketingMessageLogRecordStatus = (typeof MARKETING_MESSAGE_LOG_RECORD_STATUSES)[number];

/** Valor JSON genérico (el árbol de metadata lo recorre de forma recursiva). */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/**
 * Metadata interpretada. El back-end la guarda como texto libre (normalmente JSON):
 * - `json`: objeto o array JSON válido → árbol de previsualización expandible.
 * - `text`: cualquier otro contenido (texto plano, JSON roto o un valor JSON escalar).
 * - `empty`: sin metadata (null o vacía).
 */
export type ParsedMessageLogMetadata =
  | { kind: 'json'; value: JsonValue[] | { [key: string]: JsonValue } }
  | { kind: 'text'; text: string }
  | { kind: 'empty' };

/**
 * Log de mensaje. Los campos siguen los bindings de la historia (snake_case); la capa de API
 * normaliza la respuesta camelCase del back-end (formatResponse).
 */
export interface MarketingMessageLog {
  id: number;
  /** Campaña que originó el mensaje (null si vino de una automatización). */
  campaign_id: number | null;
  /** Automatización que originó el mensaje (null si vino de una campaña). */
  automation_id: number | null;
  customer_id: number;
  channel: MarketingMessageLogChannel;
  status: MarketingMessageLogStatus;
  /** ISO 8601 (o null si el back-end no lo informó). */
  sent_at: string | null;
  /** Texto crudo tal como lo guarda el back-end. */
  metadata: string | null;
  /** Metadata ya interpretada (se recalcula al normalizar y al re-indexar). */
  parsed_metadata: ParsedMessageLogMetadata;
  record_status: MarketingMessageLogRecordStatus;
  created_at: string | null;
  updated_at: string | null;
  /** Contexto de las relaciones que adjunta el back-end (campaign / automation / customer). */
  campaign_name: string | null;
  automation_name: string | null;
  customer_name: string | null;
  customer_email: string | null;
}

/** Campos de ordenación que acepta GET /marketing-message-logs (sortBy). */
export type MarketingMessageLogSortBy = 'sentAt' | 'status' | 'createdAt' | 'updatedAt';

export interface MarketingMessageLogListQuery {
  page?: number;
  /** 1–100 (el back-end rechaza más de 100). */
  limit?: number;
  campaignId?: number;
  automationId?: number;
  customerId?: number;
  channel?: MarketingMessageLogChannel;
  status?: MarketingMessageLogStatus;
  /** YYYY-MM-DD. */
  sentDate?: string;
  /** YYYY-MM-DD. */
  createdDate?: string;
  sortBy?: MarketingMessageLogSortBy;
  sortOrder?: 'ASC' | 'DESC';
}

export interface PaginatedMarketingMessageLogs {
  data: MarketingMessageLog[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/** Resultado de una acción masiva: ids procesados y fallos con su mensaje. */
export interface BulkMessageLogResult {
  succeeded: number[];
  failed: Array<{ id: number; message: string }>;
}
