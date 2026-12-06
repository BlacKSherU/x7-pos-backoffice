import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes } from '@/test/fetch';
import { MarketingCampaignsView } from './MarketingCampaignsView';
import { MARKETING_HUB_ID } from './marketing-navigation';
import {
  campaignFixture,
  createCampaignsBackend,
  ensureWebStorage,
  listRequestUrls,
  type CampaignsBackendOptions,
} from './marketing-campaigns-test-backend';
import type { RawMarketingCampaign } from './marketing-campaigns-api';

/** 3 DRAFT, 2 SCHEDULED, 2 SENT, 1 CANCELLED y 1 eliminada (no cuenta). */
const CAMPAIGNS: RawMarketingCampaign[] = [
  campaignFixture({ id: 1, name: 'Welcome series', channel: 'email', status: 'draft' }),
  campaignFixture({ id: 2, name: 'Flash sale', channel: 'sms', status: 'draft' }),
  campaignFixture({ id: 3, name: 'App banner', channel: 'inapp', status: 'draft' }),
  campaignFixture({
    id: 4,
    name: 'Christmas Eve',
    channel: 'push',
    status: 'scheduled',
    scheduledAt: '2099-12-24T12:00:00.000Z',
  }),
  campaignFixture({
    id: 5,
    name: 'New Year',
    channel: 'email',
    status: 'scheduled',
    scheduledAt: '2099-12-31T12:00:00.000Z',
  }),
  campaignFixture({ id: 6, name: 'Black Friday', channel: 'email', status: 'sent', scheduledAt: '2026-11-27T12:00:00.000Z' }),
  campaignFixture({ id: 7, name: 'Exit intent', channel: 'popup', status: 'sent' }),
  campaignFixture({ id: 8, name: 'Old promo', channel: 'sms', status: 'cancelled' }),
  campaignFixture({ id: 9, name: 'Removed', channel: 'email', status: 'deleted' }),
];

function setup(campaigns: RawMarketingCampaign[] = CAMPAIGNS, options: CampaignsBackendOptions = {}) {
  const backend = createCampaignsBackend(campaigns, options);
  vi.stubGlobal('fetch', backend.fetchMock);
  const onNavigate = vi.fn();
  render(<MarketingCampaignsView onNavigate={onNavigate} />);
  return { ...backend, onNavigate };
}

const kpiValue = (id: string) => screen.getByTestId(`marketing-campaigns-kpi-${id}-value`);
const channelCount = (channel: string) => screen.getByTestId(`marketing-campaigns-channel-${channel}-count`);

