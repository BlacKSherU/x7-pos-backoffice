import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import {
  MarketingCouponRedemptionsQuickLaunch,
  type MarketingCouponRedemptionsQuickLaunchProps,
} from './MarketingCouponRedemptionsQuickLaunch';
import { rawOrder, redemptionRow } from './marketing-coupon-redemptions-fixtures';

// Libro: 1 conciliada (orden 100), 1 sobre una orden de otro cliente (101), 1 sobre una orden
// anulada (102) y 2 que redimen la misma orden (103) con el mismo cupón.
const ok = redemptionRow({ id: 1, coupon_id: 5, order_id: 100, customer_id: 42, discount_applied: 10.5 });
const mismatch = redemptionRow({ id: 2, coupon_id: 5, order_id: 101, customer_id: 43, discount_applied: 5 });
const voided = redemptionRow({ id: 3, coupon_id: 9, order_id: 102, customer_id: 44, discount_applied: 2 });
const dupA = redemptionRow({ id: 4, coupon_id: 9, order_id: 103, customer_id: 45, discount_applied: 1 });
const dupB = redemptionRow({ id: 5, coupon_id: 9, order_id: 103, customer_id: 45, discount_applied: 1 });
const ledger = [ok, mismatch, voided, dupA, dupB];

const ordersBackend = () =>
  fakeBackend({
    '/orders/100': { data: rawOrder({ id: 100, customerId: 42, discountTotal: 10.5 }) },
    '/orders/101': { data: rawOrder({ id: 101, customerId: 99, discountTotal: 5 }) },
    '/orders/102': { data: rawOrder({ id: 102, customerId: 44, businessStatus: 'cancelled', discountTotal: 2 }) },
    '/orders/103': { data: rawOrder({ id: 103, customerId: 45, discountTotal: 2 }) },
  });

function renderQuickLaunch(overrides: Partial<MarketingCouponRedemptionsQuickLaunchProps> = {}) {
  const props: MarketingCouponRedemptionsQuickLaunchProps = {
    rows: ledger,
    allRows: ledger,
    filtered: false,
    disabled: false,
    onNotify: vi.fn(),
    onOpenOrder: vi.fn(),
    ...overrides,
  };
  render(<MarketingCouponRedemptionsQuickLaunch {...props} />);
  return props;
}

const button = (name: string) => screen.getByRole('button', { name });

let createObjectURL: ReturnType<typeof vi.fn>;

