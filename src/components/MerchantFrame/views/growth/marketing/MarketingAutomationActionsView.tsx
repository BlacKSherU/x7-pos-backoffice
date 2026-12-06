import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Toast, type ToastState } from '@/shared/components/Toast';
import {
  createMarketingAutomationAction,
  listAllMarketingAutomationActions,
} from './marketing-automation-actions-api';
import type {
  CreateMarketingAutomationActionPayload,
  MarketingAutomationAction,
} from './marketing-automation-actions-types';
import { actionTypeLabel } from './marketing-automation-actions-format';
import { MarketingAutomationActionsHeader } from './MarketingAutomationActionsHeader';
import { MarketingAutomationActionFormDrawer } from './MarketingAutomationActionFormDrawer';

export interface MarketingAutomationActionsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

/**
 * Workspace de Marketing Automation Actions (/app/marketing-system/marketing-automation-action).
 * Carga una vez todas las acciones activas del merchant (todas las páginas de
 * GET /marketing-automation-actions) y con ese conjunto alimenta el header (Historia 8).
 * + ADD AUTOMATION ACTION abre el panel de alta; tras el POST se recargan los datos.
 * La barra inferior MarketingNavHub, con AUTOMATION ACTIONS activa, la monta MerchantFrame:
 * el padding inferior evita que tape las últimas filas.
 */
export const MarketingAutomationActionsView: React.FC<MarketingAutomationActionsViewProps> = () => {
  const [actions, setActions] = useState<MarketingAutomationAction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestSeq = useRef(0);

  const [formOpen, setFormOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    listAllMarketingAutomationActions()
      .then((rows) => {
        if (seq === requestSeq.current) setActions(rows);
      })
      .catch((err: unknown) => {
        if (seq !== requestSeq.current) return;
        setActions([]);
        setError(err instanceof Error ? err.message : 'Failed to load the automation actions.');
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }, [reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);

  const handleCreate = async (payload: CreateMarketingAutomationActionPayload) => {
    const created = await createMarketingAutomationAction(payload);
    showToast(
      `${actionTypeLabel(created.action_type)} added as step ${created.sequence} of ${
        created.automation_name ?? `automation ${created.automation_id}`
      }.`,
    );
    setFormOpen(false);
    reload();
  };

  return (
    <div
      className="flex flex-col gap-6 w-full min-w-0 animate-fade-in text-left font-poppins pb-[72px]"
      data-testid="marketing-automation-actions-view"
    >
      <MarketingAutomationActionsHeader
        actions={actions}
        loading={loading}
        error={error}
        onAddAction={() => setFormOpen(true)}
        onRefresh={reload}
      />

      {formOpen && (
        <MarketingAutomationActionFormDrawer
          actions={actions}
          onSubmit={handleCreate}
          onClose={() => setFormOpen(false)}
        />
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default MarketingAutomationActionsView;
