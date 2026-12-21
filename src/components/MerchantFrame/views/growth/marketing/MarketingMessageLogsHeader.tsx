import React, { useMemo } from 'react';
import {
  MARKETING_MESSAGE_LOG_CHANNELS,
  MARKETING_MESSAGE_LOG_STATUSES,
  type MarketingMessageLog,
  type MarketingMessageLogChannel,
  type MarketingMessageLogStatus,
} from './marketing-message-logs-types';
import {
  MESSAGE_LOG_SOURCES,
  MESSAGE_LOG_SOURCE_LABELS,
  computeMessageLogMetrics,
  formatRate,
  hasMessageLogFilters,
  percentage,
  type MessageLogSource,
} from './marketing-message-logs-metrics';
import { MESSAGE_LOG_CHANNEL_META, MESSAGE_LOG_STATUS_META } from './marketing-message-logs-format';
import { MarketingBackToHubButton, MarketingBreadcrumb } from './MarketingScreenChrome';

/** Título exacto de la Historia 20. */
export const MESSAGE_LOGS_TITLE = 'MARKETING MESSAGE LOGS AUDIT HUB';
export const EXPORT_LOGS_REPORT_LABEL = '+ EXPORT LOGS REPORT';

export interface MarketingMessageLogsHeaderProps {
  /** Todos los logs del merchant (todas las páginas): las métricas no siguen los filtros. */
  rows: readonly MarketingMessageLog[];
  loading: boolean;
  error?: string | null;
  search: string;
  onSearchChange: (value: string) => void;
  /** Canal elegido en los chips ('' = todos; filtra el grid). */
  channelFilter: MarketingMessageLogChannel | '';
  onChannelFilterChange: (channel: MarketingMessageLogChannel | '') => void;
  /** Estado elegido en los chips ('' = todos; filtra el grid). */
  statusFilter: MarketingMessageLogStatus | '';
  onStatusFilterChange: (status: MarketingMessageLogStatus | '') => void;
  /** Logs que pasan los filtros (los que muestra el grid y exporta el reporte). */
  matchingCount: number;
  onClearFilters: () => void;
  onBackToHub: () => void;
  onRefresh?: () => void;
  /** + EXPORT LOGS REPORT: reporte agregado de los logs filtrados. */
  onExportReport: () => void;
}

type KpiAccent = 'red' | 'emerald' | 'amber' | 'sky' | 'violet';

const KPI_BORDER: Record<KpiAccent, string> = {
  red: 'border-[#ae001a]',
  emerald: 'border-emerald-500',
  amber: 'border-amber-500',
  sky: 'border-sky-500',
  violet: 'border-violet-500',
};

const KpiCard: React.FC<{
  id: string;
  title: string;
  value: string;
  subtitle: string;
  icon: string;
  accent: KpiAccent;
  loading: boolean;
}> = ({ id, title, value, subtitle, icon, accent, loading }) => (
  <div
    data-testid={`message-logs-kpi-${id}`}
    className={`bg-[#222222] text-white rounded-lg border-t-4 ${KPI_BORDER[accent]} p-3.5 flex flex-col justify-between gap-2 min-w-0 min-h-[104px] font-poppins`}
  >
    <div className="flex items-center justify-between gap-2 min-w-0">
      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 leading-tight font-poppins">{title}</span>
      <span className="material-symbols-outlined text-[18px] text-zinc-400 shrink-0" aria-hidden="true">
        {icon}
      </span>
    </div>
    <div
      data-testid={`message-logs-kpi-${id}-value`}
      className="text-lg xl:text-xl font-extrabold leading-tight truncate tabular-nums font-poppins"
      title={value}
    >
      {loading ? '…' : value}
    </div>
    <div className="text-[10.5px] text-zinc-400 leading-snug font-poppins">{loading ? 'Loading…' : subtitle}</div>
  </div>
);

