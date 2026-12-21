import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MESSAGE_LOG_RETENTION,
  MESSAGE_LOG_RETENTION_OPTIONS,
  archivedMessageLogs,
  buildComplianceCsv,
  buildLogsReportCsv,
  complianceCsvFilename,
  logsReportFilename,
  retentionCutoff,
} from './marketing-message-logs-quick-actions';
import { messageLog } from './marketing-message-logs-fixtures';

const NOW = new Date('2026-12-20T12:00:00.000Z');

describe('Historia 18 — PURGE ARCHIVED LOGS retention', () => {
  it('offers 30/60/90/180/365 days with 90 by default', () => {
    expect(MESSAGE_LOG_RETENTION_OPTIONS).toEqual([30, 60, 90, 180, 365]);
    expect(DEFAULT_MESSAGE_LOG_RETENTION).toBe(90);
    expect(retentionCutoff(90, NOW).toISOString()).toBe('2026-09-21T12:00:00.000Z');
  });

  it('selects the logs sent before the cutoff (created_at when sent_at is missing)', () => {
    const rows = [
      messageLog({ id: 1, sent_at: '2026-12-01T00:00:00.000Z' }),
      messageLog({ id: 2, sent_at: '2026-09-01T00:00:00.000Z' }),
      messageLog({ id: 3, sent_at: '2025-11-01T00:00:00.000Z' }),
      messageLog({ id: 4, sent_at: null, created_at: '2026-01-01T00:00:00.000Z' }),
      messageLog({ id: 5, sent_at: null, created_at: null }),
    ];
    expect(archivedMessageLogs(rows, 90, NOW).map((r) => r.id)).toEqual([2, 3, 4]);
    expect(archivedMessageLogs(rows, 365, NOW).map((r) => r.id)).toEqual([3]);
    expect(archivedMessageLogs(rows, 30, NOW).map((r) => r.id)).toEqual([2, 3, 4]);
  });
});

describe('Historia 18 — EXPORT COMPLIANCE CSV', () => {
  it('writes one line per message with customer, source, record status and raw metadata', () => {
    const csv = buildComplianceCsv([
      messageLog({ id: 1, metadata: '{"subject":"Hi, there"}' }),
      messageLog({
        id: 2,
        channel: 'sms',
        status: 'bounced',
        campaign_id: null,
        campaign_name: null,
        automation_id: 3,
        automation_name: 'Birthday coupon',
        metadata: '=cmd()',
      }),
    ]);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe(
      'Log ID,Sent At,Channel,Status,Customer ID,Customer Name,Customer Email,Source,Campaign ID,Campaign Name,Automation ID,Automation Name,Record Status,Created At,Metadata',
    );
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('1,2026-12-01T10:00:00.000Z,EMAIL,DELIVERED,42,Ana Pérez,ana@example.com,Campaign,7,Summer Sale,,,ACTIVE');
    expect(lines[1]).toContain('"{""subject"":""Hi, there""}"');
    expect(lines[2]).toContain('SMS,BOUNCED');
    expect(lines[2]).toContain('Automation,,,3,Birthday coupon');
    // Las fórmulas se neutralizan con un apóstrofo.
    expect(lines[2].endsWith(",'=cmd()")).toBe(true);
    expect(complianceCsvFilename(new Date(2026, 11, 5))).toBe('marketing-message-logs-compliance-2026-12-05.csv');
  });
});

describe('Historia 20 — + EXPORT LOGS REPORT', () => {
  it('aggregates totals by channel, status and source', () => {
    const csv = buildLogsReportCsv(
      [
        messageLog({ id: 1, channel: 'email', status: 'delivered' }),
        messageLog({ id: 2, channel: 'email', status: 'bounced' }),
        messageLog({ id: 3, channel: 'sms', status: 'clicked', campaign_id: null, automation_id: 3 }),
        messageLog({ id: 4, channel: 'push', status: 'sent' }),
      ],
      { now: NOW, scope: 'All 4 logs' },
    );
    const lines = csv.trim().split('\r\n');
    expect(lines).toContain('Generated At,2026-12-20T12:00:00.000Z');
    expect(lines).toContain('Scope,All 4 logs');
    expect(lines).toContain('Section,Metric,Count,Share');
    expect(lines).toContain('Summary,Total logs,4,100.0%');
    expect(lines).toContain('Summary,Delivered (delivered + opened + clicked),2,50.0%');
    expect(lines).toContain('Summary,Bounced,1,25.0%');
    expect(lines).toContain('Channel,EMAIL,2,50.0%');
    expect(lines).toContain('Channel,SMS,1,25.0%');
    expect(lines).toContain('Channel,INAPP,0,0.0%');
    expect(lines).toContain('Status,CLICKED,1,25.0%');
    expect(lines).toContain('Source,Campaign,3,75.0%');
    expect(lines).toContain('Source,Automation,1,25.0%');
    expect(logsReportFilename(new Date(2026, 11, 5))).toBe('marketing-message-logs-report-2026-12-05.csv');
  });
});
