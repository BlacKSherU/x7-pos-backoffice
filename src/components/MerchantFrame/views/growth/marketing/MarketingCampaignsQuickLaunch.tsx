import React from 'react';

export const BROADCAST_INSTANT_CAMPAIGN_LABEL = 'BROADCAST INSTANT CAMPAIGN';
export const BULK_RESCHEDULE_LABEL = 'BULK RESCHEDULE';
export const EXPORT_CAMPAIGN_ANALYTICS_LABEL = 'EXPORT CAMPAIGN ANALYTICS';

export interface MarketingCampaignsQuickLaunchProps {
  /** BROADCAST INSTANT CAMPAIGN: compone una alerta y la registra como enviada ahora. */
  onBroadcast: () => void;
  /** BULK RESCHEDULE: reprograma varias campañas DRAFT / SCHEDULED a la vez. */
  onBulkReschedule: () => void;
  /** EXPORT CAMPAIGN ANALYTICS: descarga el CSV de analítica de todas las campañas. */
  onExport: () => void;
  /** Exportación en curso: el botón queda deshabilitado (aria-busy). */
  exporting?: boolean;
}

const BUTTON_CLASS =
  'quick-launch-btn px-4 py-2 bg-white text-[#1d1c17] font-bold text-label-caps border-b-4 border-[#ae001a] hover:text-[#ae001a] hover:-translate-y-0.5 transition-colors duration-200 rounded flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

/**
 * Quick Launch de Marketing Campaigns (Historia 2): barra de acciones debajo del grid, fija al
 * pie de la pantalla (sticky justo encima de la MarketingNavHub) mientras el área principal se
 * desplaza. Acciones: BROADCAST INSTANT CAMPAIGN, BULK RESCHEDULE y EXPORT CAMPAIGN ANALYTICS.
 */
export const MarketingCampaignsQuickLaunch: React.FC<MarketingCampaignsQuickLaunchProps> = ({
  onBroadcast,
  onBulkReschedule,
  onExport,
  exporting = false,
}) => (
  <div
    role="toolbar"
    aria-label="Marketing Campaigns quick launch"
    data-testid="marketing-campaigns-quick-launch"
    className="sticky bottom-[56px] z-30 bg-[#2a2a2a] rounded-xl shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-poppins"
  >
    <div className="min-w-0">
      <h3 className="!text-white font-bold text-sm tracking-wide uppercase">Quick Launch</h3>
      <p className="text-white/60 text-xs">Broadcast an immediate alert, bulk reschedule sends or export campaign metrics.</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={onBroadcast} className={BUTTON_CLASS}>
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
          campaign
        </span>
        {BROADCAST_INSTANT_CAMPAIGN_LABEL}
      </button>
      <button type="button" onClick={onBulkReschedule} className={BUTTON_CLASS}>
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
          event_repeat
        </span>
        {BULK_RESCHEDULE_LABEL}
      </button>
      <button type="button" onClick={onExport} disabled={exporting} aria-busy={exporting} className={BUTTON_CLASS}>
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
          {exporting ? 'progress_activity' : 'download'}
        </span>
        {EXPORT_CAMPAIGN_ANALYTICS_LABEL}
      </button>
    </div>
  </div>
);

export default MarketingCampaignsQuickLaunch;
