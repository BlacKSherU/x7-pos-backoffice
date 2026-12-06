import type { MarketingCampaignAudienceStatus } from './marketing-campaign-audience-types';

export interface AudienceStatusMeta {
  /** Etiqueta en mayúsculas (PENDING, SENT…), igual que en la historia. */
  label: string;
  icon: string;
  /** Punto de color de los chips del header. */
  dot: string;
  /** Píldora de estado del grid. */
  pill: string;
}

export const AUDIENCE_STATUS_META: Record<MarketingCampaignAudienceStatus, AudienceStatusMeta> = {
  pending: { label: 'PENDING', icon: 'schedule', dot: 'bg-zinc-400', pill: 'bg-zinc-200 text-zinc-700' },
  sent: { label: 'SENT', icon: 'send', dot: 'bg-sky-500', pill: 'bg-sky-100 text-sky-800' },
  delivered: {
    label: 'DELIVERED',
    icon: 'mark_email_read',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-100 text-emerald-800',
  },
  opened: { label: 'OPENED', icon: 'drafts', dot: 'bg-amber-500', pill: 'bg-amber-100 text-amber-800' },
  clicked: { label: 'CLICKED', icon: 'ads_click', dot: 'bg-violet-500', pill: 'bg-violet-100 text-violet-800' },
  failed: { label: 'FAILED', icon: 'error', dot: 'bg-red-600', pill: 'bg-red-100 text-red-800' },
  deleted: { label: 'DELETED', icon: 'delete', dot: 'bg-zinc-300', pill: 'bg-zinc-100 text-zinc-500' },
};
