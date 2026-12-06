import type {
  MarketingCampaignChannel,
  MarketingCampaignStatus,
  MarketingCampaignVisibleStatus,
} from './marketing-campaigns-types';

// Etiquetas, estilos, fechas y validaciones compartidas por el header, el grid y los paneles
// de Marketing Campaigns.

/** Etiqueta de cada estado tal como la enumera la historia (Draft, Scheduled, Sent, Cancelled). */
export const CAMPAIGN_STATUS_LABELS: Record<MarketingCampaignStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  sent: 'Sent',
  cancelled: 'Cancelled',
  deleted: 'Deleted',
};

/** Etiqueta en mayúsculas de cada estado para los indicadores del header. */
export const CAMPAIGN_STATUS_KPI_LABELS: Record<MarketingCampaignVisibleStatus, string> = {
  draft: 'DRAFT',
  scheduled: 'SCHEDULED',
  sent: 'SENT',
  cancelled: 'CANCELLED',
};

export const CAMPAIGN_STATUS_ICONS: Record<MarketingCampaignStatus, string> = {
  draft: 'edit_note',
  scheduled: 'schedule',
  sent: 'task_alt',
  cancelled: 'cancel',
  deleted: 'delete',
};

/** Etiqueta en mayúsculas de cada canal (valores del enum del back-end). */
export const CAMPAIGN_CHANNEL_LABELS: Record<MarketingCampaignChannel, string> = {
  email: 'EMAIL',
  sms: 'SMS',
  push: 'PUSH',
  inapp: 'INAPP',
  popup: 'POPUP',
};

/** Nombre legible del canal (opciones del formulario). */
export const CAMPAIGN_CHANNEL_NAMES: Record<MarketingCampaignChannel, string> = {
  email: 'Email',
  sms: 'SMS',
  push: 'Push notification',
  inapp: 'In-app message',
  popup: 'Pop-up',
};

export const CAMPAIGN_CHANNEL_ICONS: Record<MarketingCampaignChannel, string> = {
  email: 'mail',
  sms: 'sms',
  push: 'notifications_active',
  inapp: 'smartphone',
  popup: 'web_asset',
};

/** Etiqueta del canal; un valor desconocido se muestra tal cual en mayúsculas. */
export const channelLabel = (channel: string): string =>
  CAMPAIGN_CHANNEL_LABELS[channel as MarketingCampaignChannel] ?? channel.toUpperCase();

/** Fecha y hora legibles (en-US); '—' si no hay valor. */
export function formatCampaignDate(value?: string | null): string {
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

const pad = (n: number) => String(n).padStart(2, '0');

/** Valor de un `<input type="datetime-local">` (hora local, sin segundos) para una fecha. */
export function toDateTimeLocalValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}

/** Convierte el valor de un datetime-local (hora local) a ISO 8601 UTC; null si no es válido. */
export function dateTimeLocalToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Longitud máxima del nombre (VARCHAR(255) y MaxLength(255) del DTO). */
export const CAMPAIGN_NAME_MAX_LENGTH = 255;

export interface CampaignFormValues {
  name: string;
  channel: string;
  content: string;
  /** Valor del datetime-local ('' = sin programar). */
  scheduledAt: string;
}

export type CampaignFormErrors = Partial<Record<keyof CampaignFormValues, string>>;

const CHANNEL_VALUES = Object.keys(CAMPAIGN_CHANNEL_LABELS);

/** Valida una fecha de envío: obligatoria si `required`, válida y en el futuro. */
export function validateSendDate(value: string, now: Date = new Date(), required = false): string | undefined {
  if (!value) return required ? 'Pick the send date and time.' : undefined;
  const iso = dateTimeLocalToIso(value);
  if (!iso) return 'Enter a valid date and time.';
  if (new Date(iso).getTime() <= now.getTime()) return 'The send date must be in the future.';
  return undefined;
}

/**
 * Reglas de CreateMarketingCampaignDto y del servicio: nombre obligatorio (sin espacios) de hasta
 * 255 caracteres, canal del enum, contenido obligatorio y fecha ISO opcional (aquí, además, futura).
 */
export function validateCampaignForm(values: CampaignFormValues, now: Date = new Date()): CampaignFormErrors {
  const errors: CampaignFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'Name cannot be empty.';
  else if (name.length > CAMPAIGN_NAME_MAX_LENGTH)
    errors.name = `Name cannot exceed ${CAMPAIGN_NAME_MAX_LENGTH} characters.`;
  if (!CHANNEL_VALUES.includes(values.channel)) errors.channel = 'Select a channel.';
  if (!values.content.trim()) errors.content = 'Content cannot be empty.';
  const dateError = validateSendDate(values.scheduledAt, now);
  if (dateError) errors.scheduledAt = dateError;
  return errors;
}

/** Porcentaje entero de `part` sobre `total` (0 si no hay total). */
export const percentOf = (part: number, total: number): number =>
  total > 0 ? Math.round((part / total) * 100) : 0;