const chipClass = (active: boolean) =>
  `inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-semibold tracking-wide transition-colors duration-200 cursor-pointer font-poppins ${
    active
      ? 'bg-[#ae001a] border-[#ae001a] text-white shadow-xs'
      : 'bg-white border-[#e8e2d8] text-[#1d1c17] hover:border-[#ae001a] hover:text-[#ae001a]'
  }`;

const countClass = (active: boolean) =>
  `px-1.5 rounded-full text-[10px] font-bold tabular-nums ${active ? 'bg-white/20' : 'bg-[#f1ece4] text-[#5f5e5e]'}`;

const SOURCE_BAR: Record<MessageLogSource, string> = {
  campaign: 'bg-[#ae001a]',
  automation: 'bg-[#222222]',
  both: 'bg-amber-500',
  direct: 'bg-[#c9c2b6]',
};

const sectionLabel = 'text-[10px] font-bold uppercase tracking-wider text-[#76736a] font-poppins';

/**
 * Header de Message Logs (Historia 20): título MARKETING MESSAGE LOGS AUDIT HUB, KPIs de entrega
 * (total de logs, tasa de entrega, rebotes, aperturas y clics), reparto por canal (EMAIL, SMS,
 * PUSH, INAPP con su % del total), reparto por origen (campaña / automatización) y
 * + EXPORT LOGS REPORT (CSV agregado de los logs filtrados). Las métricas miden TODOS los logs;
 * la búsqueda y los chips de canal y estado filtran el grid.
 */
