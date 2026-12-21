import { describe, expect, it } from 'vitest';
import {
  computeMessageLogMetrics,
  filterMessageLogs,
  formatRate,
  hasMessageLogFilters,
  messageLogSource,
} from './marketing-message-logs-metrics';
import { messageLog } from './marketing-message-logs-fixtures';

/** 10 logs: 4 EMAIL, 3 SMS, 2 PUSH, 1 INAPP; 2 delivered, 2 opened, 1 clicked, 3 sent, 2 bounced. */
const LOGS = [
  messageLog({ id: 1, channel: 'email', status: 'delivered' }),
  messageLog({ id: 2, channel: 'email', status: 'opened' }),
  messageLog({ id: 3, channel: 'email', status: 'clicked' }),
  messageLog({ id: 4, channel: 'email', status: 'bounced' }),
  messageLog({ id: 5, channel: 'sms', status: 'sent', campaign_id: null, automation_id: 3 }),
  messageLog({ id: 6, channel: 'sms', status: 'delivered', campaign_id: null, automation_id: 3 }),
  messageLog({ id: 7, channel: 'sms', status: 'bounced', campaign_id: null, automation_id: 4 }),
  messageLog({ id: 8, channel: 'push', status: 'sent', campaign_id: 9, automation_id: 3 }),
  messageLog({ id: 9, channel: 'push', status: 'opened', campaign_id: null, automation_id: null }),
  messageLog({ id: 10, channel: 'inapp', status: 'sent' }),
];

describe('Historia 20 — channel breakdown and delivery metrics', () => {
  it('counts logs by channel with their share of the total', () => {
    const metrics = computeMessageLogMetrics(LOGS);
    expect(metrics.total).toBe(10);
    expect(metrics.byChannel).toEqual({ email: 4, sms: 3, push: 2, inapp: 1 });
    expect(metrics.channelShare).toEqual({ email: 40, sms: 30, push: 20, inapp: 10 });
  });

  it('computes delivery, bounce, open and click rates', () => {
    const metrics = computeMessageLogMetrics(LOGS);
    expect(metrics.byStatus).toEqual({ sent: 3, delivered: 2, opened: 2, clicked: 1, bounced: 2 });
    // delivered + opened + clicked = 5 de 10.
    expect(metrics.delivered).toBe(5);
    expect(metrics.deliveryRate).toBe(50);
    expect(metrics.bounceRate).toBe(20);
    // opened + clicked = 3 de 5 entregados; 1 clic de 5.
    expect(metrics.openRate).toBe(60);
    expect(metrics.clickRate).toBe(20);
  });

  it('breaks logs down by source (campaign, automation, both, direct)', () => {
    expect(computeMessageLogMetrics(LOGS).bySource).toEqual({ campaign: 5, automation: 3, both: 1, direct: 1 });
    expect(messageLogSource({ campaign_id: 1, automation_id: null })).toBe('campaign');
    expect(messageLogSource({ campaign_id: null, automation_id: 2 })).toBe('automation');
  });

  it('ignores logically deleted logs and returns null rates without a base', () => {
    const metrics = computeMessageLogMetrics([messageLog({ id: 1, record_status: 'deleted' })]);
    expect(metrics.total).toBe(0);
    expect(metrics.deliveryRate).toBeNull();
    expect(metrics.channelShare.email).toBeNull();
    expect(formatRate(metrics.deliveryRate)).toBe('—');
    expect(formatRate(66.6666)).toBe('66.7%');
  });
});

describe('Historia 20 — search and chip filters', () => {
  it('matches the exact customer or log ID for numeric searches', () => {
    const rows = [
      messageLog({ id: 1, customer_id: 42 }),
      messageLog({ id: 42, customer_id: 7 }),
      messageLog({ id: 3, customer_id: 142 }),
    ];
    expect(filterMessageLogs(rows, { search: '#42', channel: '', status: '' }).map((r) => r.id)).toEqual([1, 42]);
  });

  it('searches names, emails, sources, channel, status and metadata case-insensitively', () => {
    const rows = [
      messageLog({ id: 1, customer_name: 'Ana Pérez', metadata: '{"subject":"Welcome"}' }),
      messageLog({ id: 2, customer_name: 'Luis', customer_email: 'luis@x.com', campaign_name: 'Black Friday', metadata: null }),
      messageLog({ id: 3, customer_name: 'Eva', automation_name: 'Birthday coupon', campaign_name: null, metadata: 'n/a' }),
    ];
    const ids = (search: string) => filterMessageLogs(rows, { search, channel: '', status: '' }).map((r) => r.id);
    expect(ids('welcome')).toEqual([1]);
    expect(ids('LUIS@')).toEqual([2]);
    expect(ids('friday')).toEqual([2]);
    expect(ids('birthday')).toEqual([3]);
  });

  it('combines the search with the channel and status chips', () => {
    const ids = (channel: '' | 'email' | 'sms', status: '' | 'bounced') =>
      filterMessageLogs(LOGS, { search: '', channel, status }).map((r) => r.id);
    expect(ids('sms', '')).toEqual([5, 6, 7]);
    expect(ids('', 'bounced')).toEqual([4, 7]);
    expect(ids('email', 'bounced')).toEqual([4]);
    expect(hasMessageLogFilters({ search: ' ', channel: '', status: '' })).toBe(false);
    expect(hasMessageLogFilters({ search: '', channel: 'sms', status: '' })).toBe(true);
  });
});
