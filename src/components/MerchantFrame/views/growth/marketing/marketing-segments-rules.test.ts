import { describe, expect, it } from 'vitest';
import {
  applyOperator,
  canonicalField,
  computeCustomerCoverage,
  evaluateRule,
  evaluateSegmentRules,
  evaluateSegments,
  evaluableFields,
  groupRulesBySegment,
  likeToRegExp,
  normalizeFieldName,
  parseListValue,
  toSegmentCustomer,
} from './marketing-segments-rules';
import { FIXTURE_NOW, order, rawCustomer, ruleRow, sampleCustomers, segmentRow } from './marketing-segments-fixtures';

const ids = (customers: { id: number }[]) => customers.map((c) => c.id);

describe('Historia 25 — segment rule engine: customer context', () => {
  it('derives order, spend and loyalty fields from GET /v1/core/customers', () => {
    const [ana, bruno, carla] = sampleCustomers();
    expect(ana.fields).toMatchObject({
      id: 1,
      city: 'Santiago',
      orders_count: 2,
      total_spent: 150,
      average_order_value: 75,
      last_order_days: 5,
      loyalty_member: true,
      loyalty_points: 500,
      lifetime_points: 2500,
      tier: 'Gold',
      loyalty_tier_id: 2,
      document_id: '11.111.111-1',
    });
    expect(bruno.fields).toMatchObject({ orders_count: 1, total_spent: 40, last_order_days: 60, loyalty_member: false });
    // Sin pedidos: los derivados de fecha no existen (null) y el gasto es 0.
    expect(carla.fields).toMatchObject({ orders_count: 0, total_spent: 0, last_order_days: null, average_order_value: null });
    expect(carla.email).toBe('carla@gmail.com');
  });

  it('ignores logically deleted orders and keeps any other scalar field under its snake_case name', () => {
    const customer = toSegmentCustomer(
      rawCustomer({
        id: 7,
        preferredChannel: 'sms',
        orders: [order(30, '2026-12-10T00:00:00.000Z'), order(999, '2026-12-11T00:00:00.000Z', { logical_status: 'deleted' })],
      }),
      FIXTURE_NOW,
    );
    expect(customer.fields.total_spent).toBe(30);
    expect(customer.fields.orders_count).toBe(1);
    expect(customer.fields.preferred_channel).toBe('sms');
  });

  it('normalizes field names and resolves catalog aliases', () => {
    expect(normalizeFieldName('totalSpent')).toBe('total_spent');
    expect(normalizeFieldName(' Total Spent ')).toBe('total_spent');
    expect(canonicalField('days_since_last_order')).toBe('last_order_days');
    expect(canonicalField('rut')).toBe('document_id');
    expect(canonicalField('loyalty_tier')).toBe('tier');
  });
});

describe('Historia 25 — segment rule engine: operators', () => {
  it('compares numbers with = != > < >= <=', () => {
    expect(applyOperator(150, '>=', '100')).toBe(true);
    expect(applyOperator(150, '>', '150')).toBe(false);
    expect(applyOperator(40, '<', '100')).toBe(true);
    expect(applyOperator(40, '<=', '40')).toBe(true);
    expect(applyOperator(40, '=', '40.00')).toBe(true);
    expect(applyOperator(40, '!=', '41')).toBe(true);
    // Un número contra texto no es ordenable.
    expect(applyOperator(40, '>', 'abc')).toBe(false);
  });

  it('compares text case-insensitively and ISO dates by day', () => {
    expect(applyOperator('Santiago', '=', 'santiago')).toBe(true);
    expect(applyOperator('Santiago', '!=', 'Lima')).toBe(true);
    expect(applyOperator('Santiago', '>', 'Lima')).toBe(false);
    expect(applyOperator('2026-12-15T10:00:00.000Z', '>=', '2026-12-01')).toBe(true);
    expect(applyOperator('2026-12-15T10:00:00.000Z', '=', '2026-12-15')).toBe(true);
    expect(applyOperator('2026-12-15T10:00:00.000Z', '<', '2026-12-15')).toBe(false);
  });

  it('supports IN / NOT IN lists in several notations', () => {
    expect(parseListValue("('Santiago', 'Lima')")).toEqual(['Santiago', 'Lima']);
    expect(parseListValue('[1, 2 ,3]')).toEqual(['1', '2', '3']);
    expect(applyOperator('Lima', 'IN', 'Santiago, Lima')).toBe(true);
    expect(applyOperator('Quito', 'IN', 'Santiago, Lima')).toBe(false);
    expect(applyOperator('Quito', 'NOT IN', 'Santiago, Lima')).toBe(true);
    expect(applyOperator(2, 'IN', '1,2,3')).toBe(true);
  });

  it('supports LIKE / NOT LIKE with % and _ wildcards (contains when there are none)', () => {
    expect(likeToRegExp('%@gmail.com').test('carla@gmail.com')).toBe(true);
    expect(applyOperator('carla@gmail.com', 'LIKE', '%@GMAIL.COM')).toBe(true);
    expect(applyOperator('carla@gmail.com', 'LIKE', 'carl_@%')).toBe(true);
    expect(applyOperator('carla@gmail.com', 'LIKE', 'gmail')).toBe(true);
    expect(applyOperator('ana@example.com', 'NOT LIKE', '%gmail%')).toBe(true);
    // Los caracteres especiales de regex se tratan literalmente.
    expect(applyOperator('a.b', 'LIKE', 'a.b')).toBe(true);
    expect(applyOperator('axb', 'LIKE', 'a.b')).toBe(false);
  });

  it('compares booleans and treats missing values like SQL NULL (no comparison matches)', () => {
    expect(applyOperator(true, '=', 'true')).toBe(true);
    expect(applyOperator(false, '=', 'yes')).toBe(false);
    expect(applyOperator(null, '=', 'x')).toBe(false);
    expect(applyOperator(null, '!=', 'x')).toBe(false);
    expect(applyOperator(undefined, 'NOT IN', 'a')).toBe(false);
  });
});