beforeEach(ensureWebStorage);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('MarketingCampaignsView — header (Historia 3)', () => {
  it('renders MARKETING CAMPAIGNS COMMAND HUB with the metrics of all the merchant campaigns', async () => {
    const { fetchMock } = setup();

    expect(screen.getByRole('heading', { level: 1, name: 'MARKETING CAMPAIGNS COMMAND HUB' })).toBeInTheDocument();
    await waitFor(() => expect(kpiValue('active')).toHaveTextContent('7'));
    expect(kpiValue('draft')).toHaveTextContent('3');
    expect(kpiValue('scheduled')).toHaveTextContent('2');
    expect(kpiValue('sent')).toHaveTextContent('2');
    expect(kpiValue('cancelled')).toHaveTextContent('1');
    expect(screen.getByText('8 total · 1 cancelled')).toBeInTheDocument();
    expect(screen.getByText(/^Next send Dec 24, 2099/)).toBeInTheDocument();

    // Desglose por canal: la campaña eliminada no cuenta.
    expect(channelCount('email')).toHaveTextContent('3');
    expect(channelCount('sms')).toHaveTextContent('2');
    expect(channelCount('push')).toHaveTextContent('1');
    expect(channelCount('inapp')).toHaveTextContent('1');
    expect(channelCount('popup')).toHaveTextContent('1');

    // Conteos por consulta (paginationMeta.total), no a partir de una página del listado.
    expect(listRequestUrls(fetchMock).filter((url) => url.searchParams.get('limit') === '1')).toHaveLength(9);
  });

  it('counts accurately beyond the 100-per-page limit of the API', async () => {
    setup(Array.from({ length: 230 }, (_, i) => campaignFixture({ id: i + 1, status: 'sent', channel: 'sms' })));
    await waitFor(() => expect(kpiValue('sent')).toHaveTextContent('230'));
    expect(channelCount('sms')).toHaveTextContent('230');
    expect(screen.getByText('230 campaigns across 5 channels')).toBeInTheDocument();
  });

  it('+ CREATE CAMPAIGN creates a DRAFT with POST and refreshes the header', async () => {
    const { fetchMock, store } = setup();
    await waitFor(() => expect(kpiValue('draft')).toHaveTextContent('3'));

    await userEvent.click(screen.getByRole('button', { name: '+ CREATE CAMPAIGN' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Campaign' });
    await userEvent.type(within(dialog).getByLabelText('Name *'), 'Spring launch');
    await userEvent.selectOptions(within(dialog).getByLabelText('Channel *'), 'popup');
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'New menu is here');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calledRoutes(fetchMock)).toContain('POST /marketing-campaigns');
    expect(store.at(-1)).toMatchObject({ name: 'Spring launch', channel: 'popup', status: 'draft' });
    expect(await screen.findByText('Campaign "Spring launch" created as draft.')).toBeInTheDocument();
    await waitFor(() => expect(kpiValue('draft')).toHaveTextContent('4'));
    expect(channelCount('popup')).toHaveTextContent('2');
    expect(kpiValue('active')).toHaveTextContent('8');
  });

  it('keeps the drawer open with the backend message when the creation fails', async () => {
    setup(CAMPAIGNS, {
      routes: {
        'POST /marketing-campaigns': () =>
          new Response(JSON.stringify({ statusCode: 404, message: 'Merchant not found' }), { status: 404 }),
      },
    });
    await userEvent.click(screen.getByRole('button', { name: '+ CREATE CAMPAIGN' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Campaign' });
    await userEvent.type(within(dialog).getByLabelText('Name *'), 'Spring launch');
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'New menu is here');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));

    expect(await within(dialog).findByText('Merchant not found')).toBeInTheDocument();
  });

  it('shows the metrics error in the header', async () => {
    setup(CAMPAIGNS, { failList: 500 });
    const header = screen.getByTestId('marketing-campaigns-header');
    expect(await within(header).findByRole('alert')).toHaveTextContent('Database unavailable');
  });

  it('goes back to the MARKETING SYSTEM COMMAND HUB', async () => {
    const { onNavigate } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'MARKETING SYSTEM COMMAND HUB' }));
    expect(onNavigate).toHaveBeenCalledWith(MARKETING_HUB_ID);
  });
});

const gridRows = () =>
  within(screen.getByRole('table', { name: 'Marketing campaigns' }))
    .getAllByRole('row')
    .slice(1);

