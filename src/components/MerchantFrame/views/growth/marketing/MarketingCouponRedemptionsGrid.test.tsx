import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MarketingCouponRedemptionsGrid,
  type MarketingCouponRedemptionsGridProps,
} from './MarketingCouponRedemptionsGrid';
import { redemptionRow } from './marketing-coupon-redemptions-fixtures';

afterEach(cleanup);

const rows = [
  redemptionRow({ id: 11, coupon_id: 5, order_id: 100, customer_id: 42, discount_applied: 10.5 }),
  redemptionRow({ id: 12, coupon_id: 9, coupon_code: 'VIP', order_id: 101, customer_id: 43, discount_applied: 1234 }),
  redemptionRow({ id: 13, order_id: 102, customer_id: 44, discount_applied: 0.1, status: 'deleted' }),
];

function renderGrid(overrides: Partial<MarketingCouponRedemptionsGridProps> = {}) {
  const props: MarketingCouponRedemptionsGridProps = {
    rows,
    loading: false,
    error: null,
    onRetry: vi.fn(),
    page: 1,
    pageSize: 10,
    total: rows.length,
    onPageChange: vi.fn(),
    onOpenOrder: vi.fn(),
    onOpenCustomer: vi.fn(),
    ...overrides,
  };
  render(<MarketingCouponRedemptionsGrid {...props} />);
  return props;
}

describe('Historia 23 — MarketingCouponRedemptionsGrid', () => {
  it('lists Coupon ID, Order ID, Customer ID, Redeemed At, Discount Applied and Status', () => {
    renderGrid();
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers).toEqual([
      'Redemption',
      'Coupon ID',
      'Order ID',
      'Customer ID',
      'Redeemed At',
      'Discount Applied',
      'Status',
    ]);
    const row = within(screen.getByTestId('redemption-row-12'));
    expect(row.getByText('#12')).toBeInTheDocument();
    expect(row.getByText('#9')).toBeInTheDocument();
    expect(row.getByText('VIP')).toBeInTheDocument();
    expect(row.getByRole('link', { name: 'Open order #101 details' })).toBeInTheDocument();
    expect(row.getByRole('link', { name: 'Open customer #43 details' })).toBeInTheDocument();
    expect(row.getByText('Dec 01, 2026')).toBeInTheDocument();
  });

  it('formats discount_applied as currency with 2 decimals', () => {
    renderGrid();
    expect(screen.getByTestId('redemption-11-discount')).toHaveTextContent('$10.50');
    expect(screen.getByTestId('redemption-12-discount')).toHaveTextContent('$1,234.00');
    expect(screen.getByTestId('redemption-13-discount')).toHaveTextContent('$0.10');
  });

  it('shows ACTIVE and DELETED status badges with the visual-rule colors', () => {
    renderGrid();
    expect(screen.getByTestId('redemption-11-status')).toHaveTextContent('ACTIVE');
    expect(screen.getByTestId('redemption-11-status').className).toContain('bg-green-500/10 text-green-600');
    expect(screen.getByTestId('redemption-13-status')).toHaveTextContent('DELETED');
    expect(screen.getByTestId('redemption-13-status').className).toContain('text-[#5f5e5e]');
  });

  it('shows the created_at as the "Recorded" tooltip of the redemption date', () => {
    renderGrid();
    const time = screen.getByTestId('redemption-row-11').querySelector('time');
    expect(time).toHaveAttribute('dateTime', '2026-12-01T10:00:00.000Z');
    expect(time?.getAttribute('title')).toMatch(/^Recorded Dec 01, 2026/);
  });

  it('Order ID links to the order detail (deep link) and opens it inside the SPA on a plain click', async () => {
    const props = renderGrid();
    const link = screen.getByRole('link', { name: 'Open order #100 details' });
    expect(link).toHaveAttribute('href', '/app/marketing-system/marketing-coupon-redemption?orderId=100');
    await userEvent.click(link);
    expect(props.onOpenOrder).toHaveBeenCalledWith(100);

    // Ctrl-clic: lo maneja el navegador (nueva pestaña) y no la SPA. El listener de document evita
    // que jsdom intente navegar de verdad (no lo implementa).
    const blockNavigation = (event: Event) => event.preventDefault();
    document.addEventListener('click', blockNavigation);
    fireEvent.click(link, { ctrlKey: true });
    document.removeEventListener('click', blockNavigation);
    expect(props.onOpenOrder).toHaveBeenCalledTimes(1);
  });

  it('Customer ID links to the customer profile', async () => {
    const props = renderGrid();
    const link = screen.getByRole('link', { name: 'Open customer #42 details' });
    expect(link).toHaveAttribute('href', '/customers?customerId=42');
    await userEvent.click(link);
    expect(props.onOpenCustomer).toHaveBeenCalledWith(42);
  });

  it('warns on orders redeemed more than once', () => {
    renderGrid({ repeatedOrders: new Map([[100, 2]]) });
    expect(screen.getByTestId('redemption-11-repeated')).toHaveTextContent('Redeemed 2×');
    expect(screen.queryByTestId('redemption-12-repeated')).not.toBeInTheDocument();
  });

  it('mounts cleanly in the workspace viewport: full-width container and a horizontally scrollable table', () => {
    renderGrid();
    const grid = screen.getByTestId('marketing-coupon-redemptions-grid');
    expect(grid.className).toContain('w-full min-w-0');
    expect(grid.className).toContain('overflow-hidden');
    const table = screen.getByRole('table', { name: 'Coupon redemption ledger' });
    expect(table.parentElement?.className).toContain('overflow-x-auto');
  });

  it('renders skeleton rows while loading', () => {
    renderGrid({ rows: [], loading: true, total: 0 });
    expect(screen.getAllByTestId('redemptions-skeleton-row')).toHaveLength(3);
  });

  it('renders the empty and filtered-empty states', async () => {
    renderGrid({ rows: [], total: 0 });
    expect(screen.getByTestId('redemptions-empty-state')).toHaveTextContent('No coupons have been redeemed on an order yet.');
    cleanup();
    const onClearFilters = vi.fn();
    renderGrid({ rows: [], total: 0, hasActiveFilters: true, onClearFilters });
    expect(screen.getByTestId('redemptions-empty-state')).toHaveTextContent('No redemptions match the current search.');
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onClearFilters).toHaveBeenCalled();
  });

  it('renders the error state with a retry', async () => {
    const props = renderGrid({ error: 'Database unavailable' });
    const alert = screen.getByTestId('redemptions-grid-error');
    expect(alert).toHaveTextContent('Database unavailable');
    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(props.onRetry).toHaveBeenCalled();
  });

  it('paginates', async () => {
    const props = renderGrid({ total: 25 });
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(props.onPageChange).toHaveBeenCalledWith(2);
  });
});
