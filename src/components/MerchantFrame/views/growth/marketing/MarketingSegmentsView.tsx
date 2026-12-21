import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toast, type ToastState } from '@/shared/components/Toast';
import type {
  CreateMarketingSegmentPayload,
  MarketingSegment,
  MarketingSegmentRule,
  MarketingSegmentType,
} from './marketing-segments-types';
import {
  createMarketingSegment,
  listAllMarketingSegmentRules,
  listAllMarketingSegments,
  listSegmentCustomers,
} from './marketing-segments-api';
import {
  computeCustomerCoverage,
  evaluateSegments,
  groupRulesBySegment,
  type SegmentCustomer,
} from './marketing-segments-rules';
import { filterSegments, hasSegmentFilters } from './marketing-segments-metrics';
import { recalculationSummary } from './marketing-segments-quick-actions';
import { MarketingSegmentsHeader } from './MarketingSegmentsHeader';
import { MarketingSegmentsGrid } from './MarketingSegmentsGrid';
import { MarketingSegmentsQuickLaunch } from './MarketingSegmentsQuickLaunch';
import { MarketingSegmentRulesManager } from './MarketingSegmentRulesManager';
import { MarketingSegmentCreateDrawer } from './MarketingSegmentCreateDrawer';
import { MARKETING_HUB_ID } from './marketing-navigation';

export interface MarketingSegmentsViewProps {
  /** Navegación SPA de MerchantFrame (featureId de destino). */
  onNavigate?: (featureId: string) => void;
}

const PAGE_SIZE = 10;

const errorMessage = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

/**
 * Workspace de Marketing Segments (/app/marketing-system/marketing-segment).
 * Carga TODOS los segmentos del merchant (todas las páginas de GET /marketing-segments) para que el
 * header mida el total, y en paralelo todas las reglas (GET /marketing-segment-rules) y los clientes
 * (GET /v1/core/customers) para evaluar los miembros de cada segmento activo y la cobertura de
 * clientes. La búsqueda y los chips de tipo filtran el grid en cliente (paginado de 10); un clic (o
 * Enter/Espacio) en una fila abre el gestor de reglas, cuyos cambios recalculan el header al
 * momento. Debajo, el Quick Launch (RECALCULATE ALL SEGMENTS, EXPORT SEGMENT MEMBERS CSV, ARCHIVE
 * INACTIVE). La barra inferior MarketingNavHub, con SEGMENTS activa, la monta MerchantFrame.
 */
