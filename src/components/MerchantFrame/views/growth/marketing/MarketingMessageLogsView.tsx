import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Toast, type ToastState } from '@/shared/components/Toast';
import { customerDetailsPath } from '@/modules/core/business-partners/lib/customer-details-link';
import { listAllMarketingMessageLogs } from './marketing-message-logs-api';
import type {
  MarketingMessageLog,
  MarketingMessageLogChannel,
  MarketingMessageLogStatus,
} from './marketing-message-logs-types';
import { filterMessageLogs, hasMessageLogFilters } from './marketing-message-logs-metrics';
import { downloadLogsReportCsv } from './marketing-message-logs-quick-actions';
import { MESSAGE_LOG_CHANNEL_META, MESSAGE_LOG_STATUS_META } from './marketing-message-logs-format';
import { automationDetailsPath, campaignDetailsPath } from './marketing-detail-links';
import { MarketingMessageLogsHeader } from './MarketingMessageLogsHeader';
import { MarketingMessageLogsGrid } from './MarketingMessageLogsGrid';
import { MarketingMessageLogsQuickLaunch } from './MarketingMessageLogsQuickLaunch';
import { MARKETING_HUB_ID } from './marketing-navigation';

export interface MarketingMessageLogsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

const PAGE_SIZE = 10;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * Workspace de Marketing Message Logs (/app/marketing-system/marketing-message-log).
 * Carga TODOS los logs del merchant (todas las páginas de GET /marketing-message-logs) para que
 * el header (Historia 20) mida el total; la búsqueda y los chips de canal y estado filtran el grid
 * (Historia 19, paginado de 10 en 10) en cliente. Los IDs del grid enlazan con la campaña
 * (Campaigns ?campaignId=), la automatización (Automations ?automationId=) y el cliente
 * (Customers ?customerId=). Debajo, el Quick Launch (Historia 18: PURGE ARCHIVED LOGS, EXPORT
 * COMPLIANCE CSV, RE-INDEX LOGS). La barra inferior MarketingNavHub, con MESSAGE LOGS activa, la
 * monta MerchantFrame: el Quick Launch queda fijo justo encima.
 */
export const MarketingMessageLogsView: React.FC<MarketingMessageLogsViewProps> = ({ onNavigate }) => {
  const navigate = useNavigate();
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Datos (todos los logs)
  const [rows, setRows] = useState<MarketingMessageLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestSeq = useRef(0);

  // Filtros del header y página del grid
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<MarketingMessageLogChannel | ''>('');
  const [statusFilter, setStatusFilter] = useState<MarketingMessageLogStatus | ''>('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    listAllMarketingMessageLogs()
      .then((data) => {
        if (seq === requestSeq.current) setRows(data);
      })
      .catch((err: unknown) => {
        if (seq !== requestSeq.current) return;
        setError(err instanceof Error ? err.message : 'Failed to load the marketing message logs.');
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }, [reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  // RE-INDEX LOGS: el índice reconstruido sustituye a los datos cargados (y anula una carga en vuelo).
  const applyReindex = (index: MarketingMessageLog[]) => {
    requestSeq.current += 1;
    setRows(index);
    setError(null);
    setLoading(false);
  };

  const filteredRows = useMemo(
    () => filterMessageLogs(rows, { search, channel: channelFilter, status: statusFilter }),
    [rows, search, channelFilter, statusFilter],
  );
  const hasFilters = hasMessageLogFilters({ search, channel: channelFilter, status: statusFilter });
  // Si una recarga o un filtro deja menos páginas, se muestra la última que exista.
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const changeSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const changeChannelFilter = (channel: MarketingMessageLogChannel | '') => {
    setChannelFilter(channel);
    setPage(1);
  };

  const changeStatusFilter = (status: MarketingMessageLogStatus | '') => {
    setStatusFilter(status);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch('');
    setChannelFilter('');
    setStatusFilter('');
    setPage(1);
  };

  // + EXPORT LOGS REPORT: reporte agregado de los logs que pasan los filtros.
  const exportReport = () => {
    if (filteredRows.length === 0) return;
    const scopeParts = [
      channelFilter ? `channel ${MESSAGE_LOG_CHANNEL_META[channelFilter].label}` : null,
      statusFilter ? `status ${MESSAGE_LOG_STATUS_META[statusFilter].label}` : null,
      search.trim() ? `search "${search.trim()}"` : null,
    ].filter((part): part is string => part !== null);
    const scope = scopeParts.length
      ? `${filteredRows.length} of ${rows.length} logs (${scopeParts.join(', ')})`
      : `All ${rows.length} logs`;
    try {
      const filename = downloadLogsReportCsv(filteredRows, { scope });
      showToast(`Exported the report of ${plural(filteredRows.length, 'log', 'logs')} to ${filename}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'The logs report could not be exported.', 'error');
    }
  };

  return (
    <div
      className="w-full min-w-0 flex flex-col gap-6 animate-fade-in text-left font-poppins"
      data-testid="marketing-message-logs-view"
    >
      <MarketingMessageLogsHeader
        rows={rows}
        loading={loading}
        error={error}
        search={search}
        onSearchChange={changeSearch}
        channelFilter={channelFilter}
        onChannelFilterChange={changeChannelFilter}
        statusFilter={statusFilter}
        onStatusFilterChange={changeStatusFilter}
        matchingCount={filteredRows.length}
        onClearFilters={clearFilters}
        onBackToHub={() => onNavigate?.(MARKETING_HUB_ID)}
        onRefresh={reload}
        onExportReport={exportReport}
      />

      <MarketingMessageLogsGrid
        rows={pageRows}
        loading={loading}
        error={error}
        onRetry={reload}
        page={currentPage}
        pageSize={PAGE_SIZE}
        total={filteredRows.length}
        onPageChange={setPage}
        hasActiveFilters={hasFilters}
        onClearFilters={clearFilters}
        onOpenCampaign={(campaignId) => navigate(campaignDetailsPath(campaignId))}
        onOpenAutomation={(automationId) => navigate(automationDetailsPath(automationId))}
        onOpenCustomer={(customerId) => navigate(customerDetailsPath(customerId))}
      />

      <MarketingMessageLogsQuickLaunch
        rows={filteredRows}
        totalRows={rows.length}
        filtered={hasFilters}
        disabled={loading || Boolean(error)}
        onCompleted={reload}
        onReindexed={applyReindex}
        onNotify={showToast}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default MarketingMessageLogsView;
