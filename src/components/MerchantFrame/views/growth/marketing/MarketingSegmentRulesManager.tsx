import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { ModalFormError } from '@/shared/components/AppModal';
import {
  MARKETING_SEGMENT_RULE_OPERATORS,
  type MarketingSegment,
  type MarketingSegmentRule,
  type MarketingSegmentRuleOperator,
} from './marketing-segments-types';
import {
  createMarketingSegmentRule,
  deleteMarketingSegmentRule,
  listAllMarketingSegmentRules,
  updateMarketingSegmentRule,
} from './marketing-segments-api';
import {
  RULE_FIELD_CATALOG,
  evaluableFields,
  evaluateSegmentRules,
  fieldDefinition,
  unsupportedReason,
  type SegmentCustomer,
} from './marketing-segments-rules';
import {
  RULE_OPERATOR_LABELS,
  SEGMENT_TYPE_META,
  hasFormErrors,
  validateRuleForm,
  type RuleFormErrors,
  type RuleFormValues,
} from './marketing-segments-format';
import { formatRate, percentage } from './marketing-segments-metrics';
import { SegmentStatusBadge, SegmentTypeTag } from './MarketingSegmentsGrid';

export interface MarketingSegmentRulesManagerProps {
  segment: MarketingSegment;
  /** Clientes del merchant ya normalizados (vista previa de miembros). */
  customers: readonly SegmentCustomer[];
  customersLoading?: boolean;
  customersError?: string | null;
  /** Tras cargar o cambiar las reglas: la vista actualiza su caché (header, grid y Quick Launch). */
  onRulesChange: (segmentId: number, rules: MarketingSegmentRule[]) => void;
  onNotify: (message: string, type: 'success' | 'error') => void;
  onClose: () => void;
}

const EMPTY_FORM: RuleFormValues = { field: '', operator: '=', value: '' };
const PREVIEW_SAMPLE = 5;

const inputClass = (error?: string) =>
  `w-full bg-white text-[#1d1c17] px-3 py-2 border rounded text-sm outline-none font-poppins ${
    error
      ? 'border-error focus:ring-1 focus:ring-error'
      : 'border-[#e8e2d8] focus:border-[#ae001a] focus:ring-1 focus:ring-[#ae001a]'
  }`;

const FieldError: React.FC<{ id: string; message?: string }> = ({ id, message }) =>
  message ? (
    <p id={id} className="text-body-sm text-error" role="alert">
      {message}
    </p>
  ) : null;

const iconButton =
  'inline-flex items-center justify-center h-8 w-8 rounded border border-[#e8e2d8] text-[#5f5e5e] hover:text-[#ae001a] hover:border-[#ae001a] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

function operatorHint(operator: MarketingSegmentRuleOperator | ''): string {
  if (operator === 'IN' || operator === 'NOT IN') return 'Separate the values with commas, e.g. Santiago, Lima.';
  if (operator === 'LIKE' || operator === 'NOT LIKE') {
    return '% matches any text and _ one character (case-insensitive). Without wildcards it means "contains".';
  }
  if (operator === '>' || operator === '<' || operator === '>=' || operator === '<=') {
    return 'Compares numbers, or dates written as YYYY-MM-DD.';
  }
  return 'Text comparisons ignore upper/lower case.';
}

/**
 * Gestor de reglas de un segmento (Historia 26, clic en una fila del grid): drawer con las reglas
 * activas del segmento (GET /marketing-segment-rules?segmentId=…), alta (POST), edición (PUT) y
 * borrado con confirmación (DELETE, baja lógica). Muestra en vivo cuántos clientes cumplen las
 * reglas (motor de marketing-segments-rules.ts sobre la lista de clientes) y cuántos las cumplirían
 * con la regla que se está escribiendo.
 */
