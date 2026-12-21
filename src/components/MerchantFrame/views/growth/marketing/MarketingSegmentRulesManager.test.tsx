import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calledRoutes, fakeBackend, jsonResponse } from '@/test/fetch';
import { MarketingSegmentRulesManager, type MarketingSegmentRulesManagerProps } from './MarketingSegmentRulesManager';
import { pageOf, rawRule, sampleCustomers, segmentRow } from './marketing-segments-fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const segment = segmentRow({ id: 1, name: 'Santiago spenders' });
const cityRule = rawRule({ id: 11, field: 'city', operator: '=', value: 'Santiago' });

function renderManager(routes: Parameters<typeof fakeBackend>[0], overrides: Partial<MarketingSegmentRulesManagerProps> = {}) {
  const fetchMock = fakeBackend(routes);
  vi.stubGlobal('fetch', fetchMock);
  const props: MarketingSegmentRulesManagerProps = {
    segment,
    customers: sampleCustomers(),
    onRulesChange: vi.fn(),
    onNotify: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<MarketingSegmentRulesManager {...props} />);
  return { props, fetchMock };
}

const previewCount = () => screen.getByTestId('rules-preview-count');

describe('Historia 26 — MarketingSegmentRulesManager (row click target)', () => {
  it('lists the segment rules and previews how many customers match them', async () => {
    const { props, fetchMock } = renderManager({ '/marketing-segment-rules': pageOf([cityRule]) });
    expect(screen.getByRole('dialog', { name: 'Santiago spenders' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('segment-rule-11')).toHaveTextContent('city=Santiago'));
    expect(new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost').searchParams.get('segmentId')).toBe('1');
    // Ana y Carla viven en Santiago.
    expect(previewCount()).toHaveTextContent('2 of 3 customers (66.7%)');
    expect(screen.getByRole('list', { name: 'Matching customers sample' })).toHaveTextContent('#1 Ana Pérez');
    expect(props.onRulesChange).toHaveBeenCalledWith(1, [expect.objectContaining({ id: 11, field: 'city' })]);
  });

  it('adds a rule (POST) and recalculates the preview, with a live draft preview', async () => {
    const { props, fetchMock } = renderManager({
      '/marketing-segment-rules': pageOf([cityRule]),
      'POST /marketing-segment-rules': () =>
        jsonResponse({ data: rawRule({ id: 12, field: 'total_spent', operator: '>=', value: '100' }) }, 201),
    });
    await waitFor(() => expect(previewCount()).toHaveTextContent('2 of 3'));

    fireEvent.change(screen.getByLabelText('Field *'), { target: { value: 'total_spent' } });
    fireEvent.change(screen.getByLabelText('Operator *'), { target: { value: '>=' } });
    fireEvent.change(screen.getByLabelText('Value *'), { target: { value: '100' } });
    expect(screen.getByTestId('rules-draft-preview')).toHaveTextContent('With this rule: 1 of 3 customers would match.');

    await userEvent.click(screen.getByRole('button', { name: 'Add rule' }));
    await waitFor(() => expect(screen.getByTestId('segment-rule-12')).toBeInTheDocument());
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      segmentId: 1,
      field: 'total_spent',
      operator: '>=',
      value: '100',
    });
    expect(previewCount()).toHaveTextContent('1 of 3 customers (33.3%)');
    expect(screen.getByLabelText('Field *')).toHaveValue('');
    expect(props.onRulesChange).toHaveBeenLastCalledWith(1, [
      expect.objectContaining({ id: 11 }),
      expect.objectContaining({ id: 12 }),
    ]);
    expect(props.onNotify).toHaveBeenCalledWith(expect.stringContaining('added'), 'success');
  });

  it('validates the rule form before sending', async () => {
    const { fetchMock } = renderManager({ '/marketing-segment-rules': pageOf([]) });
    await waitFor(() => expect(screen.getByTestId('rules-empty')).toBeInTheDocument());
    expect(screen.getByTestId('rules-preview-note')).toHaveTextContent('no rules yet');
    await userEvent.click(screen.getByRole('button', { name: 'Add rule' }));
    expect(screen.getByText('The field is required.')).toBeInTheDocument();
    expect(screen.getByText('The value is required.')).toBeInTheDocument();
    expect(calledRoutes(fetchMock)).toEqual(['GET /marketing-segment-rules']);
  });

  it('edits a rule (PUT) with the new operator and value', async () => {
    const { fetchMock } = renderManager({
      '/marketing-segment-rules': pageOf([cityRule]),
      'PUT /marketing-segment-rules/11': { data: rawRule({ id: 11, field: 'city', operator: 'IN', value: 'Santiago, Lima' }) },
    });
    await waitFor(() => expect(screen.getByTestId('segment-rule-11')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'Edit rule city = Santiago' }));
    expect(screen.getByRole('form', { name: 'Edit segment rule' })).toBeInTheDocument();
    expect(screen.getByLabelText('Value *')).toHaveValue('Santiago');

    fireEvent.change(screen.getByLabelText('Operator *'), { target: { value: 'IN' } });
    fireEvent.change(screen.getByLabelText('Value *'), { target: { value: 'Santiago, Lima' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save rule' }));

    await waitFor(() => expect(previewCount()).toHaveTextContent('3 of 3 customers (100%)'));
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      field: 'city',
      operator: 'IN',
      value: 'Santiago, Lima',
    });
    expect(screen.getByRole('form', { name: 'Add segment rule' })).toBeInTheDocument();
  });

  it('deletes a rule only after confirming (DELETE)', async () => {
    const { fetchMock } = renderManager({
      '/marketing-segment-rules': pageOf([cityRule]),
      'DELETE /marketing-segment-rules/11': { statusCode: 200, data: rawRule({ id: 11, status: 'deleted' }) },
    });
    await waitFor(() => expect(screen.getByTestId('segment-rule-11')).toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: 'Delete rule city = Santiago' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Confirm rule deletion' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(calledRoutes(fetchMock)).toEqual(['GET /marketing-segment-rules']);

    await userEvent.click(screen.getByRole('button', { name: 'Delete rule city = Santiago' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete rule' }));
    await waitFor(() => expect(screen.queryByTestId('segment-rule-11')).not.toBeInTheDocument());
    expect(calledRoutes(fetchMock)).toContain('DELETE /marketing-segment-rules/11');
    expect(previewCount()).toHaveTextContent('0 of 3 customers (0%)');
  });

  it('marks rules on fields the customers do not have as not evaluable', async () => {
    renderManager({
      '/marketing-segment-rules': pageOf([cityRule, rawRule({ id: 13, field: 'favorite_dish', operator: '=', value: 'Pizza' })]),
    });
    await waitFor(() => expect(screen.getByTestId('segment-rule-13-unsupported')).toHaveTextContent('Not evaluable'));
    expect(screen.queryByTestId('segment-rule-11-unsupported')).not.toBeInTheDocument();
    expect(previewCount()).toHaveTextContent('2 of 3');
    expect(screen.getByTestId('rules-preview-note')).toHaveTextContent('1 rule(s) could not be evaluated and were ignored.');
  });

  it('explains when the customer preview is unavailable and shows load errors with retry', async () => {
    let calls = 0;
    renderManager(
      {
        '/marketing-segment-rules': () =>
          ++calls === 1 ? jsonResponse({ message: 'Rules down' }, 500) : jsonResponse(pageOf([cityRule])),
      },
      { customers: [], customersError: 'Failed to load the customers.' },
    );
    expect(screen.getByTestId('rules-preview')).toHaveTextContent('Customer preview unavailable: Failed to load the customers.');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Rules down'));
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByTestId('segment-rule-11')).toBeInTheDocument());
  });
});