describe('Historia 25 — segment rule engine: segments and coverage', () => {
  const customers = sampleCustomers();

  it('requires ALL active rules to match (AND) and skips deleted rules', () => {
    const evaluation = evaluateSegmentRules(
      [
        ruleRow({ id: 1, field: 'city', operator: '=', value: 'Santiago' }),
        ruleRow({ id: 2, field: 'total_spent', operator: '>=', value: '100' }),
        ruleRow({ id: 3, field: 'city', operator: '=', value: 'Lima', status: 'deleted' }),
      ],
      customers,
    );
    expect(evaluation.state).toBe('ok');
    expect(evaluation.activeRules).toHaveLength(2);
    expect(ids(evaluation.members)).toEqual([1]);
  });

  it('marks rules on unknown fields as not evaluable and ignores them', () => {
    const evaluation = evaluateSegmentRules(
      [
        ruleRow({ id: 1, field: 'favorite_dish', operator: '=', value: 'Pizza' }),
        ruleRow({ id: 2, field: 'city', operator: '=', value: 'Santiago' }),
      ],
      customers,
    );
    expect(evaluation.state).toBe('partial');
    expect(evaluation.unsupportedRules.map((u) => u.rule.id)).toEqual([1]);
    expect(evaluation.unsupportedRules[0].reason).toContain('favorite_dish');
    expect(ids(evaluation.members)).toEqual([1, 3]);
    expect(evaluateRule(ruleRow({ field: 'favorite_dish' }), customers[0])).toBe('unsupported');
    expect(evaluateRule(ruleRow({ field: 'city', operator: '=', value: 'Lima' }), customers[1])).toBe('match');
  });

  it('gives no members to segments without rules or with only non-evaluable rules', () => {
    expect(evaluateSegmentRules([], customers)).toMatchObject({ state: 'no-rules', members: [] });
    expect(evaluateSegmentRules([ruleRow({ field: 'favorite_dish' })], customers)).toMatchObject({
      state: 'not-evaluable',
      members: [],
    });
  });

  it('accepts fields that only exist on the customer records', () => {
    const extended = [...customers, toSegmentCustomer(rawCustomer({ id: 9, preferredChannel: 'sms' }), FIXTURE_NOW)];
    expect(evaluableFields(extended).has('preferred_channel')).toBe(true);
    const evaluation = evaluateSegmentRules([ruleRow({ field: 'preferredChannel', operator: '=', value: 'SMS' })], extended);
    expect(ids(evaluation.members)).toEqual([9]);
  });

  it('evaluates only active segments and counts distinct covered customers', () => {
    const segments = [
      segmentRow({ id: 1, name: 'Santiago' }),
      segmentRow({ id: 2, name: 'Big spenders' }),
      segmentRow({ id: 3, name: 'Archived', status: 'deleted' }),
      segmentRow({ id: 4, name: 'Empty' }),
    ];
    const rules = groupRulesBySegment([
      ruleRow({ id: 1, segment_id: 1, field: 'city', operator: '=', value: 'Santiago' }),
      ruleRow({ id: 2, segment_id: 2, field: 'total_spent', operator: '>', value: '100' }),
      ruleRow({ id: 3, segment_id: 3, field: 'city', operator: '=', value: 'Lima' }),
    ]);
    const evaluations = evaluateSegments(segments, rules, customers);
    expect([...evaluations.keys()]).toEqual([1, 2, 4]);
    expect(ids(evaluations.get(1)!.members)).toEqual([1, 3]);
    expect(ids(evaluations.get(2)!.members)).toEqual([1]);
    // Ana está en dos segmentos pero cuenta una vez; Bruno (Lima) solo estaba en el segmento borrado.
    expect(computeCustomerCoverage(evaluations, customers)).toEqual({ covered: 2, total: 3, rate: (2 / 3) * 100 });
    expect(computeCustomerCoverage(new Map(), [])).toEqual({ covered: 0, total: 0, rate: null });
  });
});
