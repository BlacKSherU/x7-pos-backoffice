import React, { useState } from 'react';
import { SideDrawer } from '@/shared/components/SideDrawer';
import { FormField, ModalFormError, ModalFormFooter } from '@/shared/components/AppModal';
import { MARKETING_SEGMENT_TYPES, type CreateMarketingSegmentPayload, type MarketingSegmentType } from './marketing-segments-types';
import {
  SEGMENT_TEXT_MAX_LENGTH,
  SEGMENT_TYPE_META,
  hasFormErrors,
  validateSegmentForm,
  type SegmentFormErrors,
  type SegmentFormValues,
} from './marketing-segments-format';

export interface MarketingSegmentCreateDrawerProps {
  /** Lanza si el back-end rechaza el alta: el mensaje se muestra en el panel sin cerrarlo. */
  onSubmit: (payload: CreateMarketingSegmentPayload) => Promise<void>;
  onClose: () => void;
}

const INITIAL_VALUES: SegmentFormValues = { name: '', type: 'automatic' };

/**
 * Panel de + CREATE SEGMENT (Historia 25). Valida como CreateMarketingSegmentDto (nombre
 * obligatorio de hasta 255 caracteres y tipo AUTOMATIC / MANUAL) y hace POST /marketing-segments;
 * el segmento nace ACTIVE para el merchant de la sesión.
 */
export const MarketingSegmentCreateDrawer: React.FC<MarketingSegmentCreateDrawerProps> = ({ onSubmit, onClose }) => {
  const [values, setValues] = useState<SegmentFormValues>(INITIAL_VALUES);
  const [errors, setErrors] = useState<SegmentFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (patch: Partial<SegmentFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch) as Array<keyof SegmentFormValues>) delete next[key];
      return next;
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors = validateSegmentForm(values);
    setErrors(nextErrors);
    setSubmitError(null);
    if (hasFormErrors(nextErrors)) return;

    setSubmitting(true);
    try {
      await onSubmit({ name: values.name.trim(), type: values.type as MarketingSegmentType });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'The segment could not be created.');
      setSubmitting(false);
    }
  };

  return (
    <SideDrawer title="New Segment" subtitle="CREATE SEGMENT" onClose={onClose} closeDisabled={submitting} maxWidth={520}>
      <form
        onSubmit={handleSubmit}
        noValidate
        aria-label="Create marketing segment"
        className="flex flex-col flex-1 min-h-0 bg-[#faf8f5] font-poppins"
      >
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {submitError && <ModalFormError message={submitError} />}

          <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#e8e2d8] shadow-xs space-y-4">
            <FormField
              id="marketing-segment-name"
              label="Name *"
              value={values.name}
              onChange={(name) => update({ name })}
              error={errors.name}
              placeholder="e.g. VIP Customers"
            />

            <fieldset className="flex flex-col gap-2 min-w-0" aria-describedby={errors.type ? 'marketing-segment-type-error' : undefined}>
              <legend className="text-[11px] font-bold text-[#5f5e5e] uppercase mb-1.5">Type *</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {MARKETING_SEGMENT_TYPES.map((type) => {
                  const meta = SEGMENT_TYPE_META[type];
                  const checked = values.type === type;
                  return (
                    <label
                      key={type}
                      className={`flex items-start gap-2 p-3 rounded-lg border cursor-pointer transition-colors min-w-0 ${
                        checked ? 'border-[#ae001a] bg-[#ae001a]/[0.04] ring-1 ring-[#ae001a]' : 'border-[#e8e2d8] hover:border-[#ae001a]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="marketing-segment-type"
                        value={type}
                        checked={checked}
                        onChange={() => update({ type })}
                        className="mt-1 accent-[#ae001a]"
                      />
                      <span className="min-w-0">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${meta.tag}`}>
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            {meta.icon}
                          </span>
                          {meta.label}
                        </span>
                        <span className="block mt-1 text-[11.5px] text-[#5f5e5e] leading-snug">{meta.description}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {errors.type && (
                <p id="marketing-segment-type-error" className="text-body-sm text-error" role="alert">
                  {errors.type}
                </p>
              )}
            </fieldset>
          </div>

          <p className="text-[11px] text-[#8c857b] leading-relaxed">
            New segments start as <span className="font-bold text-[#5f5e5e]">ACTIVE</span> for your merchant. The name
            accepts up to {SEGMENT_TEXT_MAX_LENGTH} characters. After creating it, add rules to define which customers
            belong to the segment.
          </p>
        </div>

        <div className="p-4 bg-white">
          <ModalFormFooter
            onCancel={onClose}
            submitLabel={submitting ? 'Creating…' : 'Create Segment'}
            isSubmitting={submitting}
          />
        </div>
      </form>
    </SideDrawer>
  );
};

export default MarketingSegmentCreateDrawer;
