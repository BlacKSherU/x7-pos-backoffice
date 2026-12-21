import React, { useState } from 'react';
import { TablePaginationFooter } from '@/shared/components/TableOptionsMenu';
import { customerDetailsPath } from '@/modules/core/business-partners/lib/customer-details-link';
import type { JsonValue, MarketingMessageLog, ParsedMessageLogMetadata } from './marketing-message-logs-types';
import {
  MESSAGE_LOG_CHANNEL_META,
  MESSAGE_LOG_RECORD_STATUS_META,
  MESSAGE_LOG_STATUS_META,
  formatJsonScalar,
  formatMessageLogTimestamp,
  jsonScalarClass,
  messageLogTimestampParts,
  previewJsonNode,
  summarizeJsonNode,
} from './marketing-message-logs-format';
import { automationDetailsPath, campaignDetailsPath } from './marketing-detail-links';

export interface MarketingMessageLogsGridProps {
  /** Logs de la página visible (ya filtrados por el header). */
  rows: readonly MarketingMessageLog[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  page: number;
  pageSize: number;
  /** Logs que pasan los filtros (todas las páginas). */
  total: number;
  onPageChange: (page: number) => void;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  /**
   * Navegación SPA a las fichas enlazadas. Los IDs son enlaces reales (Campaigns ?campaignId=,
   * Automations ?automationId=, Customers ?customerId=): sin callback, o con Ctrl/⌘-clic, navega
   * el navegador.
   */
  onOpenCampaign?: (campaignId: number) => void;
  onOpenAutomation?: (automationId: number) => void;
  onOpenCustomer?: (customerId: number) => void;
}

const COLUMN_COUNT = 9;

// Los encabezados de dos palabras (Campaign ID, Record Status…) pueden partirse en dos líneas: así
// las 9 columnas caben a 1440 px sin scroll horizontal interno.
const headerCell =
  'px-3 py-3 text-left align-bottom text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e] font-poppins';

const linkClass =
  'inline-flex items-center gap-1 font-mono text-xs font-bold text-[#ae001a] hover:underline cursor-pointer whitespace-nowrap';

const EmptyCell: React.FC<{ srText: string }> = ({ srText }) => (
  <span className="text-xs text-[#b5afa5]">
    <span aria-hidden="true">—</span>
    <span className="sr-only">{srText}</span>
  </span>
);

type JsonContainer = JsonValue[] | { [key: string]: JsonValue };

const isContainer = (value: JsonValue): value is JsonContainer => typeof value === 'object' && value !== null;

/** Entradas de un objeto o array JSON como pares [clave, valor] (índices para los arrays). */
const entriesOf = (value: JsonContainer): Array<[string, JsonValue]> =>
  Array.isArray(value) ? value.map((item, index) => [String(index), item]) : Object.entries(value);

/**
 * Nodo del árbol de metadata. Un objeto o array es plegable: plegado muestra su resumen
 * (`{3 keys}`, `[2 items]`); desplegado lista sus hijos (los anidados empiezan plegados).
 */
const JsonTreeNode: React.FC<{ name: string; value: JsonValue; path: string; isIndex: boolean }> = ({
  name,
  value,
  path,
  isIndex,
}) => {
  const [open, setOpen] = useState(false);
  const label = (
    <span className={isIndex ? 'text-[#8c857b]' : 'text-[#1d1c17] font-semibold'}>
      {isIndex ? name : JSON.stringify(name)}
      <span className="text-[#8c857b]">: </span>
    </span>
  );

  if (!isContainer(value)) {
    return (
      <li className="pl-4 break-all" data-testid={`metadata-node-${path}`}>
        {label}
        <span className={jsonScalarClass(value)}>{formatJsonScalar(value)}</span>
      </li>
    );
  }

  const children = entriesOf(value);
  return (
    <li data-testid={`metadata-node-${path}`}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        className="inline-flex items-start gap-0.5 text-left hover:bg-[#ece8e0] rounded px-0.5 cursor-pointer"
      >
        <span className="material-symbols-outlined text-[14px] text-[#8c857b] leading-[16px]" aria-hidden="true">
          {open ? 'expand_more' : 'chevron_right'}
        </span>
        <span className="break-all">
          {label}
          <span className="text-[#5f5e5e]">{open ? (Array.isArray(value) ? '[' : '{') : summarizeJsonNode(value)}</span>
        </span>
      </button>
      {open && (
        <>
          <ul className="pl-3 border-l border-[#e8e2d8] ml-[7px]">
            {children.map(([key, child]) => (
              <JsonTreeNode
                key={key}
                name={key}
                value={child}
                path={`${path}.${key}`}
                isIndex={Array.isArray(value)}
              />
            ))}
          </ul>
          <span className="pl-4 text-[#5f5e5e]">{Array.isArray(value) ? ']' : '}'}</span>
        </>
      )}
    </li>
  );
};

/**
 * Celda Metadata (Historia 19). JSON → botón con el resumen plegado (`{3 keys}` y las primeras
 * claves) que despliega el árbol de previsualización; texto → una línea truncada con tooltip.
 */
const MetadataCell: React.FC<{ rowId: number; metadata: ParsedMessageLogMetadata }> = ({ rowId, metadata }) => {
  const [open, setOpen] = useState(false);

  if (metadata.kind === 'empty') return <EmptyCell srText="No metadata" />;

  if (metadata.kind === 'text') {
    return (
      <span
        data-testid={`message-log-${rowId}-metadata-text`}
        title={metadata.text}
        className="flex items-center gap-1 text-xs text-[#5f5e5e] min-w-0 max-w-[230px]"
      >
        <span className="material-symbols-outlined text-[14px] shrink-0 text-[#8c857b]" aria-hidden="true">
          notes
        </span>
        <span className="truncate">{metadata.text}</span>
      </span>
    );
  }

  const root = metadata.value;
  const isArray = Array.isArray(root);
  return (
    <div data-testid={`message-log-${rowId}-metadata-json`} className="min-w-0 max-w-[230px] font-mono text-[11px]">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label={`${open ? 'Collapse' : 'Expand'} metadata of log #${rowId}`}
        title={previewJsonNode(root, 8)}
        className="w-full inline-flex items-center gap-1 px-1.5 py-1 rounded border border-[#e8e2d8] bg-[#f8f3eb] hover:border-[#ae001a] text-left cursor-pointer min-w-0"
      >
        <span className="material-symbols-outlined text-[14px] text-[#8c857b] shrink-0" aria-hidden="true">
          {open ? 'expand_more' : 'chevron_right'}
        </span>
        <span className="font-bold text-[#1d1c17] shrink-0" data-testid={`message-log-${rowId}-metadata-summary`}>
          {summarizeJsonNode(root)}
        </span>
        {!isArray && <span className="text-[#8c857b] truncate min-w-0">{previewJsonNode(root)}</span>}
      </button>
      {open && (
        <div
          data-testid={`message-log-${rowId}-metadata-tree`}
          className="mt-1 max-h-64 overflow-auto rounded border border-[#e8e2d8] bg-white p-2 leading-relaxed"
        >
          <span className="text-[#5f5e5e]">{isArray ? '[' : '{'}</span>
          <ul>
            {entriesOf(root).map(([key, child]) => (
              <JsonTreeNode key={key} name={key} value={child} path={`${rowId}.${key}`} isIndex={isArray} />
            ))}
          </ul>
          <span className="text-[#5f5e5e]">{isArray ? ']' : '}'}</span>
        </div>
      )}
    </div>
  );
};

/** Enlace a una ficha: navegación SPA con clic normal; Ctrl/⌘/Shift-clic o clic central abre la URL. */
function followLink(event: React.MouseEvent<HTMLAnchorElement>, open: ((id: number) => void) | undefined, id: number) {
  if (!open || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  open(id);
}

const SourceName: React.FC<{ name: string | null }> = ({ name }) =>
  name ? (
    <div className="text-[11px] text-[#8c857b] truncate max-w-[140px] font-poppins" title={name}>
      {name}
    </div>
  ) : null;

/**
 * Grid de Message Logs (Historia 19): ID, Campaign ID, Automation ID, Customer ID, Channel,
 * Status, Sent At, Metadata y Record Status (bindings id, campaign_id, automation_id,
 * customer_id, channel, status, sent_at, metadata, record_status; created_at en el tooltip del ID
 * y de Sent At). Badges de canal con color e icono propios, píldoras por estado de entrega,
 * metadata JSON como árbol desplegable y enlaces a la campaña, la automatización y el cliente.
 * Estados de carga (skeleton), vacío (con o sin filtros) y error (con reintento).
 */
export const MarketingMessageLogsGrid: React.FC<MarketingMessageLogsGridProps> = ({
  rows,
  loading,
  error,
  onRetry,
  page,
  pageSize,
  total,
  onPageChange,
  hasActiveFilters = false,
  onClearFilters,
  onOpenCampaign,
  onOpenAutomation,
  onOpenCustomer,
}) => {
  if (error) {
    return (
      <div
        className="border border-red-300 bg-red-50 rounded-xl p-8 text-center font-poppins"
        role="alert"
        data-testid="message-logs-grid-error"
      >
        <span className="material-symbols-outlined text-red-500 text-4xl" aria-hidden="true">
          error
        </span>
        <p className="mt-3 text-red-700 font-medium">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 px-4 py-2 bg-[#222222] text-white font-bold text-[11px] uppercase tracking-widest hover:bg-[#ae001a] transition-colors cursor-pointer font-poppins"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="bg-white border border-[#e8e2d8] rounded-xl overflow-hidden shadow-sm font-poppins w-full min-w-0"
      data-testid="marketing-message-logs-grid"
    >
      <div className="px-4 py-3 bg-[#222222] flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="text-[11px] font-bold text-white uppercase tracking-widest font-poppins">
          Message Delivery Log
        </span>
        <span className="text-white/60 text-xs font-poppins" aria-live="polite">
          {loading ? 'Loading…' : `${total} ${total === 1 ? 'log' : 'logs'}`}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm" aria-label="Marketing message logs">
          <thead className="bg-[#ece8e0] border-b border-[#e8e2d8]">
            <tr>
              <th className={headerCell}>ID</th>
              <th className={headerCell}>Campaign ID</th>
              <th className={headerCell}>Automation ID</th>
              <th className={headerCell}>Customer ID</th>
              <th className={headerCell}>Channel</th>
              <th className={headerCell}>Status</th>
              <th className={headerCell}>Sent At</th>
              <th className={headerCell}>Metadata</th>
              <th className={headerCell}>Record Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0ebe3]">
            {loading && rows.length === 0 ? (
              [1, 2, 3].map((i) => (
                <tr key={`skeleton-${i}`} data-testid="message-logs-skeleton-row">
                  {Array.from({ length: COLUMN_COUNT }).map((_, c) => (
                    <td key={c} className="px-3 py-4">
                      <div className="h-3.5 bg-[#ece8e0] rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={COLUMN_COUNT} className="px-6 py-12 text-center">
                  <div className="flex flex-col items-center gap-3" data-testid="message-logs-empty-state">
                    <span className="material-symbols-outlined text-[#ae001a] text-5xl" aria-hidden="true">
                      {hasActiveFilters ? 'search_off' : 'forum'}
                    </span>
                    <p className="text-sm text-[#5f5e5e] font-poppins">
                      {hasActiveFilters
                        ? 'No message logs match the current search or filters.'
                        : 'No messages have been logged yet.'}
                    </p>
                    {hasActiveFilters && onClearFilters && (
                      <button
                        type="button"
                        onClick={onClearFilters}
                        className="text-[#ae001a] text-sm font-semibold hover:underline cursor-pointer font-poppins"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const channel = MESSAGE_LOG_CHANNEL_META[row.channel];
                const status = MESSAGE_LOG_STATUS_META[row.status];
                const record = MESSAGE_LOG_RECORD_STATUS_META[row.record_status];
                const bounced = row.status === 'bounced';
                const sentParts = row.sent_at ? messageLogTimestampParts(row.sent_at) : null;
                const createdTitle = `Created ${formatMessageLogTimestamp(row.created_at)}`;
                return (
                  <tr
                    key={row.id}
                    data-testid={`message-log-row-${row.id}`}
                    className={`border-l-2 hover:border-l-[#ae001a] hover:bg-[#f8f3eb] transition-colors duration-150 ${
                      bounced ? 'border-l-red-500 bg-red-50/40' : 'border-l-transparent'
                    }`}
                  >
                    <td className="px-3 py-3 align-top">
                      <span
                        className="font-mono text-[11px] text-[#5f5e5e] bg-[#f2ede5] px-1.5 py-0.5 rounded whitespace-nowrap"
                        title={createdTitle}
                      >
                        #{row.id}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top">
                      {row.campaign_id !== null ? (
                        <>
                          <a
                            href={campaignDetailsPath(row.campaign_id)}
                            onClick={(event) => followLink(event, onOpenCampaign, row.campaign_id as number)}
                            aria-label={`Open campaign #${row.campaign_id}`}
                            title="Open campaign configuration"
                            className={linkClass}
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              campaign
                            </span>
                            #{row.campaign_id}
                          </a>
                          <SourceName name={row.campaign_name} />
                        </>
                      ) : (
                        <EmptyCell srText="No campaign" />
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      {row.automation_id !== null ? (
                        <>
                          <a
                            href={automationDetailsPath(row.automation_id)}
                            onClick={(event) => followLink(event, onOpenAutomation, row.automation_id as number)}
                            aria-label={`Open automation #${row.automation_id}`}
                            title="Open automation configuration"
                            className={linkClass}
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              smart_toy
                            </span>
                            #{row.automation_id}
                          </a>
                          <SourceName name={row.automation_name} />
                        </>
                      ) : (
                        <EmptyCell srText="No automation" />
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <a
                        href={customerDetailsPath(row.customer_id)}
                        onClick={(event) => followLink(event, onOpenCustomer, row.customer_id)}
                        aria-label={`Open customer #${row.customer_id} details`}
                        title={row.customer_email ? `Open customer details · ${row.customer_email}` : 'Open customer details'}
                        className={linkClass}
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          person
                        </span>
                        #{row.customer_id}
                      </a>
                      <SourceName name={row.customer_name} />
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span
                        data-testid={`message-log-${row.id}-channel`}
                        data-channel={row.channel}
                        title={channel.name}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider whitespace-nowrap font-poppins ${channel.badge}`}
                      >
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          {channel.icon}
                        </span>
                        {channel.label}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span
                        data-testid={`message-log-${row.id}-status`}
                        data-status={row.status}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider whitespace-nowrap font-poppins ${status.pill}`}
                      >
                        <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                          {status.icon}
                        </span>
                        {status.label}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top">
                      {row.sent_at ? (
                        <time
                          dateTime={row.sent_at}
                          title={`Sent ${formatMessageLogTimestamp(row.sent_at)} · ${createdTitle}`}
                          className="flex flex-col text-xs leading-tight text-[#1d1c17] tabular-nums whitespace-nowrap"
                        >
                          {sentParts ? (
                            <>
                              <span>{sentParts.date}</span>
                              <span className="text-[11px] text-[#8c857b]">{sentParts.time}</span>
                            </>
                          ) : (
                            row.sent_at
                          )}
                        </time>
                      ) : (
                        <EmptyCell srText="Not sent" />
                      )}
                    </td>
                    <td className="px-3 py-3 align-top min-w-[170px]">
                      <MetadataCell rowId={row.id} metadata={row.parsed_metadata} />
                    </td>
                    <td className="px-3 py-3 align-top">
                      <span
                        data-testid={`message-log-${row.id}-record-status`}
                        className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${record.badge}`}
                      >
                        {record.label}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TablePaginationFooter
        currentPage={page}
        totalItems={total}
        pageSize={pageSize}
        totalPages={Math.max(1, Math.ceil(total / pageSize))}
        onPageChange={onPageChange}
      />
    </div>
  );
};

export default MarketingMessageLogsGrid;
