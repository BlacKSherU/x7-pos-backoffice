import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import {
  MarketingMessageLogsQuickLaunch,
  type MarketingMessageLogsQuickLaunchProps,
} from './MarketingMessageLogsQuickLaunch';
import { messageLog, messageLogsPage, rawMessageLog } from './marketing-message-logs-fixtures';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

/** Enviados hace 10, 45, 100, 200 y 400 días. */
const ROWS = [
  messageLog({ id: 1, sent_at: daysAgo(10) }),
  messageLog({ id: 2, sent_at: daysAgo(45) }),
  messageLog({ id: 3, sent_at: daysAgo(100) }),
  messageLog({ id: 4, sent_at: daysAgo(200) }),
  messageLog({ id: 5, sent_at: daysAgo(400) }),
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderBar(overrides: Partial<MarketingMessageLogsQuickLaunchProps> = {}) {
  const props: MarketingMessageLogsQuickLaunchProps = {
    rows: ROWS,
    totalRows: ROWS.length,
    filtered: false,
    onCompleted: vi.fn(),
    onReindexed: vi.fn(),
    onNotify: vi.fn(),
    ...overrides,
  };
  render(<MarketingMessageLogsQuickLaunch {...props} />);
  return props;
}

describe('Historia 18 — Message Logs quick launch bar', () => {
  it('renders persistently above the NavHub footer with the three actions', () => {
    renderBar();
    const toolbar = screen.getByRole('toolbar', { name: 'Message Logs quick launch' });
    expect(toolbar.className).toContain('sticky bottom-10 md:bottom-6 z-30');
    expect(within(toolbar).getAllByRole('button').map((button) => button.textContent?.replace(/^[a-z_]+/, ''))).toEqual([
      'PURGE ARCHIVED LOGS',
      'EXPORT COMPLIANCE CSV',
      'RE-INDEX LOGS',
    ]);
    expect(screen.getByTestId('message-logs-quick-launch-scope')).toHaveTextContent('Purge and export act on all 5 logs');
  });

  it('disables the actions while the logs load', () => {
    renderBar({ disabled: true });
    for (const name of ['PURGE ARCHIVED LOGS', 'EXPORT COMPLIANCE CSV', 'RE-INDEX LOGS']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });
});

describe('Historia 18 — PURGE ARCHIVED LOGS', () => {
  it('asks for a retention period (90 days by default) and soft-deletes the older logs', async () => {
    const fetchMock = fakeBackend({
      'DELETE /marketing-message-logs/3': { data: rawMessageLog({ id: 3, recordStatus: 'deleted' }) },
      'DELETE /marketing-message-logs/4': { data: rawMessageLog({ id: 4, recordStatus: 'deleted' }) },
      'DELETE /marketing-message-logs/5': { data: rawMessageLog({ id: 5, recordStatus: 'deleted' }) },
    });
    vi.stubGlobal('fetch', fetchMock);
    const props = renderBar();

    await userEvent.click(screen.getByRole('button', { name: 'PURGE ARCHIVED LOGS' }));
    const dialog = screen.getByRole('dialog');
    const select = within(dialog).getByRole('combobox', { name: 'Retention period' });
    expect(select).toHaveValue('90');
    expect(within(select).getAllByRole('option').map((option) => option.getAttribute('value'))).toEqual([
      '30',
      '60',
      '90',
      '180',
      '365',
    ]);
    expect(within(dialog).getByTestId('purge-archived-summary')).toHaveTextContent('3 logs sent before');

    await userEvent.selectOptions(select, '365');
    expect(within(dialog).getByTestId('purge-archived-summary')).toHaveTextContent('1 log sent before');
    await userEvent.selectOptions(select, '30');
    expect(within(dialog).getByTestId('purge-archived-summary')).toHaveTextContent('4 logs sent before');
    await userEvent.selectOptions(select, '90');

    await userEvent.click(within(dialog).getByRole('button', { name: 'CONFIRM PURGE' }));

    await waitFor(() => expect(props.onCompleted).toHaveBeenCalled());
    expect(calledRoutes(fetchMock).sort()).toEqual([
      'DELETE /marketing-message-logs/3',
      'DELETE /marketing-message-logs/4',
      'DELETE /marketing-message-logs/5',
    ]);
    expect(props.onNotify).toHaveBeenCalledWith('3 archived logs older than 90 days purged.', 'success');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cannot confirm when no log is older than the retention period', async () => {
    renderBar({ rows: [ROWS[0]], totalRows: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'PURGE ARCHIVED LOGS' }));
    expect(screen.getByTestId('purge-archived-summary')).toHaveTextContent('nothing to purge');
    expect(screen.getByRole('button', { name: 'CONFIRM PURGE' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reports partial failures', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        'DELETE /marketing-message-logs/3': { data: rawMessageLog({ id: 3, recordStatus: 'deleted' }) },
        'DELETE /marketing-message-logs/4': () => jsonResponse({ message: 'Marketing message log not found' }, 404),
        'DELETE /marketing-message-logs/5': { data: rawMessageLog({ id: 5, recordStatus: 'deleted' }) },
      }),
    );
    const props = renderBar();
    await userEvent.click(screen.getByRole('button', { name: 'PURGE ARCHIVED LOGS' }));
    await userEvent.click(screen.getByRole('button', { name: 'CONFIRM PURGE' }));
    await waitFor(() =>
      expect(props.onNotify).toHaveBeenCalledWith(
        '2 of 3 archived logs purged; 1 failed: Marketing message log not found',
        'error',
      ),
    );
    expect(props.onCompleted).toHaveBeenCalled();
  });
});

describe('Historia 18 — EXPORT COMPLIANCE CSV', () => {
  it('downloads one CSV line per filtered message', async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:compliance');
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const props = renderBar({ rows: ROWS.slice(0, 2), filtered: true });

    expect(screen.getByTestId('message-logs-quick-launch-scope')).toHaveTextContent('2 of 5 logs (filtered)');
    await userEvent.click(screen.getByRole('button', { name: 'EXPORT COMPLIANCE CSV' }));

    expect(click).toHaveBeenCalledTimes(1);
    const csv = await createObjectURL.mock.calls[0][0].text();
    const lines = csv.replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/^Log ID,Sent At,Channel,Status,Customer ID,Customer Name,Customer Email/);
    expect(props.onNotify).toHaveBeenCalledWith(
      'Exported 2 message logs to marketing-message-logs-compliance-2026-12-20.csv.',
      'success',
    );
  });
});

