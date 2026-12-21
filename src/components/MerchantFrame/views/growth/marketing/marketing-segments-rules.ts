// Motor de evaluación de reglas de segmentos (puro, sin React ni red).
//
// El back-end guarda las reglas (campo, operador, valor) pero no calcula los miembros de un
// segmento ni tiene tabla de miembros: la pantalla evalúa las reglas ACTIVAS de cada segmento sobre
// la lista de clientes del merchant (GET /v1/core/customers). Semántica:
// - Las reglas de un segmento se combinan con Y (el cliente debe cumplirlas todas).
// - Un campo que el motor no conoce (ni en el catálogo ni en ningún cliente) hace la regla
//   "no evaluable": se ignora al calcular los miembros y la UI la marca.
// - Un campo conocido sin valor en un cliente (p. ej. last_order_days sin pedidos) no cumple
//   ninguna comparación para ese cliente (como NULL en SQL).
// - Un segmento sin reglas evaluables no tiene miembros (no define ningún criterio).
import type { MarketingSegment, MarketingSegmentRule, MarketingSegmentRuleOperator } from './marketing-segments-types';
import { MARKETING_SEGMENT_RULE_OPERATORS } from './marketing-segments-types';

/** Valor de un campo del cliente tal como lo compara el motor. */
export type FieldValue = string | number | boolean | null;

export type RuleFieldKind = 'number' | 'text' | 'date' | 'boolean';

export interface RuleFieldDefinition {
  key: string;
  label: string;
  kind: RuleFieldKind;
  /** Ejemplo de valor para la ayuda del formulario. */
  example: string;
  /** Otros nombres que el motor acepta para el mismo campo (ya normalizados a snake_case). */
  aliases?: readonly string[];
}

/**
 * Campos de cliente que el motor sabe evaluar: los de la entidad Customer y los derivados de sus
 * pedidos (`orders`) y de su pertenencia a programas de lealtad (`loyaltyCustomers`), que el
 * back-end adjunta en GET /v1/core/customers. Los ejemplos del DTO de reglas (total_spent,
 * last_order_days, city, tier) están todos cubiertos.
 */
export const RULE_FIELD_CATALOG: readonly RuleFieldDefinition[] = [
  { key: 'id', label: 'Customer ID', kind: 'number', example: '42', aliases: ['customer_id'] },
  { key: 'name', label: 'Name', kind: 'text', example: '%Pérez%', aliases: ['customer_name', 'full_name'] },
  { key: 'email', label: 'Email', kind: 'text', example: '%@gmail.com' },
  { key: 'phone', label: 'Phone', kind: 'text', example: '+56%' },
  { key: 'address', label: 'Address', kind: 'text', example: '%Main St%' },
  { key: 'city', label: 'City', kind: 'text', example: 'Santiago' },
  { key: 'state', label: 'State / region', kind: 'text', example: 'Metropolitana', aliases: ['region'] },
  { key: 'country', label: 'Country', kind: 'text', example: 'Chile' },
  { key: 'document_id', label: 'Document ID (RUT)', kind: 'text', example: '12.345.678-9', aliases: ['rut'] },
  { key: 'company_id', label: 'Company ID', kind: 'number', example: '1' },
  {
    key: 'orders_count',
    label: 'Orders placed',
    kind: 'number',
    example: '5',
    aliases: ['order_count', 'total_orders', 'orders', 'visits'],
  },
  {
    key: 'total_spent',
    label: 'Total spent',
    kind: 'number',
    example: '100',
    aliases: ['total_spend', 'lifetime_value', 'ltv', 'spent'],
  },
  {
    key: 'average_order_value',
    label: 'Average order value',
    kind: 'number',
    example: '25',
    aliases: ['avg_order_value', 'average_ticket', 'aov'],
  },
  { key: 'last_order_date', label: 'Last order date', kind: 'date', example: '2026-12-01' },
  {
    key: 'last_order_days',
    label: 'Days since last order',
    kind: 'number',
    example: '30',
    aliases: ['days_since_last_order'],
  },
  { key: 'first_order_date', label: 'First order date', kind: 'date', example: '2026-01-01' },
  { key: 'loyalty_member', label: 'Loyalty member', kind: 'boolean', example: 'true', aliases: ['is_loyalty_member'] },
  { key: 'loyalty_points', label: 'Loyalty points', kind: 'number', example: '500', aliases: ['points', 'current_points'] },
  { key: 'lifetime_points', label: 'Lifetime loyalty points', kind: 'number', example: '2500' },
  { key: 'tier', label: 'Loyalty tier', kind: 'text', example: 'Gold', aliases: ['loyalty_tier'] },
  { key: 'loyalty_tier_id', label: 'Loyalty tier ID', kind: 'number', example: '2' },
];

