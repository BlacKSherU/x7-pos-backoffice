import type {
  MarketingSegmentRule,
  MarketingSegmentRuleOperator,
  MarketingSegmentStatus,
  MarketingSegmentType,
} from './marketing-segments-types';
import { MARKETING_SEGMENT_RULE_OPERATORS, MARKETING_SEGMENT_TYPES } from './marketing-segments-types';
import { parseListValue } from './marketing-segments-rules';

export interface SegmentTypeMeta {
  /** Etiqueta del tag (AUTOMATIC / MANUAL), igual que en la historia. */
  label: string;
  icon: string;
  /** Tag del grid y del gestor de reglas (color + borde propios de cada tipo). */
  tag: string;
  /** Punto de color de los chips del header. */
  dot: string;
  description: string;
}

/**
 * Tags de tipo (Historia 26): estilos claramente distintos por color E icono, para que se
 * distingan también sin color. AUTOMATIC = azul con rayo (reglas que se recalculan solas);
 * MANUAL = ámbar con mano (grupo que se cura a mano).
 */
export const SEGMENT_TYPE_META: Record<MarketingSegmentType, SegmentTypeMeta> = {
  automatic: {
    label: 'AUTOMATIC',
    icon: 'bolt',
    tag: 'bg-sky-100 text-sky-800 border border-sky-300',
    dot: 'bg-sky-500',
    description: 'Membership is recalculated from the segment rules.',
  },
  manual: {
    label: 'MANUAL',
    icon: 'back_hand',
    tag: 'bg-amber-50 text-amber-800 border border-dashed border-amber-400',
    dot: 'bg-amber-500',
    description: 'Curated group: rules are only updated when you edit them.',
  },
};

export interface SegmentStatusMeta {
  label: string;
  icon: string;
  badge: string;
}

/** Badges de estado según las reglas visuales: active verde, deleted gris (inactive). */
export const SEGMENT_STATUS_META: Record<MarketingSegmentStatus, SegmentStatusMeta> = {
  active: { label: 'ACTIVE', icon: 'check_circle', badge: 'bg-green-500/10 text-green-600' },
  deleted: { label: 'DELETED', icon: 'delete', badge: 'bg-[#5f5e5e]/20 text-[#5f5e5e]' },
};

/** Nombre legible de cada operador (opciones del formulario de reglas). */
export const RULE_OPERATOR_LABELS: Record<MarketingSegmentRuleOperator, string> = {
  '=': 'equals',
  '!=': 'does not equal',
  '>': 'greater than',
  '<': 'less than',
  '>=': 'greater than or equal',
  '<=': 'less than or equal',
  IN: 'is one of',
  'NOT IN': 'is not one of',
  LIKE: 'matches pattern',
  'NOT LIKE': 'does not match pattern',
};

/** "total_spent >= 100", "city IN (Santiago, Lima)". */
export function describeRule(rule: Pick<MarketingSegmentRule, 'field' | 'operator' | 'value'>): string {
  const value =
    rule.operator === 'IN' || rule.operator === 'NOT IN' ? `(${parseListValue(rule.value).join(', ')})` : rule.value;
  return `${rule.field} ${rule.operator} ${value}`;
}

/** Fecha y hora por separado para las celdas del grid (dos líneas). null si no es una fecha. */
export function segmentTimestampParts(value: string | null): { date: string; time: string } | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    date: date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' }),
    time: date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
  };
}

/** "Dec 01, 2026, 10:00 AM" (hora local) o "—". */
export function formatSegmentTimestamp(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** Límite de nombre de segmento y de campo/valor de regla (MaxLength(255) de los DTOs). */
export const SEGMENT_TEXT_MAX_LENGTH = 255;

export interface SegmentFormValues {
  name: string;
  type: MarketingSegmentType | '';
}

export type SegmentFormErrors = Partial<Record<keyof SegmentFormValues, string>>;

/** Validación de + CREATE SEGMENT (como CreateMarketingSegmentDto). */
export function validateSegmentForm(values: SegmentFormValues): SegmentFormErrors {
  const errors: SegmentFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'The segment name is required.';
  else if (name.length > SEGMENT_TEXT_MAX_LENGTH) errors.name = `Use at most ${SEGMENT_TEXT_MAX_LENGTH} characters.`;
  if (!values.type || !MARKETING_SEGMENT_TYPES.includes(values.type)) errors.type = 'Choose AUTOMATIC or MANUAL.';
  return errors;
}

export interface RuleFormValues {
  field: string;
  operator: MarketingSegmentRuleOperator | '';
  value: string;
}

export type RuleFormErrors = Partial<Record<keyof RuleFormValues, string>>;

/** Validación de una regla (como CreateMarketingSegmentRuleDto) + lista no vacía en IN / NOT IN. */
export function validateRuleForm(values: RuleFormValues): RuleFormErrors {
  const errors: RuleFormErrors = {};
  const field = values.field.trim();
  const value = values.value.trim();
  if (!field) errors.field = 'The field is required.';
  else if (field.length > SEGMENT_TEXT_MAX_LENGTH) errors.field = `Use at most ${SEGMENT_TEXT_MAX_LENGTH} characters.`;
  if (!values.operator || !MARKETING_SEGMENT_RULE_OPERATORS.includes(values.operator)) {
    errors.operator = 'Choose an operator.';
  }
  if (!value) errors.value = 'The value is required.';
  else if (value.length > SEGMENT_TEXT_MAX_LENGTH) errors.value = `Use at most ${SEGMENT_TEXT_MAX_LENGTH} characters.`;
  else if ((values.operator === 'IN' || values.operator === 'NOT IN') && parseListValue(value).length === 0) {
    errors.value = 'List at least one value, separated by commas.';
  }
  return errors;
}

export const hasFormErrors = (errors: Record<string, string | undefined>): boolean =>
  Object.values(errors).some(Boolean);
