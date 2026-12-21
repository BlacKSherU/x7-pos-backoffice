import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import {
  MarketingCouponRedemptionOrderDrawer,
  type MarketingCouponRedemptionOrderDrawerProps,
} from './MarketingCouponRedemptionOrderDrawer';
import { rawOrder, redemptionRow } from './marketing-coupon-redemptions-fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderDrawer(overrides: Partial<MarketingCouponRedemptionOrderDrawerProps> = {}) {
  const props: MarketingCouponRedemptionOrderDrawerProps = {
    orderId: 100,
    redemptions: [redemptionRow({ id: 1, order_id: 100, customer_id: 42, discount_applied: 10.5 })],
    onClose: vi.fn(),
    onOpenCustomer: vi.fn(),
    ...overrides,
  };
  render(<MarketingCouponRedemptionOrderDrawer {...props} />);
  return props;
}

describe('Historia 23 — order detail drawer (Order ID link target)', () => {
  it('loads GET /orders/:id and shows status, customer and amounts', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/orders/100': { statusCode: 200, data: rawOrder() } }));
    const props = renderDrawer();

    expect(screen.getByTestId('redemption-order-loading')).toBeInTheDocument();
    const dialog = await screen.findByRole('dialog', { name: 'Order ORD-0100' });
    expect(within(dialog).getByTestId('redemption-order-status')).toHaveTextContent('PAID');
    expect(within(dialog).getByTestId('redemption-order-discount')).toHaveTextContent('$10.50');
    expect(within(dialog).getByTestId('redemption-order-total')).toHaveTextContent('$59.00');
    expect(within(dialog).getByTestId('redemption-order-balance')).toHaveTextContent('$0.00');
    expect(within(dialog).getByTestId('redemption-order-line-1')).toHaveTextContent('RECONCILED');

    await userEvent.click(within(dialog).getByRole('link', { name: '#42' }));
    expect(props.onOpenCustomer).toHaveBeenCalledWith(42);
  });

  it('reconciles the redemptions of the order and lists the discrepancies', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({ '/orders/100': { data: rawOrder({ businessStatus: 'cancelled', customerId: 7 }) } }),
    );
    renderDrawer();
    const line = await screen.findByTestId('redemption-order-line-1');
    expect(line).toHaveTextContent('DISCREPANCY');
    expect(line).toHaveTextContent('Order #100 is CANCELLED');
    expect(line).toHaveTextContent('Customer mismatch: order #100 belongs to customer #7');
  });

  it('explains when the order does not exist (404)', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/orders/100': () => jsonResponse({ message: 'Order not found' }, 404) }));
    renderDrawer();
    expect(await screen.findByRole('alert')).toHaveTextContent('Order #100 was not found.');
    expect(screen.getByTestId('redemption-order-line-1')).toHaveTextContent('Order #100 not found');
  });

  it('retries after a load error', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        '/orders/100': () => {
          calls += 1;
          return calls === 1 ? jsonResponse({ message: 'Database unavailable' }, 500) : jsonResponse({ data: rawOrder() });
        },
      }),
    );
    renderDrawer();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Database unavailable');
    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('redemption-order-total')).toHaveTextContent('$59.00');
  });

  it('closes with the close button and with Escape', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/orders/100': { data: rawOrder() } }));
    const props = renderDrawer();
    await userEvent.click(screen.getByRole('button', { name: 'Close drawer' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });
});
