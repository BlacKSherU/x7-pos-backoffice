import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { MarketingMessageLogsView } from './MarketingMessageLogsView';
import { MarketingCampaignsView } from './MarketingCampaignsView';
import { MarketingAutomationsView } from './MarketingAutomationsView';
import { messageLogsPage, rawAutomationLog, rawMessageLog } from './marketing-message-logs-fixtures';
import { campaignFixture, createCampaignsBackend, ensureWebStorage } from './marketing-campaigns-test-backend';
import { listResponse, oneResponse, thankYouSms, welcomeEmail } from './marketing-automations-test-utils';
import { MARKETING_HUB_ID, MARKETING_HUB_LABEL } from './marketing-navigation';

const SCREEN_PATH = '/app/marketing-system/marketing-message-log';

beforeEach(ensureWebStorage);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.pushState({}, '', '/');
});

/**
 * 102 logs en dos páginas. Página 1: 60 EMAIL de campaña (40 delivered, 20 opened) y 40 SMS de
 * automatización (sent). Página 2: 2 PUSH rebotados (los únicos BOUNCED).
 */
const pageOne = Array.from({ length: 100 }, (_, i) =>
  i < 60
    ? rawMessageLog({
        id: 200 - i,
        customerId: i + 1,
        channel: 'email',
        status: i < 40 ? 'delivered' : 'opened',
        sentAt: new Date(Date.UTC(2026, 11, 15, 12, 0) - i * 60_000).toISOString(),
      })
    : rawAutomationLog({
        id: 200 - i,
        customerId: i + 1,
        channel: 'sms',
        status: 'sent',
        sentAt: new Date(Date.UTC(2026, 11, 15, 12, 0) - i * 60_000).toISOString(),
      }),
);
const pageTwo = [
  rawMessageLog({ id: 50, customerId: 42, channel: 'push', status: 'bounced', sentAt: '2026-11-01T10:00:00.000Z' }),
  rawMessageLog({ id: 51, customerId: 43, channel: 'push', status: 'bounced', sentAt: '2026-11-01T09:00:00.000Z', metadata: 'Mailbox full' }),
];

const logsRoute = (_init: RequestInit | undefined, url: string) => {
  const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
  return jsonResponse(messageLogsPage(page === 1 ? pageOne : pageTwo, { page, total: 102, totalPages: 2 }));
};

