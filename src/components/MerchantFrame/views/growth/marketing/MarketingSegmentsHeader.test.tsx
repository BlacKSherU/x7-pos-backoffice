import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingSegmentsHeader, type MarketingSegmentsHeaderProps } from './MarketingSegmentsHeader';
import { segmentRow } from './marketing-segments-fixtures';
import { MARKETING_HUB_LABEL } from './marketing-navigation';

afterEach(cleanup);

const segments = [
  segmentRow({ id: 1, type: 'automatic' }),
  segmentRow({ id: 2, type: 'automatic' }),
  segmentRow({ id: 3, type: 'automatic' }),
  segmentRow({ id: 4, type: 'manual' }),
];

function renderHeader(overrides: Partial<MarketingSegmentsHeaderProps> = {}) {
  const props: MarketingSegmentsHeaderProps = {
    segments,
    loading: false,
    error: null,
    coverage: { covered: 12, total: 48, rate: 25 },
    coverageLoading: false,
    coverageError: null,
    search: '',
    onSearchChange: vi.fn(),
    typeFilter: '',
    onTypeFilterChange: vi.fn(),
    matchingCount: segments.length,
    onClearFilters: vi.fn(),
    onBackToHub: vi.fn(),
    onCreateSegment: vi.fn(),
    onRefresh: vi.fn(),
    ...overrides,
  };
  render(<MarketingSegmentsHeader {...props} />);
  return props;
}

const kpi = (id: string) => screen.getByTestId(`segments-kpi-${id}-value`);

describe('Historia 25 — MarketingSegmentsHeader', () => {
  it('renders the title MARKETING SEGMENTS CONFIGURATION HUB with the marketing chrome', async () => {
    const props = renderHeader();
    expect(screen.getByRole('heading', { level: 1, name: 'MARKETING SEGMENTS CONFIGURATION HUB' })).toBeInTheDocument();
    expect(screen.getByTestId('marketing-breadcrumb')).toHaveTextContent('Growth / Marketing / Segments');
    await userEvent.click(screen.getByRole('button', { name: new RegExp(MARKETING_HUB_LABEL) }));
    expect(props.onBackToHub).toHaveBeenCalled();
  });

  it('displays accurate segment count metrics: active total and automatic vs manual split', () => {
    renderHeader();
    expect(kpi('active')).toHaveTextContent('4');
    expect(screen.getByTestId('segments-kpi-active')).toHaveTextContent('3 automatic · 1 manual');
    expect(kpi('automatic')).toHaveTextContent('3 · 75%');
    expect(kpi('manual')).toHaveTextContent('1 · 25%');
    expect(screen.getByTestId('segments-type-automatic-count')).toHaveTextContent('3');
    expect(screen.getByTestId('segments-type-manual-count')).toHaveTextContent('1');
    expect(screen.getByTestId('segments-filter-summary')).toHaveTextContent('4 active segments');
  });

  it('shows the customer coverage as "X of Y customers (Z%)", or why it is unavailable', () => {
    renderHeader();
    expect(kpi('coverage')).toHaveTextContent('12 of 48 customers (25%)');
    cleanup();
    renderHeader({ coverage: null, coverageError: 'Failed to load the customers.' });
    expect(kpi('coverage')).toHaveTextContent('Unavailable');
    expect(screen.getByTestId('segments-kpi-coverage')).toHaveTextContent('Failed to load the customers.');
    cleanup();
    renderHeader({ coverage: null, coverageLoading: true });
    expect(kpi('coverage')).toHaveTextContent('…');
  });

  it('shows "—" percentages when there are no segments yet', () => {
    renderHeader({ segments: [], matchingCount: 0 });
    expect(kpi('active')).toHaveTextContent('0');
    expect(kpi('automatic')).toHaveTextContent('0 · —');
  });

  it('opens the create form from + CREATE SEGMENT', async () => {
    const props = renderHeader();
    await userEvent.click(screen.getByRole('button', { name: '+ CREATE SEGMENT' }));
    expect(props.onCreateSegment).toHaveBeenCalledTimes(1);
  });

  it('wires the search box and the type chips to the grid filters', async () => {
    const props = renderHeader();
    fireEvent.change(screen.getByRole('searchbox', { name: /search segments/i }), { target: { value: 'vip' } });
    expect(props.onSearchChange).toHaveBeenCalledWith('vip');
    await userEvent.click(screen.getByTestId('segments-type-manual'));
    expect(props.onTypeFilterChange).toHaveBeenCalledWith('manual');
  });

  it('summarizes the filtered count and clears the filters', async () => {
    const props = renderHeader({ search: 'vip', typeFilter: 'automatic', matchingCount: 1 });
    expect(screen.getByTestId('segments-type-automatic')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('segments-filter-summary')).toHaveTextContent('1 of 4 segments match');
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(props.onClearFilters).toHaveBeenCalled();
  });
});
