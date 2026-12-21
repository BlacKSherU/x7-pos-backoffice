import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import { MarketingSegmentsQuickLaunch, type MarketingSegmentsQuickLaunchProps } from './MarketingSegmentsQuickLaunch';
import { evaluateSegments, groupRulesBySegment } from './marketing-segments-rules';
import { rawSegment, ruleRow, sampleCustomers, segmentRow } from './marketing-segments-fixtures';

const segments = [
  segmentRow({ id: 1, name: 'Santiago', type: 'automatic' }),
  segmentRow({ id: 2, name: 'No rules', type: 'manual' }),
  segmentRow({ id: 3, name: 'Nobody', type: 'automatic' }),
];
const evaluations = evaluateSegments(
  segments,
  groupRulesBySegment([
    ruleRow({ id: 1, segment_id: 1, field: 'city', operator: '=', value: 'Santiago' }),
    ruleRow({ id: 2, segment_id: 3, field: 'total_spent', operator: '>', value: '100000' }),
  ]),
  sampleCustomers(),
);

function renderQuickLaunch(overrides: Partial<MarketingSegmentsQuickLaunchProps> = {}) {
  const props: MarketingSegmentsQuickLaunchProps = {
    segments,
    totalSegments: segments.length,
    filtered: false,
    evaluations,
    membersReady: true,
    disabled: false,
    onRecalculate: vi.fn().mockResolvedValue('Recalculated 3 active segments: 2 of 3 customers covered (66.7%).'),
    onArchived: vi.fn(),
    onNotify: vi.fn(),
    ...overrides,
  };
  render(<MarketingSegmentsQuickLaunch {...props} />);
  return props;
}

const button = (name: string) => screen.getByRole('button', { name: new RegExp(name) });

let createObjectURL: ReturnType<typeof vi.fn>;

beforeEach(() => {
  createObjectURL = vi.fn(() => 'blob:segments');
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Historia 27 — MarketingSegmentsQuickLaunch', () => {
  it('mounts cleanly above the NavHub footer (sticky toolbar 8 px above it)', () => {
    renderQuickLaunch();
    const toolbar = screen.getByRole('toolbar', { name: 'Marketing Segments quick launch' });
    expect(toolbar).toHaveAttribute('data-testid', 'marketing-segments-quick-launch');
    expect(toolbar.className).toContain('sticky');
    expect(toolbar.className).toContain('bottom-10 md:bottom-6');
    expect(toolbar.className).toContain('z-30');
    expect(within(toolbar).getByRole('heading', { level: 3, name: 'Quick Launch' })).toBeInTheDocument();
  });

  it('offers the three actions with their exact labels', () => {
    renderQuickLaunch();
    const buttons = within(screen.getByRole('toolbar')).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([
      'syncRECALCULATE ALL SEGMENTS',
      'downloadEXPORT SEGMENT MEMBERS CSV',
      'archiveARCHIVE INACTIVE',
    ]);
    for (const b of buttons) expect(b.className).toContain('quick-launch-btn');
    expect(screen.getByTestId('segments-quick-launch-scope')).toHaveTextContent(
      'Acting on all 3 segments · 2 member rows · 2 inactive',
    );
  });

  it('RECALCULATE ALL SEGMENTS asks the view to reload and notifies the summary', async () => {
    const props = renderQuickLaunch();
    await userEvent.click(button('RECALCULATE ALL SEGMENTS'));
    expect(props.onRecalculate).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(props.onNotify).toHaveBeenCalledWith(
        'Recalculated 3 active segments: 2 of 3 customers covered (66.7%).',
        'success',
      ),
    );
  });

  it('reports a failed recalculation', async () => {
    const props = renderQuickLaunch({ onRecalculate: vi.fn().mockRejectedValue(new Error('Failed to load the customers.')) });
    await userEvent.click(button('RECALCULATE ALL SEGMENTS'));
    await waitFor(() => expect(props.onNotify).toHaveBeenCalledWith('Failed to load the customers.', 'error'));
  });

  it('EXPORT SEGMENT MEMBERS CSV downloads one row per segment member', async () => {
    const props = renderQuickLaunch();
    await userEvent.click(button('EXPORT SEGMENT MEMBERS CSV'));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    const text = await blob.text();
    expect(text).toContain('segment_id,segment_name,segment_type,customer_id,customer_name,customer_email');
    expect(text).toContain('1,Santiago,automatic,3,Carla Soto,carla@gmail.com');
    expect(props.onNotify).toHaveBeenCalledWith(expect.stringMatching(/^Exported 2 segment member rows to segment-members-/), 'success');
  });

  it('disables the export while members are not computed or there are none', () => {
    renderQuickLaunch({ membersReady: false });
    expect(button('EXPORT SEGMENT MEMBERS CSV')).toBeDisabled();
    expect(screen.getByTestId('segments-quick-launch-scope')).toHaveTextContent('members pending · 1 inactive');
  });

  it('ARCHIVE INACTIVE confirms in a modal listing the segments and the criterion, then DELETEs them', async () => {
    const fetchMock = fakeBackend({
      'DELETE /marketing-segments/2': { data: rawSegment({ id: 2, status: 'deleted' }) },
      'DELETE /marketing-segments/3': { data: rawSegment({ id: 3, status: 'deleted' }) },
    });
    vi.stubGlobal('fetch', fetchMock);
    const props = renderQuickLaunch();

    await userEvent.click(button('ARCHIVE INACTIVE'));
    const dialog = screen.getByRole('dialog');
    const list = within(dialog).getByRole('list', { name: 'Inactive segments to archive' });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '#2 No rulesNo active rules',
      '#3 NobodyRules match 0 customers',
    ]);
    expect(within(dialog).getByTestId('archive-criteria')).toHaveTextContent('no active rules');
    expect(calledRoutes(fetchMock)).toEqual([]);

    await userEvent.click(within(dialog).getByRole('button', { name: 'CONFIRM ARCHIVE' }));
    await waitFor(() => expect(props.onArchived).toHaveBeenCalled());
    expect(calledRoutes(fetchMock)).toEqual(['DELETE /marketing-segments/2', 'DELETE /marketing-segments/3']);
    expect(props.onNotify).toHaveBeenCalledWith('2 inactive segments archived.', 'success');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reports partial archive failures', async () => {
    vi.stubGlobal(
      'fetch',
      fakeBackend({
        'DELETE /marketing-segments/2': { data: rawSegment({ id: 2, status: 'deleted' }) },
        'DELETE /marketing-segments/3': () => jsonResponse({ message: 'Marketing segment not found' }, 404),
      }),
    );
    const props = renderQuickLaunch();
    await userEvent.click(button('ARCHIVE INACTIVE'));
    await userEvent.click(screen.getByRole('button', { name: 'CONFIRM ARCHIVE' }));
    await waitFor(() =>
      expect(props.onNotify).toHaveBeenCalledWith(
        '1 of 2 inactive segments archived; 1 failed: Marketing segment not found',
        'error',
      ),
    );
    expect(props.onArchived).toHaveBeenCalled();
  });

  it('locks every action while the view is loading', () => {
    renderQuickLaunch({ disabled: true });
    for (const b of within(screen.getByRole('toolbar')).getAllByRole('button')) expect(b).toBeDisabled();
  });
});
