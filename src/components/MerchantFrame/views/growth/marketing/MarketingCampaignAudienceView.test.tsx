import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { MarketingCampaignAudienceView } from './MarketingCampaignAudienceView';
import { audiencePage, rawAudience } from './marketing-campaign-audience-fixtures';
import { MARKETING_HUB_ID, MARKETING_HUB_LABEL } from './marketing-navigation';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** 102 filas en dos páginas: la página 2 trae las 2 únicas filas FAILED. */
const pageOne = Array.from({ length: 100 }, (_, i) =>
  rawAudience({ id: i + 1, customerId: i + 1, status: i < 50 ? 'delivered' : 'sent' }),
);
const pageTwo = [
  rawAudience({ id: 101, customerId: 42, status: 'failed', errorMessage: 'Mailbox does not exist' }),
  rawAudience({ id: 102, customerId: 43, status: 'failed', errorMessage: 'Invalid email address' }),
];

function pagedBackend() {
  return fakeBackend({
    '/marketing-campaign-audience': (_init: RequestInit | undefined, url: string) => {
      const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
      return jsonResponse(audiencePage(page === 1 ? pageOne : pageTwo, { page, total: 102, totalPages: 2 }));
    },
  });
}

function renderView(onNavigate = vi.fn()) {
  render(<MarketingCampaignAudienceView onNavigate={onNavigate} />);
  return { onNavigate };
}

const kpi = (id: string) => screen.getByTestId(`audience-kpi-${id}-value`);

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

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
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
