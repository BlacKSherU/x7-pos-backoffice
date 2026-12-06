import React from 'react';

export interface MarketingAutomationActionsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

/**
 * Workspace de Marketing Automation Actions (/app/marketing-system/marketing-automation-action).
 * La barra inferior MarketingNavHub, con AUTOMATION ACTIONS activa, la monta MerchantFrame.
 */
export const MarketingAutomationActionsView: React.FC<MarketingAutomationActionsViewProps> = () => (
  <div
    className="w-full space-y-6 font-['Poppins',sans-serif]"
    data-testid="marketing-automation-actions-view"
  >
    <h1 className="text-xl font-bold tracking-wide text-[#1d1c17] uppercase">Automation Actions</h1>
  </div>
);

export default MarketingAutomationActionsView;
