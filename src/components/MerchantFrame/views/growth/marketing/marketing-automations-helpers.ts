import {
  MARKETING_AUTOMATION_ACTIONS,
  MARKETING_AUTOMATION_TRIGGERS,
  type MarketingAutomation,
  type MarketingAutomationAction,
  type MarketingAutomationStatus,
  type MarketingAutomationTrigger,
} from './marketing-automations-types';

/** Longitud máxima del nombre (MaxLength del DTO y varchar(255) de la entidad). */
export const AUTOMATION_NAME_MAX_LENGTH = 255;

/** Valor de enum snake_case → etiqueta legible genérica: "on_order_paid" → "On Order Paid". */
export function formatEnumLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return value
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export const TRIGGER_LABELS: Record<MarketingAutomationTrigger, string> = {
  on_order_paid: 'On Order Paid',
  on_new_customer: 'On New Customer',
  inactivity: 'Inactivity',
  birthday: 'Birthday',
};

export const ACTION_LABELS: Record<MarketingAutomationAction, string> = {
  send_email: 'Send Email',
  send_sms: 'Send SMS',
  assign_coupon: 'Assign Coupon',
  move_segment: 'Move Segment',
};

export const TRIGGER_ICONS: Record<MarketingAutomationTrigger, string> = {
  on_order_paid: 'payments',
  on_new_customer: 'person_add',
  inactivity: 'hourglass_empty',
  birthday: 'cake',
};

export const ACTION_ICONS: Record<MarketingAutomationAction, string> = {
  send_email: 'mail',
  send_sms: 'sms',
  assign_coupon: 'confirmation_number',
  move_segment: 'move_up',
};

/** Etiqueta del trigger ("On Order Paid"); valores desconocidos con el formato genérico. */
export const triggerLabel = (trigger: string): string =>
  TRIGGER_LABELS[trigger as MarketingAutomationTrigger] ?? formatEnumLabel(trigger);

/** Etiqueta de la acción ("Send Email"); valores desconocidos con el formato genérico. */
export const actionLabel = (action: string): string =>
  ACTION_LABELS[action as MarketingAutomationAction] ?? formatEnumLabel(action);

export const TRIGGER_OPTIONS = MARKETING_AUTOMATION_TRIGGERS.map((value) => ({ value, label: TRIGGER_LABELS[value] }));
export const ACTION_OPTIONS = MARKETING_AUTOMATION_ACTIONS.map((value) => ({ value, label: ACTION_LABELS[value] }));

/** Tags de enum: el trigger con el acento corporativo y la acción en neutro (mismo patrón que Billing). */
export const TRIGGER_TAG_CLASS = 'bg-[#ae001a]/10 text-[#ae001a] border-[#ae001a]/20';
export const ACTION_TAG_CLASS = 'bg-zinc-100 text-zinc-700 border-zinc-200';

/** Badges de status con color: ACTIVE (verde) y DELETED (rojo). */
export const STATUS_BADGE: Record<MarketingAutomationStatus, { label: string; className: string }> = {
  active: { label: 'ACTIVE', className: 'bg-emerald-100 text-emerald-800' },
  deleted: { label: 'DELETED', className: 'bg-red-100 text-red-800' },
};

export function statusBadge(status: string): { label: string; className: string } {
  return (
    STATUS_BADGE[status as MarketingAutomationStatus] ?? {
      label: String(status || 'unknown').toUpperCase(),
      className: 'bg-zinc-200 text-zinc-700',
    }
  );
}

/** Nombre visible de una automatización (con respaldo al ID si no tiene nombre). */
export const automationLabel = (automation: Pick<MarketingAutomation, 'id' | 'name'>): string =>
  automation.name?.trim() || `Automation #${automation.id}`;

/** Fecha corta legible; la cadena original si no se puede interpretar. */
export function formatAutomationDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** action_payload (texto JSON) con sangría de 2 espacios; texto no-JSON tal cual; '' si no hay. */
export function formatActionPayload(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || !raw.trim()) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

/**
 * Valida el payload escrito en el editor. Vacío → null (el PUT lo borra); JSON válido → texto
 * compacto (el back-end solo acepta strings que sean JSON válido).
 */
export function parseActionPayloadInput(text: string): { value: string | null } | { error: string } {
  if (!text.trim()) return { value: null };
  try {
    return { value: JSON.stringify(JSON.parse(text)) };
  } catch {
    return { error: 'Action payload must be valid JSON (e.g. {"template_id": 1}).' };
  }
}

/** Compara dos payloads por contenido JSON (ignora espacios y saltos de línea). */
export function samePayload(a: string | null | undefined, b: string | null | undefined): boolean {
  const canonical = (raw: string | null | undefined) => {
    if (raw === null || raw === undefined || !raw.trim()) return null;
    try {
      return JSON.stringify(JSON.parse(raw));
    } catch {
      return raw.trim();
    }
  };
  return canonical(a) === canonical(b);
}