function pagedBackend(extra: Parameters<typeof fakeBackend>[0] = {}) {
  return fakeBackend({ '/marketing-message-logs': logsRoute, ...extra });
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function renderView(onNavigate = vi.fn()) {
  render(
    <MemoryRouter initialEntries={[SCREEN_PATH]}>
      <MarketingMessageLogsView onNavigate={onNavigate} />
      <LocationProbe />
    </MemoryRouter>,
  );
  return { onNavigate };
}

const kpi = (id: string) => screen.getByTestId(`message-logs-kpi-${id}-value`);
const gridRows = () => screen.queryAllByTestId(/^message-log-row-\d+$/);
const search = () => screen.getByRole('searchbox', { name: 'Search message logs' });

describe('Historia 20 — Message Logs header in the view', () => {
  it('renders MARKETING MESSAGE LOGS AUDIT HUB with metrics over ALL log pages', async () => {
    const fetchMock = pagedBackend();
    vi.stubGlobal('fetch', fetchMock);
    renderView();

    expect(screen.getByRole('heading', { level: 1, name: 'MARKETING MESSAGE LOGS AUDIT HUB' })).toBeInTheDocument();
    await waitFor(() => expect(kpi('total')).toHaveTextContent('102'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // Los PUSH solo están en la página 2: el conteo demuestra que se leyó todo.
    expect(screen.getByTestId('message-logs-channel-email-count')).toHaveTextContent('60');
    expect(screen.getByTestId('message-logs-channel-sms-count')).toHaveTextContent('40');
    expect(screen.getByTestId('message-logs-channel-push-count')).toHaveTextContent('2');
    expect(screen.getByTestId('message-logs-channel-inapp-count')).toHaveTextContent('0');
    expect(screen.getByTestId('message-logs-channel-email-share')).toHaveTextContent('58.8%');
    expect(screen.getByTestId('message-logs-status-bounced-count')).toHaveTextContent('2');
    // 60 entregados de 102.
    expect(kpi('delivery')).toHaveTextContent('58.8%');
    expect(kpi('bounce')).toHaveTextContent('2%');
    expect(screen.getByTestId('message-logs-source-automation')).toHaveTextContent('40');
  });

  it('filters the grid by search, channel and status without changing the metrics', async () => {
    vi.stubGlobal('fetch', pagedBackend());
    renderView();
    await waitFor(() => expect(kpi('total')).toHaveTextContent('102'));

    fireEvent.change(search(), { target: { value: 'mailbox' } });
    expect(gridRows().map((row) => row.dataset.testid)).toEqual(['message-log-row-51']);
    expect(screen.getByTestId('message-logs-filter-summary')).toHaveTextContent('1 of 102 logs match');
    expect(kpi('total')).toHaveTextContent('102');

    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
    await userEvent.click(screen.getByTestId('message-logs-channel-filter-push'));
    expect(gridRows().map((row) => row.dataset.testid)).toEqual(['message-log-row-50', 'message-log-row-51']);
    await userEvent.click(screen.getByTestId('message-logs-status-filter-delivered'));
    expect(screen.getByTestId('message-logs-empty-state')).toHaveTextContent('No message logs match');
  });

  it('+ EXPORT LOGS REPORT downloads the aggregated report of the filtered logs', async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:report');
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('fetch', pagedBackend());
    renderView();
    await waitFor(() => expect(kpi('total')).toHaveTextContent('102'));

    await userEvent.click(screen.getByTestId('message-logs-channel-filter-sms'));
    await userEvent.click(screen.getByRole('button', { name: '+ EXPORT LOGS REPORT' }));

    expect(click).toHaveBeenCalledTimes(1);
    const csv = await createObjectURL.mock.calls[0][0].text();
    const lines = csv.trim().split('\r\n');
    expect(lines).toContain('Scope,40 of 102 logs (channel SMS)');
    expect(lines).toContain('Summary,Total logs,40,100.0%');
    expect(lines).toContain('Channel,SMS,40,100.0%');
    expect(lines).toContain('Channel,EMAIL,0,0.0%');
    expect(lines).toContain('Source,Automation,40,100.0%');
    expect(screen.getByRole('status')).toHaveTextContent('Exported the report of 40 logs to marketing-message-logs-report-');
  });

  it('reports a load error and goes back to the hub', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({ '/marketing-message-logs': () => jsonResponse({ message: 'Feature not available' }, 403) }),
    );
    const { onNavigate } = renderView();
    await waitFor(() =>
      expect(screen.getByTestId('message-logs-filter-summary')).toHaveTextContent('Feature not available'),
    );
    expect(screen.getByTestId('message-logs-grid-error')).toHaveTextContent('Feature not available');
    await userEvent.click(screen.getByRole('button', { name: MARKETING_HUB_LABEL }));
    expect(onNavigate).toHaveBeenCalledWith(MARKETING_HUB_ID);
  });
});