beforeEach(() => {
  createObjectURL = vi.fn(() => 'blob:redemptions');
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const blobText = (call: number) => (createObjectURL.mock.calls[call] as unknown as [Blob])[0].text();

describe('Historia 22 — MarketingCouponRedemptionsQuickLaunch', () => {
  it('renders the three actions in a toolbar pinned persistently at the bottom (sticky above the NavHub)', () => {
    renderQuickLaunch();
    const toolbar = screen.getByRole('toolbar', { name: 'Coupon Redemptions quick launch' });
    expect(toolbar).toHaveAttribute('data-testid', 'marketing-coupon-redemptions-quick-launch');
    expect(toolbar.className).toContain('sticky bottom-10 md:bottom-6 z-30');
    expect(within(toolbar).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'fact_checkRECONCILE WITH ORDERS',
      'downloadEXPORT REDEMPTIONS CSV',
      'summarizeAUDIT REPORT',
    ]);
    expect(screen.getByTestId('redemptions-quick-launch-scope')).toHaveTextContent(
      'Acting on all 5 redemptions · 4 orders to reconcile',
    );
  });

  it('RECONCILE WITH ORDERS loads each distinct order once and shows reconciled vs discrepancies with reasons', async () => {
    const fetchMock = ordersBackend();
    vi.stubGlobal('fetch', fetchMock);
    const props = renderQuickLaunch();

    await userEvent.click(button('RECONCILE WITH ORDERS'));

    const dialog = await screen.findByRole('dialog', { name: 'Reconcile with orders' });
    expect(calledRoutes(fetchMock).sort()).toEqual(['GET /orders/100', 'GET /orders/101', 'GET /orders/102', 'GET /orders/103']);
    expect(within(dialog).getByTestId('reconcile-orders-value')).toHaveTextContent('4');
    expect(within(dialog).getByTestId('reconcile-reconciled-value')).toHaveTextContent('1');
    expect(within(dialog).getByTestId('reconcile-discrepancies-value')).toHaveTextContent('4');
    expect(within(dialog).getByTestId('reconcile-unverified-value')).toHaveTextContent('0');
    expect(within(dialog).getByTestId('reconcile-line-2')).toHaveTextContent(
      'Customer mismatch: order #101 belongs to customer #99, the redemption to customer #43',
    );
    expect(within(dialog).getByTestId('reconcile-line-3')).toHaveTextContent('Order #102 is CANCELLED');
    expect(within(dialog).getByTestId('reconcile-line-4')).toHaveTextContent(
      'Duplicate: coupon #9 redeemed 2 times on order #103 (redemptions #4, #5)',
    );
    expect(within(dialog).queryByTestId('reconcile-line-1')).not.toBeInTheDocument();
    expect(props.onNotify).toHaveBeenCalledWith('Reconciled 1 of 5 redemptions · 4 with discrepancies.', 'error');

    // Desde el resultado se abre el detalle de una orden.
    await userEvent.click(within(within(dialog).getByTestId('reconcile-line-3')).getByRole('link', { name: '#102' }));
    expect(props.onOpenOrder).toHaveBeenCalledWith(102);
    expect(screen.queryByRole('dialog', { name: 'Reconcile with orders' })).not.toBeInTheDocument();
  });

  it('reports everything reconciled, and orders that could not be loaded as unverified', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        '/orders/100': { data: rawOrder({ id: 100 }) },
        '/orders/101': () => jsonResponse({ message: 'Database unavailable' }, 500),
      }),
    );
    const props = renderQuickLaunch({ rows: [ok], allRows: [ok] });
    await userEvent.click(button('RECONCILE WITH ORDERS'));
    expect(await screen.findByTestId('reconcile-all-clear')).toHaveTextContent('Every redemption matches its order.');
    expect(props.onNotify).toHaveBeenCalledWith('Reconciled 1 of 1 redemption · 0 with discrepancies.', 'success');

    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    cleanup();

    const unverified = redemptionRow({ id: 7, order_id: 101, customer_id: 42 });
    renderQuickLaunch({ rows: [unverified], allRows: [unverified] });
    await userEvent.click(button('RECONCILE WITH ORDERS'));
    const dialog = await screen.findByRole('dialog', { name: 'Reconcile with orders' });
    expect(within(dialog).getByTestId('reconcile-unverified-value')).toHaveTextContent('1');
    expect(within(dialog).getByTestId('reconcile-line-7')).toHaveTextContent(
      'Order #101 could not be loaded: Database unavailable',
    );
  });

  it('EXPORT REDEMPTIONS CSV downloads the filtered ledger', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const props = renderQuickLaunch({ rows: [ok, mismatch], filtered: true });
    expect(screen.getByTestId('redemptions-quick-launch-scope')).toHaveTextContent(
      'Acting on 2 of 5 redemptions (filtered) · 2 orders to reconcile',
    );

    await userEvent.click(button('EXPORT REDEMPTIONS CSV'));

    expect(click).toHaveBeenCalledTimes(1);
    const lines = (await blobText(0)).replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain(',10.50,ACTIVE,');
    expect(props.onNotify).toHaveBeenCalledWith(
      expect.stringMatching(/^Exported 2 redemptions to coupon-redemptions-\d{4}-\d{2}-\d{2}\.csv\.$/),
      'success',
    );
  });

  it('AUDIT REPORT shows the per-coupon summary and downloads it as CSV', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const props = renderQuickLaunch();

    await userEvent.click(button('AUDIT REPORT'));

    const dialog = screen.getByRole('dialog', { name: 'Audit report' });
    expect(within(dialog).getByTestId('audit-coupons-value')).toHaveTextContent('2');
    expect(within(dialog).getByTestId('audit-redemptions-value')).toHaveTextContent('5');
    expect(within(dialog).getByTestId('audit-discount-value')).toHaveTextContent('$19.50');
    expect(within(dialog).getByTestId('audit-duplicates-value')).toHaveTextContent('1');
    const coupon5 = within(dialog).getByTestId('audit-row-5');
    expect(coupon5).toHaveTextContent('$15.50');
    expect(within(dialog).getByTestId('audit-row-9')).toHaveTextContent('$4.00');
    expect(within(dialog).getByTestId('audit-total-row')).toHaveTextContent('TOTAL · 2 coupons');

    await userEvent.click(within(dialog).getByRole('button', { name: /DOWNLOAD AUDIT CSV/ }));
    expect(click).toHaveBeenCalledTimes(1);
    const csv = await blobText(0);
    expect(csv).toContain('Coupon ID,Coupon Code,Redemptions,Total Discount');
    expect(csv).toContain('TOTAL,2 coupons,5,19.50,4,,1,,');
    expect(props.onNotify).toHaveBeenCalledWith(
      expect.stringMatching(/^Audit report of 2 coupons downloaded as coupon-redemptions-audit-/),
      'success',
    );
  });

  it('disables the actions while loading or when there is nothing to act on', () => {
    renderQuickLaunch({ disabled: true });
    expect(button('RECONCILE WITH ORDERS')).toBeDisabled();
    expect(button('EXPORT REDEMPTIONS CSV')).toBeDisabled();
    expect(button('AUDIT REPORT')).toBeDisabled();
    cleanup();
    renderQuickLaunch({ rows: [] });
    expect(button('AUDIT REPORT')).toBeDisabled();
  });

  it('locks the bar while reconciling', async () => {
    let release: () => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            release = () => resolve(jsonResponse({ data: rawOrder() }));
          }),
      ),
    );
    renderQuickLaunch({ rows: [ok], allRows: [ok] });
    await userEvent.click(button('RECONCILE WITH ORDERS'));
    expect(button('RECONCILE WITH ORDERS')).toHaveAttribute('aria-busy', 'true');
    expect(button('EXPORT REDEMPTIONS CSV')).toBeDisabled();
    release();
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Reconcile with orders' })).toBeInTheDocument());
  });
});
