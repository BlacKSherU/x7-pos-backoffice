import React, { useEffect, useMemo, useRef, useState } from 'react';
import { listAllMarketingCampaignAudience } from './marketing-campaign-audience-api';
import type { MarketingCampaignAudience } from './marketing-campaign-audience-types';
import { filterAudienceRows, type AudienceTrackingState } from './marketing-campaign-audience-metrics';
import { MarketingCampaignAudienceHeader } from './MarketingCampaignAudienceHeader';
import { MARKETING_HUB_ID } from './marketing-navigation';

export interface MarketingCampaignAudienceViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

/**
 * Workspace de Marketing Campaign Audience (/app/marketing-system/marketing-campaign-audience).
 * Carga TODA la audiencia del merchant (todas las páginas de GET /marketing-campaign-audience)
 * para que el header mida la audiencia completa; la búsqueda y los chips de estado del header
 * filtran en cliente. La barra inferior MarketingNavHub, con CAMPAIGN AUDIENCE activa, la monta
 * MerchantFrame.
 */
export const MarketingCampaignAudienceView: React.FC<MarketingCampaignAudienceViewProps> = ({ onNavigate }) => {
  // Datos (toda la audiencia)
  const [rows, setRows] = useState<MarketingCampaignAudience[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestSeq = useRef(0);

  // Filtros del header
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AudienceTrackingState | ''>('');

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    listAllMarketingCampaignAudience()
      .then((data) => {
        if (seq === requestSeq.current) setRows(data);
      })
      .catch((err: unknown) => {
        if (seq !== requestSeq.current) return;
        setError(err instanceof Error ? err.message : 'Failed to load the campaign audience.');
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }, [reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const filteredRows = useMemo(
    () => filterAudienceRows(rows, { search, status: statusFilter }),
    [rows, search, statusFilter],
  );

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
  };

  return (
    <div
      className="w-full min-w-0 flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="marketing-campaign-audience-view"
    >
      <MarketingCampaignAudienceHeader
        rows={rows}
        loading={loading}
        error={error}
        search={search}
        onSearchChange={setSearch}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        matchingCount={filteredRows.length}
        onClearFilters={clearFilters}
        onBackToHub={() => onNavigate?.(MARKETING_HUB_ID)}
        onRefresh={reload}
      />
    </div>
  );
};

export default MarketingCampaignAudienceView;