export const MarketingSegmentRulesManager: React.FC<MarketingSegmentRulesManagerProps> = ({
  segment,
  customers,
  customersLoading = false,
  customersError = null,
  onRulesChange,
  onNotify,
  onClose,
}) => {
  const [rules, setRules] = useState<MarketingSegmentRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [values, setValues] = useState<RuleFormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<RuleFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // onRulesChange cambia en cada render de la vista: se lee desde una ref para no recargar en bucle.
  const onRulesChangeRef = useRef(onRulesChange);
  useEffect(() => {
    onRulesChangeRef.current = onRulesChange;
  });

  const commitRules = useCallback(
    (next: MarketingSegmentRule[]) => {
      setRules(next);
      onRulesChangeRef.current(segment.id, next);
    },
    [segment.id],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    listAllMarketingSegmentRules({ segmentId: segment.id })
      .then((data) => {
        if (cancelled) return;
        // El filtro segmentId es del back-end; se vuelve a acotar por si una versión lo ignora.
        commitRules(data.filter((rule) => rule.segment_id === segment.id));
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load the segment rules.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [segment.id, reloadKey, commitRules]);

  const fields = useMemo(() => evaluableFields(customers), [customers]);
  const evaluation = useMemo(() => evaluateSegmentRules(rules, customers, fields), [rules, customers, fields]);

  // Vista previa con la regla en edición (añadida o sustituyendo a la que se edita).
  const draftComplete = Boolean(values.field.trim() && values.operator && values.value.trim());
  const draftEvaluation = useMemo(() => {
    if (!draftComplete || !values.operator) return null;
    const draft: MarketingSegmentRule = {
      id: editingId ?? -1,
      segment_id: segment.id,
      segment_name: segment.name,
      field: values.field.trim(),
      operator: values.operator,
      value: values.value.trim(),
      status: 'active',
      created_at: null,
      updated_at: null,
    };
    const next = editingId === null ? [...rules, draft] : rules.map((rule) => (rule.id === editingId ? draft : rule));
    return { evaluation: evaluateSegmentRules(next, customers, fields), reason: unsupportedReason(draft, fields) };
  }, [draftComplete, values, editingId, rules, customers, fields, segment.id, segment.name]);

  const update = (patch: Partial<RuleFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch) as Array<keyof RuleFormValues>) delete next[key];
      return next;
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setValues(EMPTY_FORM);
    setErrors({});
    setSubmitError(null);
  };

  const startEdit = (rule: MarketingSegmentRule) => {
    setConfirmingDeleteId(null);
    setEditingId(rule.id);
    setValues({ field: rule.field, operator: rule.operator, value: rule.value });
    setErrors({});
    setSubmitError(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors = validateRuleForm(values);
    setErrors(nextErrors);
    setSubmitError(null);
    if (hasFormErrors(nextErrors) || !values.operator) return;
    const payload = { field: values.field.trim(), operator: values.operator, value: values.value.trim() };

    setSubmitting(true);
    try {
      if (editingId === null) {
        const created = await createMarketingSegmentRule({ segmentId: segment.id, ...payload });
        commitRules([...rules, { ...created, segment_id: created.segment_id || segment.id }]);
        onNotify(`Rule "${payload.field} ${payload.operator} ${payload.value}" added to ${segment.name}.`, 'success');
      } else {
        const updated = await updateMarketingSegmentRule(editingId, payload);
        commitRules(rules.map((rule) => (rule.id === editingId ? { ...rule, ...payload, updated_at: updated.updated_at } : rule)));
        onNotify(`Rule updated in ${segment.name}.`, 'success');
      }
      resetForm();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'The rule could not be saved.');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async (rule: MarketingSegmentRule) => {
    setDeletingId(rule.id);
    try {
      await deleteMarketingSegmentRule(rule.id);
      commitRules(rules.filter((item) => item.id !== rule.id));
      if (editingId === rule.id) resetForm();
      onNotify(`Rule "${rule.field} ${rule.operator} ${rule.value}" deleted from ${segment.name}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'The rule could not be deleted.', 'error');
    } finally {
      setDeletingId(null);
      setConfirmingDeleteId(null);
    }
  };

  const unsupportedById = new Map(evaluation.unsupportedRules.map((item) => [item.rule.id, item.reason]));
  const selectedField = fieldDefinition(values.field);
  const total = customers.length;
  const matched = evaluation.members.length;
  const busy = submitting || deletingId !== null;

  const previewBody = (() => {
    if (customersError) return <p className="text-xs text-red-700">Customer preview unavailable: {customersError}</p>;
    if (customersLoading || loading) return <p className="text-xs text-[#5f5e5e]">Evaluating rules against your customers…</p>;
    return (
      <>
        <p className="text-2xl font-extrabold text-[#1d1c17] tabular-nums" data-testid="rules-preview-count">
          {matched} of {total} {total === 1 ? 'customer' : 'customers'} ({formatRate(percentage(matched, total))})
        </p>
        <p className="text-[11.5px] text-[#5f5e5e]" data-testid="rules-preview-note">
          {evaluation.state === 'no-rules'
            ? 'This segment has no rules yet: add one to define its audience.'
            : evaluation.state === 'not-evaluable'
              ? 'None of the rules can be evaluated against the customer data, so no customer matches.'
              : evaluation.state === 'partial'
                ? `${evaluation.unsupportedRules.length} rule(s) could not be evaluated and were ignored.`
                : `Customers must match all ${evaluation.evaluatedRules.length} rule(s).`}
        </p>
        {matched > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Matching customers sample">
            {evaluation.members.slice(0, PREVIEW_SAMPLE).map((member) => (
              <li
                key={member.id}
                className="max-w-full truncate px-2 py-0.5 rounded bg-[#f2ede5] text-[11px] text-[#1d1c17]"
                title={member.email ?? member.name}
              >
                #{member.id} {member.name}
              </li>
            ))}
            {matched > PREVIEW_SAMPLE && (
              <li className="px-2 py-0.5 text-[11px] text-[#8c857b]">+{matched - PREVIEW_SAMPLE} more</li>
            )}
          </ul>
        )}
      </>
    );
  })();

  return (
    <SideDrawer title={segment.name || `Segment #${segment.id}`} subtitle="SEGMENT RULES MANAGER" onClose={onClose} closeDisabled={busy} maxWidth={640}>
      <div className="flex flex-col flex-1 min-h-0 bg-[#faf8f5] font-poppins" data-testid="segment-rules-manager">
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-[#5f5e5e] bg-[#f2ede5] px-1.5 py-0.5 rounded">#{segment.id}</span>
            <SegmentTypeTag type={segment.type} />
            <SegmentStatusBadge status={segment.status} />
            <span className="text-[11px] text-[#8c857b] min-w-0">{SEGMENT_TYPE_META[segment.type].description}</span>
          </div>

          <section
            aria-label="Matching customers preview"
            className="bg-white p-4 rounded-xl border border-[#e8e2d8] shadow-xs space-y-1"
            data-testid="rules-preview"
          >
            <h3 className="text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e]">Matching customers</h3>
            {previewBody}
          </section>

          <section aria-label="Segment rules" className="bg-white rounded-xl border border-[#e8e2d8] shadow-xs overflow-hidden">
            <div className="px-4 py-2.5 bg-[#ece8e0] flex items-center justify-between gap-2">
              <h3 className="text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e]">Rules (all must match)</h3>
              <span className="text-[11px] text-[#5f5e5e] tabular-nums">{loading ? '…' : rules.length}</span>
            </div>
            {loadError ? (
              <div className="p-4 text-center" role="alert">
                <p className="text-sm text-red-700">{loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="mt-2 text-[#ae001a] text-sm font-semibold hover:underline cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : loading ? (
              <p className="p-4 text-sm text-[#5f5e5e]">Loading rules…</p>
            ) : rules.length === 0 ? (
              <p className="p-4 text-sm text-[#5f5e5e]" data-testid="rules-empty">
                No rules yet. Add the first one below.
              </p>
            ) : (
              <ul className="divide-y divide-[#f0ebe3]">
                {rules.map((rule) => {
                  const reason = unsupportedById.get(rule.id);
                  const confirming = confirmingDeleteId === rule.id;
                  return (
                    <li
                      key={rule.id}
                      data-testid={`segment-rule-${rule.id}`}
                      className={`px-4 py-3 ${editingId === rule.id ? 'bg-[#ae001a]/[0.04]' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex flex-wrap items-center gap-1.5 text-sm">
                          <code className="font-mono text-[12px] font-bold text-[#1d1c17] bg-[#f2ede5] px-1.5 py-0.5 rounded break-all">
                            {rule.field}
                          </code>
                          <span className="font-mono text-[12px] font-bold text-[#ae001a]" title={RULE_OPERATOR_LABELS[rule.operator]}>
                            {rule.operator}
                          </span>
                          <span className="text-[#1d1c17] break-all">{rule.value}</span>
                          {reason && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#5f5e5e]/20 text-[#5f5e5e] text-[10px] font-bold uppercase tracking-wider"
                              title={reason}
                              data-testid={`segment-rule-${rule.id}-unsupported`}
                            >
                              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                                help
                              </span>
                              Not evaluable
                            </span>
                          )}
                        </div>
                        {!confirming && (
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              className={iconButton}
                              onClick={() => startEdit(rule)}
                              disabled={busy}
                              aria-label={`Edit rule ${rule.field} ${rule.operator} ${rule.value}`}
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                edit
                              </span>
                            </button>
                            <button
                              type="button"
                              className={iconButton}
                              onClick={() => setConfirmingDeleteId(rule.id)}
                              disabled={busy}
                              aria-label={`Delete rule ${rule.field} ${rule.operator} ${rule.value}`}
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                delete
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                      {reason && <p className="mt-1 text-[11px] text-[#8c857b]">{reason}: ignored in the member count.</p>}
                      {confirming && (
                        <div
                          role="alertdialog"
                          aria-label="Confirm rule deletion"
                          className="mt-2 p-3 rounded border border-red-200 bg-red-50 flex flex-wrap items-center justify-between gap-2"
                        >
                          <p className="text-xs text-red-800">Delete this rule? The segment audience will be recalculated.</p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmingDeleteId(null)}
                              disabled={deletingId === rule.id}
                              className="px-3 py-1.5 rounded border border-[#e8e2d8] bg-white text-xs font-semibold text-[#1d1c17] hover:bg-[#f8f3eb] cursor-pointer disabled:opacity-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void confirmDelete(rule)}
                              disabled={deletingId === rule.id}
                              className="px-3 py-1.5 rounded bg-[#ba1a1a] text-white text-xs font-bold uppercase tracking-wider hover:opacity-90 cursor-pointer disabled:opacity-50"
                            >
                              {deletingId === rule.id ? 'Deleting…' : 'Delete rule'}
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <form
            onSubmit={handleSubmit}
            noValidate
            aria-label={editingId === null ? 'Add segment rule' : 'Edit segment rule'}
            className="bg-white p-4 rounded-xl border border-[#e8e2d8] shadow-xs space-y-3"
          >
            <h3 className="text-[10.5px] font-bold uppercase tracking-widest text-[#5f5e5e]">
              {editingId === null ? 'Add rule' : `Edit rule #${editingId}`}
            </h3>
            {submitError && <ModalFormError message={submitError} />}

            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3">
              <div className="flex flex-col gap-1.5 min-w-0">
                <label htmlFor="segment-rule-field" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                  Field *
                </label>
                <input
                  id="segment-rule-field"
                  list="segment-rule-field-options"
                  value={values.field}
                  onChange={(e) => update({ field: e.target.value })}
                  placeholder="e.g. total_spent"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.field)}
                  aria-describedby={errors.field ? 'segment-rule-field-error' : 'segment-rule-field-hint'}
                  className={inputClass(errors.field)}
                />
                <datalist id="segment-rule-field-options">
                  {RULE_FIELD_CATALOG.map((field) => (
                    <option key={field.key} value={field.key}>
                      {field.label}
                    </option>
                  ))}
                </datalist>
                <FieldError id="segment-rule-field-error" message={errors.field} />
                {!errors.field && (
                  <p id="segment-rule-field-hint" className="text-[11px] text-[#8c857b]">
                    {selectedField
                      ? `${selectedField.label} (${selectedField.kind}), e.g. ${selectedField.example}`
                      : 'Pick a customer field from the list or type one.'}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5 min-w-0">
                <label htmlFor="segment-rule-operator" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                  Operator *
                </label>
                <select
                  id="segment-rule-operator"
                  value={values.operator}
                  onChange={(e) => update({ operator: e.target.value as MarketingSegmentRuleOperator })}
                  aria-invalid={Boolean(errors.operator)}
                  aria-describedby={errors.operator ? 'segment-rule-operator-error' : undefined}
                  className={`${inputClass(errors.operator)} cursor-pointer`}
                >
                  {MARKETING_SEGMENT_RULE_OPERATORS.map((operator) => (
                    <option key={operator} value={operator}>
                      {operator} — {RULE_OPERATOR_LABELS[operator]}
                    </option>
                  ))}
                </select>
                <FieldError id="segment-rule-operator-error" message={errors.operator} />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <label htmlFor="segment-rule-value" className="text-[11px] font-bold text-[#5f5e5e] uppercase">
                Value *
              </label>
              <input
                id="segment-rule-value"
                value={values.value}
                onChange={(e) => update({ value: e.target.value })}
                placeholder={selectedField ? selectedField.example : 'e.g. 100'}
                autoComplete="off"
                aria-invalid={Boolean(errors.value)}
                aria-describedby={errors.value ? 'segment-rule-value-error' : 'segment-rule-value-hint'}
                className={inputClass(errors.value)}
              />
              <FieldError id="segment-rule-value-error" message={errors.value} />
              {!errors.value && (
                <p id="segment-rule-value-hint" className="text-[11px] text-[#8c857b]">
                  {operatorHint(values.operator)}
                </p>
              )}
            </div>

            {draftEvaluation && !customersError && !customersLoading && (
              <p className="text-[11.5px] text-[#1d1c17] bg-[#f8f3eb] rounded px-3 py-2" data-testid="rules-draft-preview">
                {draftEvaluation.reason
                  ? `This rule cannot be evaluated (${draftEvaluation.reason}); it would be ignored in the member count.`
                  : `With this rule: ${draftEvaluation.evaluation.members.length} of ${total} customers would match.`}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              {editingId !== null && (
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={submitting}
                  className="px-4 py-2 border border-[#e8e2d8] rounded font-semibold text-sm text-[#1d1c17] hover:bg-[#f8f3eb] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel edit
                </button>
              )}
              <button
                type="submit"
                disabled={submitting || loading || Boolean(loadError)}
                className="px-5 py-2 bg-[#ae001a] hover:bg-[#d2272f] text-white font-bold text-label-caps rounded transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Saving…' : editingId === null ? 'Add rule' : 'Save rule'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </SideDrawer>
  );
};

export default MarketingSegmentRulesManager;
