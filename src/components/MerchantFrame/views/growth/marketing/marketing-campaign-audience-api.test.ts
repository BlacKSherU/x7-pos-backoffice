import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import {
  listAllMarketingCampaignAudience,
  listMarketingCampaignAudience,
  normalizeMarketingCampaignAudience,
} from './marketing-campaign-audience-api';
import { audiencePage, rawAudience } from './marketing-campaign-audience-fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
});

function requestedUrls(fetchMock: ReturnType<typeof fakeBackend>): URL[] {
  return fetchMock.mock.calls.map(([input]) => new URL(String(input), 'http://localhost'));
}

describe('Historia 13 — MarketingCampaignAudience API contract', () => {
  it('normalizes the camelCase backend response to the story bindings (snake_case)', () => {
    const row = normalizeMarketingCampaignAudience(
      rawAudience({
        id: 9,
        status: 'FAILED',
        sentAt: '2026-12-01T10:00:00.000Z',
        errorMessage: 'Invalid email address',
      }),
    );
    expect(row).toMatchObject({
      id: 9,
      marketing_campaign_id: 7,
      customer_id: 42,
      status: 'failed',
      sent_at: '2026-12-01T10:00:00.000Z',
      delivered_at: null,
      opened_at: null,
      clicked_at: null,
      error_message: 'Invalid email address',
      campaign_name: 'Summer Sale',
      customer_name: 'Ana Pérez',
    });
  });

  it('also accepts snake_case entity fields and string ids', () => {
    const row = normalizeMarketingCampaignAudience({
      id: '5',
      marketing_campaign_id: '3',
      customer_id: '11',
      status: 'clicked',
      sent_at: '2026-12-01T10:00:00.000Z',
      delivered_at: '2026-12-01T10:01:00.000Z',
      opened_at: '2026-12-01T10:05:00.000Z',
      clicked_at: '2026-12-01T10:10:00.000Z',
      error_message: '',
    });
    expect(row).toMatchObject({
      id: 5,
      marketing_campaign_id: 3,
      customer_id: 11,
      status: 'clicked',
      clicked_at: '2026-12-01T10:10:00.000Z',
      error_message: null,
      customer_name: null,
    });
  });

  it('reads the paginationMeta envelope and sends only non-empty filters', async () => {
    const fetchMock = fakeBackend({
      '/marketing-campaign-audience': audiencePage([rawAudience()], { page: 2, limit: 10, total: 11, totalPages: 2 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await listMarketingCampaignAudience({ page: 2, limit: 10, customerId: 42, status: 'failed' });

    expect(result).toMatchObject({ page: 2, limit: 10, total: 11, totalPages: 2, hasNext: false, hasPrev: true });
    expect(result.data[0].customer_id).toBe(42);
    const url = requestedUrls(fetchMock)[0];
    expect(url.pathname).toBe('/api/marketing-campaign-audience');
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: '2', limit: '10', customerId: '42', status: 'failed' });
  });

  it('loads EVERY page (limit 100, the backend maximum) so metrics cover the whole audience', async () => {
    const pageOne = Array.from({ length: 100 }, (_, i) => rawAudience({ id: i + 1, customerId: i + 1 }));
    const pageTwo = [rawAudience({ id: 101, customerId: 101 }), rawAudience({ id: 102, customerId: 102 })];
    const fetchMock = fakeBackend({
      '/marketing-campaign-audience': (_init: RequestInit | undefined, url: string) => {
        const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
        return jsonResponse(audiencePage(page === 1 ? pageOne : pageTwo, { page, total: 102, totalPages: 2 }));
      },
    });
    vi.stubGlobal('fetch', fetchMock);

    const rows = await listAllMarketingCampaignAudience();

    expect(rows).toHaveLength(102);
    const urls = requestedUrls(fetchMock);
    expect(urls.map((u) => u.searchParams.get('page'))).toEqual(['1', '2']);
    for (const url of urls) {
      expect(url.searchParams.get('limit')).toBe('100');
      expect(url.searchParams.get('sortBy')).toBe('createdAt');
      expect(url.searchParams.get('sortOrder')).toBe('DESC');
    }
  });

  it('drops rows repeated across pages and fails when a page fails', async () => {
    const fetchMock = fakeBackend({
      '/marketing-campaign-audience': (_init: RequestInit | undefined, url: string) => {
        const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
        return jsonResponse(
          audiencePage([rawAudience({ id: 1 }), rawAudience({ id: page + 1 })], { page, total: 4, totalPages: 2 }),
        );
      },
    });
    vi.stubGlobal('fetch', fetchMock);
    expect((await listAllMarketingCampaignAudience()).map((row) => row.id)).toEqual([1, 2, 3]);

    vi.stubGlobal(
      'fetch',
      fakeBackend({
        '/marketing-campaign-audience': (_init: RequestInit | undefined, url: string) => {
          const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
          return page === 1
            ? jsonResponse(audiencePage([rawAudience()], { page, total: 101, totalPages: 2 }))
            : jsonResponse({ message: 'Database unavailable' }, 500);
        },
      }),
    );
    await expect(listAllMarketingCampaignAudience()).rejects.toThrow('Database unavailable');
  });
});
