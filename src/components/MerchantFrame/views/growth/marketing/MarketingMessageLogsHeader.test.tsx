import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingMessageLogsHeader, type MarketingMessageLogsHeaderProps } from './MarketingMessageLogsHeader';
import { messageLog } from './marketing-message-logs-fixtures';
import { MARKETING_HUB_LABEL } from './marketing-navigation';

afterEach(cleanup);

/** 5 EMAIL, 2 SMS, 2 PUSH, 1 INAPP; 6 entregados (3 delivered, 2 opened, 1 clicked), 1 rebotado, 3 enviados. */
const ROWS = [
  messageLog({ id: 1, channel: 'email', status: 'delivered' }),
  messageLog({ id: 2, channel: 'email', status: 'delivered' }),
  messageLog({ id: 3, channel: 'email', status: 'opened' }),
  messageLog({ id: 4, channel: 'email', status: 'clicked' }),
  messageLog({ id: 5, channel: 'email', status: 'bounced' }),
  messageLog({ id: 6, channel: 'sms', status: 'sent', campaign_id: null, automation_id: 3 }),
  messageLog({ id: 7, channel: 'sms', status: 'delivered', campaign_id: null, automation_id: 3 }),
  messageLog({ id: 8, channel: 'push', status: 'opened', campaign_id: null, automation_id: 4 }),
  messageLog({ id: 9, channel: 'push', status: 'sent' }),
  messageLog({ id: 10, channel: 'inapp', status: 'sent' }),
];

function renderHeader(overrides: Partial<MarketingMessageLogsHeaderProps> = {}) {
  const props: MarketingMessageLogsHeaderProps = {
    rows: ROWS,
    loading: false,
    error: null,
    search: '',
    onSearchChange: vi.fn(),
    channelFilter: '',
    onChannelFilterChange: vi.fn(),
    statusFilter: '',
    onStatusFilterChange: vi.fn(),
    matchingCount: ROWS.length,
    onClearFilters: vi.fn(),
    onBackToHub: vi.fn(),
    onRefresh: vi.fn(),
    onExportReport: vi.fn(),
    ...overrides,
  };
  render(<MarketingMessageLogsHeader {...props} />);
  return props;
}

const kpi = (id: string) => screen.getByTestId(`message-logs-kpi-${id}-value`);

describe('Historia 20 — Message Logs header', () => {
  it('renders the title MARKETING MESSAGE LOGS AUDIT HUB with the marketing chrome', () => {
    const props = renderHeader();
    expect(screen.getByRole('heading', { level: 1, name: 'MARKETING MESSAGE LOGS AUDIT HUB' })).toBeInTheDocument();
    expect(screen.getByTestId('marketing-breadcrumb')).toHaveTextContent('Growth / Marketing / Message Logs');
    fireEvent.click(screen.getByRole('button', { name: MARKETING_HUB_LABEL }));
    expect(props.onBackToHub).toHaveBeenCalled();
  });

  it('computes the channel breakdown (EMAIL, SMS, PUSH, INAPP) with each share of the total', () => {
    renderHeader();
    expect(kpi('total')).toHaveTextContent('10');
    expect(screen.getByTestId('message-logs-channel-email-count')).toHaveTextContent('5');
    expect(screen.getByTestId('message-logs-channel-email-share')).toHaveTextContent('50%');
    expect(screen.getByTestId('message-logs-channel-sms-count')).toHaveTextContent('2');
    expect(screen.getByTestId('message-logs-channel-sms-share')).toHaveTextContent('20%');
    expect(screen.getByTestId('message-logs-channel-push-count')).toHaveTextContent('2');
    expect(screen.getByTestId('message-logs-channel-inapp-count')).toHaveTextContent('1');
    expect(screen.getByTestId('message-logs-channel-inapp-share')).toHaveTextContent('10%');
  });

  it('summarizes delivery success, bounces, opens and clicks', () => {
    renderHeader();
    // delivered + opened + clicked = 6 de 10.
    expect(kpi('delivery')).toHaveTextContent('60%');
    expect(kpi('bounce')).toHaveTextContent('10%');
    // opened + clicked = 3 de 6 entregados; 1 clic de 6.
    expect(kpi('open-rate')).toHaveTextContent('50%');
    expect(kpi('click-rate')).toHaveTextContent('16.7%');
    expect(screen.getByTestId('message-logs-status-bounced-count')).toHaveTextContent('1');
  });

  it('breaks logs down by campaign and automation source', () => {
    renderHeader();
    expect(screen.getByTestId('message-logs-source-campaign')).toHaveTextContent('7 · 70%');
    expect(screen.getByTestId('message-logs-source-automation')).toHaveTextContent('3 · 30%');
    expect(screen.queryByTestId('message-logs-source-direct')).not.toBeInTheDocument();
  });

  it('filters by channel and status chips and by search', () => {
    const props = renderHeader();
    fireEvent.click(screen.getByTestId('message-logs-channel-filter-sms'));
    expect(props.onChannelFilterChange).toHaveBeenCalledWith('sms');
    fireEvent.click(screen.getByTestId('message-logs-status-filter-bounced'));
    expect(props.onStatusFilterChange).toHaveBeenCalledWith('bounced');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search message logs' }), { target: { value: '42' } });
    expect(props.onSearchChange).toHaveBeenCalledWith('42');
  });

  it('shows the active filters and lets the user clear them', () => {
    const props = renderHeader({ channelFilter: 'sms', matchingCount: 2 });
    expect(screen.getByTestId('message-logs-channel-filter-sms')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('message-logs-filter-summary')).toHaveTextContent('2 of 10 logs match');
    // Un clic en el chip activo lo desactiva.
    fireEvent.click(screen.getByTestId('message-logs-channel-filter-sms'));
    expect(props.onChannelFilterChange).toHaveBeenCalledWith('');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(props.onClearFilters).toHaveBeenCalled();
  });

  it('+ EXPORT LOGS REPORT triggers the export and is disabled when there is nothing to export', () => {
    const props = renderHeader();
    fireEvent.click(screen.getByRole('button', { name: '+ EXPORT LOGS REPORT' }));
    expect(props.onExportReport).toHaveBeenCalledTimes(1);
    cleanup();
    renderHeader({ matchingCount: 0, search: 'zzz' });
    expect(screen.getByRole('button', { name: '+ EXPORT LOGS REPORT' })).toBeDisabled();
  });

  it('shows placeholders while loading and the load error', () => {
    renderHeader({ loading: true, rows: [] });
    expect(kpi('total')).toHaveTextContent('…');
    expect(screen.getByTestId('message-logs-filter-summary')).toHaveTextContent('Loading message logs…');
    cleanup();
    renderHeader({ error: 'Feature not available', rows: [] });
    expect(screen.getByTestId('message-logs-filter-summary')).toHaveTextContent('Feature not available');
    expect(kpi('delivery')).toHaveTextContent('—');
  });
});
