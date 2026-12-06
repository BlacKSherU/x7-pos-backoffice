import type { MarketingAutomationActionType } from './marketing-automation-actions-types';

// Presentación de Marketing Automation Actions: etiqueta, icono y color de cada action_type.

export const ACTION_TYPE_LABELS: Record<MarketingAutomationActionType, string> = {
  send_email: 'Send email',
  send_sms: 'Send SMS',
  send_push: 'Send push',
  assign_coupon: 'Assign coupon',
  remove_coupon: 'Remove coupon',
  add_to_segment: 'Add to segment',
  remove_from_segment: 'Remove from segment',
  add_loyalty_points: 'Add loyalty points',
  notify_manager: 'Notify manager',
  webhook: 'Webhook',
};

export const ACTION_TYPE_ICONS: Record<MarketingAutomationActionType, string> = {
  send_email: 'mail',
  send_sms: 'sms',
  send_push: 'notifications_active',
  assign_coupon: 'confirmation_number',
  remove_coupon: 'remove_circle',
  add_to_segment: 'group_add',
  remove_from_segment: 'group_remove',
  add_loyalty_points: 'loyalty',
  notify_manager: 'support_agent',
  webhook: 'webhook',
};

// Familias de color: mensajería (sky), cupones (amber), segmentos (violet), fidelización
// (emerald), aviso interno (rojo corporativo) e integración (zinc).
const MESSAGING = 'bg-sky-50 text-sky-800 border-sky-200';
const COUPONS = 'bg-amber-50 text-amber-800 border-amber-200';
const SEGMENTS = 'bg-violet-50 text-violet-800 border-violet-200';

export const ACTION_TYPE_BADGE: Record<MarketingAutomationActionType, string> = {
  send_email: MESSAGING,
  send_sms: MESSAGING,
  send_push: MESSAGING,
  assign_coupon: COUPONS,
  remove_coupon: COUPONS,
  add_to_segment: SEGMENTS,
  remove_from_segment: SEGMENTS,
  add_loyalty_points: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  notify_manager: 'bg-[#ae001a]/10 text-[#ae001a] border-[#ae001a]/20',
  webhook: 'bg-zinc-100 text-zinc-700 border-zinc-200',
};

const FALLBACK_BADGE = 'bg-zinc-100 text-zinc-700 border-zinc-200';

const isKnownType = (type: string): type is MarketingAutomationActionType =>
  Object.prototype.hasOwnProperty.call(ACTION_TYPE_LABELS, type);

/** "add_to_segment" → "Add to segment"; un tipo fuera del enum se humaniza igual. */
export function actionTypeLabel(type: string): string {
  if (isKnownType(type)) return ACTION_TYPE_LABELS[type];
  const text = type.replace(/_/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Unknown';
}

export function actionTypeIcon(type: string): string {
  return isKnownType(type) ? ACTION_TYPE_ICONS[type] : 'bolt';
}

export function actionTypeBadge(type: string): string {
  return isKnownType(type) ? ACTION_TYPE_BADGE[type] : FALLBACK_BADGE;
}
