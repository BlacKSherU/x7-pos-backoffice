import React from 'react';

export interface MarketingAutomationsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

/**
 * Workspace de Marketing Automations (/app/marketing-system/marketing-automation).
 * La barra inferior MarketingNavHub, con AUTOMATIONS activa, la monta MerchantFrame.
 */
export const MarketingAutomationsView: React.FC<MarketingAutomationsViewProps> = () => (
  <div className="w-full space-y-6 font-['Poppins',sans-serif]" data-testid="marketing-automations-view">
    <h1 className="text-xl font-bold tracking-wide text-[#1d1c17] uppercase">Marketing Automations</h1>
  </div>
);

export default MarketingAutomationsView;
