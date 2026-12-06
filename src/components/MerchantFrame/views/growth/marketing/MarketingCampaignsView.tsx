import React from 'react';

export interface MarketingCampaignsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

/**
 * Workspace de Marketing Campaigns (/app/marketing-system/marketing-campaign).
 * La barra inferior MarketingNavHub, con CAMPAIGNS activa, la monta MerchantFrame.
 */
export const MarketingCampaignsView: React.FC<MarketingCampaignsViewProps> = () => (
  <div className="w-full space-y-6 font-['Poppins',sans-serif]" data-testid="marketing-campaigns-view">
    <h1 className="text-xl font-bold tracking-wide text-[#1d1c17] uppercase">Marketing Campaigns</h1>
  </div>
);

export default MarketingCampaignsView;
