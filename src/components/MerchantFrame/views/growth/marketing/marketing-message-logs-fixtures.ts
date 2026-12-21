// Datos de prueba de Marketing Message Logs (solo los usan los tests).
import type { MarketingMessageLog } from './marketing-message-logs-types';
import { parseMessageLogMetadata } from './marketing-message-logs-format';

export const SAMPLE_METADATA = '{"subject":"Welcome","templateId":1,"tags":["vip","new"],"provider":{"name":"SES","messageId":"abc-123"}}';

/** Log interno (snake_case) con valores por defecto; parsed_metadata se calcula de `metadata`. */
export function messageLog(overrides: Partial<MarketingMessageLog> = {}): MarketingMessageLog {
  const metadata = overrides.metadata !== undefined ? overrides.metadata : SAMPLE_METADATA;
  return {
    id: 1,
    campaign_id: 7,
    automation_id: null,
    customer_id: 42,
    channel: 'email',
    status: 'delivered',
    sent_at: '2026-12-01T10:00:00.000Z',
    record_status: 'active',
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    campaign_name: 'Summer Sale',
    automation_name: null,
    customer_name: 'Ana Pérez',
    customer_email: 'ana@example.com',
    ...overrides,
    metadata,
    parsed_metadata: overrides.parsed_metadata ?? parseMessageLogMetadata(metadata),
  };
}

/** Log tal como lo responde el back-end (formatResponse, camelCase). */
export function rawMessageLog(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 1,
    campaignId: 7,
    campaign: { id: 7, name: 'Summer Sale' },
    automationId: null,
    automation: null,
    customerId: 42,
    customer: { id: 42, name: 'Ana Pérez', email: 'ana@example.com' },
    channel: 'email',
    status: 'delivered',
    sentAt: '2026-12-01T10:00:00.000Z',
    metadata: SAMPLE_METADATA,
    recordStatus: 'active',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

/** Log de una automatización (sin campaña). */
export function rawAutomationLog(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return rawMessageLog({
    campaignId: null,
    campaign: null,
    automationId: 3,
    automation: { id: 3, name: 'Birthday coupon' },
    ...overrides,
  });
}

/** Sobre paginado de GET /marketing-message-logs. */
export function messageLogsPage(
  data: Record<string, unknown>[],
  meta: Partial<{ page: number; limit: number; total: number; totalPages: number }> = {},
) {
  const page = meta.page ?? 1;
  const limit = meta.limit ?? 100;
  const total = meta.total ?? data.length;
  const totalPages = meta.totalPages ?? Math.ceil(total / limit);
  return {
    statusCode: 200,
    message: 'Marketing message logs retrieved successfully',
    data,
    paginationMeta: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
  };
}
