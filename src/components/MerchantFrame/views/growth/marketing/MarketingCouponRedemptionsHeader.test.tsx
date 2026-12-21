import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MarketingCouponRedemptionsHeader,
  type MarketingCouponRedemptionsHeaderProps,
} from './MarketingCouponRedemptionsHeader';
import { redemptionRow } from './marketing-coupon-redemptions-fixtures';
import { MARKETING_HUB_LABEL } from './marketing-navigation';

afterEach(cleanup);

const rows = [
  redemptionRow({ id: 1, coupon_id: 5, customer_id: 42, order_id: 100, discount_applied: 0.1 }),
  redemptionRow({ id: 2, coupon_id: 5, customer_id: 43, order_id: 101, discount_applied: 0.2 }),
  redemptionRow({ id: 3, coupon_id: 9, customer_id: 44, order_id: 102, discount_applied: 1234.56 }),
  redemptionRow({ id: 4, coupon_id: 9, customer_id: 45, order_id: 103, discount_applied: 50, status: 'deleted' }),
];

function renderHeader(overrides: Partial<MarketingCouponRedemptionsHeaderProps> = {}) {
  const props: MarketingCouponRedemptionsHeaderProps = {
    rows,
    loading: false,
    error: null,
    search: '',
    onSearchChange: vi.fn(),
    searchField: 'any',
    onSearchFieldChange: vi.fn(),
    matchingRows: rows,
    onClearFilters: vi.fn(),
    onBackToHub: vi.fn(),
    onRefresh: vi.fn(),
    ...overrides,
  };
  render(<MarketingCouponRedemptionsHeader {...props} />);
  return props;
}

const kpi = (id: string) => screen.getByTestId(`redemptions-kpi-${id}-value`);

describe('Historia 24 — MarketingCouponRedemptionsHeader', () => {
  it('displays the title COUPON REDEMPTIONS RECONCILIATION HUB with the marketing breadcrumb', () => {
    renderHeader();
    expect(
      screen.getByRole('heading', { level: 1, name: 'COUPON REDEMPTIONS RECONCILIATION HUB' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('marketing-breadcrumb')).toHaveTextContent('Growth / Marketing / Coupon Redemptions');
  });

  it('summarizes total redemptions, SUM(discount_applied) of active records, active records and average', () => {
    renderHeader();
    expect(kpi('total')).toHaveTextContent('4');
    expect(screen.getByTestId('redemptions-kpi-total')).toHaveTextContent('2 coupons · 3 customers');
    // 0.10 + 0.20 + 1,234.56 (el registro deleted de 50.00 no suma).
    expect(kpi('discount')).toHaveTextContent('$1,234.86');
    expect(screen.getByTestId('redemptions-kpi-discount')).toHaveTextContent('SUM over 3 active records');
    expect(kpi('active')).toHaveTextContent('3');
    expect(screen.getByTestId('redemptions-kpi-active')).toHaveTextContent('1 deleted not counted');
    expect(kpi('average')).toHaveTextContent('$411.62');
    expect(screen.getByTestId('redemptions-filter-summary')).toHaveTextContent(
      '4 redemptions · $1,234.86 in active discounts',
    );
  });

  it('shows placeholders while loading and the error instead of the summary', () => {
    renderHeader({ loading: true });
    expect(kpi('discount')).toHaveTextContent('…');
    expect(screen.getByTestId('redemptions-filter-summary')).toHaveTextContent('Loading redemptions…');
    cleanup();
    renderHeader({ error: 'Feature not available', rows: [], matchingRows: [] });
    expect(screen.getByTestId('redemptions-filter-summary')).toHaveTextContent('Feature not available');
    expect(kpi('average')).toHaveTextContent('—');
  });

  it('searches by coupon ID or customer ID and reports the matching discount', async () => {
    const props = renderHeader({ search: '5', matchingRows: rows.slice(0, 2) });
    expect(screen.getByTestId('redemptions-filter-summary')).toHaveTextContent('2 of 4 redemptions match · $0.30 discount');

    fireEvent.change(screen.getByRole('searchbox', { name: /search redemptions by coupon id or customer id/i }), {
      target: { value: '42' },
    });
    expect(props.onSearchChange).toHaveBeenCalledWith('42');

    await userEvent.click(screen.getByTestId('redemptions-search-field-customer'));
    expect(props.onSearchFieldChange).toHaveBeenCalledWith('customer');

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(props.onClearFilters).toHaveBeenCalled();
  });

  it('marks the selected search field and adapts the placeholder', () => {
    renderHeader({ searchField: 'coupon' });
    expect(screen.getByTestId('redemptions-search-field-coupon')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('redemptions-search-field-any')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('searchbox')).toHaveAttribute('placeholder', 'Coupon ID or code (e.g. 5, SUMMER2026)');
  });

  it('goes back to the hub and refreshes the metrics', async () => {
    const props = renderHeader();
    await userEvent.click(screen.getByRole('button', { name: MARKETING_HUB_LABEL }));
    expect(props.onBackToHub).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /refresh metrics/i }));
    expect(props.onRefresh).toHaveBeenCalled();
  });

  it('keeps the header inside the viewport (min-w-0 container, responsive KPI grid)', () => {
    renderHeader();
    const header = screen.getByTestId('marketing-coupon-redemptions-header');
    expect(header.className).toContain('w-full min-w-0');
    const kpis = screen.getByRole('region', { name: 'Coupon redemption liability KPIs' });
    expect(kpis.className).toContain('grid-cols-1');
    expect(kpis.className).toContain('xl:grid-cols-4');
  });
});