describe('Historia 18 — RE-INDEX LOGS', () => {
  it('reloads every page and reports re-indexed, duplicate and non-JSON counts', async () => {
    const fetchMock = fakeBackend({
      '/marketing-message-logs': messageLogsPage([
        rawMessageLog({ id: 1, sentAt: '2026-12-01T10:00:00.000Z' }),
        rawMessageLog({ id: 2, sentAt: '2026-12-05T10:00:00.000Z', metadata: 'plain text' }),
        rawMessageLog({ id: 1, sentAt: '2026-12-01T10:00:00.000Z' }),
      ]),
    });
    vi.stubGlobal('fetch', fetchMock);
    const props = renderBar();

    await userEvent.click(screen.getByRole('button', { name: 'RE-INDEX LOGS' }));

    await waitFor(() => expect(props.onReindexed).toHaveBeenCalled());
    const rows = (props.onReindexed as ReturnType<typeof vi.fn>).mock.calls[0][0] as Array<{ id: number }>;
    expect(rows.map((row) => row.id)).toEqual([2, 1]);
    expect(props.onNotify).toHaveBeenCalledWith(
      'Re-indexed 2 logs · 1 duplicate discarded · 1 log with non-JSON metadata.',
      'success',
    );
  });

  it('reports a re-index failure', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({ '/marketing-message-logs': () => jsonResponse({ message: 'Database unavailable' }, 500) }),
    );
    const props = renderBar();
    await userEvent.click(screen.getByRole('button', { name: 'RE-INDEX LOGS' }));
    await waitFor(() => expect(props.onNotify).toHaveBeenCalledWith('Database unavailable', 'error'));
    expect(props.onReindexed).not.toHaveBeenCalled();
  });
});