describe('MarketingCampaignsView — grid (Historia 4)', () => {
  it('lists the merchant campaigns newest first, mapped to the MarketingCampaign columns', async () => {
    const { fetchMock } = setup();
    expect(screen.getAllByTestId('marketing-campaigns-skeleton-row')).toHaveLength(3);

    await screen.findByTestId('marketing-campaign-row-8');
    expect(gridRows().map((row) => row.getAttribute('data-testid'))).toEqual(
      [8, 7, 6, 5, 4, 3, 2, 1].map((id) => `marketing-campaign-row-${id}`),
    );
    // La campaña eliminada (baja lógica) no aparece.
    expect(screen.queryByTestId('marketing-campaign-row-9')).not.toBeInTheDocument();

    const row = screen.getByTestId('marketing-campaign-row-4');
    expect(within(row).getByText('#4')).toBeInTheDocument();
    expect(within(row).getByText('Christmas Eve')).toBeInTheDocument();
    expect(within(row).getByText('PUSH')).toBeInTheDocument();
    expect(within(row).getByText('Content of campaign 4')).toBeInTheDocument();
    expect(screen.getByTestId('marketing-campaign-4-status')).toHaveTextContent('Scheduled');
    expect(screen.getByTestId('marketing-campaign-4-meta')).toHaveTextContent(/^Merchant #7 · Updated /);
    expect(screen.getByText('8 campaigns')).toBeInTheDocument();

    const gridRequest = listRequestUrls(fetchMock).find((url) => url.searchParams.get('limit') === '10');
    expect(Object.fromEntries(gridRequest!.searchParams)).toEqual({
      page: '1',
      limit: '10',
      sortBy: 'createdAt',
      sortOrder: 'DESC',
    });
  });

  it('paginates with the server pagination', async () => {
    const { fetchMock } = setup(Array.from({ length: 23 }, (_, i) => campaignFixture({ id: i + 1 })));
    await waitFor(() => expect(gridRows()).toHaveLength(10));
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => expect(screen.getByText('Page 2 of 3')).toBeInTheDocument());
    const last = listRequestUrls(fetchMock).filter((url) => url.searchParams.get('limit') === '10').at(-1);
    expect(last?.searchParams.get('page')).toBe('2');
  });

  it('shows long content as an excerpt with the full text in a tooltip', async () => {
    const content = `${'Big weekend offer on every pizza and pasta dish. '.repeat(3)}Book now!`;
    setup([campaignFixture({ id: 1, content })]);
    const excerpt = await screen.findByTestId('marketing-campaign-1-content');
    expect(excerpt.textContent).toMatch(/…$/);
    await userEvent.hover(excerpt);
    expect(screen.getByRole('tooltip').textContent).toBe(content);
  });

  it('changes the status from the campaign drawer: the pill and the header update', async () => {
    const { fetchMock, store } = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'View campaign Flash sale' }));
    const dialog = await screen.findByRole('dialog', { name: 'Flash sale' });
    await waitFor(() => expect(kpiValue('cancelled')).toHaveTextContent('1'));

    await userEvent.click(within(within(dialog).getByRole('group', { name: 'Change status' })).getByRole('button', { name: 'Cancelled' }));

    await waitFor(() => expect(screen.getByTestId('marketing-campaign-2-status')).toHaveTextContent('Cancelled'));
    expect(screen.getByTestId('marketing-campaign-2-status')).toHaveAttribute('data-status', 'cancelled');
    expect(within(dialog).getByTestId('campaign-detail-status')).toHaveTextContent('Cancelled');
    expect(calledRoutes(fetchMock)).toContain('PUT /marketing-campaigns/2');
    expect(store.find((campaign) => campaign.id === 2)?.status).toBe('cancelled');
    expect(await screen.findByText('Campaign "Flash sale" is now CANCELLED.')).toBeInTheDocument();
    await waitFor(() => expect(kpiValue('cancelled')).toHaveTextContent('2'));
    expect(kpiValue('draft')).toHaveTextContent('2');
    expect(kpiValue('active')).toHaveTextContent('6');
  });

  it('keeps the previous pill and shows the error when the status change fails', async () => {
    setup(CAMPAIGNS, {
      routes: {
        'PUT /marketing-campaigns/2': () =>
          new Response(JSON.stringify({ statusCode: 404, message: 'Marketing campaign not found' }), { status: 404 }),
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'View campaign Flash sale' }));
    const dialog = await screen.findByRole('dialog', { name: 'Flash sale' });
    await userEvent.click(within(within(dialog).getByRole('group', { name: 'Change status' })).getByRole('button', { name: 'Sent' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Marketing campaign not found');
    expect(screen.getByTestId('marketing-campaign-2-status')).toHaveTextContent('Draft');
  });

  it('shows a new campaign at the top of the grid with its Draft pill', async () => {
    setup();
    await screen.findByTestId('marketing-campaign-row-8');
    await userEvent.click(screen.getByRole('button', { name: '+ CREATE CAMPAIGN' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Campaign' });
    await userEvent.type(within(dialog).getByLabelText('Name *'), 'Spring launch');
    await userEvent.type(within(dialog).getByLabelText('Content *'), 'New menu is here');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Campaign' }));

    await waitFor(() => expect(gridRows()[0]).toHaveTextContent('Spring launch'));
    expect(within(gridRows()[0]).getByText('Draft')).toBeInTheDocument();
  });

  it('shows the error state and recovers with Retry', async () => {
    const options: CampaignsBackendOptions = { failList: 500 };
    setup(CAMPAIGNS, options);
    const error = await screen.findByTestId('marketing-campaigns-error');
    expect(error).toHaveTextContent('Database unavailable');

    options.failList = undefined;
    await userEvent.click(within(error).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('marketing-campaign-row-8')).toBeInTheDocument();
    await waitFor(() => expect(kpiValue('active')).toHaveTextContent('7'));
  });

  it('shows the empty state and opens + CREATE CAMPAIGN from it', async () => {
    setup([]);
    expect(await screen.findByTestId('marketing-campaigns-empty-state')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create the first campaign' }));
    expect(await screen.findByRole('dialog', { name: 'New Campaign' })).toBeInTheDocument();
  });
});
