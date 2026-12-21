import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import { MarketingSegmentsView } from './MarketingSegmentsView';
import { pageOf, rawRule, rawSegment, sampleRawCustomers } from './marketing-segments-fixtures';
import { MARKETING_HUB_ID, MARKETING_HUB_LABEL } from './marketing-navigation';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** 12 segmentos en dos páginas de la API: 1 Santiago (regla city), 2 Lima (regla city), 3–12 manuales sin reglas. */
const allSegments = [
  rawSegment({ id: 1, name: 'Santiago locals', type: 'automatic' }),
  rawSegment({ id: 2, name: 'Lima locals', type: 'automatic' }),
  ...Array.from({ length: 10 }, (_, i) => rawSegment({ id: i + 3, name: `Manual group ${i + 3}`, type: 'manual' })),
];

interface BackendOptions {
  rules?: Record<string, unknown>[];
  customers?: () => Response;
  extra?: Parameters<typeof fakeBackend>[0];
}

function backend({ rules, customers, extra = {} }: BackendOptions = {}) {
  let ruleRows = rules ?? [
    rawRule({ id: 11, segmentId: 1, field: 'city', operator: '=', value: 'Santiago' }),
    rawRule({ id: 21, segmentId: 2, field: 'city', operator: '=', value: 'Lima' }),
  ];
  const fetchMock = fakeBackend({
    '/marketing-segments': (_init: RequestInit | undefined, url: string) => {
      const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
      // Tamaño de página simulado de 10 para comprobar que se recorren todas las páginas.
      const data = page === 1 ? allSegments.slice(0, 10) : allSegments.slice(10);
      return jsonResponse(pageOf(data, { page, limit: 10, total: allSegments.length, totalPages: 2 }));
    },
    '/marketing-segment-rules': (_init: RequestInit | undefined, url: string) => {
      const segmentId = new URL(url, 'http://localhost').searchParams.get('segmentId');
      const data = segmentId ? ruleRows.filter((r) => String(r.segmentId) === segmentId) : ruleRows;
      return jsonResponse(pageOf(data));
    },
    'POST /marketing-segment-rules': (init: RequestInit | undefined) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      const created = rawRule({ id: 99, ...body });
      ruleRows = [...ruleRows, created];
      return jsonResponse({ data: created }, 201);
    },
    '/v1/core/customers': customers ?? (() => jsonResponse(sampleRawCustomers())),
    ...extra,
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderView() {
  const onNavigate = vi.fn();
  render(<MarketingSegmentsView onNavigate={onNavigate} />);
  return { onNavigate };
}

const kpi = (id: string) => screen.getByTestId(`segments-kpi-${id}-value`);
const gridRows = () => screen.queryAllByTestId(/^segment-row-\d+$/);

describe('Historia 25 — Segments header in the view', () => {
  it('measures ALL segment pages and the customer coverage from the active rules', async () => {
    const fetchMock = backend();
    renderView();
    expect(screen.getByRole('heading', { level: 1, name: 'MARKETING SEGMENTS CONFIGURATION HUB' })).toBeInTheDocument();
    await waitFor(() => expect(kpi('active')).toHaveTextContent('12'));
    expect(kpi('automatic')).toHaveTextContent('2 · 16.7%');
    expect(kpi('manual')).toHaveTextContent('10 · 83.3%');
    // Santiago (Ana, Carla) + Lima (Bruno): los 3 clientes.
    await waitFor(() => expect(kpi('coverage')).toHaveTextContent('3 of 3 customers (100%)'));
    expect(calledRoutes(fetchMock).filter((r) => r === 'GET /marketing-segments')).toHaveLength(2);
    // Grid paginado de 10 en 10.
    expect(gridRows()).toHaveLength(10);
  });

  it('keeps the grid working when the customers cannot be loaded (coverage unavailable)', async () => {
    backend({ customers: () => jsonResponse({ message: 'Feature not available' }, 403) });
    renderView();
    await waitFor(() => expect(kpi('coverage')).toHaveTextContent('Unavailable'));
    expect(screen.getByTestId('segments-kpi-coverage')).toHaveTextContent('Feature not available');
    expect(gridRows()).toHaveLength(10);
  });

  it('filters the grid by name / ID and by type chips without changing the metrics', async () => {
    backend();
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));
    fireEvent.change(screen.getByRole('searchbox', { name: /search segments/i }), { target: { value: 'locals' } });
    expect(gridRows().map((r) => r.dataset.testid)).toEqual(['segment-row-1', 'segment-row-2']);
    expect(screen.getByTestId('segments-filter-summary')).toHaveTextContent('2 of 12 segments match');
    await userEvent.click(screen.getByTestId('segments-type-manual'));
    expect(gridRows()).toHaveLength(0);
    expect(kpi('active')).toHaveTextContent('12');
    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
    expect(gridRows()).toHaveLength(10);
  });

  it('+ CREATE SEGMENT posts the segment, reloads and opens its rules manager', async () => {
    const fetchMock = backend({
      extra: {
        'POST /marketing-segments': () =>
          jsonResponse({ statusCode: 201, data: rawSegment({ id: 50, name: 'Gmail users', type: 'automatic' }) }, 201),
      },
    });
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));
    await userEvent.click(screen.getByRole('button', { name: '+ CREATE SEGMENT' }));
    await userEvent.type(screen.getByLabelText('Name *'), 'Gmail users');
    await userEvent.click(screen.getByRole('button', { name: 'Create Segment' }));

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Gmail users' })).toBeInTheDocument());
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ name: 'Gmail users', type: 'automatic' });
    expect(screen.getByRole('status')).toHaveTextContent('Segment "Gmail users" created.');
    expect(calledRoutes(fetchMock).filter((r) => r === 'GET /marketing-segments').length).toBeGreaterThanOrEqual(4);
  });

  it('goes back to the hub', async () => {
    backend();
    const { onNavigate } = renderView();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(MARKETING_HUB_LABEL) }));
    expect(onNavigate).toHaveBeenCalledWith(MARKETING_HUB_ID);
  });
});

