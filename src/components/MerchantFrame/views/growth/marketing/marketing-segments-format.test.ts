import { describe, expect, it } from 'vitest';
import {
  SEGMENT_STATUS_META,
  SEGMENT_TYPE_META,
  describeRule,
  formatSegmentTimestamp,
  hasFormErrors,
  segmentTimestampParts,
  validateRuleForm,
  validateSegmentForm,
} from './marketing-segments-format';

describe('Historia 26 — segment formatting', () => {
  it('styles AUTOMATIC and MANUAL tags distinctly (color, border and icon)', () => {
    const { automatic, manual } = SEGMENT_TYPE_META;
    expect(automatic.label).toBe('AUTOMATIC');
    expect(manual.label).toBe('MANUAL');
    expect(automatic.icon).not.toBe(manual.icon);
    expect(automatic.tag).not.toBe(manual.tag);
    expect(automatic.tag).toContain('sky');
    expect(manual.tag).toContain('amber');
  });

  it('uses the visual-rule badges for active and deleted', () => {
    expect(SEGMENT_STATUS_META.active.badge).toBe('bg-green-500/10 text-green-600');
    expect(SEGMENT_STATUS_META.deleted.badge).toBe('bg-[#5f5e5e]/20 text-[#5f5e5e]');
  });

  it('describes rules and formats timestamps', () => {
    expect(describeRule({ field: 'total_spent', operator: '>=', value: '100' })).toBe('total_spent >= 100');
    expect(describeRule({ field: 'city', operator: 'IN', value: "'Santiago','Lima'" })).toBe('city IN (Santiago, Lima)');
    expect(formatSegmentTimestamp(null)).toBe('—');
    expect(formatSegmentTimestamp('not a date')).toBe('not a date');
    expect(segmentTimestampParts('2026-12-01T09:30:00.000Z')).toMatchObject({ date: expect.stringContaining('2026') });
    expect(segmentTimestampParts(null)).toBeNull();
  });
});

describe('Historia 25/26 — segment and rule forms', () => {
  it('validates the + CREATE SEGMENT form like CreateMarketingSegmentDto', () => {
    expect(validateSegmentForm({ name: 'VIP', type: 'automatic' })).toEqual({});
    const errors = validateSegmentForm({ name: '  ', type: '' });
    expect(errors.name).toMatch(/required/);
    expect(errors.type).toMatch(/AUTOMATIC or MANUAL/);
    expect(validateSegmentForm({ name: 'x'.repeat(256), type: 'manual' }).name).toMatch(/255/);
  });

  it('validates rules (required fields, known operator, non-empty IN list)', () => {
    expect(hasFormErrors(validateRuleForm({ field: 'city', operator: '=', value: 'Lima' }))).toBe(false);
    const errors = validateRuleForm({ field: '', operator: '', value: '' });
    expect(Object.keys(errors).sort()).toEqual(['field', 'operator', 'value']);
    expect(validateRuleForm({ field: 'city', operator: 'IN', value: ', ,' }).value).toMatch(/at least one value/);
  });
});
