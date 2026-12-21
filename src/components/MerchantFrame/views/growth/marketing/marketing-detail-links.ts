import { MARKETING_APP_ID, type MarketingFeatureId } from './marketing-navigation';

/**
 * Enlaces directos a la ficha de una campaña o automatización (como customerDetailsPath para
 * clientes): /app/marketing-system/marketing-campaign?campaignId=7 abre Campaigns y
 * MarketingCampaignsView abre el drawer de detalle de esa campaña al cargar;
 * /app/marketing-system/marketing-automation?automationId=3 hace lo mismo en Automations.
 * Los usa el grid de Message Logs para enlazar cada log con su origen.
 */
export const CAMPAIGN_DETAILS_PARAM = 'campaignId';
export const AUTOMATION_DETAILS_PARAM = 'automationId';

const featurePath = (featureId: MarketingFeatureId) => `/app/${MARKETING_APP_ID}/${featureId}`;

/** ID de registro válido (entero positivo) o null. */
export function parseMarketingRecordId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const id = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function campaignDetailsPath(campaignId: number | string): string {
  return `${featurePath('marketing-campaign')}?${CAMPAIGN_DETAILS_PARAM}=${encodeURIComponent(String(campaignId))}`;
}

export function automationDetailsPath(automationId: number | string): string {
  return `${featurePath('marketing-automation')}?${AUTOMATION_DETAILS_PARAM}=${encodeURIComponent(String(automationId))}`;
}

/** Campaña pedida en la query string (`?campaignId=7`) o null. */
export function readCampaignDetailsParam(search: string): number | null {
  return parseMarketingRecordId(new URLSearchParams(search).get(CAMPAIGN_DETAILS_PARAM));
}

/** Automatización pedida en la query string (`?automationId=3`) o null. */
export function readAutomationDetailsParam(search: string): number | null {
  return parseMarketingRecordId(new URLSearchParams(search).get(AUTOMATION_DETAILS_PARAM));
}
