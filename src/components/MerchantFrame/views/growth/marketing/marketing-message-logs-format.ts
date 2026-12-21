import type {
  JsonValue,
  MarketingMessageLogChannel,
  MarketingMessageLogRecordStatus,
  MarketingMessageLogStatus,
  ParsedMessageLogMetadata,
} from './marketing-message-logs-types';

export interface MessageLogChannelMeta {
  /** Etiqueta en mayúsculas, como en la historia (EMAIL, SMS, PUSH, INAPP). */
  label: string;
  /** Nombre legible para textos y tooltips. */
  name: string;
  icon: string;
  /** Badge del grid (color propio por canal). */
  badge: string;
  /** Barra de reparto y punto de color de los chips del header. */
  bar: string;
}

/** Cada canal tiene color e icono distintos (Historia 19: channel badges). */
export const MESSAGE_LOG_CHANNEL_META: Record<MarketingMessageLogChannel, MessageLogChannelMeta> = {
  email: {
    label: 'EMAIL',
    name: 'Email',
    icon: 'mail',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    bar: 'bg-sky-500',
  },
  sms: {
    label: 'SMS',
    name: 'SMS',
    icon: 'sms',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    bar: 'bg-emerald-500',
  },
  push: {
    label: 'PUSH',
    name: 'Push notification',
    icon: 'notifications_active',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    bar: 'bg-amber-500',
  },
  inapp: {
    label: 'INAPP',
    name: 'In-app message',
    icon: 'phone_iphone',
    badge: 'bg-violet-50 text-violet-800 border-violet-200',
    bar: 'bg-violet-500',
  },
};

export interface MessageLogStatusMeta {
  label: string;
  icon: string;
  /** Punto de color de los chips del header. */
  dot: string;
  /** Píldora de estado del grid. */
  pill: string;
}

/** Píldora de estado por status de entrega (Historia 19: status indicator pills). */
export const MESSAGE_LOG_STATUS_META: Record<MarketingMessageLogStatus, MessageLogStatusMeta> = {
  sent: { label: 'SENT', icon: 'send', dot: 'bg-zinc-400', pill: 'bg-zinc-200 text-zinc-700' },
  delivered: {
    label: 'DELIVERED',
    icon: 'mark_email_read',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-100 text-emerald-800',
  },
  opened: { label: 'OPENED', icon: 'drafts', dot: 'bg-sky-500', pill: 'bg-sky-100 text-sky-800' },
  clicked: { label: 'CLICKED', icon: 'ads_click', dot: 'bg-violet-500', pill: 'bg-violet-100 text-violet-800' },
  bounced: { label: 'BOUNCED', icon: 'unsubscribe', dot: 'bg-red-600', pill: 'bg-red-100 text-red-800' },
};

/** Badge del estado del registro (tokens de la guía visual: active verde, inactive gris). */
export const MESSAGE_LOG_RECORD_STATUS_META: Record<
  MarketingMessageLogRecordStatus,
  { label: string; badge: string }
> = {
  active: { label: 'ACTIVE', badge: 'bg-green-500/10 text-green-600' },
  deleted: { label: 'DELETED', badge: 'bg-[#5f5e5e]/20 text-[#5f5e5e]' },
};

/** "Dec 01, 2026, 10:00 AM" (hora local), el texto original si no es fecha, o "—". */
export function formatMessageLogTimestamp(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Fecha y hora por separado (dos líneas en la celda Sent At); null si no es una fecha. */
export function messageLogTimestampParts(value: string): { date: string; time: string } | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    date: date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' }),
    time: date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
  };
}

const isJsonContainer = (value: unknown): value is JsonValue[] | { [key: string]: JsonValue } =>
  typeof value === 'object' && value !== null;

/**
 * Interpreta la metadata (columna `text` del back-end). Solo un objeto o array JSON se muestra
 * como árbol; un JSON escalar ("42", "\"hola\"") o un JSON roto se tratan como texto.
 */
export function parseMessageLogMetadata(raw: string | null | undefined): ParsedMessageLogMetadata {
  if (raw === null || raw === undefined || raw.trim() === '') return { kind: 'empty' };
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const value: unknown = JSON.parse(trimmed);
      if (isJsonContainer(value)) return { kind: 'json', value };
    } catch {
      // JSON roto: se muestra como texto.
    }
  }
  return { kind: 'text', text: raw };
}

/** Resumen de un nodo plegado: `{3 keys}`, `{1 key}`, `[2 items]`, `[1 item]`. */
export function summarizeJsonNode(value: JsonValue[] | { [key: string]: JsonValue }): string {
  if (Array.isArray(value)) return `[${value.length} ${value.length === 1 ? 'item' : 'items'}]`;
  const keys = Object.keys(value).length;
  return `{${keys} ${keys === 1 ? 'key' : 'keys'}}`;
}

/** Vista previa de una línea: las primeras claves de un objeto o el tamaño de un array. */
export function previewJsonNode(value: JsonValue[] | { [key: string]: JsonValue }, maxKeys = 3): string {
  if (Array.isArray(value)) return summarizeJsonNode(value);
  const keys = Object.keys(value);
  if (keys.length === 0) return '{}';
  const shown = keys.slice(0, maxKeys).join(', ');
  return `{ ${shown}${keys.length > maxKeys ? ', …' : ''} }`;
}

/** Valor escalar tal como se pinta en el árbol: cadenas entre comillas, null literal. */
export function formatJsonScalar(value: string | number | boolean | null): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  return String(value);
}

/** Clase de color de un escalar según su tipo (cadena, número, booleano, null). */
export function jsonScalarClass(value: string | number | boolean | null): string {
  if (value === null) return 'text-[#8c857b] italic';
  if (typeof value === 'string') return 'text-emerald-700';
  if (typeof value === 'number') return 'text-sky-700';
  return 'text-violet-700';
}
