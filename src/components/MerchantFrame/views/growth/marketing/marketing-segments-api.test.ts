import { afterEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import {
  archiveMarketingSegments,
  createMarketingSegment,
  createMarketingSegmentRule,
  deleteMarketingSegmentRule,
  listAllMarketingSegmentRules,
  listAllMarketingSegments,
  listMarketingSegments,
  listSegmentCustomers,
  normalizeMarketingSegment,
  normalizeMarketingSegmentRule,
  updateMarketingSegmentRule,
} from './marketing-segments-api';
import { FIXTURE_NOW, pageOf, rawRule, rawSegment, sampleRawCustomers, segmentRow } from './marketing-segments-fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
});

const urls = (fetchMock: ReturnType<typeof fakeBackend>) =>
  fetchMock.mock.calls.map(([input]) => new URL(String(input), 'http://localhost'));
const bodyOf = (fetchMock: ReturnType<typeof fakeBackend>, index: number) =>
  JSON.parse(String(fetchMock.mock.calls[index][1]?.body)) as Record<string, unknown>;

describe('Historia 26 — MarketingSegment API contract', () => {
  it('normalizes the camelCase response to the story bindings (snake_case)', () => {
    expect(normalizeMarketingSegment(rawSegment({ id: 4, type: 'MANUAL', status: 'deleted' }))).toEqual({
      id: 4,
      merchant_id: 3,
      merchant_name: 'Restaurant ABC',
      name: 'VIP Customers',
      type: 'manual',
      status: 'deleted',
      created_at: '2026-11-30T12:00:00.000Z',
      updated_at: '2026-12-01T09:30:00.000Z',
    });
    expect(
      normalizeMarketingSegment({ id: '5', merchant_id: '2', name: 'X', type: 'automatic', created_at: '2026-01-01' }),
    ).toMatchObject({ id: 5, merchant_id: 2, type: 'automatic', status: 'active', created_at: '2026-01-01' });
  });

  it('reads every page (limit 100) so the header measures all segments', async () => {
    const fetchMock = fakeBackend({
      '/marketing-segments': (_init: RequestInit | undefined, url: string) => {
        const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
        const data = page === 1 ? Array.from({ length: 100 }, (_, i) => rawSegment({ id: i + 1 })) : [rawSegment({ id: 101 })];
        return jsonResponse(pageOf(data, { page, total: 101, totalPages: 2 }));
      },
    });
    vi.stubGlobal('fetch', fetchMock);
    const segments = await listAllMarketingSegments();
    expect(segments).toHaveLength(101);
    const [first, second] = urls(fetchMock);
    expect(first.searchParams.get('limit')).toBe('100');
    expect(first.searchParams.get('sortBy')).toBe('createdAt');
    expect(first.searchParams.get('sortOrder')).toBe('DESC');
    expect(second.searchParams.get('page')).toBe('2');
  });

  it('sends only non-empty filters', async () => {
    const fetchMock = fakeBackend({ '/marketing-segments': pageOf([rawSegment()]) });
    vi.stubGlobal('fetch', fetchMock);
    const page = await listMarketingSegments({ page: 1, limit: 10, type: 'manual', name: '' });
    expect(page).toMatchObject({ page: 1, total: 1, totalPages: 1, hasNext: false });
    expect(urls(fetchMock)[0].search).toBe('?page=1&limit=10&type=manual');
  });

  it('creates a segment with only the whitelisted fields (name trimmed, type)', async () => {
    const fetchMock = fakeBackend({
      'POST /marketing-segments': () => jsonResponse({ statusCode: 201, data: rawSegment({ id: 9, name: 'Lapsed', type: 'manual' }) }, 201),
    });
    vi.stubGlobal('fetch', fetchMock);
    const created = await createMarketingSegment({ name: '  Lapsed ', type: 'manual' });
    expect(created).toMatchObject({ id: 9, name: 'Lapsed', type: 'manual', status: 'active' });
    expect(bodyOf(fetchMock, 0)).toEqual({ name: 'Lapsed', type: 'manual' });
  });

  it('archives segments with DELETE and reports partial failures', async () => {
    const fetchMock = fakeBackend({
      'DELETE /marketing-segments/1': { statusCode: 200, data: rawSegment({ id: 1, status: 'deleted' }) },
      'DELETE /marketing-segments/2': () => jsonResponse({ message: 'Marketing segment not found' }, 404),
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = await archiveMarketingSegments([segmentRow({ id: 1 }), segmentRow({ id: 2 })]);
    expect(result).toEqual({ succeeded: [1], failed: [{ id: 2, message: 'Marketing segment not found' }] });
    expect(calledRoutes(fetchMock)).toEqual(['DELETE /marketing-segments/1', 'DELETE /marketing-segments/2']);
  });
});

describe('Historia 26 — MarketingSegmentRule API contract', () => {
  it('normalizes rules (segmentId, field, operator, value, status)', () => {
    expect(normalizeMarketingSegmentRule(rawRule({ id: 3, operator: 'not  in', value: 'a,b' }))).toMatchObject({
      id: 3,
      segment_id: 1,
      segment_name: 'VIP Customers',
      field: 'total_spent',
      operator: 'NOT IN',
      value: 'a,b',
      status: 'active',
    });
  });

  it('lists the rules of one segment (segmentId filter) in creation order', async () => {
    const fetchMock = fakeBackend({ '/marketing-segment-rules': pageOf([rawRule({ id: 1 }), rawRule({ id: 2 })]) });
    vi.stubGlobal('fetch', fetchMock);
    const rules = await listAllMarketingSegmentRules({ segmentId: 1 });
    expect(rules.map((r) => r.id)).toEqual([1, 2]);
    const url = urls(fetchMock)[0];
    expect(url.searchParams.get('segmentId')).toBe('1');
    expect(url.searchParams.get('sortOrder')).toBe('ASC');
  });

  it('creates, updates and deletes rules with the DTO field names', async () => {
    const fetchMock = fakeBackend({
      'POST /marketing-segment-rules': () =>
        jsonResponse({ data: rawRule({ id: 5, field: 'city', operator: '=', value: 'Lima' }) }, 201),
      'PUT /marketing-segment-rules/5': { data: rawRule({ id: 5, field: 'city', operator: 'IN', value: 'Lima,Quito' }) },
      'DELETE /marketing-segment-rules/5': { statusCode: 200, data: rawRule({ id: 5, status: 'deleted' }) },
    });
    vi.stubGlobal('fetch', fetchMock);
    const created = await createMarketingSegmentRule({ segmentId: 1, field: ' city ', operator: '=', value: ' Lima ' });
    expect(created).toMatchObject({ id: 5, field: 'city', value: 'Lima' });
    expect(bodyOf(fetchMock, 0)).toEqual({ segmentId: 1, field: 'city', operator: '=', value: 'Lima' });

    const updated = await updateMarketingSegmentRule(5, { operator: 'IN', value: 'Lima,Quito' });
    expect(updated.operator).toBe('IN');
    expect(bodyOf(fetchMock, 1)).toEqual({ operator: 'IN', value: 'Lima,Quito' });

    await deleteMarketingSegmentRule(5);
    expect(calledRoutes(fetchMock)).toEqual([
      'POST /marketing-segment-rules',
      'PUT /marketing-segment-rules/5',
      'DELETE /marketing-segment-rules/5',
    ]);
  });
});

describe('Historia 25 — customers for coverage', () => {
  it('loads the merchant customers without companyId (bare array or { data } envelope)', async () => {
    const fetchMock = fakeBackend({ '/v1/core/customers': sampleRawCustomers() });
    vi.stubGlobal('fetch', fetchMock);
    const customers = await listSegmentCustomers(FIXTURE_NOW);
    expect(customers.map((c) => c.id)).toEqual([1, 2, 3]);
    expect(customers[0].fields.total_spent).toBe(150);
    expect(urls(fetchMock)[0].search).toBe('');

    vi.stubGlobal('fetch', fakeBackend({ '/v1/core/customers': { data: sampleRawCustomers().slice(0, 1) } }));
    expect(await listSegmentCustomers(FIXTURE_NOW)).toHaveLength(1);
  });
});
