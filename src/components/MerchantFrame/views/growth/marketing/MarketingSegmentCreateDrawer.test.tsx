import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingSegmentCreateDrawer } from './MarketingSegmentCreateDrawer';

afterEach(cleanup);

describe('Historia 25 — + CREATE SEGMENT form', () => {
  it('requires a name and submits name + type', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<MarketingSegmentCreateDrawer onSubmit={onSubmit} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'New Segment' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Create Segment' }));
    expect(screen.getByText('The segment name is required.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Name *'), '  Lapsed diners ');
    await userEvent.click(screen.getByRole('radio', { name: /MANUAL/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Create Segment' }));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Lapsed diners', type: 'manual' });
  });

  it('keeps the panel open and shows the back-end error', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Name cannot be empty'));
    render(<MarketingSegmentCreateDrawer onSubmit={onSubmit} onClose={vi.fn()} />);
    expect(screen.getByRole('radio', { name: /AUTOMATIC/ })).toBeChecked();
    await userEvent.type(screen.getByLabelText('Name *'), 'VIP');
    await userEvent.click(screen.getByRole('button', { name: 'Create Segment' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Name cannot be empty'));
    expect(screen.getByRole('button', { name: 'Create Segment' })).toBeEnabled();
  });
});
