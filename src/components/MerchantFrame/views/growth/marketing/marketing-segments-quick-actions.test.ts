import { describe, expect, it } from 'vitest';
import {
  buildSegmentMembersCsv,
  findInactiveSegments,
  inactiveReason,
  recalculationSummary,
  segmentMembersCsvFilename,
} from './marketing-segments-quick-actions';
import { computeCustomerCoverage, evaluateSegments, groupRulesBySegment } from './marketing-segments-rules';
import { ruleRow, sampleCustomers, segmentCustomer, segmentRow } from './marketing-segments-fixtures';

const customers = sampleCustomers();
const segments = [
  segmentRow({ id: 1, name: 'Santiago', type: 'automatic' }),
  segmentRow({ id: 2, name: 'No rules', type: 'manual' }),
  segmentRow({ id: 3, name: 'Nobody', type: 'automatic' }),
  segmentRow({ id: 4, name: 'Unknown field', type: 'manual' }),
];
const rules = groupRulesBySegment([
  ruleRow({ id: 1, segment_id: 1, field: 'city', operator: '=', value: 'Santiago' }),
  ruleRow({ id: 2, segment_id: 3, field: 'total_spent', operator: '>', value: '100000' }),
  ruleRow({ id: 3, segment_id: 4, field: 'favorite_dish', operator: '=', value: 'Pizza' }),
]);
const evaluations = evaluateSegments(segments, rules, customers);

describe('Historia 27 — ARCHIVE INACTIVE criterion', () => {
  it('flags active segments without active rules or with 0 members, and keeps non-evaluable ones', () => {
    expect(findInactiveSegments(segments, evaluations, true).map((i) => [i.segment.id, i.reason])).toEqual([
      [2, 'no-rules'],
      [3, 'no-members'],
    ]);
  });

  it('only uses the "no rules" criterion when the customer list is unavailable', () => {
    expect(findInactiveSegments(segments, evaluations, false).map((i) => i.segment.id)).toEqual([2]);
    expect(inactiveReason(segmentRow({ id: 9, status: 'deleted' }), evaluations.get(2), true)).toBeNull();
  });
});

describe('Historia 27 — EXPORT SEGMENT MEMBERS CSV', () => {
  it('writes one line per (segment, member) with the agreed columns', () => {
    const { csv, rows } = buildSegmentMembersCsv(segments, evaluations);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('segment_id,segment_name,segment_type,customer_id,customer_name,customer_email');
    expect(rows).toBe(2);
    expect(lines.slice(1)).toEqual([
      '1,Santiago,automatic,1,Ana Pérez,ana@example.com',
      '1,Santiago,automatic,3,Carla Soto,carla@gmail.com',
    ]);
  });

  it('quotes commas and neutralizes spreadsheet formulas', () => {
    const tricky = [segmentRow({ id: 5, name: 'VIP, "gold"' })];
    const member = segmentCustomer({ id: 8, name: '=HYPERLINK()', email: null });
    const evals = new Map([[5, { ...evaluations.get(1)!, members: [member] }]]);
    const line = buildSegmentMembersCsv(tricky, evals).csv.split('\r\n')[1];
    expect(line).toBe(`5,"VIP, ""gold""",automatic,8,'=HYPERLINK(),`);
    expect(segmentMembersCsvFilename(new Date(2026, 11, 5))).toBe('segment-members-2026-12-05.csv');
  });
});

describe('Historia 27 — RECALCULATE ALL SEGMENTS summary', () => {
  it('reports the members per segment and the total coverage', () => {
    const message = recalculationSummary(segments, evaluations, computeCustomerCoverage(evaluations, customers));
    expect(message).toBe(
      'Recalculated 4 active segments: 2 of 3 customers covered (66.7%). Santiago: 2 · No rules: 0 · Nobody: 0 · Unknown field: 0',
    );
  });
});
