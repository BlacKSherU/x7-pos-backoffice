import { describe, expect, it } from 'vitest';
import {
  actionLabel,
  formatActionPayload,
  formatEnumLabel,
  parseActionPayloadInput,
  samePayload,
  statusBadge,
  triggerLabel,
} from './marketing-automations-helpers';

describe('marketing-automations-helpers — tags de enum y status (Historia 10)', () => {
  it('formatea los valores de enum como etiquetas legibles', () => {
    expect(formatEnumLabel('on_order_paid')).toBe('On Order Paid');
    expect(triggerLabel('on_order_paid')).toBe('On Order Paid');
    expect(triggerLabel('on_new_customer')).toBe('On New Customer');
    expect(triggerLabel('inactivity')).toBe('Inactivity');
    expect(triggerLabel('birthday')).toBe('Birthday');
    expect(actionLabel('send_email')).toBe('Send Email');
    expect(actionLabel('send_sms')).toBe('Send SMS');
    expect(actionLabel('assign_coupon')).toBe('Assign Coupon');
    expect(actionLabel('move_segment')).toBe('Move Segment');
    // Valores que el front aún no conoce: formato genérico.
    expect(triggerLabel('cart_abandoned')).toBe('Cart Abandoned');
  });

  it('badge de status con color: ACTIVE verde, DELETED rojo', () => {
    expect(statusBadge('active')).toEqual({ label: 'ACTIVE', className: 'bg-emerald-100 text-emerald-800' });
    expect(statusBadge('deleted')).toEqual({ label: 'DELETED', className: 'bg-red-100 text-red-800' });
  });

  it('action_payload con sangría; texto no-JSON tal cual; vacío sin payload', () => {
    expect(formatActionPayload('{"template_id":1,"subject":"Hi"}')).toBe(
      '{\n  "template_id": 1,\n  "subject": "Hi"\n}',
    );
    expect(formatActionPayload('not json')).toBe('not json');
    expect(formatActionPayload(null)).toBe('');
    expect(formatActionPayload('   ')).toBe('');
  });

  it('valida el payload del editor: vacío → null, JSON → compacto, inválido → error', () => {
    expect(parseActionPayloadInput('  ')).toEqual({ value: null });
    expect(parseActionPayloadInput('{\n  "coupon_id": 5\n}')).toEqual({ value: '{"coupon_id":5}' });
    expect(parseActionPayloadInput('{coupon_id: 5}')).toHaveProperty('error');
  });

  it('compara payloads por contenido JSON', () => {
    expect(samePayload('{"a":1}', '{\n  "a": 1\n}')).toBe(true);
    expect(samePayload(null, '')).toBe(true);
    expect(samePayload('{"a":1}', '{"a":2}')).toBe(false);
  });
});