describe('Historia 19 — Message Logs grid in the view', () => {
  it('mounts below the header, newest sent first, 10 logs per page', async () => {
    vi.stubGlobal('fetch', pagedBackend());
    renderView();

    await waitFor(() => expect(gridRows()).toHaveLength(10));
    const header = screen.getByTestId('marketing-message-logs-header');
    const grid = screen.getByTestId('marketing-message-logs-grid');
    expect(header.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(gridRows()[0].dataset.testid).toBe('message-log-row-200');
    expect(screen.getByText('Page 1 of 11')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByTestId('message-log-row-190')).toBeInTheDocument();
  });

  it('navigates to the campaign, automation and customer URLs from the source references', async () => {
    vi.stubGlobal('fetch', pagedBackend());
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));

    await userEvent.click(screen.getAllByRole('link', { name: 'Open campaign #7' })[0]);
    expect(screen.getByTestId('location')).toHaveTextContent('/app/marketing-system/marketing-campaign?campaignId=7');

    fireEvent.change(search(), { target: { value: '#61' } });
    await userEvent.click(screen.getByRole('link', { name: 'Open automation #3' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/app/marketing-system/marketing-automation?automationId=3');

    await userEvent.click(screen.getByRole('link', { name: 'Open customer #61 details' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/customers?customerId=61');
  });

  it('opens the linked campaign configuration in Campaigns (end to end through the router)', async () => {
    const { fetchMock } = createCampaignsBackend(
      [campaignFixture({ id: 7, name: 'Summer Sale', channel: 'email', status: 'sent' })],
      {
        routes: {
          '/marketing-message-logs': logsRoute,
          '/marketing-campaigns/7': {
            statusCode: 200,
            data: campaignFixture({ id: 7, name: 'Summer Sale', channel: 'email', status: 'sent' }),
          },
        },
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    window.history.pushState({}, '', SCREEN_PATH);
    render(
      <BrowserRouter>
        <Routes>
          <Route path={SCREEN_PATH} element={<MarketingMessageLogsView />} />
          <Route path="/app/marketing-system/marketing-campaign" element={<MarketingCampaignsView />} />
        </Routes>
      </BrowserRouter>,
    );

    await userEvent.click((await screen.findAllByRole('link', { name: 'Open campaign #7' }))[0]);

    expect(window.location.pathname + window.location.search).toBe('/app/marketing-system/marketing-campaign?campaignId=7');
    const drawer = await screen.findByRole('dialog', { name: 'Summer Sale' });
    expect(within(drawer).getByText('CAMPAIGN #7')).toBeInTheDocument();
  });

  it('opens the linked automation configuration in Automations (end to end through the router)', async () => {
    vi.stubGlobal(
      'fetch',
      pagedBackend({
        '/marketing-automations': listResponse([welcomeEmail, thankYouSms]),
        '/marketing-automations/3': oneResponse(thankYouSms, 'Marketing automation retrieved successfully'),
      }),
    );
    window.history.pushState({}, '', SCREEN_PATH);
    render(
      <BrowserRouter>
        <Routes>
          <Route path={SCREEN_PATH} element={<MarketingMessageLogsView />} />
          <Route path="/app/marketing-system/marketing-automation" element={<MarketingAutomationsView />} />
        </Routes>
      </BrowserRouter>,
    );

    await userEvent.click(screen.getByTestId('message-logs-channel-filter-sms'));
    await userEvent.click((await screen.findAllByRole('link', { name: 'Open automation #3' }))[0]);

    expect(window.location.pathname + window.location.search).toBe(
      '/app/marketing-system/marketing-automation?automationId=3',
    );
    expect(await screen.findByRole('dialog', { name: /Thank-you SMS/ })).toBeInTheDocument();
  });

  it('shows the grid error state and retries the load', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        '/marketing-message-logs': (init: RequestInit | undefined, url: string) => {
          calls += 1;
          return calls === 1 ? jsonResponse({ message: 'Database unavailable' }, 500) : logsRoute(init, url);
        },
      }),
    );
    renderView();
    const alert = await screen.findByTestId('message-logs-grid-error');
    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(gridRows()).toHaveLength(10));
  });
});

/** Back-end con estado: GET pagina los logs activos y DELETE hace la baja lógica. */
function statefulBackend(initial: Record<string, unknown>[]) {
  const store = new Map(initial.map((row) => [Number(row.id), { ...row }]));
  const routes: Parameters<typeof fakeBackend>[0] = {
    '/marketing-message-logs': (_init: RequestInit | undefined, url: string) => {
      const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
      const live = [...store.values()].filter((row) => row.recordStatus !== 'deleted');
      return jsonResponse(
        messageLogsPage(live.slice((page - 1) * 100, page * 100), {
          page,
          total: live.length,
          totalPages: Math.ceil(live.length / 100),
        }),
      );
    },
  };
  for (const [id, row] of store) {
    routes[`DELETE /marketing-message-logs/${id}`] = () => {
      row.recordStatus = 'deleted';
      return jsonResponse({ statusCode: 200, data: row });
    };
  }
  return { fetchMock: fakeBackend(routes), store };
}

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

const smallLogs = () => [
  rawMessageLog({ id: 1, customerId: 42, channel: 'email', status: 'delivered', sentAt: daysAgo(5) }),
  rawMessageLog({ id: 2, customerId: 43, channel: 'sms', status: 'bounced', sentAt: daysAgo(120) }),
  rawAutomationLog({ id: 3, customerId: 44, channel: 'push', status: 'opened', sentAt: daysAgo(200) }),
  rawMessageLog({ id: 4, customerId: 45, channel: 'email', status: 'sent', sentAt: daysAgo(400) }),
];

describe('Historia 18 — Message Logs quick launch in the view', () => {
  it('renders the quick launch after the grid, pinned above the NavHub footer', async () => {
    vi.stubGlobal('fetch', statefulBackend(smallLogs()).fetchMock);
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(4));

    const grid = screen.getByTestId('marketing-message-logs-grid');
    const toolbar = screen.getByRole('toolbar', { name: 'Message Logs quick launch' });
    expect(grid.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toolbar.className).toContain('sticky bottom-10 md:bottom-6 z-30');
    // La vista no monta la NavHub: la pone MerchantFrame.
    expect(screen.queryByTestId('marketing-nav-hub')).not.toBeInTheDocument();
  });

  it('PURGE ARCHIVED LOGS soft-deletes the logs older than the retention and refreshes header and grid', async () => {
    const { fetchMock, store } = statefulBackend(smallLogs());
    vi.stubGlobal('fetch', fetchMock);
    renderView();
    await waitFor(() => expect(kpi('total')).toHaveTextContent('4'));

    await userEvent.click(screen.getByRole('button', { name: 'PURGE ARCHIVED LOGS' }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Retention period' }), '180');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'CONFIRM PURGE' }));

    await waitFor(() => expect(kpi('total')).toHaveTextContent('2'));
    expect(gridRows().map((row) => row.dataset.testid)).toEqual(['message-log-row-1', 'message-log-row-2']);
    expect(store.get(3)?.recordStatus).toBe('deleted');
    expect(store.get(4)?.recordStatus).toBe('deleted');
    expect(store.get(2)?.recordStatus).toBe('active');
    expect(screen.getByRole('status')).toHaveTextContent('2 archived logs older than 180 days purged.');
  });

  it('purges only the logs matching the header filters', async () => {
    const { fetchMock, store } = statefulBackend(smallLogs());
    vi.stubGlobal('fetch', fetchMock);
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(4));

    await userEvent.click(screen.getByTestId('message-logs-channel-filter-email'));
    expect(screen.getByTestId('message-logs-quick-launch-scope')).toHaveTextContent('2 of 4 logs (filtered)');
    await userEvent.click(screen.getByRole('button', { name: 'PURGE ARCHIVED LOGS' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'CONFIRM PURGE' }));

    await waitFor(() => expect(store.get(4)?.recordStatus).toBe('deleted'));
    expect(store.get(2)?.recordStatus).toBe('active');
    expect(store.get(3)?.recordStatus).toBe('active');
  });

  it('RE-INDEX LOGS rebuilds the local index from every page', async () => {
    const { fetchMock, store } = statefulBackend(smallLogs());
    vi.stubGlobal('fetch', fetchMock);
    renderView();
    await waitFor(() => expect(kpi('total')).toHaveTextContent('4'));

    // Otro proceso da de alta un log nuevo: el re-index lo incorpora.
    store.set(5, rawMessageLog({ id: 5, customerId: 46, channel: 'inapp', status: 'clicked', sentAt: daysAgo(1), metadata: 'plain' }));
    await userEvent.click(screen.getByRole('button', { name: 'RE-INDEX LOGS' }));

    await waitFor(() => expect(kpi('total')).toHaveTextContent('5'));
    expect(gridRows()[0].dataset.testid).toBe('message-log-row-5');
    expect(screen.getByTestId('message-logs-channel-inapp-count')).toHaveTextContent('1');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Re-indexed 5 logs · 0 duplicates discarded · 1 log with non-JSON metadata.',
    );
  });

  it('EXPORT COMPLIANCE CSV exports the filtered logs', async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:compliance');
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('fetch', statefulBackend(smallLogs()).fetchMock);
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(4));

    fireEvent.change(search(), { target: { value: '43' } });
    await userEvent.click(screen.getByRole('button', { name: 'EXPORT COMPLIANCE CSV' }));

    const csv = await createObjectURL.mock.calls[0][0].text();
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/^2,.*,SMS,BOUNCED,43,/);
  });
});
