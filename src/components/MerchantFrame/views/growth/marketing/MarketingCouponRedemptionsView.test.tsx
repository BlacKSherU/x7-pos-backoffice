import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBackend, jsonResponse } from '@/test/fetch';
import { MarketingCouponRedemptionsView } from './MarketingCouponRedemptionsView';
import { rawOrder, rawRedemption, redemptionsPage } from './marketing-coupon-redemptions-fixtures';
import { MARKETING_HUB_ID, MARKETING_HUB_LABEL } from './marketing-navigation';

const SCREEN_PATH = '/app/marketing-system/marketing-coupon-redemption';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/**
 * 102 redenciones en dos páginas de 100: 0.10 cada una en la página 1 (10.00 en total) y dos de
 * la página 2 (cupón 77, clientes 42 y 43, 5.25 + 4.75), la segunda sobre la misma orden que la 1.
 */
const pageOne = Array.from({ length: 100 }, (_, i) =>
  rawRedemption({ id: i + 1, couponId: 5, orderId: 1000 + i, customerId: 500 + i, discountApplied: '0.10' }),
);
const pageTwo = [
  rawRedemption({ id: 101, couponId: 77, orderId: 2001, customerId: 42, discountApplied: '5.25' }),
  rawRedemption({ id: 102, couponId: 77, orderId: 1000, customerId: 43, discountApplied: 4.75 }),
];

const redemptionsRoute = (_init: RequestInit | undefined, url: string) => {
  const page = Number(new URL(url, 'http://localhost').searchParams.get('page'));
  return jsonResponse(redemptionsPage(page === 1 ? pageOne : pageTwo, { page, total: 102, totalPages: 2 }));
};

function backend(extra: Parameters<typeof fakeBackend>[0] = {}) {
  return fakeBackend({ '/marketing-coupon-redemptions': redemptionsRoute, ...extra });
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function renderView(initialEntry = SCREEN_PATH, onNavigate = vi.fn()) {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <MarketingCouponRedemptionsView onNavigate={onNavigate} />
      <LocationProbe />
    </MemoryRouter>,
  );
  return { onNavigate };
}

const kpi = (id: string) => screen.getByTestId(`redemptions-kpi-${id}-value`);
const gridRows = () => screen.queryAllByTestId(/^redemption-row-\d+$/);
const searchBox = () => screen.getByRole('searchbox', { name: /search redemptions/i });

