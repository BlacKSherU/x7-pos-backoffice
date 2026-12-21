import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingMessageLogsGrid, type MarketingMessageLogsGridProps } from './MarketingMessageLogsGrid';
import { messageLog } from './marketing-message-logs-fixtures';

afterEach(cleanup);

function renderGrid(overrides: Partial<MarketingMessageLogsGridProps> = {}) {
  const props: MarketingMessageLogsGridProps = {
    rows: [messageLog()],
    loading: false,
    error: null,
    page: 1,
    pageSize: 10,
    total: 1,
    onPageChange: vi.fn(),
    onOpenCampaign: vi.fn(),
    onOpenAutomation: vi.fn(),
    onOpenCustomer: vi.fn(),
    ...overrides,
  };
  render(<MarketingMessageLogsGrid {...props} />);
  return props;
}

describe('Historia 19 — Message Logs grid columns', () => {
  it('shows the story columns in order', () => {
    renderGrid();
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers).toEqual([
      'ID',
      'Campaign ID',
      'Automation ID',
      'Customer ID',
      'Channel',
      'Status',
      'Sent At',
      'Metadata',
      'Record Status',
    ]);
    const row = screen.getByTestId('message-log-row-1');
    expect(within(row).getByText('#1')).toHaveAttribute('title', expect.stringContaining('Created'));
    expect(within(row).getByText('Summer Sale')).toBeInTheDocument();
    expect(within(row).getByText('Ana Pérez')).toBeInTheDocument();
    expect(row.querySelector('time')).toHaveAttribute('dateTime', '2026-12-01T10:00:00.000Z');
    expect(screen.getByTestId('message-log-1-record-status')).toHaveTextContent('ACTIVE');
  });

  it('renders a distinct channel badge for every channel and a pill for every status', () => {
    const rows = [
      messageLog({ id: 1, channel: 'email', status: 'sent' }),
      messageLog({ id: 2, channel: 'sms', status: 'delivered' }),
      messageLog({ id: 3, channel: 'push', status: 'opened' }),
      messageLog({ id: 4, channel: 'inapp', status: 'clicked' }),
      messageLog({ id: 5, channel: 'email', status: 'bounced' }),
    ];
    renderGrid({ rows, total: rows.length });

    const badges = rows.slice(0, 4).map((row) => screen.getByTestId(`message-log-${row.id}-channel`));
    expect(badges.map((badge) => badge.textContent)).toEqual(['mailEMAIL', 'smsSMS', 'notifications_activePUSH', 'phone_iphoneINAPP']);
    expect(new Set(badges.map((badge) => badge.className)).size).toBe(4);

    const pills = rows.map((row) => screen.getByTestId(`message-log-${row.id}-status`));
    expect(pills.map((pill) => pill.textContent?.replace(/^[a-z_]+/, ''))).toEqual([
      'SENT',
      'DELIVERED',
      'OPENED',
      'CLICKED',
      'BOUNCED',
    ]);
    expect(new Set(pills.map((pill) => pill.className)).size).toBe(5);
    expect(pills[4].className).toContain('bg-red-100');
    expect(screen.getByTestId('message-log-row-5').className).toContain('border-l-red-500');
  });
});

describe('Historia 19 — metadata preview tree', () => {
  it('collapses JSON metadata to a {n keys} summary and expands it into a tree', async () => {
    renderGrid();
    expect(screen.getByTestId('message-log-1-metadata-summary')).toHaveTextContent('{4 keys}');
    expect(screen.queryByTestId('message-log-1-metadata-tree')).not.toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: 'Expand metadata of log #1' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);

    const tree = screen.getByTestId('message-log-1-metadata-tree');
    expect(screen.getByRole('button', { name: 'Collapse metadata of log #1' })).toHaveAttribute('aria-expanded', 'true');
    expect(within(tree).getByTestId('metadata-node-1.subject')).toHaveTextContent('"subject": "Welcome"');
    expect(within(tree).getByTestId('metadata-node-1.templateId')).toHaveTextContent('"templateId": 1');
    // Los nodos anidados empiezan plegados con su resumen.
    const provider = within(tree).getByTestId('metadata-node-1.provider');
    expect(provider).toHaveTextContent('"provider": {2 keys}');
    expect(within(tree).getByTestId('metadata-node-1.tags')).toHaveTextContent('"tags": [2 items]');
    expect(within(tree).queryByTestId('metadata-node-1.provider.name')).not.toBeInTheDocument();

    await userEvent.click(within(provider).getByRole('button'));
    expect(within(tree).getByTestId('metadata-node-1.provider.name')).toHaveTextContent('"name": "SES"');

    await userEvent.click(within(tree).getByTestId('metadata-node-1.tags').querySelector('button') as HTMLElement);
    expect(within(tree).getByTestId('metadata-node-1.tags.0')).toHaveTextContent('0: "vip"');

    await userEvent.click(screen.getByRole('button', { name: 'Collapse metadata of log #1' }));
    expect(screen.queryByTestId('message-log-1-metadata-tree')).not.toBeInTheDocument();
  });

  it('shows non-JSON metadata as truncated text with a tooltip, and a dash when empty', () => {
    const long = 'Provider accepted the message for delivery after two retries on the secondary gateway';
    renderGrid({
      rows: [messageLog({ id: 1, metadata: long }), messageLog({ id: 2, metadata: null })],
      total: 2,
    });
    const text = screen.getByTestId('message-log-1-metadata-text');
    expect(text).toHaveAttribute('title', long);
    expect(text.querySelector('.truncate')).toHaveTextContent(long);
    expect(within(screen.getByTestId('message-log-row-2')).getByText('No metadata')).toBeInTheDocument();
  });
});