export const MarketingSegmentsView: React.FC<MarketingSegmentsViewProps> = ({ onNavigate }) => {
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ message, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 6000);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Segmentos (todas las páginas)
  const [segments, setSegments] = useState<MarketingSegment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const segmentsSeq = useRef(0);

  // Reglas y clientes (evaluación de miembros)
  const [rules, setRules] = useState<MarketingSegmentRule[]>([]);
  const [customers, setCustomers] = useState<SegmentCustomer[]>([]);
  const [membershipLoading, setMembershipLoading] = useState(true);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [customersError, setCustomersError] = useState<string | null>(null);
  const [membershipKey, setMembershipKey] = useState(0);
  const membershipSeq = useRef(0);

  // Filtros, página y paneles
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<MarketingSegmentType | ''>('');
  const [page, setPage] = useState(1);
  const [openSegment, setOpenSegment] = useState<MarketingSegment | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const seq = ++segmentsSeq.current;
    setLoading(true);
    setError(null);
    listAllMarketingSegments()
      .then((data) => {
        if (seq === segmentsSeq.current) setSegments(data);
      })
      .catch((err: unknown) => {
        if (seq === segmentsSeq.current) setError(errorMessage(err, 'Failed to load the marketing segments.'));
      })
      .finally(() => {
        if (seq === segmentsSeq.current) setLoading(false);
      });
  }, [reloadKey]);

  useEffect(() => {
    const seq = ++membershipSeq.current;
    setMembershipLoading(true);
    setRulesError(null);
    setCustomersError(null);
    void Promise.allSettled([listAllMarketingSegmentRules(), listSegmentCustomers()]).then(([rulesResult, customersResult]) => {
      if (seq !== membershipSeq.current) return;
      if (rulesResult.status === 'fulfilled') setRules(rulesResult.value);
      else setRulesError(errorMessage(rulesResult.reason, 'Failed to load the segment rules.'));
      if (customersResult.status === 'fulfilled') setCustomers(customersResult.value);
      else setCustomersError(errorMessage(customersResult.reason, 'Failed to load the customers.'));
      setMembershipLoading(false);
    });
  }, [membershipKey]);

  const reload = () => {
    setReloadKey((k) => k + 1);
    setMembershipKey((k) => k + 1);
  };

  const rulesBySegment = useMemo(() => groupRulesBySegment(rules), [rules]);
  const evaluations = useMemo(
    () => evaluateSegments(segments, rulesBySegment, customers),
    [segments, rulesBySegment, customers],
  );
  const membersReady = !membershipLoading && !rulesError && !customersError;
  const coverage = useMemo(
    () => (membersReady ? computeCustomerCoverage(evaluations, customers) : null),
    [membersReady, evaluations, customers],
  );
  const coverageError = membershipLoading ? null : (customersError ?? rulesError);

  const filteredSegments = useMemo(() => filterSegments(segments, { search, type: typeFilter }), [segments, search, typeFilter]);
  const hasFilters = hasSegmentFilters({ search, type: typeFilter });
  // Si una recarga o un filtro deja menos páginas, se muestra la última que exista.
  const totalPages = Math.max(1, Math.ceil(filteredSegments.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filteredSegments.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const changeSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const changeTypeFilter = (type: MarketingSegmentType | '') => {
    setTypeFilter(type);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch('');
    setTypeFilter('');
    setPage(1);
  };

  /** El gestor de reglas cargó o cambió las reglas de un segmento: se sustituyen en la caché. */
  const replaceSegmentRules = useCallback((segmentId: number, segmentRules: MarketingSegmentRule[]) => {
    setRules((prev) => [...prev.filter((rule) => rule.segment_id !== segmentId), ...segmentRules]);
  }, []);

  /** RECALCULATE ALL SEGMENTS: recarga reglas y clientes y devuelve el resumen del recálculo. */
  const recalculate = async (): Promise<string> => {
    membershipSeq.current += 1; // invalida una carga en curso
    setMembershipLoading(true);
    try {
      const [freshRules, freshCustomers] = await Promise.all([listAllMarketingSegmentRules(), listSegmentCustomers()]);
      setRules(freshRules);
      setCustomers(freshCustomers);
      setRulesError(null);
      setCustomersError(null);
      const freshEvaluations = evaluateSegments(segments, groupRulesBySegment(freshRules), freshCustomers);
      return recalculationSummary(segments, freshEvaluations, computeCustomerCoverage(freshEvaluations, freshCustomers));
    } finally {
      setMembershipLoading(false);
    }
  };

  const createSegment = async (payload: CreateMarketingSegmentPayload) => {
    const created = await createMarketingSegment(payload);
    setCreating(false);
    showToast(`Segment "${created.name || payload.name}" created. Add rules to define its audience.`);
    setReloadKey((k) => k + 1);
    // Se abre su gestor de reglas: un segmento nuevo no tiene audiencia hasta que se definen.
    if (created.id > 0) setOpenSegment(created);
  };

  return (
    <div className="w-full min-w-0 flex flex-col gap-6 animate-fade-in text-left font-poppins" data-testid="marketing-segments-view">
      <MarketingSegmentsHeader
        segments={segments}
        loading={loading}
        error={error}
        coverage={coverage}
        coverageLoading={membershipLoading}
        coverageError={coverageError}
        search={search}
        onSearchChange={changeSearch}
        typeFilter={typeFilter}
        onTypeFilterChange={changeTypeFilter}
        matchingCount={filteredSegments.length}
        onClearFilters={clearFilters}
        onBackToHub={() => onNavigate?.(MARKETING_HUB_ID)}
        onCreateSegment={() => setCreating(true)}
        onRefresh={reload}
      />

      <MarketingSegmentsGrid
        rows={pageRows}
        loading={loading}
        error={error}
        onRetry={reload}
        page={currentPage}
        pageSize={PAGE_SIZE}
        total={filteredSegments.length}
        onPageChange={setPage}
        hasActiveFilters={hasFilters}
        onClearFilters={clearFilters}
        onOpenSegment={setOpenSegment}
        evaluations={rulesError ? undefined : evaluations}
        evaluationsLoading={membershipLoading}
      />

      <MarketingSegmentsQuickLaunch
        segments={filteredSegments}
        totalSegments={segments.length}
        filtered={hasFilters}
        evaluations={evaluations}
        membersReady={membersReady}
        disabled={loading || Boolean(error)}
        onRecalculate={recalculate}
        onArchived={reload}
        onNotify={showToast}
      />

      {openSegment && (
        <MarketingSegmentRulesManager
          segment={openSegment}
          customers={customers}
          customersLoading={membershipLoading}
          customersError={customersError}
          onRulesChange={replaceSegmentRules}
          onNotify={showToast}
          onClose={() => setOpenSegment(null)}
        />
      )}

      {creating && <MarketingSegmentCreateDrawer onSubmit={createSegment} onClose={() => setCreating(false)} />}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default MarketingSegmentsView;
