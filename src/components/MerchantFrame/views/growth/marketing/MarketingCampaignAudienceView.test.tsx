import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { CustomersView } from '@/modules/core/business-partners/views/CustomersView';
import { MarketingCampaignAudienceView } from './MarketingCampaignAudienceView';
import { audiencePage, rawAudience } from './marketing-campaign-audience-fixtures';
import { MARKETING_HUB_ID, MARKETING_HUB_LABEL } from './marketing-navigation';

const SCREEN_PATH = '/app/marketing-system/marketing-campaign-audience';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

/** 102 filas en dos páginas: la página 2 trae las 2 únicas filas FAILED. */
const pageOne = Array.from({ length: 100 }, (_, i) =>
  rawAudience({ id: i + 1, customerId: i + 1, status: i < 50 ? 'delivered' : 'sent' }),
);
const pageTwo = [
  rawAudience({ id: 101, customerId: 42, status: 'failed', errorMessage: 'Mailbox does not exist' }),
  rawAudience({ id: 102, customerId: 43, status: 'failed', errorMessage: 'Invalid email address' }),
];

const audienceRoute = (_init: RequestInit | undefined, url: string) => {
  const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
  return jsonResponse(audiencePage(page === 1 ? pageOne : pageTwo, { page, total: 102, totalPages: 2 }));
};

