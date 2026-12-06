import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { MARKETING_HUB_ID } from './marketing-navigation';
import { createMarketingCampaign, getMarketingCampaignMetrics } from './marketing-campaigns-api';
import type { CreateMarketingCampaignPayload, MarketingCampaignMetrics } from './marketing-campaigns-types';
import { MarketingCampaignsHeader } from './MarketingCampaignsHeader';
import { MarketingCampaignCreateDrawer } from './MarketingCampaignCreateDrawer';

export interface MarketingCampaignsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

/**
 * Workspace de Marketing Campaigns (/app/marketing-system/marketing-campaign).
 * La barra inferior MarketingNavHub, con CAMPAIGNS activa, la monta MerchantFrame.
 *
 * Historia 3: header MARKETING CAMPAIGNS COMMAND HUB con las métricas de todas las campañas del
 * merchant (por estado y por canal) y + CREATE CAMPAIGN, que da de alta la campaña (POST) y
 * refresca las métricas.
 */
export const MarketingCampaignsView: React.FC<MarketingCampaignsViewProps> = ({ onNavigate }) => {
  const [reloadKey, setReloadKey] = useState(0);

  // Métricas del header (conteos por estado y canal sobre todas las campañas)
  const [metrics, setMetrics] = useState<MarketingCampaignMetrics | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const metricsSeq = useRef(0);

  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const seq = ++metricsSeq.current;
    setMetricsLoading(true);
    setMetricsError(null);
    getMarketingCampaignMetrics()
      .then((data) => {
        if (seq === metricsSeq.current) setMetrics(data);
      })
      .catch((err: unknown) => {
        if (seq !== metricsSeq.current) return;
        setMetricsError(err instanceof Error ? err.message : 'Failed to load the campaign metrics.');
      })
      .finally(() => {
        if (seq === metricsSeq.current) setMetricsLoading(false);
      });
  }, [reloadKey]);

  const handleCreate = async (payload: CreateMarketingCampaignPayload) => {
    const created = await createMarketingCampaign(payload);
    setCreating(false);
    showToast(`Campaign "${created.name}" created as draft.`);
    reload();
  };

  return (
    <div
      className="w-full min-w-0 flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="marketing-campaigns-view"
    >
      <MarketingCampaignsHeader
        metrics={metrics}
        loading={metricsLoading}
        error={metricsError}
        onCreateCampaign={() => setCreating(true)}
        onRefresh={reload}
        onBackToHub={onNavigate ? () => onNavigate(MARKETING_HUB_ID) : undefined}
      />

      {creating && <MarketingCampaignCreateDrawer onSubmit={handleCreate} onClose={() => setCreating(false)} />}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default MarketingCampaignsView;
