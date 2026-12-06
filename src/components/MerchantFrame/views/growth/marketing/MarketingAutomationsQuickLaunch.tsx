import React, { useState } from 'react';
import { listAllMarketingAutomations } from './marketing-automations-api';
import type { MarketingAutomation } from './marketing-automations-types';
import { automationsConfigFilename, buildAutomationsConfigCsv, downloadCsv } from './marketing-automations-helpers';
import { PauseAllAutomationsModal, RunTriggerTestModal } from './MarketingAutomationsQuickLaunchModals';

export interface MarketingAutomationsQuickLaunchProps {
  /** Tras PAUSE ALL AUTOMATIONS: automatizaciones que quedaron en active = false (refresca el grid). */
  onAutomationsChanged?: (updated: MarketingAutomation[]) => void;
  /** Aviso (toast) del contenedor: resultado de la exportación o error. */
  onNotify?: (message: string, type?: 'success' | 'error') => void;
}

type QuickLaunchModal = 'pause-all' | 'trigger-test' | null;

const BUTTON_CLASS =
  'quick-launch-btn px-4 py-2 bg-white text-[#1d1c17] font-bold text-label-caps border-b-4 border-[#ae001a] hover:text-[#ae001a] hover:-translate-y-0.5 transition-colors duration-200 rounded flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

/**
 * Quick Launch de Marketing Automations (Historia 9): barra anclada justo encima de la
 * MarketingNavHub (sticky bottom-[56px]) con las operaciones por lotes del workspace.
 * - PAUSE ALL AUTOMATIONS → modal de confirmación; pone active = false en todas las activas.
 * - RUN TRIGGER TEST → modal de prueba en seco del trigger elegido.
 * - EXPORT AUTOMATION CONFIG CSV → descarga directa del CSV con la configuración de todas.
 */
export const MarketingAutomationsQuickLaunch: React.FC<MarketingAutomationsQuickLaunchProps> = ({
  onAutomationsChanged,
  onNotify,
}) => {
  const [modal, setModal] = useState<QuickLaunchModal>(null);
  const [exporting, setExporting] = useState(false);

  const exportConfigCsv = async () => {
    setExporting(true);
    try {
      const automations = await listAllMarketingAutomations();
      if (automations.length === 0) {
        onNotify?.('There are no automations to export yet.', 'error');
        return;
      }
      const filename = automationsConfigFilename();
      downloadCsv(filename, buildAutomationsConfigCsv(automations));
      onNotify?.(
        `Exported ${automations.length} ${automations.length === 1 ? 'automation' : 'automations'} to ${filename}.`,
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'The automation config could not be exported.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div
        role="toolbar"
        aria-label="Marketing Automations quick launch"
        data-testid="marketing-automations-quick-launch"
        className="sticky bottom-[56px] z-30 bg-[#2a2a2a] rounded-xl shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-poppins"
      >
        <div className="min-w-0">
          <h3 className="!text-white font-bold text-sm tracking-wide uppercase">Quick Launch</h3>
          <p className="text-white/60 text-xs">Pause every rule, dry-run a trigger or export the configuration.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BUTTON_CLASS} onClick={() => setModal('pause-all')}>
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
              pause_circle
            </span>
            PAUSE ALL AUTOMATIONS
          </button>
          <button type="button" className={BUTTON_CLASS} onClick={() => setModal('trigger-test')}>
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
              science
            </span>
            RUN TRIGGER TEST
          </button>
          <button
            type="button"
            className={BUTTON_CLASS}
            onClick={exportConfigCsv}
            disabled={exporting}
            aria-busy={exporting || undefined}
          >
            <span aria-hidden="true" className={`material-symbols-outlined text-[18px] ${exporting ? 'animate-spin' : ''}`}>
              {exporting ? 'progress_activity' : 'download'}
            </span>
            EXPORT AUTOMATION CONFIG CSV
          </button>
        </div>
      </div>

      {modal === 'pause-all' && (
        <PauseAllAutomationsModal
          onClose={() => setModal(null)}
          onCompleted={(paused) => onAutomationsChanged?.(paused)}
        />
      )}
      {modal === 'trigger-test' && <RunTriggerTestModal onClose={() => setModal(null)} />}
    </>
  );
};

export default MarketingAutomationsQuickLaunch;