function pagedBackend(extra: Parameters<typeof fakeBackend>[0] = {}) {
  return fakeBackend({ '/marketing-campaign-audience': audienceRoute, ...extra });
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderView(onNavigate = vi.fn()) {
  render(
    <MemoryRouter initialEntries={[SCREEN_PATH]}>
      <MarketingCampaignAudienceView onNavigate={onNavigate} />
      <LocationProbe />
    </MemoryRouter>,
  );
  return { onNavigate };
}

const kpi = (id: string) => screen.getByTestId(`audience-kpi-${id}-value`);
const gridRows = () => screen.queryAllByTestId(/^audience-row-\d+$/);

describe('Historia 13 — Campaign Audience header in the view', () => {
  it('renders CAMPAIGN AUDIENCE TRACKING HUB with metrics over ALL audience pages', async () => {
    const fetchMock = pagedBackend();
    vi.stubGlobal('fetch', fetchMock);
    renderView();

    expect(screen.getByRole('heading', { level: 1, name: 'CAMPAIGN AUDIENCE TRACKING HUB' })).toBeInTheDocument();
    await waitFor(() => expect(kpi('total')).toHaveTextContent('102'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // Las 2 filas FAILED solo están en la página 2: el conteo demuestra que se leyó toda la audiencia.
    expect(screen.getByTestId('audience-state-failed-count')).toHaveTextContent('2');
    // 50 entregados de 102 despachados; sin aperturas ni clics.
    expect(kpi('delivery')).toHaveTextContent('49%');
    expect(kpi('open-rate')).toHaveTextContent('0%');
    expect(kpi('ctr')).toHaveTextContent('0%');
  });

  it('filters by customer ID or status without changing the metrics (they measure the whole audience)', async () => {
    vi.stubGlobal('fetch', pagedBackend());
    renderView();
    await waitFor(() => expect(kpi('total')).toHaveTextContent('102'));

    fireEvent.change(screen.getByRole('searchbox', { name: /search audience/i }), { target: { value: '42' } });
    // El cliente 42 aparece dos veces (fila 42 delivered y fila 101 failed).
    expect(screen.getByTestId('audience-filter-summary')).toHaveTextContent('2 of 102 audience rows match');
    expect(kpi('total')).toHaveTextContent('102');

    await userEvent.click(screen.getByTestId('audience-state-failed'));
    expect(screen.getByTestId('audience-filter-summary')).toHaveTextContent('1 of 102 audience rows match');

    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
    expect(screen.getByRole('searchbox', { name: /search audience/i })).toHaveValue('');
    expect(screen.getByTestId('audience-filter-summary')).toHaveTextContent('102 audience rows · 2 failed');
  });

  it('reloads the metrics on demand', async () => {
    const fetchMock = pagedBackend();
    vi.stubGlobal('fetch', fetchMock);
    renderView();
    await waitFor(() => expect(kpi('total')).toHaveTextContent('102'));

    await userEvent.click(screen.getByRole('button', { name: /refresh metrics/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
  });

  it('reports a load error', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        '/marketing-campaign-audience': () => jsonResponse({ message: 'Feature not available' }, 403),
      }),
    );
    renderView();
    await waitFor(() =>
      expect(screen.getByTestId('audience-filter-summary')).toHaveTextContent('Feature not available'),
    );
  });

  it('goes back to the Marketing System command hub', async () => {
    vi.stubGlobal('fetch', pagedBackend());
    const { onNavigate } = renderView();
    await userEvent.click(screen.getByRole('button', { name: MARKETING_HUB_LABEL }));
    expect(onNavigate).toHaveBeenCalledWith(MARKETING_HUB_ID);
  });
});

describe('Historia 14 — Campaign Audience grid in the view', () => {
  it('lists the audience 10 rows per page, below the header', async () => {
    vi.stubGlobal('fetch', pagedBackend());
    renderView();

    await waitFor(() => expect(gridRows()).toHaveLength(10));
    const header = screen.getByTestId('marketing-campaign-audience-header');
    const grid = screen.getByTestId('marketing-campaign-audience-grid');
    expect(header.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Page 1 of 11')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByTestId('audience-row-11')).toBeInTheDocument();
  });

  it('shows only the rows that match the header search, with failed errors in red', async () => {
    vi.stubGlobal('fetch', pagedBackend());
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));

    fireEvent.change(screen.getByRole('searchbox', { name: /search audience/i }), { target: { value: 'failed' } });
    expect(gridRows().map((row) => row.dataset.testid)).toEqual(['audience-row-101', 'audience-row-102']);
    expect(screen.getByTestId('audience-101-error')).toHaveTextContent('Mailbox does not exist');
    expect(screen.getByTestId('audience-101-error').className).toContain('text-red-700');

    fireEvent.change(screen.getByRole('searchbox', { name: /search audience/i }), { target: { value: '999' } });
    expect(screen.getByTestId('audience-empty-state')).toHaveTextContent('No audience rows match');
  });

  it('navigates to the customer details URL when the Customer ID is clicked', async () => {
    vi.stubGlobal('fetch', pagedBackend());
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));

    await userEvent.click(screen.getByRole('link', { name: 'Open customer #3 details' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/customers?customerId=3');
  });

  it('opens the linked customer profile in Customers (end to end through the router)', async () => {
    vi.stubGlobal(
      'fetch',
      pagedBackend({
        '/v1/core/customers': [
          { id: 42, name: 'Ana Pérez', email: 'ana@example.com', rut: '11.111.111-1', orders: [], loyaltyCustomers: [] },
          { id: 43, name: 'Luis Gómez', email: 'luis@example.com', rut: null, orders: [], loyaltyCustomers: [] },
        ],
      }),
    );
    window.history.pushState({}, '', SCREEN_PATH);
    render(
      <BrowserRouter>
        <Routes>
          <Route path={SCREEN_PATH} element={<MarketingCampaignAudienceView />} />
          <Route path="/customers" element={<CustomersView companyId={1} merchantId={1} />} />
        </Routes>
      </BrowserRouter>,
    );

    fireEvent.change(await screen.findByRole('searchbox', { name: /search audience/i }), {
      target: { value: 'failed' },
    });
    await userEvent.click(await screen.findByRole('link', { name: 'Open customer #42 details' }));

    expect(window.location.pathname + window.location.search).toBe('/customers?customerId=42');
    const drawer = await screen.findByRole('dialog', { name: /Customer Profile Details/i });
    expect(within(drawer).getByText('Ana Pérez')).toBeInTheDocument();
  });

  it('shows the grid error state and retries the load', async () => {
    let calls = 0;
    const fetchMock = fakeBackend({
      '/marketing-campaign-audience': (init: RequestInit | undefined, url: string) => {
        calls += 1;
        return calls === 1 ? jsonResponse({ message: 'Database unavailable' }, 500) : audienceRoute(init, url);
      },
    });
    vi.stubGlobal('fetch', fetchMock);
    renderView();

    const alert = await screen.findByTestId('audience-grid-error');
    expect(alert).toHaveTextContent('Database unavailable');
    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(gridRows()).toHaveLength(10));
  });
});
