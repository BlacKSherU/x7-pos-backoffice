import { afterEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import {
  buildMessageLogIndex,
  deleteMarketingMessageLog,
  deleteMessageLogs,
  getMarketingMessageLog,
  listAllMarketingMessageLogs,
  listMarketingMessageLogs,
  normalizeMarketingMessageLog,
  reindexMarketingMessageLogs,
} from './marketing-message-logs-api';
import { messageLog, messageLogsPage, rawAutomationLog, rawMessageLog } from './marketing-message-logs-fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
});

function requestedUrls(fetchMock: ReturnType<typeof fakeBackend>): URL[] {
  return fetchMock.mock.calls.map(([input]) => new URL(String(input), 'http://localhost'));
}

describe('Historia 19 — MarketingMessageLog API contract', () => {
  it('normalizes the camelCase backend response to the story bindings (snake_case)', () => {
    const row = normalizeMarketingMessageLog(rawMessageLog({ id: 9, channel: 'SMS', status: 'Bounced' }));
    expect(row).toMatchObject({
      id: 9,
      campaign_id: 7,
      automation_id: null,
      customer_id: 42,
      channel: 'sms',
      status: 'bounced',
      sent_at: '2026-12-01T10:00:00.000Z',
      record_status: 'active',
      created_at: '2026-12-01T10:00:00.000Z',
      campaign_name: 'Summer Sale',
      automation_name: null,
      customer_name: 'Ana Pérez',
      customer_email: 'ana@example.com',
    });
    expect(row.parsed_metadata.kind).toBe('json');
  });

  it('reads automation sources, snake_case entity fields and bigint ids sent as strings', () => {
    expect(normalizeMarketingMessageLog(rawAutomationLog())).toMatchObject({
      campaign_id: null,
      automation_id: 3,
      automation_name: 'Birthday coupon',
    });
    const row = normalizeMarketingMessageLog({
      id: '15',
      campaign_id: '4',
      automation_id: null,
      customer_id: '11',
      channel: 'inapp',
      status: 'clicked',
      sent_at: '2026-12-02T08:00:00.000Z',
      metadata: 'plain text',
      record_status: 'active',
      created_at: '2026-12-02T08:00:00.000Z',
    });
    expect(row).toMatchObject({ id: 15, campaign_id: 4, customer_id: 11, channel: 'inapp', status: 'clicked' });
    expect(row.parsed_metadata).toEqual({ kind: 'text', text: 'plain text' });
  });

  it('falls back safely on unknown enums and re-serializes object metadata', () => {
    const row = normalizeMarketingMessageLog(
      rawMessageLog({ channel: 'fax', status: 'weird', recordStatus: undefined, metadata: { a: 1 } }),
    );
    expect(row.channel).toBe('email');
    expect(row.status).toBe('sent');
    expect(row.record_status).toBe('active');
    expect(row.metadata).toBe('{"a":1}');
  });

  it('GET /marketing-message-logs sends only the non-empty filters', async () => {
    const fetchMock = fakeBackend({ '/marketing-message-logs': messageLogsPage([rawMessageLog()]) });
    vi.stubGlobal('fetch', fetchMock);

    const result = await listMarketingMessageLogs({
      page: 2,
      limit: 100,
      channel: 'push',
      customerId: 42,
      sortBy: 'sentAt',
      sortOrder: 'DESC',
    });

    const url = requestedUrls(fetchMock)[0];
    expect(url.pathname).toBe('/api/marketing-message-logs');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      page: '2',
      limit: '100',
      channel: 'push',
      customerId: '42',
      sortBy: 'sentAt',
      sortOrder: 'DESC',
    });
    expect(result.data).toHaveLength(1);
    expect(result.total).toBe(1);
  });

  it('loads every page (limit 100, newest sent first) and drops duplicates between pages', async () => {
    const fetchMock = fakeBackend({
      '/marketing-message-logs': (_init: RequestInit | undefined, url: string) => {
        const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
        const rows =
          page === 1
            ? Array.from({ length: 100 }, (_, i) => rawMessageLog({ id: 200 - i, sentAt: `2026-12-10T10:${String(i % 60).padStart(2, '0')}:00.000Z` }))
            : // id 200 se repite (ya vino en la página 1); id 100 es el más antiguo.
              [rawMessageLog({ id: 100, sentAt: '2026-11-01T10:00:00.000Z' }), rawMessageLog({ id: 200 })];
        return jsonResponse(messageLogsPage(rows, { page, total: 102, totalPages: 2 }));
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    const rows = await listAllMarketingMessageLogs();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestedUrls(fetchMock).every((url) => url.searchParams.get('limit') === '100')).toBe(true);
    expect(requestedUrls(fetchMock)[0].searchParams.get('sortBy')).toBe('sentAt');
    expect(rows).toHaveLength(101);
    expect(new Set(rows.map((row) => row.id)).size).toBe(101);
    expect(rows[rows.length - 1].id).toBe(100);
  });

  it('propagates the backend error message', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({ '/marketing-message-logs': () => jsonResponse({ message: 'Feature not available' }, 403) }),
    );
    await expect(listAllMarketingMessageLogs()).rejects.toThrow('Feature not available');
  });

  it('GET and DELETE /marketing-message-logs/:id', async () => {
    const fetchMock = fakeBackend({
      '/marketing-message-logs/5': { statusCode: 200, data: rawMessageLog({ id: 5 }) },
      'DELETE /marketing-message-logs/5': { statusCode: 200, data: rawMessageLog({ id: 5, recordStatus: 'deleted' }) },
    });
    vi.stubGlobal('fetch', fetchMock);

    expect((await getMarketingMessageLog(5)).id).toBe(5);
    expect((await deleteMarketingMessageLog(5)).record_status).toBe('deleted');
    expect(calledRoutes(fetchMock)).toEqual(['GET /marketing-message-logs/5', 'DELETE /marketing-message-logs/5']);
  });
});