export const MarketingMessageLogsHeader: React.FC<MarketingMessageLogsHeaderProps> = ({
  rows,
  loading,
  error,
  search,
  onSearchChange,
  channelFilter,
  onChannelFilterChange,
  statusFilter,
  onStatusFilterChange,
  matchingCount,
  onClearFilters,
  onBackToHub,
  onRefresh,
  onExportReport,
}) => {
  const metrics = useMemo(() => computeMessageLogMetrics(rows), [rows]);
  const hasFilters = hasMessageLogFilters({ search, channel: channelFilter, status: statusFilter });
  // Campaña y automatización siempre; "ambos" y "directo" solo si hay logs de ese origen.
  const visibleSources = MESSAGE_LOG_SOURCES.filter(
    (source) => source === 'campaign' || source === 'automation' || metrics.bySource[source] > 0,
  );

  return (
    <header
      data-testid="marketing-message-logs-header"
      className="bg-white border border-[#e8e2d8] rounded-xl shadow-sm overflow-hidden font-poppins w-full min-w-0"
    >
      <div className="px-5 sm:px-6 pt-5 pb-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <MarketingBackToHubButton onClick={onBackToHub} />
          <MarketingBreadcrumb icon="forum" screen="Message Logs" />
          <h1 className="mt-1 text-xl md:text-2xl font-black text-[#1d1c17] tracking-tight leading-tight break-words font-poppins">
            {MESSAGE_LOGS_TITLE}
          </h1>
          <p className="mt-1 text-sm text-[#5f5e5e] max-w-3xl leading-relaxed font-poppins">
            Delivery history of every message sent by your campaigns and automations. Metrics cover all logs; search
            or pick a channel or status to narrow the log below and the exported report.
          </p>
        </div>
        <div className="self-start shrink-0 flex flex-wrap items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#d5cfc4] text-[11px] font-bold uppercase tracking-wider text-[#5f5e5e] hover:text-[#ae001a] hover:border-[#ae001a] transition-colors cursor-pointer font-poppins"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                refresh
              </span>
              Refresh metrics
            </button>
          )}
          <button
            type="button"
            onClick={onExportReport}
            disabled={loading || Boolean(error) || matchingCount === 0}
            title={
              hasFilters
                ? `Download the aggregated report of the ${matchingCount} filtered logs`
                : 'Download the aggregated report of all logs'
            }
            className="inline-flex items-center px-4 py-2 rounded-lg bg-[#ae001a] hover:bg-[#930015] text-white text-[11px] font-bold uppercase tracking-widest transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed font-poppins"
          >
            {EXPORT_LOGS_REPORT_LABEL}
          </button>
        </div>
      </div>

      <section
        aria-label="Message delivery KPIs"
        className="px-5 sm:px-6 pb-5 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 w-full min-w-0"
      >
        <KpiCard
          id="total"
          title="Total logs"
          value={String(metrics.total)}
          subtitle={`${metrics.bySource.campaign + metrics.bySource.both} from campaigns · ${metrics.bySource.automation + metrics.bySource.both} from automations`}
          icon="forum"
          accent="red"
          loading={loading}
        />
        <KpiCard
          id="delivery"
          title="Delivery rate"
          value={formatRate(metrics.deliveryRate)}
          subtitle={metrics.total > 0 ? `${metrics.delivered} of ${metrics.total} logs delivered` : 'No messages logged yet'}
          icon="mark_email_read"
          accent="emerald"
          loading={loading}
        />
        <KpiCard
          id="bounce"
          title="Bounce rate"
          value={formatRate(metrics.bounceRate)}
          subtitle={metrics.total > 0 ? `${metrics.bounced} of ${metrics.total} logs bounced` : 'No messages logged yet'}
          icon="unsubscribe"
          accent="amber"
          loading={loading}
        />
        <KpiCard
          id="open-rate"
          title="Open rate"
          value={formatRate(metrics.openRate)}
          subtitle={metrics.delivered > 0 ? `${metrics.opened} of ${metrics.delivered} delivered opened` : 'Nothing delivered yet'}
          icon="drafts"
          accent="sky"
          loading={loading}
        />
        <KpiCard
          id="click-rate"
          title="Click rate"
          value={formatRate(metrics.clickRate)}
          subtitle={metrics.delivered > 0 ? `${metrics.clicked} of ${metrics.delivered} delivered clicked` : 'Nothing delivered yet'}
          icon="ads_click"
          accent="violet"
          loading={loading}
        />
      </section>

      <div className="px-5 sm:px-6 pb-5 grid grid-cols-1 xl:grid-cols-3 gap-4 w-full min-w-0">
        <section aria-label="Channel distribution" className="xl:col-span-2 min-w-0">
          <h2 className={`${sectionLabel} mb-2`}>Channel distribution</h2>
          <ul className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {MARKETING_MESSAGE_LOG_CHANNELS.map((channel) => {
              const meta = MESSAGE_LOG_CHANNEL_META[channel];
              const share = metrics.channelShare[channel];
              return (
                <li
                  key={channel}
                  data-testid={`message-logs-channel-${channel}`}
                  className="border border-[#e8e2d8] rounded-lg p-3 bg-[#faf8f5] min-w-0 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold tracking-wider ${meta.badge}`}>
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        {meta.icon}
                      </span>
                      {meta.label}
                    </span>
                    <span
                      data-testid={`message-logs-channel-${channel}-share`}
                      className="text-[11px] font-semibold text-[#5f5e5e] tabular-nums"
                    >
                      {loading ? '…' : formatRate(share)}
                    </span>
                  </div>
                  <span
                    data-testid={`message-logs-channel-${channel}-count`}
                    className="text-xl font-extrabold text-[#1d1c17] tabular-nums leading-tight"
                  >
                    {loading ? '…' : metrics.byChannel[channel]}
                  </span>
                  <div className="h-1.5 rounded-full bg-[#ece8e0] overflow-hidden" aria-hidden="true">
                    <div className={`h-full ${meta.bar}`} style={{ width: `${loading ? 0 : (share ?? 0)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-label="Source breakdown" className="min-w-0">
          <h2 className={`${sectionLabel} mb-2`}>Source breakdown</h2>
          <div className="border border-[#e8e2d8] rounded-lg p-3 bg-[#faf8f5] flex flex-col gap-2.5 min-w-0">
            <div className="flex h-2 rounded-full bg-[#ece8e0] overflow-hidden" aria-hidden="true">
              {!loading &&
                visibleSources.map((source) => (
                  <div
                    key={source}
                    className={SOURCE_BAR[source]}
                    style={{ width: `${percentage(metrics.bySource[source], metrics.total) ?? 0}%` }}
                  />
                ))}
            </div>
            <ul className="flex flex-col gap-1.5">
              {visibleSources.map((source) => (
                <li
                  key={source}
                  data-testid={`message-logs-source-${source}`}
                  className="flex items-center justify-between gap-2 text-xs text-[#1d1c17] min-w-0"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span className={`h-2 w-2 rounded-full shrink-0 ${SOURCE_BAR[source]}`} aria-hidden="true" />
                    <span className="truncate">{MESSAGE_LOG_SOURCE_LABELS[source]}</span>
                  </span>
                  <span className="tabular-nums font-semibold shrink-0">
                    {loading
                      ? '…'
                      : `${metrics.bySource[source]} · ${formatRate(percentage(metrics.bySource[source], metrics.total))}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <div className="px-5 sm:px-6 py-3 border-t border-[#f0ebe3] bg-[#faf8f5] flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by channel">
          <span className={`${sectionLabel} mr-1`}>Channels</span>
          <button
            type="button"
            onClick={() => onChannelFilterChange('')}
            aria-pressed={channelFilter === ''}
            data-testid="message-logs-channel-filter-all"
            className={chipClass(channelFilter === '')}
          >
            ALL
            <span className={countClass(channelFilter === '')}>{loading ? '…' : metrics.total}</span>
          </button>
          {MARKETING_MESSAGE_LOG_CHANNELS.map((channel) => {
            const active = channelFilter === channel;
            const meta = MESSAGE_LOG_CHANNEL_META[channel];
            return (
              <button
                key={channel}
                type="button"
                onClick={() => onChannelFilterChange(active ? '' : channel)}
                aria-pressed={active}
                data-testid={`message-logs-channel-filter-${channel}`}
                className={chipClass(active)}
              >
                <span className={`h-2 w-2 rounded-full ${active ? 'bg-white' : meta.bar}`} aria-hidden="true" />
                {meta.label}
                <span className={countClass(active)}>{loading ? '…' : metrics.byChannel[channel]}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by delivery status">
          <span className={`${sectionLabel} mr-1`}>Delivery status</span>
          <button
            type="button"
            onClick={() => onStatusFilterChange('')}
            aria-pressed={statusFilter === ''}
            data-testid="message-logs-status-filter-all"
            className={chipClass(statusFilter === '')}
          >
            ALL
            <span className={countClass(statusFilter === '')}>{loading ? '…' : metrics.total}</span>
          </button>
          {MARKETING_MESSAGE_LOG_STATUSES.map((status) => {
            const active = statusFilter === status;
            const meta = MESSAGE_LOG_STATUS_META[status];
            return (
              <button
                key={status}
                type="button"
                onClick={() => onStatusFilterChange(active ? '' : status)}
                aria-pressed={active}
                data-testid={`message-logs-status-filter-${status}`}
                className={chipClass(active)}
              >
                <span className={`h-2 w-2 rounded-full ${active ? 'bg-white' : meta.dot}`} aria-hidden="true" />
                {meta.label}
                <span className={countClass(active)} data-testid={`message-logs-status-${status}-count`}>
                  {loading ? '…' : metrics.byStatus[status]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
            <span
              className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#8c857b] text-[20px]"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by customer or log ID, name, email, source or metadata"
              aria-label="Search message logs"
              className="w-full h-10 pl-10 pr-3 rounded-lg border border-[#d5cfc4] bg-white text-sm text-[#1d1c17] placeholder:text-[#8c857b] outline-none focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]/30 font-poppins"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[11px] text-[#5f5e5e] font-poppins" aria-live="polite" data-testid="message-logs-filter-summary">
              {error
                ? error
                : loading
                  ? 'Loading message logs…'
                  : hasFilters
                    ? `${matchingCount} of ${metrics.total} logs match`
                    : `${metrics.total} logs · ${metrics.bounced} bounced`}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="h-8 px-3 rounded-lg border border-red-200 text-xs font-semibold text-[#ae001a] hover:bg-red-50 transition-colors cursor-pointer font-poppins"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default MarketingMessageLogsHeader;
