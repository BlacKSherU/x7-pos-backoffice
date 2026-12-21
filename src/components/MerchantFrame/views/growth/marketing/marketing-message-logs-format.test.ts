import { describe, expect, it } from 'vitest';
import {
  MESSAGE_LOG_CHANNEL_META,
  MESSAGE_LOG_STATUS_META,
  formatJsonScalar,
  formatMessageLogTimestamp,
  parseMessageLogMetadata,
  previewJsonNode,
  summarizeJsonNode,
} from './marketing-message-logs-format';
import { MARKETING_MESSAGE_LOG_CHANNELS, MARKETING_MESSAGE_LOG_STATUSES } from './marketing-message-logs-types';

describe('Historia 19 — metadata parsing', () => {
  it('parses JSON objects and arrays as trees', () => {
    expect(parseMessageLogMetadata('{"subject":"Welcome","templateId":1}')).toEqual({
      kind: 'json',
      value: { subject: 'Welcome', templateId: 1 },
    });
    expect(parseMessageLogMetadata('  [1, 2]  ')).toEqual({ kind: 'json', value: [1, 2] });
  });

  it('treats plain text, broken JSON and JSON scalars as text', () => {
    expect(parseMessageLogMetadata('Delivered by SES')).toEqual({ kind: 'text', text: 'Delivered by SES' });
    expect(parseMessageLogMetadata('{"subject": ')).toEqual({ kind: 'text', text: '{"subject": ' });
    expect(parseMessageLogMetadata('42')).toEqual({ kind: 'text', text: '42' });
    expect(parseMessageLogMetadata('"quoted"')).toEqual({ kind: 'text', text: '"quoted"' });
  });

  it('reports empty metadata', () => {
    expect(parseMessageLogMetadata(null)).toEqual({ kind: 'empty' });
    expect(parseMessageLogMetadata('   ')).toEqual({ kind: 'empty' });
  });

  it('summarizes collapsed nodes as {n keys} / [n items]', () => {
    expect(summarizeJsonNode({ a: 1, b: 2, c: 3 })).toBe('{3 keys}');
    expect(summarizeJsonNode({ a: 1 })).toBe('{1 key}');
    expect(summarizeJsonNode([1, 2])).toBe('[2 items]');
    expect(summarizeJsonNode(['x'])).toBe('[1 item]');
    expect(summarizeJsonNode({})).toBe('{0 keys}');
  });

  it('previews the first keys of an object', () => {
    expect(previewJsonNode({ subject: 'a', templateId: 1, tags: [], provider: {} })).toBe('{ subject, templateId, tags, … }');
    expect(previewJsonNode({ subject: 'a' })).toBe('{ subject }');
    expect(previewJsonNode({})).toBe('{}');
    expect(previewJsonNode([1, 2, 3])).toBe('[3 items]');
  });

  it('formats scalars like JSON', () => {
    expect(formatJsonScalar('hi')).toBe('"hi"');
    expect(formatJsonScalar(3)).toBe('3');
    expect(formatJsonScalar(false)).toBe('false');
    expect(formatJsonScalar(null)).toBe('null');
  });
});

describe('Historia 19 — channel badges and status pills', () => {
  it('gives every channel a distinct icon and colour, labelled as in the story', () => {
    const labels = MARKETING_MESSAGE_LOG_CHANNELS.map((channel) => MESSAGE_LOG_CHANNEL_META[channel].label);
    expect(labels).toEqual(['EMAIL', 'SMS', 'PUSH', 'INAPP']);
    const icons = new Set(MARKETING_MESSAGE_LOG_CHANNELS.map((channel) => MESSAGE_LOG_CHANNEL_META[channel].icon));
    const badges = new Set(MARKETING_MESSAGE_LOG_CHANNELS.map((channel) => MESSAGE_LOG_CHANNEL_META[channel].badge));
    expect(icons.size).toBe(4);
    expect(badges.size).toBe(4);
  });

  it('gives every delivery status its own pill', () => {
    const pills = new Set(MARKETING_MESSAGE_LOG_STATUSES.map((status) => MESSAGE_LOG_STATUS_META[status].pill));
    expect(pills.size).toBe(MARKETING_MESSAGE_LOG_STATUSES.length);
    expect(MESSAGE_LOG_STATUS_META.bounced.pill).toContain('red');
  });

  it('formats timestamps or shows a dash', () => {
    expect(formatMessageLogTimestamp(null)).toBe('—');
    expect(formatMessageLogTimestamp('not a date')).toBe('not a date');
    expect(formatMessageLogTimestamp('2026-12-01T10:00:00.000Z')).toMatch(/Dec 01, 2026/);
  });
});