describe('Historia 18 — bulk purge and re-index', () => {
  it('deleteMessageLogs reports successes and failures per log', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        'DELETE /marketing-message-logs/1': { data: rawMessageLog({ id: 1, recordStatus: 'deleted' }) },
        'DELETE /marketing-message-logs/2': () => jsonResponse({ message: 'Marketing message log not found' }, 404),
      }),
    );
    const result = await deleteMessageLogs([messageLog({ id: 1 }), messageLog({ id: 2 })]);
    expect(result.succeeded).toEqual([1]);
    expect(result.failed).toEqual([{ id: 2, message: 'Marketing message log not found' }]);
  });

  it('buildMessageLogIndex dedupes by id, sorts by sent_at DESC and re-parses metadata', () => {
    const stale = messageLog({
      id: 3,
      sent_at: '2026-11-01T10:00:00.000Z',
      metadata: 'not json',
      parsed_metadata: { kind: 'empty' },
    });
    const index = buildMessageLogIndex([
      messageLog({ id: 1, sent_at: '2026-12-01T10:00:00.000Z' }),
      stale,
      messageLog({ id: 2, sent_at: '2026-12-05T10:00:00.000Z' }),
      messageLog({ id: 1, sent_at: '2026-12-01T10:00:00.000Z' }),
      messageLog({ id: 4, sent_at: null }),
    ]);
    expect(index.rows.map((row) => row.id)).toEqual([2, 1, 3, 4]);
    expect(index.fetched).toBe(5);
    expect(index.duplicates).toBe(1);
    expect(index.nonJsonMetadata).toBe(1);
    expect(index.rows.find((row) => row.id === 3)?.parsed_metadata).toEqual({ kind: 'text', text: 'not json' });
  });

  it('reindexMarketingMessageLogs reads every page again', async () => {
    const fetchMock = fakeBackend({
      '/marketing-message-logs': messageLogsPage([rawMessageLog({ id: 1 }), rawMessageLog({ id: 1 }), rawMessageLog({ id: 2, metadata: 'x' })]),
    });
    vi.stubGlobal('fetch', fetchMock);
    const index = await reindexMarketingMessageLogs();
    expect(index).toMatchObject({ fetched: 3, duplicates: 1, nonJsonMetadata: 1 });
    expect(index.rows).toHaveLength(2);
  });
});
