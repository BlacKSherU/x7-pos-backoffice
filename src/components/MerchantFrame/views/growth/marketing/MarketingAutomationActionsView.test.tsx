import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import { MarketingAutomationActionsView } from './MarketingAutomationActionsView';
import { API_ACTIONS, API_AUTOMATIONS, apiPage, type ApiActionRow } from './marketing-automation-actions-fixtures';

/** Listado paginado de 2 en 2: obliga a recorrer todas las páginas para tener los totales. */
function pagedActions(rows: () => ApiActionRow[], limit = 2) {
  return (_init: RequestInit | undefined, url: string) => {
    const page = Number(new URL(url, 'http://localhost').searchParams.get('page') ?? 1);
    const all = rows();
    return jsonResponse(
      apiPage(all.slice((page - 1) * limit, page * limit), {
        page,
        limit,
        total: all.length,
        totalPages: Math.ceil(all.length / limit),
      }),
    );
  };
}

function listCalls(fetchMock: ReturnType<typeof fakeBackend>): URL[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init?.method ?? 'GET') === 'GET')
    .map(([input]) => new URL(String(input), 'http://localhost'))
    .filter((url) => url.pathname.replace(/^\/api/, '') === '/marketing-automation-actions');
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('MarketingAutomationActionsView — header (Historia 8)', () => {
  it('computes the header counters over ALL pages, not only the first one', async () => {
    const fetchMock = fakeBackend({ '/marketing-automation-actions': pagedActions(() => API_ACTIONS) });
    vi.stubGlobal('fetch', fetchMock);
    render(<MarketingAutomationActionsView />);

    const total = screen.getByTestId('automation-actions-kpi-total');
    await waitFor(() => expect(within(total).getByText('7')).toBeInTheDocument());
    expect(within(screen.getByTestId('automation-actions-kpi-depth')).getByText('2.3')).toBeInTheDocument();
    expect(screen.getByTestId('automation-actions-type-count-send_email').textContent).toMatch(/2$/);
    // 7 acciones de 2 en 2 → 4 páginas.
    expect(listCalls(fetchMock).map((url) => url.searchParams.get('page'))).toEqual(['1', '2', '3', '4']);
  });

  it('renders the AUTOMATION ACTIONS WORKFLOW HUB title and keeps room for the NavHub', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-automation-actions': apiPage(API_ACTIONS) }));
    render(<MarketingAutomationActionsView />);

    expect(screen.getByRole('heading', { level: 1, name: 'AUTOMATION ACTIONS WORKFLOW HUB' })).toBeInTheDocument();
    // La NavHub la monta MerchantFrame: la vista no la renderiza y deja ~72px abajo.
    expect(screen.queryByTestId('marketing-nav-hub')).not.toBeInTheDocument();
    expect(screen.getByTestId('marketing-automation-actions-view').className).toContain('pb-[72px]');
  });

  it('+ ADD AUTOMATION ACTION creates the action (POST) and refreshes the counters', async () => {
    const rows = [...API_ACTIONS];
    const fetchMock = fakeBackend({
      '/marketing-automation-actions': pagedActions(() => rows, 100),
      '/marketing-automations': apiPage(API_AUTOMATIONS),
      'POST /marketing-automation-actions': (init: RequestInit | undefined) => {
        const body = JSON.parse(String(init?.body));
        expect(body).toEqual({
          automationId: 7,
          sequence: 3,
          actionType: 'add_loyalty_points',
          delaySeconds: 7200,
          payload: '{"points":50}',
        });
        const created: ApiActionRow = {
          id: '50',
          automationId: '7',
          automation: { id: '7', name: 'Win-back' },
          sequence: 3,
          actionType: 'add_loyalty_points',
          targetId: null,
          payload: body.payload,
          delaySeconds: 7200,
          status: 'active',
          createdAt: '2026-12-06T10:00:00.000Z',
        };
        rows.push(created);
        return jsonResponse({ statusCode: 201, message: 'Marketing automation action created successfully', data: created }, 201);
      },
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MarketingAutomationActionsView />);
    await waitFor(() =>
      expect(within(screen.getByTestId('automation-actions-kpi-total')).getByText('7')).toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole('button', { name: '+ ADD AUTOMATION ACTION' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Automation Action' });
    await userEvent.click(within(dialog).getByLabelText('Automation *'));
    await userEvent.click(await within(dialog).findByRole('option', { name: /Win-back/ }));
    await userEvent.selectOptions(within(dialog).getByLabelText('Action type *'), 'add_loyalty_points');
    await userEvent.type(within(dialog).getByLabelText('Delay seconds'), '7200');
    await userEvent.type(within(dialog).getByLabelText('Payload (JSON)'), '{{"points": 50}');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add Action' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Add loyalty points added as step 3 of Win-back.')).toBeInTheDocument();
    await waitFor(() =>
      expect(within(screen.getByTestId('automation-actions-kpi-total')).getByText('8')).toBeInTheDocument(),
    );
    // Win-back pasa a 3 pasos: (3 + 3 + 2) / 3 = 2.7
    expect(within(screen.getByTestId('automation-actions-kpi-depth')).getByText('2.7')).toBeInTheDocument();
    expect(screen.getByTestId('automation-actions-type-count-add_loyalty_points').textContent).toMatch(/1$/);
    expect(calledRoutes(fetchMock)).toContain('POST /marketing-automation-actions');
  });

  it('shows the load error in the header and retries with Refresh metrics', async () => {
    let fail = true;
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        '/marketing-automation-actions': (init: RequestInit | undefined, url: string) =>
          fail
            ? jsonResponse({ message: 'Feature not included in the subscription' }, 403)
            : pagedActions(() => API_ACTIONS)(init, url),
      }),
    );
    render(<MarketingAutomationActionsView />);

    expect(await screen.findByText('Feature not included in the subscription')).toBeInTheDocument();
    expect(within(screen.getByTestId('automation-actions-kpi-total')).getByText('—')).toBeInTheDocument();

    fail = false;
    await userEvent.click(screen.getByRole('button', { name: /refresh metrics/i }));

    await waitFor(() =>
      expect(within(screen.getByTestId('automation-actions-kpi-total')).getByText('7')).toBeInTheDocument(),
    );
  });
});