const CATALOG_BY_KEY = new Map(RULE_FIELD_CATALOG.map((field) => [field.key, field]));
const ALIAS_TO_KEY = new Map<string, string>();
for (const field of RULE_FIELD_CATALOG) {
  for (const alias of field.aliases ?? []) ALIAS_TO_KEY.set(alias, field.key);
}

/** "totalSpent", "Total Spent", "total-spent" → "total_spent". */
export function normalizeFieldName(field: string): string {
  return field
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[\s.-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

/** Clave canónica de un campo (resuelve alias del catálogo). */
export function canonicalField(field: string): string {
  const key = normalizeFieldName(field);
  return ALIAS_TO_KEY.get(key) ?? key;
}

export const fieldDefinition = (field: string): RuleFieldDefinition | undefined => CATALOG_BY_KEY.get(canonicalField(field));

/** Cliente listo para evaluar: identidad para la UI/CSV y mapa de campos (canónicos). */
export interface SegmentCustomer {
  id: number;
  name: string;
  email: string | null;
  fields: Record<string, FieldValue>;
}

type RawRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is RawRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const toNumberOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
};

const toTextOrNull = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text === '' ? null : text;
};

const toIsoOrNull = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const scalar = (value: unknown): FieldValue | undefined => {
  if (value === null) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  return undefined;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const roundMoney = (value: number) => Math.round(value * 100) / 100;

/**
 * Normaliza un cliente de GET /v1/core/customers al contexto de evaluación. Los pedidos dados de
 * baja (logical_status `deleted`) no cuentan para los derivados. `now` fija la fecha de referencia
 * de last_order_days (para tests).
 */
export function toSegmentCustomer(raw: unknown, now: Date = new Date()): SegmentCustomer {
  const record = isRecord(raw) ? raw : {};
  const fields: Record<string, FieldValue> = {};

  // Cualquier otro escalar que traiga el cliente queda disponible con su nombre en snake_case.
  for (const [key, value] of Object.entries(record)) {
    const v = scalar(value);
    if (v !== undefined) fields[canonicalField(key)] = typeof v === 'string' ? v.trim() : v;
  }

  const id = toNumberOrNull(record.id) ?? 0;
  const name = toTextOrNull(record.name) ?? `Customer #${id}`;
  const email = toTextOrNull(record.email);

  const orders = (Array.isArray(record.orders) ? record.orders : []).filter(
    (order): order is RawRecord =>
      isRecord(order) && String(order.logical_status ?? order.logicalStatus ?? 'active').toLowerCase() !== 'deleted',
  );
  const ordersCount = Array.isArray(record.orders)
    ? orders.length
    : (toNumberOrNull(record.ordersCount) ?? toNumberOrNull(record.orders) ?? 0);
  const totalSpent = roundMoney(orders.reduce((sum, order) => sum + (toNumberOrNull(order.total) ?? 0), 0));
  const orderDates = orders
    .map((order) => toIsoOrNull(order.created_at ?? order.createdAt))
    .filter((date): date is string => date !== null)
    .sort();
  const lastOrder = orderDates.at(-1) ?? null;
  const firstOrder = orderDates[0] ?? null;

  const memberships = (Array.isArray(record.loyaltyCustomers) ? record.loyaltyCustomers : []).filter(
    (m): m is RawRecord => isRecord(m) && m.is_active !== false && m.isActive !== false,
  );
  const sumOf = (key: string) => memberships.reduce((sum, m) => sum + (toNumberOrNull(m[key]) ?? 0), 0);
  const firstTier = memberships.find((m) => m.loyaltyTierId != null || m.loyaltyTier != null);
  const tierRecord = firstTier && isRecord(firstTier.loyaltyTier) ? firstTier.loyaltyTier : null;
  const tierId = toNumberOrNull(firstTier?.loyaltyTierId ?? tierRecord?.id);

  Object.assign(fields, {
    id,
    name,
    email,
    phone: toTextOrNull(record.phone),
    address: toTextOrNull(record.address),
    city: toTextOrNull(record.city),
    state: toTextOrNull(record.state),
    country: toTextOrNull(record.country),
    document_id: toTextOrNull(record.document_id ?? record.rut),
    company_id: toNumberOrNull(record.companyId ?? record.company_id),
    orders_count: ordersCount,
    total_spent: totalSpent,
    average_order_value: orders.length > 0 ? roundMoney(totalSpent / orders.length) : null,
    last_order_date: lastOrder,
    last_order_days: lastOrder ? Math.max(0, Math.floor((now.getTime() - Date.parse(lastOrder)) / MS_PER_DAY)) : null,
    first_order_date: firstOrder,
    loyalty_member: memberships.length > 0,
    loyalty_points: memberships.length > 0 ? sumOf('currentPoints') : null,
    lifetime_points: memberships.length > 0 ? sumOf('lifetimePoints') : null,
    tier: toTextOrNull(tierRecord?.name) ?? (tierId !== null ? String(tierId) : null),
    loyalty_tier_id: tierId,
  } satisfies Record<string, FieldValue>);

  return { id, name, email, fields };
}

/** Resultado de una regla sobre un cliente. */
export type RuleOutcome = 'match' | 'no-match' | 'unsupported';

/** Lista de IN / NOT IN: "a, b, c", "(a,b)" o "['a','b']". */
export function parseListValue(value: string): string[] {
  const inner = value.trim().replace(/^[([]\s*/, '').replace(/\s*[)\]]$/, '');
  return inner
    .split(',')
    .map((item) => item.trim().replace(/^['"]|['"]$/g, '').trim())
    .filter((item) => item !== '');
}

const isNumeric = (text: string) => /^[-+]?(\d+\.?\d*|\.\d+)$/.test(text.trim());
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}/;
const BOOLEAN_WORDS: Record<string, boolean> = { true: true, false: false, yes: true, no: false, '1': true, '0': false };

/**
 * Patrón LIKE (sin distinguir mayúsculas, como ILIKE): `%` = cualquier texto, `_` = un carácter.
 * Un valor sin comodines se trata como "contiene" (es lo que espera quien escribe `LIKE gmail`).
 */
export function likeToRegExp(pattern: string): RegExp {
  const trimmed = pattern.trim();
  const hasWildcards = /[%_]/.test(trimmed);
  const body = trimmed
    .split('')
    .map((char) => (char === '%' ? '.*' : char === '_' ? '.' : char.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')))
    .join('');
  return new RegExp(hasWildcards ? `^${body}$` : body, 'i');
}

/**
 * Compara el valor del cliente con un valor de la regla. Devuelve <0, 0 o >0, o null si no son
 * comparables (p. ej. texto contra número con > o <).
 */
function compareValues(actual: Exclude<FieldValue, null>, expected: string, ordered: boolean): number | null {
  const target = expected.trim();
  if (typeof actual === 'boolean') {
    const bool = BOOLEAN_WORDS[target.toLowerCase()];
    if (bool === undefined || ordered) return null;
    return actual === bool ? 0 : 1;
  }
  if (typeof actual === 'number' || (isNumeric(String(actual)) && isNumeric(target))) {
    if (!isNumeric(target)) return ordered ? null : 1;
    return Number(actual) - Number(target);
  }
  const text = String(actual).trim();
  // Fechas ISO: se comparan por día (YYYY-MM-DD), cuyo orden lexicográfico es el cronológico.
  if (DATE_PATTERN.test(text) && DATE_PATTERN.test(target)) {
    const a = text.slice(0, 10);
    const b = target.slice(0, 10);
    return a === b ? 0 : a < b ? -1 : 1;
  }
  if (ordered) return null;
  return text.localeCompare(target, undefined, { sensitivity: 'accent' }) === 0 ? 0 : 1;
}

export const isKnownOperator = (operator: string): operator is MarketingSegmentRuleOperator =>
  (MARKETING_SEGMENT_RULE_OPERATORS as readonly string[]).includes(operator);

/** Aplica un operador a un valor ya resuelto del cliente. */
export function applyOperator(
  actual: FieldValue | undefined,
  operator: MarketingSegmentRuleOperator,
  expected: string,
): boolean {
  if (actual === null || actual === undefined) return false;
  switch (operator) {
    case '=':
      return compareValues(actual, expected, false) === 0;
    case '!=': {
      const cmp = compareValues(actual, expected, false);
      return cmp !== null && cmp !== 0;
    }
    case '>':
    case '<':
    case '>=':
    case '<=': {
      const cmp = compareValues(actual, expected, true);
      if (cmp === null) return false;
      if (operator === '>') return cmp > 0;
      if (operator === '<') return cmp < 0;
      if (operator === '>=') return cmp >= 0;
      return cmp <= 0;
    }
    case 'IN':
      return parseListValue(expected).some((item) => compareValues(actual, item, false) === 0);
    case 'NOT IN': {
      const items = parseListValue(expected);
      return items.length > 0 && items.every((item) => compareValues(actual, item, false) !== 0);
    }
    case 'LIKE':
      return likeToRegExp(expected).test(String(actual));
    case 'NOT LIKE':
      return !likeToRegExp(expected).test(String(actual));
    default:
      return false;
  }
}

/**
 * Campos evaluables para una lista de clientes: los del catálogo más cualquier campo escalar que
 * traiga al menos un cliente.
 */
export function evaluableFields(customers: readonly SegmentCustomer[]): Set<string> {
  const fields = new Set<string>(CATALOG_BY_KEY.keys());
  for (const customer of customers) {
    for (const key of Object.keys(customer.fields)) fields.add(key);
  }
  return fields;
}

/** Por qué una regla no se puede evaluar (null si se puede). */
export function unsupportedReason(rule: Pick<MarketingSegmentRule, 'field' | 'operator' | 'value'>, fields: Set<string>): string | null {
  if (!isKnownOperator(rule.operator)) return `Unknown operator "${rule.operator}"`;
  if (!fields.has(canonicalField(rule.field))) return `Customers have no "${rule.field}" field`;
  if ((rule.operator === 'IN' || rule.operator === 'NOT IN') && parseListValue(rule.value).length === 0) {
    return 'Empty value list';
  }
  return null;
}

export function evaluateRule(
  rule: Pick<MarketingSegmentRule, 'field' | 'operator' | 'value'>,
  customer: SegmentCustomer,
  fields?: Set<string>,
): RuleOutcome {
  if (unsupportedReason(rule, fields ?? evaluableFields([customer])) !== null) return 'unsupported';
  return applyOperator(customer.fields[canonicalField(rule.field)], rule.operator, rule.value) ? 'match' : 'no-match';
}

/**
 * Estado de la evaluación de un segmento:
 * - `ok`: todas sus reglas activas se evaluaron.
 * - `partial`: alguna regla no es evaluable y se ignoró.
 * - `no-rules`: no tiene reglas activas (sin criterio → sin miembros).
 * - `not-evaluable`: ninguna de sus reglas es evaluable (sin miembros).
 */
export type SegmentEvaluationState = 'ok' | 'partial' | 'no-rules' | 'not-evaluable';

export interface SegmentEvaluation {
  activeRules: MarketingSegmentRule[];
  evaluatedRules: MarketingSegmentRule[];
  unsupportedRules: Array<{ rule: MarketingSegmentRule; reason: string }>;
  members: SegmentCustomer[];
  state: SegmentEvaluationState;
}

/** Miembros de un segmento: clientes que cumplen TODAS sus reglas activas evaluables. */
export function evaluateSegmentRules(
  rules: readonly MarketingSegmentRule[],
  customers: readonly SegmentCustomer[],
  fields: Set<string> = evaluableFields(customers),
): SegmentEvaluation {
  const activeRules = rules.filter((rule) => rule.status === 'active');
  const evaluatedRules: MarketingSegmentRule[] = [];
  const unsupportedRules: SegmentEvaluation['unsupportedRules'] = [];
  for (const rule of activeRules) {
    const reason = unsupportedReason(rule, fields);
    if (reason) unsupportedRules.push({ rule, reason });
    else evaluatedRules.push(rule);
  }

  const members =
    evaluatedRules.length === 0
      ? []
      : customers.filter((customer) =>
          evaluatedRules.every((rule) =>
            applyOperator(customer.fields[canonicalField(rule.field)], rule.operator, rule.value),
          ),
        );

  const state: SegmentEvaluationState =
    activeRules.length === 0
      ? 'no-rules'
      : evaluatedRules.length === 0
        ? 'not-evaluable'
        : unsupportedRules.length > 0
          ? 'partial'
          : 'ok';

  return { activeRules, evaluatedRules, unsupportedRules, members, state };
}

/** Agrupa las reglas por segmento. */
export function groupRulesBySegment(rules: readonly MarketingSegmentRule[]): Map<number, MarketingSegmentRule[]> {
  const groups = new Map<number, MarketingSegmentRule[]>();
  for (const rule of rules) {
    const list = groups.get(rule.segment_id);
    if (list) list.push(rule);
    else groups.set(rule.segment_id, [rule]);
  }
  return groups;
}

/** Evalúa todos los segmentos ACTIVOS (los dados de baja no tienen miembros). */
export function evaluateSegments(
  segments: readonly MarketingSegment[],
  rulesBySegment: ReadonlyMap<number, readonly MarketingSegmentRule[]>,
  customers: readonly SegmentCustomer[],
): Map<number, SegmentEvaluation> {
  const fields = evaluableFields(customers);
  const evaluations = new Map<number, SegmentEvaluation>();
  for (const segment of segments) {
    if (segment.status !== 'active') continue;
    evaluations.set(segment.id, evaluateSegmentRules(rulesBySegment.get(segment.id) ?? [], customers, fields));
  }
  return evaluations;
}

export interface CustomerCoverage {
  /** Clientes que caen en al menos un segmento activo. */
  covered: number;
  /** Clientes del merchant. */
  total: number;
  /** covered ÷ total × 100, o null sin clientes. */
  rate: number | null;
}

/** Cobertura de clientes: distintos clientes miembros de al menos un segmento evaluado. */
export function computeCustomerCoverage(
  evaluations: ReadonlyMap<number, SegmentEvaluation>,
  customers: readonly SegmentCustomer[],
): CustomerCoverage {
  const covered = new Set<number>();
  for (const evaluation of evaluations.values()) {
    for (const member of evaluation.members) covered.add(member.id);
  }
  const total = customers.length;
  return { covered: covered.size, total, rate: total > 0 ? (covered.size / total) * 100 : null };
}