describe('Historia 26 — Segments grid in the view', () => {
  it('row click opens the rules manager, and rule changes recalculate the header coverage', async () => {
    backend({ rules: [rawRule({ id: 11, segmentId: 1, field: 'city', operator: '=', value: 'Santiago' })] });
    renderView();
    await waitFor(() => expect(kpi('coverage')).toHaveTextContent('2 of 3 customers (66.7%)'));
    expect(screen.getByTestId('segment-1-summary')).toHaveTextContent('1 rule · 2 members');

    await userEvent.click(screen.getByTestId('segment-row-2'));
    const drawer = await screen.findByRole('dialog', { name: 'Lima locals' });
    await waitFor(() => expect(within(drawer).getByTestId('rules-empty')).toBeInTheDocument());

    fireEvent.change(within(drawer).getByLabelText('Field *'), { target: { value: 'city' } });
    fireEvent.change(within(drawer).getByLabelText('Value *'), { target: { value: 'Lima' } });
    await userEvent.click(within(drawer).getByRole('button', { name: 'Add rule' }));

    await waitFor(() => expect(kpi('coverage')).toHaveTextContent('3 of 3 customers (100%)'));
    expect(screen.getByTestId('segment-2-summary')).toHaveTextContent('1 rule · 1 member');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Close drawer' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the rules manager with the keyboard', async () => {
    backend();
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));
    const row = screen.getByTestId('segment-row-1');
    row.focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Santiago locals' })).toBeInTheDocument();
  });
});

describe('Historia 27 — Segments quick launch in the view', () => {
  it('RECALCULATE ALL SEGMENTS reloads rules and customers and updates the header', async () => {
    let customerCalls = 0;
    const fetchMock = backend({
      customers: () => {
        customerCalls += 1;
        // En la recarga aparece un cliente nuevo de Quito que no cae en ningún segmento.
        const extra = customerCalls > 1 ? [{ ...sampleRawCustomers()[1], id: 4, name: 'Diego', city: 'Quito' }] : [];
        return jsonResponse([...sampleRawCustomers(), ...extra]);
      },
    });
    renderView();
    await waitFor(() => expect(kpi('coverage')).toHaveTextContent('3 of 3 customers (100%)'));

    await userEvent.click(screen.getByRole('button', { name: /RECALCULATE ALL SEGMENTS/ }));
    await waitFor(() => expect(kpi('coverage')).toHaveTextContent('3 of 4 customers (75%)'));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Recalculated 12 active segments: 3 of 4 customers covered (75%). Santiago locals: 2 · Lima locals: 1',
    );
    expect(calledRoutes(fetchMock).filter((r) => r === 'GET /v1/core/customers')).toHaveLength(2);
    expect(calledRoutes(fetchMock).filter((r) => r === 'GET /marketing-segment-rules')).toHaveLength(2);
  });

  it('ARCHIVE INACTIVE archives the segments without rules and reloads the list', async () => {
    const deleted: string[] = [];
    const extra: Parameters<typeof fakeBackend>[0] = {};
    for (let id = 3; id <= 12; id += 1) {
      extra[`DELETE /marketing-segments/${id}`] = () => {
        deleted.push(String(id));
        return jsonResponse({ data: rawSegment({ id, status: 'deleted' }) });
      };
    }
    backend({ extra });
    renderView();
    await waitFor(() => expect(screen.getByTestId('segments-quick-launch-scope')).toHaveTextContent('10 inactive'));

    await userEvent.click(screen.getByRole('button', { name: /ARCHIVE INACTIVE/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(10);
    await userEvent.click(within(dialog).getByRole('button', { name: 'CONFIRM ARCHIVE' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('10 inactive segments archived.'));
    expect(deleted).toHaveLength(10);
  });

  it('renders the quick launch toolbar as the last block of the view (above the NavHub mounted by MerchantFrame)', async () => {
    backend();
    renderView();
    const view = screen.getByTestId('marketing-segments-view');
    expect(view.className).toContain('w-full min-w-0');
    const toolbar = screen.getByRole('toolbar', { name: 'Marketing Segments quick launch' });
    expect(toolbar.parentElement).toBe(view);
    expect(screen.queryByTestId('marketing-nav-hub')).not.toBeInTheDocument();
    await waitFor(() => expect(gridRows()).toHaveLength(10));
  });
});