describe('Historia 24 — Coupon Redemptions header in the view', () => {
  it('renders COUPON REDEMPTIONS RECONCILIATION HUB with metrics over ALL ledger pages', async () => {
    const fetchMock = backend();
    vi.stubGlobal('fetch', fetchMock);
    renderView();

    expect(
      screen.getByRole('heading', { level: 1, name: 'COUPON REDEMPTIONS RECONCILIATION HUB' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(kpi('total')).toHaveTextContent('102'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // 100 × 0.10 + 5.25 + 4.75 = 20.00 exactos (sumado en centavos).
    expect(kpi('discount')).toHaveTextContent('$20.00');
    expect(kpi('active')).toHaveTextContent('102');
    expect(screen.getByTestId('redemptions-kpi-total')).toHaveTextContent('2 coupons · 102 customers');
  });

  it('filters the grid by coupon ID or customer ID without changing the metrics', async () => {
    vi.stubGlobal('fetch', backend());
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));

    fireEvent.change(searchBox(), { target: { value: '77' } });
    expect(gridRows().map((row) => row.dataset.testid)).toEqual(['redemption-row-101', 'redemption-row-102']);
    expect(screen.getByTestId('redemptions-filter-summary')).toHaveTextContent('2 of 102 redemptions match · $10.00 discount');
    expect(kpi('discount')).toHaveTextContent('$20.00');

    fireEvent.change(searchBox(), { target: { value: '42' } });
    expect(gridRows().map((row) => row.dataset.testid)).toEqual(['redemption-row-101']);

    await userEvent.click(screen.getByTestId('redemptions-search-field-coupon'));
    expect(screen.getByTestId('redemptions-empty-state')).toHaveTextContent('No redemptions match the current search.');

    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
    expect(searchBox()).toHaveValue('');
    expect(gridRows()).toHaveLength(10);
  });

  it('goes back to the Marketing System command hub', async () => {
    vi.stubGlobal('fetch', backend());
    const { onNavigate } = renderView();
    await userEvent.click(screen.getByRole('button', { name: MARKETING_HUB_LABEL }));
    expect(onNavigate).toHaveBeenCalledWith(MARKETING_HUB_ID);
  });
});

describe('Historia 23 — Coupon Redemptions grid in the view', () => {
  it('mounts below the header inside the workspace, 10 rows per page', async () => {
    vi.stubGlobal('fetch', backend());
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));

    const view = screen.getByTestId('marketing-coupon-redemptions-view');
    expect(view.className).toContain('w-full min-w-0');
    const header = screen.getByTestId('marketing-coupon-redemptions-header');
    const grid = screen.getByTestId('marketing-coupon-redemptions-grid');
    expect(header.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Page 1 of 11')).toBeInTheDocument();
    expect(screen.getByTestId('redemption-1-discount')).toHaveTextContent('$0.10');

    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByTestId('redemption-row-11')).toBeInTheDocument();
  });

  it('flags the order redeemed twice across ledger pages', async () => {
    vi.stubGlobal('fetch', backend());
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));
    expect(screen.getByTestId('redemption-1-repeated')).toHaveTextContent('Redeemed 2×');
  });

  it('Order ID navigates to the order detail view (?orderId=) and closing returns to the ledger', async () => {
    vi.stubGlobal('fetch', backend({ '/orders/1000': { data: rawOrder({ id: 1000, orderNumber: 'ORD-1000', customerId: 500, discountTotal: 10 }) } }));
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));

    await userEvent.click(screen.getByRole('link', { name: 'Open order #1000 details' }));
    expect(screen.getByTestId('location')).toHaveTextContent(`${SCREEN_PATH}?orderId=1000`);

    const drawer = await screen.findByRole('dialog', { name: 'Order ORD-1000' });
    expect(await within(drawer).findByTestId('redemption-order-discount')).toHaveTextContent('$10.00');
    // Las dos redenciones de la orden 1000 (la 1 y la 102, de páginas distintas) se concilian con ella.
    expect(within(drawer).getByTestId('redemption-order-line-1')).toHaveTextContent(
      'Order #1000 redeemed 2 times with different coupons (redemptions #1, #102)',
    );
    expect(within(drawer).getByTestId('redemption-order-line-102')).toHaveTextContent(
      'Customer mismatch: order #1000 belongs to customer #500, the redemption to customer #43',
    );

    await userEvent.click(within(drawer).getByRole('button', { name: 'Close drawer' }));
    expect(screen.getByTestId('location')).toHaveTextContent(SCREEN_PATH);
    expect(screen.getByTestId('location')).not.toHaveTextContent('orderId');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the order detail straight from a shared deep link', async () => {
    vi.stubGlobal('fetch', backend({ '/orders/2001': { data: rawOrder({ id: 2001, orderNumber: 'ORD-2001', customerId: 42 }) } }));
    renderView(`${SCREEN_PATH}?orderId=2001`);
    expect(await screen.findByRole('dialog', { name: 'Order ORD-2001' })).toBeInTheDocument();
    expect(await screen.findByTestId('redemption-order-line-101')).toHaveTextContent('RECONCILED');
  });

  it('navigates to the customer details URL when the Customer ID is clicked', async () => {
    vi.stubGlobal('fetch', backend());
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));
    await userEvent.click(screen.getByRole('link', { name: 'Open customer #503 details' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/customers?customerId=503');
  });

  it('shows the grid error state and retries the load', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        '/marketing-coupon-redemptions': (init: RequestInit | undefined, url: string) => {
          calls += 1;
          return calls === 1 ? jsonResponse({ message: 'Database unavailable' }, 500) : redemptionsRoute(init, url);
        },
      }),
    );
    renderView();
    const alert = await screen.findByTestId('redemptions-grid-error');
    expect(alert).toHaveTextContent('Database unavailable');
    expect(screen.getByTestId('redemptions-filter-summary')).toHaveTextContent('Database unavailable');
    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(gridRows()).toHaveLength(10));
  });

  it('shows the empty state when no coupon was redeemed', async () => {
    vi.stubGlobal('fetch', fakeBackend({ '/marketing-coupon-redemptions': redemptionsPage([]) }));
    renderView();
    expect(await screen.findByTestId('redemptions-empty-state')).toHaveTextContent('No coupons have been redeemed');
    expect(screen.getByRole('button', { name: 'RECONCILE WITH ORDERS' })).toBeDisabled();
  });
});

describe('Historia 22 — Coupon Redemptions quick launch in the view', () => {
  it('renders the quick launch below the grid, pinned at the bottom above the NavHub footer', async () => {
    vi.stubGlobal('fetch', backend());
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));

    const grid = screen.getByTestId('marketing-coupon-redemptions-grid');
    const toolbar = screen.getByRole('toolbar', { name: 'Coupon Redemptions quick launch' });
    expect(grid.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toolbar.className).toContain('sticky bottom-10 md:bottom-6 z-30');
    expect(screen.getByTestId('redemptions-quick-launch-scope')).toHaveTextContent('Acting on all 102 redemptions');
  });

  it('acts on the filtered redemptions: reconcile checks only their orders', async () => {
    const fetchMock = backend({
      '/orders/2001': { data: rawOrder({ id: 2001, customerId: 42, discountTotal: 5.25 }) },
      '/orders/1000': { data: rawOrder({ id: 1000, customerId: 500, discountTotal: 10 }) },
    });
    vi.stubGlobal('fetch', fetchMock);
    renderView();
    await waitFor(() => expect(gridRows()).toHaveLength(10));

    fireEvent.change(searchBox(), { target: { value: '77' } });
    expect(screen.getByTestId('redemptions-quick-launch-scope')).toHaveTextContent(
      'Acting on 2 of 102 redemptions (filtered) · 2 orders to reconcile',
    );
    await userEvent.click(screen.getByRole('button', { name: 'RECONCILE WITH ORDERS' }));

    const dialog = await screen.findByRole('dialog', { name: 'Reconcile with orders' });
    const orderCalls = fetchMock.mock.calls.map(([input]) => String(input)).filter((url) => url.includes('/orders/'));
    expect(orderCalls).toHaveLength(2);
    expect(within(dialog).getByTestId('reconcile-reconciled-value')).toHaveTextContent('1');
    expect(within(dialog).getByTestId('reconcile-discrepancies-value')).toHaveTextContent('1');
    expect(screen.getByRole('status')).toHaveTextContent('Reconciled 1 of 2 redemptions · 1 with discrepancies.');
  });
});
