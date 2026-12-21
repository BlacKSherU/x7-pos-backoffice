import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingSegmentsGrid, type MarketingSegmentsGridProps } from './MarketingSegmentsGrid';
import { evaluateSegments, groupRulesBySegment } from './marketing-segments-rules';
import { ruleRow, sampleCustomers, segmentRow } from './marketing-segments-fixtures';

afterEach(cleanup);

const automatic = segmentRow({ id: 1, name: 'VIP Customers', type: 'automatic' });
const manual = segmentRow({ id: 2, name: 'Hand-picked friends', type: 'manual' });
const deleted = segmentRow({ id: 3, name: 'Old promo', type: 'manual', status: 'deleted' });

function renderGrid(overrides: Partial<MarketingSegmentsGridProps> = {}) {
  const props: MarketingSegmentsGridProps = {
    rows: [automatic, manual, deleted],
    loading: false,
    error: null,
    onRetry: vi.fn(),
    page: 1,
    pageSize: 10,
    total: 3,
    onPageChange: vi.fn(),
    onOpenSegment: vi.fn(),
    ...overrides,
  };
  render(<MarketingSegmentsGrid {...props} />);
  return props;
}

describe('Historia 26 — MarketingSegmentsGrid', () => {
  it('maps the MarketingSegment columns ID, Name, Type, Status, Created At, Updated At', () => {
    renderGrid();
    const headers = within(screen.getByRole('table')).getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers).toEqual(['ID', 'Name', 'Type', 'Status', 'Created At', 'Updated At']);
    const row = screen.getByTestId('segment-row-1');
    expect(row).toHaveTextContent('#1');
    expect(row).toHaveTextContent('VIP Customers');
    expect(within(screen.getByTestId('segment-1-created')).getByText(/2026/)).toBeInTheDocument();
    expect(screen.getByTestId('segment-1-updated').querySelector('time')).toHaveAttribute(
      'dateTime',
      '2026-12-01T09:30:00.000Z',
    );
  });

  it('displays AUTOMATIC and MANUAL type tags with distinct styling (color + icon)', () => {
    renderGrid();
    const autoTag = screen.getByTestId('segment-1-type');
    const manualTag = screen.getByTestId('segment-2-type');
    expect(autoTag).toHaveTextContent('AUTOMATIC');
    expect(manualTag).toHaveTextContent('MANUAL');
    expect(autoTag.className).toContain('bg-sky-100');
    expect(manualTag.className).toContain('bg-amber-50');
    expect(autoTag.className).not.toBe(manualTag.className);
    expect(autoTag.querySelector('.material-symbols-outlined')?.textContent).toBe('bolt');
    expect(manualTag.querySelector('.material-symbols-outlined')?.textContent).toBe('back_hand');
  });

  it('formats the status with ACTIVE and DELETED badges', () => {
    renderGrid();
    const active = screen.getByTestId('segment-1-status');
    const gone = screen.getByTestId('segment-3-status');
    expect(active).toHaveTextContent('ACTIVE');
    expect(active.className).toContain('bg-green-500/10 text-green-600');
    expect(gone).toHaveTextContent('DELETED');
    expect(gone.className).toContain('bg-[#5f5e5e]/20 text-[#5f5e5e]');
  });

  it('opens the segment rules manager on row click', async () => {
    const props = renderGrid();
    await userEvent.click(screen.getByTestId('segment-row-2'));
    expect(props.onOpenSegment).toHaveBeenCalledWith(manual);
  });

  it('rows are keyboard accessible: Tab focus and Enter / Space open the rules manager', () => {
    const props = renderGrid();
    const row = screen.getByTestId('segment-row-1');
    expect(row).toHaveAttribute('tabIndex', '0');
    fireEvent.keyDown(row, { key: 'Enter' });
    fireEvent.keyDown(row, { key: ' ' });
    fireEvent.keyDown(row, { key: 'a' });
    expect(props.onOpenSegment).toHaveBeenCalledTimes(2);
  });

  it('summarizes rules and members under the name', () => {
    const customers = sampleCustomers();
    const evaluations = evaluateSegments(
      [automatic, manual],
      groupRulesBySegment([ruleRow({ segment_id: 1, field: 'city', operator: '=', value: 'Santiago' })]),
      customers,
    );
    renderGrid({ evaluations });
    expect(screen.getByTestId('segment-1-summary')).toHaveTextContent('1 rule · 2 members');
    expect(screen.getByTestId('segment-2-summary')).toHaveTextContent('No rules yet');
  });

  it('renders loading, empty (with and without filters) and error states', async () => {
    renderGrid({ rows: [], loading: true, total: 0 });
    expect(screen.getAllByTestId('segments-skeleton-row')).toHaveLength(3);
    cleanup();

    renderGrid({ rows: [], total: 0 });
    expect(screen.getByTestId('segments-empty-state')).toHaveTextContent('+ CREATE SEGMENT');
    cleanup();

    const filtered = renderGrid({ rows: [], total: 0, hasActiveFilters: true, onClearFilters: vi.fn() });
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(filtered.onClearFilters).toHaveBeenCalled();
    cleanup();

    const failed = renderGrid({ error: 'Failed to load the marketing segments.' });
    expect(screen.getByTestId('segments-grid-error')).toHaveTextContent('Failed to load the marketing segments.');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(failed.onRetry).toHaveBeenCalled();
  });

  it('keeps the table inside a horizontal scroll container (no overflow at 375 px)', () => {
    renderGrid();
    expect(screen.getByRole('table').parentElement?.className).toContain('overflow-x-auto');
    expect(screen.getByTestId('marketing-segments-grid').className).toContain('min-w-0');
  });
});
