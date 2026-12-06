import React from 'react';

export interface MarketingCampaignAudienceViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

/**
 * Workspace de Marketing Campaign Audience (/app/marketing-system/marketing-campaign-audience).
 * La barra inferior MarketingNavHub, con CAMPAIGN AUDIENCE activa, la monta MerchantFrame.
 */
export const MarketingCampaignAudienceView: React.FC<MarketingCampaignAudienceViewProps> = () => (
  <div
    className="w-full space-y-6 font-['Poppins',sans-serif]"
    data-testid="marketing-campaign-audience-view"
  >
    <h1 className="text-xl font-bold tracking-wide text-[#1d1c17] uppercase">Campaign Audience</h1>
  </div>
);

export default MarketingCampaignAudienceView;
