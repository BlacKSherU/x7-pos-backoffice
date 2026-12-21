import { describe, expect, it } from 'vitest';
import {
  automationDetailsPath,
  campaignDetailsPath,
  parseMarketingRecordId,
  readAutomationDetailsParam,
  readCampaignDetailsParam,
} from './marketing-detail-links';
import { MARKETING_FEATURE_LINKS } from './marketing-navigation';

const pathOf = (featureId: string) => MARKETING_FEATURE_LINKS.find((link) => link.featureId === featureId)?.path;

describe('Historia 19 — deep links to the source configuration', () => {
  it('builds the Campaigns and Automations URLs with the record id', () => {
    expect(campaignDetailsPath(7)).toBe(`${pathOf('marketing-campaign')}?campaignId=7`);
    expect(automationDetailsPath('3')).toBe(`${pathOf('marketing-automation')}?automationId=3`);
  });

  it('reads the requested id from the query string', () => {
    expect(readCampaignDetailsParam('?campaignId=12')).toBe(12);
    expect(readAutomationDetailsParam('?foo=1&automationId=4')).toBe(4);
    expect(readCampaignDetailsParam('?campaignId=abc')).toBeNull();
    expect(readAutomationDetailsParam('')).toBeNull();
  });

  it('accepts only positive integers', () => {
    expect(parseMarketingRecordId('5')).toBe(5);
    expect(parseMarketingRecordId(0)).toBeNull();
    expect(parseMarketingRecordId('-1')).toBeNull();
    expect(parseMarketingRecordId('1.5')).toBeNull();
    expect(parseMarketingRecordId(null)).toBeNull();
  });
});