describe('Historia 19 — source references link back to their configuration', () => {
  it('links the campaign, the automation and the customer to their screens', () => {
    renderGrid({
      rows: [
        messageLog({ id: 1 }),
        messageLog({ id: 2, campaign_id: null, campaign_name: null, automation_id: 3, automation_name: 'Birthday coupon' }),
      ],
      total: 2,
    });
    expect(screen.getByRole('link', { name: 'Open campaign #7' })).toHaveAttribute(
      'href',
      '/app/marketing-system/marketing-campaign?campaignId=7',
    );
    expect(screen.getByRole('link', { name: 'Open automation #3' })).toHaveAttribute(
      'href',
      '/app/marketing-system/marketing-automation?automationId=3',
    );
    expect(screen.getAllByRole('link', { name: 'Open customer #42 details' })[0]).toHaveAttribute(
      'href',
      '/customers?customerId=42',
    );
    // Sin origen: guion accesible.
    expect(within(screen.getByTestId('message-log-row-1')).getByText('No automation')).toBeInTheDocument();
    expect(within(screen.getByTestId('message-log-row-2')).getByText('No campaign')).toBeInTheDocument();
  });

  it('opens the linked records through SPA navigation on a plain click', async () => {
    const props = renderGrid({
      rows: [messageLog({ id: 1, automation_id: 3, automation_name: 'Birthday coupon' })],
    });
    await userEvent.click(screen.getByRole('link', { name: 'Open campaign #7' }));
    expect(props.onOpenCampaign).toHaveBeenCalledWith(7);
    await userEvent.click(screen.getByRole('link', { name: 'Open automation #3' }));
    expect(props.onOpenAutomation).toHaveBeenCalledWith(3);
    await userEvent.click(screen.getByRole('link', { name: 'Open customer #42 details' }));
    expect(props.onOpenCustomer).toHaveBeenCalledWith(42);
  });

  it('leaves modified clicks to the browser (new tab)', () => {
    const props = renderGrid();
    // Se anota si el grid canceló la navegación y luego se cancela aquí (jsdom no navega).
    let preventedByGrid: boolean | null = null;
    const probe = (event: Event) => {
      preventedByGrid = event.defaultPrevented;
      event.preventDefault();
    };
    document.addEventListener('click', probe);
    fireEvent.click(screen.getByRole('link', { name: 'Open campaign #7' }), { ctrlKey: true });
    document.removeEventListener('click', probe);
    expect(preventedByGrid).toBe(false);
    expect(props.onOpenCampaign).not.toHaveBeenCalled();
  });
});

describe('Historia 19 — grid states', () => {
  it('shows skeleton rows while loading', () => {
    renderGrid({ rows: [], loading: true, total: 0 });
    expect(screen.getAllByTestId('message-logs-skeleton-row')).toHaveLength(3);
  });

  it('shows the empty state with or without filters', async () => {
    const onClearFilters = vi.fn();
    renderGrid({ rows: [], total: 0, hasActiveFilters: true, onClearFilters });
    expect(screen.getByTestId('message-logs-empty-state')).toHaveTextContent('No message logs match');
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onClearFilters).toHaveBeenCalled();
    cleanup();
    renderGrid({ rows: [], total: 0 });
    expect(screen.getByTestId('message-logs-empty-state')).toHaveTextContent('No messages have been logged yet.');
  });

  it('shows the error state with retry', async () => {
    const onRetry = vi.fn();
    renderGrid({ error: 'Database unavailable', onRetry });
    expect(screen.getByRole('alert')).toHaveTextContent('Database unavailable');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('paginates', async () => {
    const onPageChange = vi.fn();
    renderGrid({ total: 25, onPageChange });
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
